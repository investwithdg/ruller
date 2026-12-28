import { NextRequest, NextResponse } from 'next/server';
import {
  getValidHubSpotAccessToken,
  HUBSPOT_CORS_HEADERS,
} from '@/lib/hubspot/oauth';
import { pullHubSpotDirectory } from '@/lib/hubspot/sync';

export const dynamic = 'force-dynamic';

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: HUBSPOT_CORS_HEADERS });
}

async function handleSync(tenantSlug: string, fallbackToken?: string) {
  let accessToken = (fallbackToken || '').trim();
  let hubDomain: string | null = null;

  if (!accessToken) {
    const auth = await getValidHubSpotAccessToken(tenantSlug);
    if (!auth) {
      return NextResponse.json(
        {
          ok: false,
          error:
            'HubSpot is not connected for this tenant yet. Tap "Connect HubSpot" first.',
        },
        { status: 401, headers: HUBSPOT_CORS_HEADERS }
      );
    }
    accessToken = auth.accessToken;
    hubDomain = auth.record.hubDomain || null;
  }

  const directory = await pullHubSpotDirectory(accessToken);

  return NextResponse.json(
    {
      ok: true,
      tenantSlug,
      hubDomain,
      contactsCount: directory.contactsCount,
      companiesCount: directory.companiesCount,
      clients: directory.clients,
      syncedAt: new Date().toISOString(),
    },
    { headers: HUBSPOT_CORS_HEADERS }
  );
}

export async function GET(request: NextRequest) {
  const tenantSlug =
    request.nextUrl.searchParams.get('tenant') ||
    'preferred-solutions-transport';
  return handleSync(tenantSlug);
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      tenantSlug?: string;
      privateAppToken?: string;
    };
    const tenantSlug = body.tenantSlug || 'preferred-solutions-transport';
    return handleSync(tenantSlug, body.privateAppToken);
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to sync HubSpot contacts',
      },
      { status: 500, headers: HUBSPOT_CORS_HEADERS }
    );
  }
}
