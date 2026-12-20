-- Consent starts at the moment of affirmative opt-in. Existing accounts are
-- opted out and historical exposures are ineligible until a new opt-in.
ALTER TABLE users ADD COLUMN ai_learning_since TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN ai_consent_changed_at TIMESTAMPTZ;
CREATE TABLE ai_consent_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  enabled BOOLEAN NOT NULL,
  notice_version TEXT NOT NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ai_consent_events_user_idx ON ai_consent_events(user_id,changed_at DESC);
