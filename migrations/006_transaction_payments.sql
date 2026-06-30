ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS paid_usd          NUMERIC(10,2),
  ADD COLUMN IF NOT EXISTS paid_lbp          NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS exchange_rate_used NUMERIC(10,2);
