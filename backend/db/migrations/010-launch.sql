-- Index lookups used in production care, recommendation and photo identification.
CREATE INDEX IF NOT EXISTS plant_knowledge_plant_idx ON plant_knowledge(plant_id);
CREATE INDEX IF NOT EXISTS plant_scientific_name_lower_idx ON plants(lower(scientific_name));
CREATE INDEX IF NOT EXISTS plant_outcomes_request_idx ON plant_outcomes(request_id,plant_id) WHERE request_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS care_history_order_idx ON care_logs(user_plant_id,logged_at DESC,id DESC);
