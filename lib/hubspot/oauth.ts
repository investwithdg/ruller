import { createServiceRoleClient } from '@/lib/supabase/server';

export const HUBSPOT_REQUIRED_SCOPES = [
  'oauth',
  'crm.objects.contacts.read',
  'crm.objects.contacts.write',
  'crm.objects.companies.read',
  'crm.objects.deals.read',
  'crm.objects.deals.write',
];

export interface HubSpotTokenRecord {
  tenantSlug: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
  hubId?: string | null;
  hubDomain?: string | null;
  connectedEmail?: string | null;
  notificationReplyTo?: string | null;
  connectedAt?: string | null;
}

// Warm-instance fallback cache in case migration 006 hasn't been executed yet in Supabase
const memoryFallbackStore = new Map<string, HubSpotTokenRecord>();

export function getAppBaseUrl(): string {
  const configured = (process.env.NEXT_PUBLIC_APP_URL || '').trim().replace(/\/+$/, '');
  if (configured.startsWith('http://') || configured.startsWith('https://')) {
    return configured;
  }
  return 'https://preferredsolutionstransport-investwithdgs-projects.vercel.app';
}

export function getHubSpotRedirectUri(): string {
  return `${getAppBaseUrl()}/api/hubspot/oauth/callback`;
}

export function isHubSpotOAuthConfigured(): boolean {
  return Boolean(
    process.env.HUBSPOT_CLIENT_ID?.trim() &&
      process.env.HUBSPOT_CLIENT_SECRET?.trim()
  );
}

export function encodeOAuthState(payload: {
  tenantSlug: string;
  returnUrl?: string;
}): string {
  return Buffer.from(
    JSON.stringify({
      tenantSlug: payload.tenantSlug || 'preferred-solutions-transport',
      returnUrl: payload.returnUrl || '',
      ts: Date.now(),
    })
  ).toString('base64url');
}

export function decodeOAuthState(state?: string | null): {
  tenantSlug: string;
  returnUrl: string;
} {
  if (!state) {
    return { tenantSlug: 'preferred-solutions-transport', returnUrl: '' };
  }
  try {
    const parsed = JSON.parse(Buffer.from(state, 'base64url').toString('utf8'));
    return {
      tenantSlug:
        typeof parsed.tenantSlug === 'string' && parsed.tenantSlug.trim()
          ? parsed.tenantSlug.trim()
          : 'preferred-solutions-transport',
      returnUrl: typeof parsed.returnUrl === 'string' ? parsed.returnUrl : '',
    };
  } catch {
    return { tenantSlug: 'preferred-solutions-transport', returnUrl: '' };
  }
}

export function buildHubSpotAuthorizeUrl(params: {
  tenantSlug: string;
  returnUrl?: string;
}): string {
  const clientId = (process.env.HUBSPOT_CLIENT_ID || '').trim();
  const redirectUri = getHubSpotRedirectUri();
  const state = encodeOAuthState({
    tenantSlug: params.tenantSlug,
    returnUrl: params.returnUrl,
  });

  const url = new URL('https://app.hubspot.com/oauth/authorize');
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('scope', HUBSPOT_REQUIRED_SCOPES.join(' '));
  url.searchParams.set('state', state);
  return url.toString();
}

export async function exchangeCodeForTokens(code: string): Promise<{
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
  hubId: string | null;
  hubDomain: string | null;
  connectedEmail: string | null;
}> {
  const clientId = (process.env.HUBSPOT_CLIENT_ID || '').trim();
  const clientSecret = (process.env.HUBSPOT_CLIENT_SECRET || '').trim();
  if (!clientId || !clientSecret) {
    throw new Error('HUBSPOT_CLIENT_ID and HUBSPOT_CLIENT_SECRET must be set on Vercel.');
  }

  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: getHubSpotRedirectUri(),
    code,
  });

  const tokenRes = await fetch('https://api.hubapi.com/oauth/v1/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  const tokenJson = (await tokenRes.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    message?: string;
  };

  if (!tokenRes.ok || !tokenJson.access_token || !tokenJson.refresh_token) {
    throw new Error(tokenJson.message || 'HubSpot token exchange failed');
  }

  const expiresInSec = Number(tokenJson.expires_in || 1800);
  const expiresAt = new Date(Date.now() + expiresInSec * 1000).toISOString();

  // Fetch portal metadata (hub_id, hub_domain, user email)
  let hubId: string | null = null;
  let hubDomain: string | null = null;
  let connectedEmail: string | null = null;

  try {
    const infoRes = await fetch(
      `https://api.hubapi.com/oauth/v1/access-tokens/${encodeURIComponent(tokenJson.access_token)}`
    );
    if (infoRes.ok) {
      const info = (await infoRes.json()) as {
        hub_id?: number | string;
        hub_domain?: string;
        user?: string;
      };
      hubId = info.hub_id ? String(info.hub_id) : null;
      hubDomain = info.hub_domain || null;
      connectedEmail = info.user || null;
    }
  } catch {
    // Non-fatal; token still works
  }

  return {
    accessToken: tokenJson.access_token,
    refreshToken: tokenJson.refresh_token,
    expiresAt,
    hubId,
    hubDomain,
    connectedEmail,
  };
}

export async function saveTenantHubSpotConnection(
  record: HubSpotTokenRecord
): Promise<{ persistedToDb: boolean }> {
  memoryFallbackStore.set(record.tenantSlug, {
    ...record,
    connectedAt: record.connectedAt || new Date().toISOString(),
  });

  try {
    const supabase = createServiceRoleClient();
    const { error } = await (supabase as any)
      .from('tenant_integrations')
      .upsert(
        {
          tenant_slug: record.tenantSlug,
          provider: 'hubspot',
          access_token: record.accessToken,
          refresh_token: record.refreshToken,
          expires_at: record.expiresAt,
          hub_id: record.hubId || null,
          hub_domain: record.hubDomain || null,
          connected_email: record.connectedEmail || null,
          notification_reply_to: record.notificationReplyTo || record.connectedEmail || null,
          scopes: HUBSPOT_REQUIRED_SCOPES,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'tenant_slug,provider' }
      );

    return { persistedToDb: !error };
  } catch {
    return { persistedToDb: false };
  }
}

export async function loadTenantHubSpotRecord(
  tenantSlug: string
): Promise<HubSpotTokenRecord | null> {
  try {
    const supabase = createServiceRoleClient();
    const { data, error } = await (supabase as any)
      .from('tenant_integrations')
      .select('*')
      .eq('tenant_slug', tenantSlug)
      .eq('provider', 'hubspot')
      .maybeSingle();

    if (!error && data) {
      const record: HubSpotTokenRecord = {
        tenantSlug: data.tenant_slug,
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        expiresAt: data.expires_at,
        hubId: data.hub_id,
        hubDomain: data.hub_domain,
        connectedEmail: data.connected_email,
        notificationReplyTo: data.notification_reply_to,
        connectedAt: data.connected_at,
      };
      memoryFallbackStore.set(tenantSlug, record);
      return record;
    }
  } catch {
    // Fall through to memory cache
  }

  return memoryFallbackStore.get(tenantSlug) || null;
}

export async function getValidHubSpotAccessToken(
  tenantSlug: string
): Promise<{ accessToken: string; record: HubSpotTokenRecord } | null> {
  const record = await loadTenantHubSpotRecord(tenantSlug);
  if (!record) return null;

  const expiresMs = new Date(record.expiresAt).getTime();
  const needsRefresh = Number.isNaN(expiresMs) || expiresMs - Date.now() < 120_000;

  if (!needsRefresh) {
    return { accessToken: record.accessToken, record };
  }

  const clientId = (process.env.HUBSPOT_CLIENT_ID || '').trim();
  const clientSecret = (process.env.HUBSPOT_CLIENT_SECRET || '').trim();
  if (!clientId || !clientSecret) {
    return { accessToken: record.accessToken, record };
  }

  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: record.refreshToken,
  });

  const refreshRes = await fetch('https://api.hubapi.com/oauth/v1/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!refreshRes.ok) {
    return { accessToken: record.accessToken, record };
  }

  const refreshed = (await refreshRes.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
  };

  if (!refreshed.access_token) {
    return { accessToken: record.accessToken, record };
  }

  const updated: HubSpotTokenRecord = {
    ...record,
    accessToken: refreshed.access_token,
    refreshToken: refreshed.refresh_token || record.refreshToken,
    expiresAt: new Date(
      Date.now() + Number(refreshed.expires_in || 1800) * 1000
    ).toISOString(),
  };

  await saveTenantHubSpotConnection(updated);
  return { accessToken: updated.accessToken, record: updated };
}

export async function disconnectTenantHubSpot(tenantSlug: string): Promise<void> {
  memoryFallbackStore.delete(tenantSlug);
  try {
    const supabase = createServiceRoleClient();
    await (supabase as any)
      .from('tenant_integrations')
      .delete()
      .eq('tenant_slug', tenantSlug)
      .eq('provider', 'hubspot');
  } catch {
    // Ignore if table not migrated yet
  }
}

export const HUBSPOT_CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};
