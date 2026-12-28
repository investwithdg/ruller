-- ============================================================================
-- Migration 006: Per-Tenant HubSpot OAuth Integrations & Idempotent Deal Sync
-- ============================================================================

-- 1. Secure server-only OAuth token store per tenant
CREATE TABLE IF NOT EXISTS public.tenant_integrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_slug TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'hubspot',
  access_token TEXT NOT NULL,
  refresh_token TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  hub_id TEXT,
  hub_domain TEXT,
  connected_email TEXT,
  notification_reply_to TEXT,
  scopes TEXT[] DEFAULT '{}',
  connected_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (tenant_slug, provider)
);

-- Strictly lock down RLS: NO anon or authenticated client policies.
-- Only Vercel server-side API routes using SUPABASE_SERVICE_ROLE_KEY can read/write tokens.
ALTER TABLE public.tenant_integrations ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_tenant_integrations_slug_provider
  ON public.tenant_integrations(tenant_slug, provider);

-- 2. Track HubSpot Deal ID on orders so status updates PATCH the same Deal (zero duplicates)
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS hubspot_deal_id TEXT;

CREATE INDEX IF NOT EXISTS idx_orders_hubspot_deal_id
  ON public.orders(hubspot_deal_id)
  WHERE hubspot_deal_id IS NOT NULL;
