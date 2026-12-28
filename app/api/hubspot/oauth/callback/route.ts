import { NextRequest, NextResponse } from 'next/server';
import {
  decodeOAuthState,
  exchangeCodeForTokens,
  saveTenantHubSpotConnection,
} from '@/lib/hubspot/oauth';

export const dynamic = 'force-dynamic';

function renderResultPage(params: {
  ok: boolean;
  title: string;
  subtitle: string;
  returnUrl?: string;
  hubDomain?: string | null;
}) {
  const safeReturnUrl = params.returnUrl || '';
  const autoRedirectScript =
    params.ok && safeReturnUrl
      ? `<script>setTimeout(function(){ window.location.href = ${JSON.stringify(safeReturnUrl)}; }, 900);</script>`
      : '';

  return new NextResponse(
    `<!doctype html>
    <html>
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width,initial-scale=1" />
        <title>${params.title} — Rüller OS</title>
      </head>
      <body style="font-family:-apple-system,BlinkMacSystemFont,sans-serif;background:#09090B;color:#FFFFFF;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px;margin:0;">
        <div style="max-width:440px;width:100%;background:#18181B;border:1px solid #27272A;border-radius:20px;padding:28px;text-align:center;">
          <div style="width:52px;height:52px;border-radius:26px;margin:0 auto 16px;display:flex;align-items:center;justify-content:center;font-size:24px;background:${params.ok ? 'rgba(16,185,129,0.16)' : 'rgba(239,68,68,0.16)'};color:${params.ok ? '#34D399' : '#F87171'};">
            ${params.ok ? '✓' : '!'}
          </div>
          <div style="font-size:11px;font-weight:800;letter-spacing:0.1em;text-transform:uppercase;color:#A1A1AA;margin-bottom:8px;">Rüller OS × HubSpot</div>
          <h1 style="font-size:21px;margin:0 0 10px 0;">${params.title}</h1>
          <p style="font-size:14px;color:#D4D4D8;line-height:1.5;margin:0 0 20px 0;">${params.subtitle}</p>
          ${
            params.hubDomain
              ? `<div style="background:#09090B;border:1px solid #27272A;border-radius:12px;padding:10px 14px;font-size:13px;color:#A1A1AA;margin-bottom:20px;">Connected Portal: <strong style="color:#FFFFFF;">${params.hubDomain}</strong></div>`
              : ''
          }
          ${
            safeReturnUrl
              ? `<a href="${safeReturnUrl}" style="display:inline-block;background:#064AF9;color:#FFFFFF;text-decoration:none;font-weight:700;padding:13px 22px;border-radius:12px;font-size:14px;">Return to Rüller OS</a>`
              : `<div style="font-size:13px;color:#A1A1AA;">You can close this window and return to the Rüller OS app.</div>`
          }
        </div>
        ${autoRedirectScript}
      </body>
    </html>`,
    {
      status: params.ok ? 200 : 400,
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    }
  );
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get('code');
  const error = searchParams.get('error');
  const errorDescription = searchParams.get('error_description');
  const { tenantSlug, returnUrl } = decodeOAuthState(searchParams.get('state'));

  if (error) {
    return renderResultPage({
      ok: false,
      title: 'HubSpot Connection Cancelled',
      subtitle: errorDescription || 'You can reconnect anytime from Rüller OS.',
      returnUrl,
    });
  }

  if (!code) {
    return renderResultPage({
      ok: false,
      title: 'Missing Authorization Code',
      subtitle: 'HubSpot did not return an authorization code. Please try again.',
      returnUrl,
    });
  }

  try {
    const tokens = await exchangeCodeForTokens(code);
    await saveTenantHubSpotConnection({
      tenantSlug,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresAt: tokens.expiresAt,
      hubId: tokens.hubId,
      hubDomain: tokens.hubDomain,
      connectedEmail: tokens.connectedEmail,
      connectedAt: new Date().toISOString(),
    });

    let finalReturnUrl = returnUrl;
    if (finalReturnUrl) {
      const separator = finalReturnUrl.includes('?') ? '&' : '?';
      finalReturnUrl = `${finalReturnUrl}${separator}hubspot=connected&tenant=${encodeURIComponent(tenantSlug)}${
        tokens.hubDomain
          ? `&hubDomain=${encodeURIComponent(tokens.hubDomain)}`
          : ''
      }`;
    }

    return renderResultPage({
      ok: true,
      title: 'HubSpot Connected!',
      subtitle:
        'Your contacts, companies, and live delivery deals are now linked to Rüller OS.',
      returnUrl: finalReturnUrl,
      hubDomain: tokens.hubDomain,
    });
  } catch (err) {
    return renderResultPage({
      ok: false,
      title: 'Connection Failed',
      subtitle:
        err instanceof Error
          ? err.message
          : 'Could not complete HubSpot authorization.',
      returnUrl,
    });
  }
}
