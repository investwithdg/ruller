import { NextRequest, NextResponse } from 'next/server';
import {
  getAppBaseUrl,
  getValidHubSpotAccessToken,
  HUBSPOT_CORS_HEADERS,
} from '@/lib/hubspot/oauth';
import {
  upsertHubSpotDealForOrder,
  type OrderSyncPayload,
} from '@/lib/hubspot/sync';
import { sendBrandedOrderEmail } from '@/lib/notifications/email';
import { resolveTenantFromSlug } from '@/lib/tenant-resolver';

export const dynamic = 'force-dynamic';

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: HUBSPOT_CORS_HEADERS });
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as OrderSyncPayload & {
      privateAppToken?: string;
      replyToEmail?: string;
      sendEmailNotification?: boolean;
      companyName?: string;
    };

    const tenantSlug = body.tenantSlug || 'preferred-solutions-transport';
    const tenantInfo = resolveTenantFromSlug(tenantSlug);
    const trackingUrl =
      body.order.trackingUrl ||
      `${getAppBaseUrl()}/track/${encodeURIComponent(body.order.orderNumber || body.order.id)}`;

    // 1. HubSpot Deal Sync (OAuth first, optional Private App Token fallback)
    let hubspotResult: {
      synced: boolean;
      dealId: string | null;
      action: 'created' | 'updated' | 'failed' | 'skipped';
      error?: string;
    } = {
      synced: false,
      dealId: body.hubspotDealId || null,
      action: 'skipped',
    };

    let accessToken = (body.privateAppToken || '').trim();
    let defaultReplyTo = body.replyToEmail || '';

    if (!accessToken) {
      const auth = await getValidHubSpotAccessToken(tenantSlug);
      if (auth) {
        accessToken = auth.accessToken;
        if (!defaultReplyTo) {
          defaultReplyTo =
            auth.record.notificationReplyTo || auth.record.connectedEmail || '';
        }
      }
    }

    if (accessToken) {
      hubspotResult = await upsertHubSpotDealForOrder(accessToken, {
        ...body,
        order: { ...body.order, trackingUrl },
      });
    }

    // 2. Branded Transactional Email (with Reply-To set to carrier's email)
    let emailResult: { sent: boolean; provider: string; reason?: string } = {
      sent: false,
      provider: 'skipped',
    };

    const shouldSendEmail =
      body.sendEmailNotification !== false &&
      (body.event === 'order.created' ||
        body.event === 'order.pod_completed' ||
        body.event === 'order.assigned');

    if (shouldSendEmail && body.order.customerEmail) {
      emailResult = await sendBrandedOrderEmail({
        to: body.order.customerEmail,
        replyTo: defaultReplyTo || tenantInfo.supportEmail,
        companyName: body.companyName || tenantInfo.companyName,
        orderNumber: body.order.orderNumber,
        status: body.order.status,
        customerName: body.order.customerName,
        pickupAddress: body.order.pickupAddress,
        dropoffAddress: body.order.dropoffAddress,
        priceTotal: body.order.priceTotal,
        trackingUrl,
        driverName: body.order.driverName,
        podRecipientName: body.order.pod?.recipientName,
      });
    }

    return NextResponse.json(
      {
        ok: true,
        hubspot: hubspotResult,
        email: emailResult,
      },
      { headers: HUBSPOT_CORS_HEADERS }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : 'Order sync failed',
      },
      { status: 500, headers: HUBSPOT_CORS_HEADERS }
    );
  }
}
