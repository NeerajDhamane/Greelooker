CREATE TABLE recommendation_feedback (
  request_id BIGINT NOT NULL,
  plant_id INTEGER NOT NULL,
  vote SMALLINT NOT NULL CHECK (vote IN (-1,1)),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (request_id,plant_id),
  FOREIGN KEY (request_id,plant_id) REFERENCES recommendation_results(request_id,plant_id) ON DELETE CASCADE
);
CREATE TABLE plant_outcomes (
  collection_id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plant_id INTEGER NOT NULL REFERENCES plants(id) ON DELETE RESTRICT,
  request_id BIGINT,
  survival TEXT CHECK (survival IN ('alive','died')),
  checked_at TIMESTAMPTZ,
  removed_at TIMESTAMPTZ,
  FOREIGN KEY (request_id,plant_id) REFERENCES recommendation_results(request_id,plant_id) ON DELETE SET NULL (request_id)
);
CREATE INDEX plant_outcomes_user_idx ON plant_outcomes(user_id);
ALTER TABLE recommendation_requests ADD COLUMN experiment_variant TEXT NOT NULL DEFAULT 'control' CHECK (experiment_variant IN ('control','personalized'));
ALTER TABLE recommendation_results ADD COLUMN learning_features JSONB;
CREATE INDEX recommendation_events_collection_idx ON recommendation_events(user_plant_id) WHERE user_plant_id IS NOT NULL;
