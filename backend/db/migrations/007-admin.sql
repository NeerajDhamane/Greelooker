ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer','admin'));
ALTER TABLE users ADD COLUMN session_version INTEGER NOT NULL DEFAULT 0 CHECK (session_version >= 0);

CREATE TABLE admin_activity (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  resource TEXT NOT NULL,
  resource_id TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX admin_activity_created_idx ON admin_activity(created_at DESC);

ALTER TABLE commercial_enquiries ADD COLUMN status TEXT NOT NULL DEFAULT 'new'
  CHECK (status IN ('new','contacted','closed'));
ALTER TABLE gifting_enquiries ADD COLUMN status TEXT NOT NULL DEFAULT 'new'
  CHECK (status IN ('new','contacted','closed'));
CREATE INDEX commercial_enquiries_status_idx ON commercial_enquiries(status,id DESC);
CREATE INDEX gifting_enquiries_status_idx ON gifting_enquiries(status,id DESC);
