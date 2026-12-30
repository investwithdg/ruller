/**
 * Zero-Setup Branded Transactional Email Dispatcher
 *
 * Uses Resend HTTP API when RESEND_API_KEY is configured on Vercel.
 * Always sets Reply-To to the carrier's business email (e.g. Tekiah's email)
 * so customers see the carrier's brand and replies land directly in their inbox.
 */

export interface OrderEmailParams {
  to: string;
  replyTo?: string | null;
  companyName: string;
  orderNumber: string;
  status: string;
  customerName: string;
  pickupAddress: string;
  dropoffAddress: string;
  priceTotal: number;
  trackingUrl: string;
  driverName?: string | null;
  podRecipientName?: string | null;
}

export async function sendBrandedOrderEmail(
  params: OrderEmailParams
): Promise<{ sent: boolean; provider: string; reason?: string }> {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  const recipient = (params.to || '').trim();
  if (!recipient || !recipient.includes('@')) {
    return { sent: false, provider: 'none', reason: 'Missing recipient email' };
  }

  const configuredFrom = (process.env.RESEND_FROM_EMAIL || '').trim();
  const fromAddress = configuredFrom
    ? configuredFrom.includes('<')
      ? configuredFrom
      : `${params.companyName} <${configuredFrom}>`
    : `${params.companyName} <onboarding@resend.dev>`;

  const subject =
    params.status === 'Delivered'
      ? `Delivered: ${params.orderNumber} — Proof of Delivery Ready`
      : params.status === 'ReadyForDispatch'
        ? `Confirmed: ${params.orderNumber} — ${params.companyName} Dispatch`
        : `Update (${params.status}): ${params.orderNumber} — Live GPS Tracking`;

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #09090B;">
      <div style="font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #71717A; margin-bottom: 8px;">
        ${params.companyName}
      </div>
      <h2 style="margin: 0 0 12px 0; font-size: 20px;">Order ${params.orderNumber} — ${params.status}</h2>
      <p style="margin: 0 0 16px 0; color: #3F3F46; font-size: 14px; line-height: 1.5;">
        Hi ${params.customerName}, here is your live delivery update.
      </p>
      <div style="background: #F4F4F5; border-radius: 12px; padding: 16px; margin-bottom: 18px; font-size: 13px; line-height: 1.6;">
        <div><strong>Pickup:</strong> ${params.pickupAddress}</div>
        <div><strong>Dropoff:</strong> ${params.dropoffAddress}</div>
        <div><strong>Total:</strong> $${Number(params.priceTotal || 0).toFixed(2)}</div>
        ${params.driverName ? `<div><strong>Driver:</strong> ${params.driverName}</div>` : ''}
        ${params.podRecipientName ? `<div><strong>Signed By:</strong> ${params.podRecipientName}</div>` : ''}
      </div>
      <a href="${params.trackingUrl}" style="display: inline-block; background: #064AF9; color: #FFFFFF; text-decoration: none; font-weight: 700; padding: 12px 20px; border-radius: 10px; font-size: 14px;">
        Open Live GPS Tracking
      </a>
      <p style="margin-top: 20px; font-size: 12px; color: #71717A;">
        Reply directly to this email to reach ${params.companyName} dispatch.
      </p>
    </div>
  `.trim();

  if (!apiKey) {
    return {
      sent: false,
      provider: 'resend_unconfigured',
      reason: 'Set RESEND_API_KEY in Vercel to deliver live emails',
    };
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddress,
        to: [recipient],
        ...(params.replyTo && params.replyTo.includes('@')
          ? { reply_to: params.replyTo.trim() }
          : {}),
        subject,
        html,
      }),
    });

    if (!res.ok) {
      const err = await res.text().catch(() => 'Resend error');
      return { sent: false, provider: 'resend', reason: err.slice(0, 200) };
    }

    return { sent: true, provider: 'resend' };
  } catch (err) {
    return {
      sent: false,
      provider: 'resend',
      reason: err instanceof Error ? err.message : 'Network error',
    };
  }
}
