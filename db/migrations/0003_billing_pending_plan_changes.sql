ALTER TABLE billing_subscriptions
  ADD COLUMN IF NOT EXISTS pending_plan_key TEXT,
  ADD COLUMN IF NOT EXISTS pending_plan_effective_at TIMESTAMPTZ;
