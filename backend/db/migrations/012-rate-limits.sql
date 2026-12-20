CREATE TABLE api_rate_limits (
  scope TEXT NOT NULL,
  key_hash TEXT NOT NULL,
  hits INTEGER NOT NULL CHECK(hits>=0),
  expires_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY(scope,key_hash)
);
CREATE INDEX api_rate_limits_expiry_idx ON api_rate_limits(expires_at);
