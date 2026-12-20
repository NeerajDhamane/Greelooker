CREATE TABLE shop_products (
  source TEXT NOT NULL CHECK (source IN ('accessories','gifting')),
  id INTEGER NOT NULL CHECK (id > 0),
  name TEXT NOT NULL,
  price_minor INTEGER NOT NULL CHECK (price_minor BETWEEN 100 AND 100000000),
  original_price_minor INTEGER CHECK (original_price_minor >= price_minor),
  details JSONB NOT NULL DEFAULT '{}',
  stock_on_hand INTEGER NOT NULL DEFAULT 0 CHECK (stock_on_hand >= 0),
  stock_reserved INTEGER NOT NULL DEFAULT 0 CHECK (stock_reserved BETWEEN 0 AND stock_on_hand),
  active BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (source,id)
);

CREATE VIEW plant_shop_availability AS
SELECT mapping.plant_id,mapping.product_id,
  (mapping.available AND product.active AND product.stock_on_hand>product.stock_reserved) AS available
FROM plant_shop_products mapping
JOIN shop_products product ON product.source='accessories' AND product.id=mapping.product_id;

CREATE TABLE shipping_rates (
  pincode TEXT PRIMARY KEY CHECK (pincode ~ '^[1-9][0-9]{5}$'),
  price_minor INTEGER NOT NULL CHECK (price_minor BETWEEN 0 AND 100000000),
  active BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE orders
  ADD COLUMN status TEXT NOT NULL DEFAULT 'legacy_unverified'
    CHECK (status IN ('legacy_unverified','pending_payment','paid','expired','cancelled','refund_pending','refunded','shipped','delivered','payment_review')),
  ADD COLUMN checkout_key UUID,
  ADD COLUMN request_hash TEXT,
  ADD COLUMN address JSONB,
  ADD COLUMN subtotal_minor INTEGER CHECK (subtotal_minor >= 0),
  ADD COLUMN shipping_minor INTEGER CHECK (shipping_minor >= 0),
  ADD COLUMN total_minor INTEGER CHECK (total_minor >= 100),
  ADD COLUMN currency TEXT CHECK (currency = 'INR'),
  ADD COLUMN receipt TEXT UNIQUE,
  ADD COLUMN gateway_mode TEXT CHECK (gateway_mode IN ('test','live')),
  ADD COLUMN gateway_order_id TEXT UNIQUE,
  ADD COLUMN gateway_payment_id TEXT UNIQUE,
  ADD COLUMN gateway_refund_id TEXT UNIQUE,
  ADD COLUMN expires_at TIMESTAMPTZ,
  ADD COLUMN reservation_active BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN paid_at TIMESTAMPTZ,
  ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ADD COLUMN payment_checked_at TIMESTAMPTZ,
  ADD CONSTRAINT order_checkout_amounts CHECK (
    checkout_key IS NULL OR (subtotal_minor IS NOT NULL AND shipping_minor IS NOT NULL
      AND total_minor = subtotal_minor + shipping_minor AND currency IS NOT NULL
      AND address IS NOT NULL AND gateway_mode IS NOT NULL AND receipt IS NOT NULL AND expires_at IS NOT NULL AND request_hash IS NOT NULL)
  );
CREATE UNIQUE INDEX orders_checkout_key_idx ON orders(user_id,checkout_key);
CREATE INDEX orders_pending_expiry_idx ON orders(expires_at) WHERE status='pending_payment';
CREATE INDEX orders_payment_reconcile_idx ON orders(payment_checked_at) WHERE status IN ('pending_payment','expired','cancelled','refund_pending','payment_review');
-- Keep financial history and held inventory addressable.
ALTER TABLE orders DROP CONSTRAINT orders_user_id_fkey;
ALTER TABLE orders ADD CONSTRAINT orders_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT;

CREATE TABLE commerce_inventory_log (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  source TEXT NOT NULL,
  product_id INTEGER NOT NULL,
  old_stock INTEGER NOT NULL,
  new_stock INTEGER NOT NULL,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (source, product_id) REFERENCES shop_products(source,id)
);
