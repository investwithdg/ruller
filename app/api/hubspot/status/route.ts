import { NextRequest, NextResponse } from 'next/server';
import {
  isHubSpotOAuthConfigured,
  loadTenantHubSpotRecord,
  HUBSPOT_CORS_HEADERS,
} from '@/lib/hubspot/oauth';

export const dynamic = 'force-dynamic';

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: HUBSPOT_CORS_HEADERS });
}

export async function GET(request: NextRequest) {
  const tenantSlug =
    request.nextUrl.searchParams.get('tenant') ||
    'preferred-solutions-transport';
  const configured = isHubSpotOAuthConfigured();
  const record = await loadTenantHubSpotRecord(tenantSlug);

  return NextResponse.json(
    {
      configured,
      connected: Boolean(record),
      tenantSlug,
      hubId: record?.hubId || null,
      hubDomain: record?.hubDomain || null,
      connectedEmail: record?.connectedEmail || null,
      notificationReplyTo: record?.notificationReplyTo || null,
      connectedAt: record?.connectedAt || null,
    },
    { headers: HUBSPOT_CORS_HEADERS }
  );
}
