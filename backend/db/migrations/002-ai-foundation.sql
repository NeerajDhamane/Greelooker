CREATE TABLE user_profile (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  growing_conditions JSONB NOT NULL DEFAULT '{}',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE plant_knowledge (
  source_key TEXT PRIMARY KEY,
  scientific_name TEXT NOT NULL UNIQUE,
  facts JSONB NOT NULL,
  plant_id INTEGER REFERENCES plants(id) ON DELETE SET NULL,
  search_document TSVECTOR GENERATED ALWAYS AS (to_tsvector('simple', scientific_name || ' ' || coalesce(facts->>'name','') || ' ' || coalesce(facts->>'category','') || ' ' || coalesce(facts->>'sun_requirement','') || ' ' || coalesce(facts->>'water_requirement',''))) STORED
);
CREATE INDEX plant_knowledge_search_idx ON plant_knowledge USING GIN(search_document);
CREATE TABLE recommendation_requests (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source TEXT NOT NULL CHECK (source IN ('quiz','chat')),
  answers JSONB NOT NULL,
  model_version TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX recommendation_requests_user_idx ON recommendation_requests(user_id, created_at);
CREATE TABLE recommendation_results (
  request_id BIGINT REFERENCES recommendation_requests(id) ON DELETE CASCADE,
  plant_id INTEGER REFERENCES plants(id) ON DELETE RESTRICT,
  rank INTEGER NOT NULL CHECK (rank > 0),
  score INTEGER NOT NULL CHECK (score BETWEEN 0 AND 100),
  explanation TEXT NOT NULL,
  PRIMARY KEY (request_id, plant_id),
  UNIQUE (request_id, rank)
);
CREATE TABLE recommendation_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  request_id BIGINT NOT NULL,
  plant_id INTEGER NOT NULL,
  user_plant_id INTEGER REFERENCES user_plants(id) ON DELETE SET NULL,
  event TEXT NOT NULL CHECK (event IN ('added')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (request_id, plant_id) REFERENCES recommendation_results(request_id, plant_id) ON DELETE CASCADE
);
