ALTER TABLE users
  ADD COLUMN IF NOT EXISTS stripe_customer_id TEXT UNIQUE;

CREATE TABLE IF NOT EXISTS billing_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  stripe_customer_id TEXT,
  stripe_subscription_id TEXT NOT NULL UNIQUE,
  plan_key TEXT NOT NULL,
  status TEXT NOT NULL,
  current_period_start TIMESTAMPTZ,
  current_period_end TIMESTAMPTZ,
  cancel_at_period_end BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS credit_lots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source_type TEXT NOT NULL,
  source_ref TEXT,
  plan_key TEXT,
  total_credits INTEGER NOT NULL CHECK (total_credits > 0),
  remaining_credits INTEGER NOT NULL CHECK (remaining_credits >= 0),
  expires_at TIMESTAMPTZ NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS credit_reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action_key TEXT NOT NULL UNIQUE,
  action_type TEXT NOT NULL,
  requested_credits INTEGER NOT NULL CHECK (requested_credits > 0),
  status TEXT NOT NULL CHECK (status IN ('reserved', 'captured', 'released')),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS credit_reservation_items (
  reservation_id UUID NOT NULL REFERENCES credit_reservations(id) ON DELETE CASCADE,
  lot_id UUID NOT NULL REFERENCES credit_lots(id) ON DELETE CASCADE,
  credits INTEGER NOT NULL CHECK (credits > 0),
  PRIMARY KEY (reservation_id, lot_id)
);

CREATE TABLE IF NOT EXISTS credit_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lot_id UUID REFERENCES credit_lots(id) ON DELETE SET NULL,
  reservation_id UUID REFERENCES credit_reservations(id) ON DELETE SET NULL,
  entry_type TEXT NOT NULL,
  amount INTEGER NOT NULL,
  reason TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS stripe_webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id TEXT NOT NULL UNIQUE,
  event_type TEXT NOT NULL,
  livemode BOOLEAN NOT NULL,
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS credit_lots_source_ref_unique
  ON credit_lots (source_ref)
  WHERE source_ref IS NOT NULL;

CREATE INDEX IF NOT EXISTS credit_lots_user_expiry_idx
  ON credit_lots (user_id, expires_at ASC, created_at ASC)
  WHERE remaining_credits > 0;

CREATE INDEX IF NOT EXISTS credit_reservations_user_status_idx
  ON credit_reservations (user_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS credit_ledger_user_created_idx
  ON credit_ledger (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS billing_subscriptions_plan_status_idx
  ON billing_subscriptions (plan_key, status, current_period_end DESC);
