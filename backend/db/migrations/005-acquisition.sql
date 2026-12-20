CREATE TABLE plant_shop_products (
  plant_id INTEGER PRIMARY KEY REFERENCES plants(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL UNIQUE CHECK (product_id > 0),
  available BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE plant_wishlist (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plant_id INTEGER NOT NULL REFERENCES plants(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, plant_id)
);

ALTER TABLE user_plants ADD COLUMN acquisition_key VARCHAR(160);
CREATE UNIQUE INDEX user_plants_acquisition_key_idx ON user_plants(user_id, acquisition_key);
CREATE UNIQUE INDEX recommendation_events_added_once_idx ON recommendation_events(user_plant_id, event)
  WHERE user_plant_id IS NOT NULL;

-- Exact species supported by the local vision model. No inferred care schedule.
INSERT INTO plants(name, scientific_name, emoji)
SELECT species, species, '🌿' FROM (VALUES
  ('Malus domestica'), ('Ficus carica'), ('Psidium guajava'), ('Citrus sinensis'),
  ('Solanum lycopersicum'), ('Zamioculcas zamiifolia'), ('Lavandula angustifolia'), ('Pelargonium zonale')
) AS supported(species)
WHERE NOT EXISTS (SELECT 1 FROM plants p WHERE lower(p.scientific_name)=lower(supported.species));

-- Links to the existing Accessories catalog.
INSERT INTO plant_shop_products(plant_id, product_id)
SELECT p.id, mapping.product_id
FROM (VALUES ('Monstera deliciosa', 1), ('Sansevieria trifasciata', 2), ('Epipremnum aureum', 3)) AS mapping(species, product_id)
CROSS JOIN LATERAL (
  SELECT id FROM plants WHERE lower(scientific_name)=lower(mapping.species) ORDER BY id LIMIT 1
) p;
