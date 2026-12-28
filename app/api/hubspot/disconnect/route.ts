import { NextRequest, NextResponse } from 'next/server';
import {
  disconnectTenantHubSpot,
  HUBSPOT_CORS_HEADERS,
} from '@/lib/hubspot/oauth';

export const dynamic = 'force-dynamic';

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: HUBSPOT_CORS_HEADERS });
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as {
    tenantSlug?: string;
  };
  const tenantSlug = body.tenantSlug || 'preferred-solutions-transport';
  await disconnectTenantHubSpot(tenantSlug);

  return NextResponse.json(
    { ok: true, disconnected: true, tenantSlug },
    { headers: HUBSPOT_CORS_HEADERS }
  );
}
