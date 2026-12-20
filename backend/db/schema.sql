-- GreeLooker database schema.
--
-- This is the first migration/schema file the project has ever had
-- (Bug #20 — previously the schema only existed implicitly, inferred
-- from the raw SQL queries scattered across the controllers/routes).
--
-- Safe to re-run: every statement is IF NOT EXISTS, so running this
-- against a database that already has some/all of these tables is a
-- no-op for the parts that already exist.

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  name          VARCHAR(255) NOT NULL,
  phone         VARCHAR(32)  NOT NULL UNIQUE,
  password      VARCHAR(255) NOT NULL, -- bcrypt hash
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS plants (
  id            SERIAL PRIMARY KEY,
  name          VARCHAR(255) NOT NULL,
  emoji         VARCHAR(16),
  category      VARCHAR(100),
  care_level    VARCHAR(50),
  water_freq    VARCHAR(100),
  sunlight      VARCHAR(100)
);

CREATE TABLE IF NOT EXISTS user_plants (
  id            SERIAL PRIMARY KEY,
  user_id       INTEGER NOT NULL REFERENCES users(id)  ON DELETE CASCADE,
  plant_id      INTEGER NOT NULL REFERENCES plants(id) ON DELETE RESTRICT,
  room          VARCHAR(100),
  health        VARCHAR(50) DEFAULT 'healthy',
  added_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_plants_user_id ON user_plants(user_id);

CREATE TABLE IF NOT EXISTS care_logs (
  id            SERIAL PRIMARY KEY,
  user_plant_id INTEGER NOT NULL REFERENCES user_plants(id) ON DELETE CASCADE,
  action        VARCHAR(100) NOT NULL,
  note          TEXT,
  logged_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_care_logs_user_plant_id ON care_logs(user_plant_id);

CREATE TABLE IF NOT EXISTS orders (
  id            SERIAL PRIMARY KEY,
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  items         JSONB NOT NULL,
  total         NUMERIC(10, 2) NOT NULL CHECK (total >= 0),
  type          VARCHAR(50) NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders(user_id);

CREATE TABLE IF NOT EXISTS gifting_enquiries (
  id            SERIAL PRIMARY KEY,
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  occasion      VARCHAR(100) NOT NULL,
  budget        VARCHAR(100) NOT NULL,
  message       TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_gifting_enquiries_user_id ON gifting_enquiries(user_id);

-- ── Auth rebuild additions (real password auth + Google OAuth + password
--    reset) — see roadmap item 3 / Bug #1, #2, #3. All statements below
--    are safe to re-run against a database that already has them.

-- Google-authenticated users have no password of their own.
ALTER TABLE users ALTER COLUMN password DROP NOT NULL;

-- Google gives us email, not phone, so OAuth-created accounts need an
-- email column; phone stays required only for password-based accounts.
ALTER TABLE users ADD COLUMN IF NOT EXISTS email VARCHAR(255);
ALTER TABLE users ALTER COLUMN phone DROP NOT NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS google_id VARCHAR(255);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email     ON users(email)     WHERE email IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_id ON users(google_id) WHERE google_id IS NOT NULL;

-- Password reset — token is stored as a SHA-256 hash, never the raw
-- token, same principle as the password hash itself.
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_reset_token   VARCHAR(255);
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_reset_expires TIMESTAMPTZ;

-- ── Recommendation engine additions (roadmap item 4 / Bug #8) ──────────
-- Structured plant attributes the rule-based scorer needs. Previously
-- the "recommendation" was a hardcoded array baked directly into the
-- frontend, completely disconnected from this table.

ALTER TABLE plants ADD COLUMN IF NOT EXISTS scientific_name     VARCHAR(255);
ALTER TABLE plants ADD COLUMN IF NOT EXISTS image_url           TEXT;
ALTER TABLE plants ADD COLUMN IF NOT EXISTS description         TEXT;
ALTER TABLE plants ADD COLUMN IF NOT EXISTS size_category       VARCHAR(20);  -- small | medium | large
ALTER TABLE plants ADD COLUMN IF NOT EXISTS light_requirement   VARCHAR(20);  -- low | medium | bright | direct
ALTER TABLE plants ADD COLUMN IF NOT EXISTS humidity_preference VARCHAR(20);  -- low | medium | high
ALTER TABLE plants ADD COLUMN IF NOT EXISTS air_purifying       BOOLEAN DEFAULT false;
ALTER TABLE plants ADD COLUMN IF NOT EXISTS wind_tolerant       BOOLEAN DEFAULT false; -- copes with higher-floor wind/direct sun
ALTER TABLE plants ADD COLUMN IF NOT EXISTS suitable_rooms      TEXT[];
ALTER TABLE plants ADD COLUMN IF NOT EXISTS placement_tips      JSONB;

CREATE UNIQUE INDEX IF NOT EXISTS idx_plants_name ON plants(name);

-- Seed catalog. Upserted by name so re-running `npm run migrate` keeps
-- data in sync as attributes are refined, without duplicating rows.
INSERT INTO plants
  (name, emoji, category, care_level, water_freq, sunlight, scientific_name, image_url, description,
   size_category, light_requirement, humidity_preference, air_purifying, wind_tolerant, suitable_rooms, placement_tips)
VALUES
  ('Monstera Deliciosa', '🌿', 'indoor', 'low', 'Water when top 2 inches of soil are dry', 'Medium indirect light',
   'Monstera deliciosa', 'https://images.unsplash.com/photo-1614594975525-e45190c55d0b?w=400&q=80',
   'A striking large-leaf statement plant that thrives in medium indirect light and humid conditions.',
   'large', 'medium', 'high', true, false,
   ARRAY['living_room','office'],
   '[{"icon":"📍","text":"Place 3–5 feet from your window — bright indirect light is ideal, avoid harsh afternoon sun."},{"icon":"🔄","text":"Rotate 90° every 2 weeks so all leaves get equal light exposure."},{"icon":"💧","text":"Water only when top 2 inches of soil are dry."},{"icon":"📏","text":"Leave at least 2 feet of clearance — Monsteras spread wide as they grow."}]'::jsonb),

  ('Pothos', '🌿', 'indoor', 'low', 'Water every 7-10 days', 'Low to medium indirect light',
   'Epipremnum aureum', 'https://images.unsplash.com/photo-1572688484438-313a6e50c333?w=400&q=80',
   'An incredibly adaptable trailing plant that tolerates a wide range of light conditions.',
   'small', 'low', 'medium', false, true,
   ARRAY['bedroom','living_room','kitchen','office','bathroom'],
   '[{"icon":"📍","text":"Ideal on a high shelf near the window — let the vines trail down naturally."},{"icon":"☀️","text":"Works in low light corners too, but grows faster with some indirect light."},{"icon":"💧","text":"Water every 7–10 days. Yellowing leaves mean overwatering."},{"icon":"✂️","text":"Trim long vines to encourage bushier growth."}]'::jsonb),

  ('Snake Plant', '🐍', 'indoor', 'low', 'Water once every 2-3 weeks', 'Any light level',
   'Sansevieria trifasciata', 'https://images.unsplash.com/photo-1593691509543-c55fb32d8de5?w=400&q=80',
   'Near-indestructible and tolerant of almost any light level — one of the best air purifiers.',
   'small', 'low', 'low', true, true,
   ARRAY['bedroom','living_room','office','kitchen','bathroom'],
   '[{"icon":"📍","text":"Great in corners, hallways or next to the TV — tolerates low light perfectly."},{"icon":"🌬️","text":"On higher floors, keep away from direct AC vents — cold dry air dries leaves."},{"icon":"💧","text":"Water only once every 2–3 weeks."},{"icon":"🌡️","text":"Thrives in heat — no special care needed during summer."}]'::jsonb),

  ('Areca Palm', '🌴', 'indoor', 'medium', 'Water 2-3 times a week', 'Bright indirect light',
   'Dypsis lutescens', 'https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=400&q=80',
   'A tropical statement palm that loves humidity and bright, indirect light.',
   'large', 'bright', 'high', false, false,
   ARRAY['living_room','balcony'],
   '[{"icon":"📍","text":"Place near your brightest window — east or north facing is ideal."},{"icon":"💦","text":"Mist leaves every 2–3 days in dry seasons."},{"icon":"📏","text":"Needs at least 4 feet of vertical space."},{"icon":"🪣","text":"Ensure pot has good drainage — soggy roots are its only weakness."}]'::jsonb),

  ('Peace Lily', '🌸', 'indoor', 'medium', 'Water weekly, when leaves start to droop', 'Low light, tolerates shade',
   'Spathiphyllum wallisii', 'https://images.unsplash.com/photo-1632207691143-643e2a9a9361?w=400&q=80',
   'An excellent air purifier that thrives in lower light and rewards you with white blooms.',
   'small', 'low', 'medium', true, false,
   ARRAY['bedroom','bathroom','office'],
   '[{"icon":"📍","text":"Ideal in shaded corners or bathrooms."},{"icon":"💧","text":"Drooping leaves mean it needs water."},{"icon":"🌸","text":"White flowers bloom in spring."},{"icon":"🚫","text":"Keep away from direct sun and AC — both cause brown leaf tips."}]'::jsonb),

  ('ZZ Plant', '✨', 'indoor', 'low', 'Water once every 3 weeks', 'Low light tolerant',
   'Zamioculcas zamiifolia', 'https://images.unsplash.com/photo-1526565782131-a07de2f0b3f8?w=400&q=80',
   'Near-indestructible with glossy leaves, perfect for low-light spaces and beginners.',
   'small', 'low', 'low', false, true,
   ARRAY['office','living_room','bedroom'],
   '[{"icon":"📍","text":"Perfect for dark office corners or shelves far from windows."},{"icon":"💧","text":"Water once every 3 weeks. Stores water in rhizomes."},{"icon":"✨","text":"Wipe leaves with a damp cloth monthly to keep that natural shine."},{"icon":"🌡️","text":"Handles heat well — keep away from cold AC drafts overnight."}]'::jsonb)

ON CONFLICT (name) DO UPDATE SET
  emoji = EXCLUDED.emoji, category = EXCLUDED.category, care_level = EXCLUDED.care_level,
  water_freq = EXCLUDED.water_freq, sunlight = EXCLUDED.sunlight, scientific_name = EXCLUDED.scientific_name,
  image_url = EXCLUDED.image_url, description = EXCLUDED.description, size_category = EXCLUDED.size_category,
  light_requirement = EXCLUDED.light_requirement, humidity_preference = EXCLUDED.humidity_preference,
  air_purifying = EXCLUDED.air_purifying, wind_tolerant = EXCLUDED.wind_tolerant,
  suitable_rooms = EXCLUDED.suitable_rooms, placement_tips = EXCLUDED.placement_tips;

-- ── High-severity fake-feature fixes (roadmap item 5 / Bug #6, #7) ─────

-- Structured watering interval (in days) so real "care tasks due" can be
-- computed from actual last-watered dates instead of a hardcoded list.
ALTER TABLE plants ADD COLUMN IF NOT EXISTS water_interval_days INTEGER;

UPDATE plants SET water_interval_days = 10 WHERE name = 'Monstera Deliciosa';
UPDATE plants SET water_interval_days = 8  WHERE name = 'Pothos';
UPDATE plants SET water_interval_days = 18 WHERE name = 'Snake Plant';
UPDATE plants SET water_interval_days = 3  WHERE name = 'Areca Palm';
UPDATE plants SET water_interval_days = 7  WHERE name = 'Peace Lily';
UPDATE plants SET water_interval_days = 21 WHERE name = 'ZZ Plant';

-- Bug #7: Commercials "Get a free quote" form previously had no backend
-- route at all — everything the user typed was discarded.
CREATE TABLE IF NOT EXISTS commercial_enquiries (
  id               SERIAL PRIMARY KEY,
  user_id          INTEGER REFERENCES users(id) ON DELETE SET NULL, -- nullable: quote form is usable by guests
  contact_name     VARCHAR(255) NOT NULL,
  business_name    VARCHAR(255),
  segment          VARCHAR(100) NOT NULL,
  space_size_sqft  INTEGER,
  city             VARCHAR(100),
  phone            VARCHAR(32) NOT NULL,
  message          TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_commercial_enquiries_user_id ON commercial_enquiries(user_id);
