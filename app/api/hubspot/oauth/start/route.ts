import { NextRequest, NextResponse } from 'next/server';
import {
  buildHubSpotAuthorizeUrl,
  isHubSpotOAuthConfigured,
  HUBSPOT_CORS_HEADERS,
} from '@/lib/hubspot/oauth';

export const dynamic = 'force-dynamic';

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: HUBSPOT_CORS_HEADERS });
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const tenantSlug =
    searchParams.get('tenant') || 'preferred-solutions-transport';
  const returnUrl = searchParams.get('return_url') || '';
  const format = searchParams.get('format') || 'redirect';

  if (!isHubSpotOAuthConfigured()) {
    const message =
      'HubSpot OAuth is not configured yet. Add HUBSPOT_CLIENT_ID and HUBSPOT_CLIENT_SECRET to Vercel Environment Variables.';
    if (format === 'json') {
      return NextResponse.json(
        { configured: false, error: message },
        { status: 503, headers: HUBSPOT_CORS_HEADERS }
      );
    }

    return new NextResponse(
      `<!doctype html>
      <html>
        <head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /><title>Connect HubSpot — Rüller OS</title></head>
        <body style="font-family:-apple-system,BlinkMacSystemFont,sans-serif;background:#09090B;color:#fff;display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px;margin:0;">
          <div style="max-width:440px;background:#18181B;border:1px solid #27272A;border-radius:20px;padding:28px;">
            <div style="font-size:11px;font-weight:800;letter-spacing:0.1em;text-transform:uppercase;color:#A1A1AA;margin-bottom:8px;">Rüller OS Setup</div>
            <h1 style="font-size:20px;margin:0 0 10px 0;">Almost Ready for 1-Click HubSpot</h1>
            <p style="font-size:14px;color:#D4D4D8;line-height:1.5;margin:0 0 16px 0;">
              Add <code>HUBSPOT_CLIENT_ID</code> and <code>HUBSPOT_CLIENT_SECRET</code> from your HubSpot Rüller OS project into Vercel Environment Variables, then redeploy.
            </p>
            ${
              returnUrl
                ? `<a href="${returnUrl}" style="display:inline-block;background:#064AF9;color:#fff;text-decoration:none;font-weight:700;padding:12px 18px;border-radius:12px;font-size:14px;">Return to Rüller OS</a>`
                : ''
            }
          </div>
        </body>
      </html>`,
      {
        status: 503,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      }
    );
  }

  const authorizeUrl = buildHubSpotAuthorizeUrl({ tenantSlug, returnUrl });

  if (format === 'json') {
    return NextResponse.json(
      { configured: true, url: authorizeUrl },
      { headers: HUBSPOT_CORS_HEADERS }
    );
  }

  return NextResponse.redirect(authorizeUrl);
}
