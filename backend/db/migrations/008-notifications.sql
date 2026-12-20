ALTER TABLE users ADD COLUMN verified_phone TEXT CHECK (verified_phone ~ '^91[6-9][0-9]{9}$');
ALTER TABLE users ADD COLUMN phone_verified_at TIMESTAMPTZ;
CREATE UNIQUE INDEX users_verified_phone_unique ON users(verified_phone) WHERE verified_phone IS NOT NULL;

CREATE TABLE notification_preferences (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  water_reminder BOOLEAN NOT NULL DEFAULT false,
  weekly_report BOOLEAN NOT NULL DEFAULT false,
  order_updates BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE notification_inbox (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('water_due','weekly_report','order_paid','order_shipped','order_delivered','order_refunded')),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  link TEXT NOT NULL CHECK (link IN ('/myplants','/orders')),
  dedupe_key TEXT NOT NULL,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id,dedupe_key)
);
CREATE INDEX notification_inbox_user_idx ON notification_inbox(user_id,id DESC);
CREATE INDEX notification_inbox_unread_idx ON notification_inbox(user_id) WHERE read_at IS NULL;

CREATE TABLE contact_verification_challenges (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  original_phone TEXT,
  phone TEXT NOT NULL CHECK (phone ~ '^91[6-9][0-9]{9}$'),
  code_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE notification_outbox (
  id UUID PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  inbox_id BIGINT REFERENCES notification_inbox(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('verify_contact','password_reset','water_due','weekly_report','order_paid','order_shipped','order_delivered','order_refunded')),
  provider TEXT NOT NULL CHECK (provider IN ('msg91')),
  recipient_hash TEXT NOT NULL,
  encrypted_payload TEXT,
  dedupe_key TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sending','accepted','delivered','failed','uncertain','cancelled')),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts>=0),
  available_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  lease_until TIMESTAMPTZ,
  provider_message_id TEXT UNIQUE,
  last_error_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX notification_queue_idx ON notification_outbox(available_at,created_at) WHERE status='queued';
CREATE INDEX notification_lease_idx ON notification_outbox(lease_until) WHERE status='sending';
CREATE INDEX notification_user_limit_idx ON notification_outbox(user_id,kind,created_at DESC);
CREATE INDEX notification_recipient_limit_idx ON notification_outbox(recipient_hash,created_at DESC);
