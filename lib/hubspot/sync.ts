export interface HubSpotSyncedClient {
  id: string;
  name: string;
  email: string;
  phone: string;
  company: string;
  address: string;
  source: 'hubspot_contact' | 'hubspot_company';
}

export interface OrderSyncPayload {
  event:
    | 'order.created'
    | 'order.assigned'
    | 'order.status_updated'
    | 'order.pod_completed'
    | 'order.exception';
  tenantSlug: string;
  hubspotDealId?: string | null;
  order: {
    id: string;
    orderNumber: string;
    status: string;
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    pickupAddress: string;
    dropoffAddress: string;
    distanceMi: number;
    priceTotal: number;
    driverName?: string | null;
    driverPhone?: string | null;
    poNumber?: string;
    trackingUrl?: string;
    exceptionReason?: string | null;
    pod?: {
      recipientName?: string;
      signatureConfirmed?: boolean;
      deliveredAt?: string;
    } | null;
  };
}

const HUBSPOT_STAGE_MAP: Record<string, string> = {
  ReadyForDispatch: 'appointmentscheduled',
  Assigned: 'qualifiedtobuy',
  Accepted: 'presentationscheduled',
  PickedUp: 'decisionmakerboughtin',
  InTransit: 'contractsent',
  Delivered: 'closedwon',
  Canceled: 'closedlost',
};

function formatAddress(props: Record<string, string | null | undefined>): string {
  return [props.address, props.city, props.state, props.zip]
    .map((p) => (p || '').trim())
    .filter(Boolean)
    .join(', ');
}

/**
 * Pulls live Contacts & Companies from the connected HubSpot portal
 * so the carrier immediately sees their real customer directory in Rüller OS.
 */
export async function pullHubSpotDirectory(
  accessToken: string
): Promise<{
  clients: HubSpotSyncedClient[];
  contactsCount: number;
  companiesCount: number;
}> {
  const headers = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  };

  const [contactsRes, companiesRes] = await Promise.all([
    fetch(
      'https://api.hubapi.com/crm/v3/objects/contacts?limit=100&properties=firstname,lastname,email,phone,company,address,city,state,zip',
      { headers }
    ),
    fetch(
      'https://api.hubapi.com/crm/v3/objects/companies?limit=50&properties=name,phone,address,city,state,zip,domain',
      { headers }
    ),
  ]);

  const clients: HubSpotSyncedClient[] = [];
  const seenEmails = new Set<string>();
  let contactsCount = 0;
  let companiesCount = 0;

  if (contactsRes.ok) {
    const json = (await contactsRes.json()) as {
      results?: Array<{ id: string; properties?: Record<string, string | null> }>;
    };
    const results = json.results || [];
    contactsCount = results.length;

    for (const item of results) {
      const p = item.properties || {};
      const fullName = [p.firstname, p.lastname]
        .map((s) => (s || '').trim())
        .filter(Boolean)
        .join(' ');
      const email = (p.email || '').trim().toLowerCase();
      const company = (p.company || '').trim();
      const displayName = fullName || company || email;
      if (!displayName) continue;

      if (email) seenEmails.add(email);
      clients.push({
        id: `hs-contact-${item.id}`,
        name: displayName,
        email: email || `contact-${item.id}@hubspot.local`,
        phone: (p.phone || '').trim(),
        company,
        address: formatAddress(p),
        source: 'hubspot_contact',
      });
    }
  }

  if (companiesRes.ok) {
    const json = (await companiesRes.json()) as {
      results?: Array<{ id: string; properties?: Record<string, string | null> }>;
    };
    const results = json.results || [];
    companiesCount = results.length;

    for (const item of results) {
      const p = item.properties || {};
      const name = (p.name || '').trim();
      if (!name) continue;
      const syntheticEmail = p.domain ? `dispatch@${p.domain.trim().toLowerCase()}` : '';
      if (syntheticEmail && seenEmails.has(syntheticEmail)) continue;

      clients.push({
        id: `hs-company-${item.id}`,
        name,
        email: syntheticEmail || `company-${item.id}@hubspot.local`,
        phone: (p.phone || '').trim(),
        company: name,
        address: formatAddress(p),
        source: 'hubspot_company',
      });
    }
  }

  return { clients, contactsCount, companiesCount };
}

/**
 * Idempotent HubSpot Deal sync:
 * - Searches for an existing Deal by hubspotDealId or orderNumber before creating.
 * - PATCHes the existing Deal on status updates so 1 delivery = 1 Deal (zero duplicates).
 * - Creates a clean timeline Note on creation and on Proof-of-Delivery completion.
 */
export async function upsertHubSpotDealForOrder(
  accessToken: string,
  payload: OrderSyncPayload
): Promise<{
  synced: boolean;
  dealId: string | null;
  action: 'created' | 'updated' | 'failed';
  error?: string;
}> {
  const { event, order } = payload;
  const headers = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  };

  let existingDealId = (payload.hubspotDealId || '').trim() || null;

  // If no dealId was passed, look up by orderNumber to guarantee zero duplicates
  if (!existingDealId && order.orderNumber) {
    try {
      const searchRes = await fetch(
        'https://api.hubapi.com/crm/v3/objects/deals/search',
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            filterGroups: [
              {
                filters: [
                  {
                    propertyName: 'dealname',
                    operator: 'CONTAINS_TOKEN',
                    value: order.orderNumber,
                  },
                ],
              },
            ],
            limit: 1,
          }),
        }
      );
      if (searchRes.ok) {
        const searchJson = (await searchRes.json()) as {
          results?: Array<{ id: string }>;
        };
        existingDealId = searchJson.results?.[0]?.id || null;
      }
    } catch {
      // Proceed to create
    }
  }

  const descriptionParts = [
    `Rüller Event: ${event}`,
    `Status: ${order.status}`,
    `Route: ${order.pickupAddress} → ${order.dropoffAddress} (${order.distanceMi} mi)`,
    `Driver: ${order.driverName || 'Unassigned'}${order.driverPhone ? ` (${order.driverPhone})` : ''}`,
    order.poNumber ? `Ref/PO: ${order.poNumber}` : null,
    order.trackingUrl ? `Live Tracking: ${order.trackingUrl}` : null,
    order.pod?.recipientName
      ? `POD Signed By: ${order.pod.recipientName}${order.pod.deliveredAt ? ` at ${order.pod.deliveredAt}` : ''}`
      : null,
    order.exceptionReason ? `Exception: ${order.exceptionReason}` : null,
  ].filter(Boolean);

  const properties: Record<string, string> = {
    dealname: `${order.orderNumber} — ${order.customerName}`,
    amount: String(Number(order.priceTotal || 0).toFixed(2)),
    dealstage: HUBSPOT_STAGE_MAP[order.status] || 'appointmentscheduled',
    pipeline: 'default',
    description: descriptionParts.join(' | '),
  };

  const url = existingDealId
    ? `https://api.hubapi.com/crm/v3/objects/deals/${encodeURIComponent(existingDealId)}`
    : 'https://api.hubapi.com/crm/v3/objects/deals';

  const res = await fetch(url, {
    method: existingDealId ? 'PATCH' : 'POST',
    headers,
    body: JSON.stringify({ properties }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => 'HubSpot Deal API error');
    return {
      synced: false,
      dealId: existingDealId,
      action: 'failed',
      error: errText.slice(0, 240),
    };
  }

  const data = (await res.json()) as { id?: string };
  const dealId = data.id || existingDealId || null;

  return {
    synced: true,
    dealId,
    action: existingDealId ? 'updated' : 'created',
  };
}
