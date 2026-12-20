ALTER TABLE user_plants ADD COLUMN nickname VARCHAR(100);
ALTER TABLE user_plants ADD COLUMN notes TEXT CHECK (notes IS NULL OR length(notes)<=1000);
ALTER TABLE user_plants ADD COLUMN revision INTEGER NOT NULL DEFAULT 0 CHECK (revision>=0);
CREATE INDEX user_plants_duplicate_idx ON user_plants(user_id,plant_id,lower(btrim(room)));

ALTER TABLE care_logs ADD COLUMN revision INTEGER NOT NULL DEFAULT 0 CHECK (revision>=0);
ALTER TABLE care_logs ADD COLUMN request_key VARCHAR(160);
CREATE UNIQUE INDEX care_logs_request_key_idx ON care_logs(user_plant_id,request_key);
CREATE INDEX care_logs_schedule_idx ON care_logs(user_plant_id,action,logged_at DESC);

CREATE TABLE user_plant_care_schedules (
  user_plant_id INTEGER NOT NULL REFERENCES user_plants(id) ON DELETE CASCADE,
  action TEXT NOT NULL CHECK (action IN ('watered','fertilised','misted','rotated','repotted')),
  interval_days INTEGER CHECK (interval_days BETWEEN 1 AND 3650),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY(user_plant_id,action)
);

-- Existing watering defaults are preserved. Other care types have no default
-- interval, and an explicit NULL override disables the corresponding schedule.
CREATE VIEW plant_care_schedule_status AS
SELECT up.id AS user_plant_id,up.user_id,up.room,p.id AS plant_id,p.name,
  up.nickname,p.emoji,o.survival,actions.action,
  effective.interval_days,
  (s.user_plant_id IS NULL AND actions.action='watered') AS uses_default,
  last_action.last_performed_at,
  CASE WHEN effective.interval_days>0 THEN
    COALESCE(last_action.last_performed_at,s.started_at,up.added_at)+effective.interval_days*interval '1 day'
  END AS next_due_at
FROM user_plants up
JOIN plants p ON p.id=up.plant_id
LEFT JOIN plant_outcomes o ON o.collection_id=up.id AND o.user_id=up.user_id
CROSS JOIN (VALUES ('watered'),('fertilised'),('misted'),('rotated'),('repotted')) AS actions(action)
LEFT JOIN user_plant_care_schedules s ON s.user_plant_id=up.id AND s.action=actions.action
CROSS JOIN LATERAL (
  SELECT CASE WHEN s.user_plant_id IS NOT NULL THEN s.interval_days
    WHEN actions.action='watered' AND p.water_interval_days>0 THEN p.water_interval_days END AS interval_days
) effective
LEFT JOIN LATERAL (
  SELECT MAX(cl.logged_at) AS last_performed_at FROM care_logs cl
  WHERE cl.user_plant_id=up.id AND cl.action=actions.action
) last_action ON true;

ALTER TABLE notification_preferences ADD COLUMN care_reminder BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE notification_inbox DROP CONSTRAINT notification_inbox_kind_check;
ALTER TABLE notification_inbox ADD CONSTRAINT notification_inbox_kind_check CHECK
  (kind IN ('water_due','care_due','weekly_report','order_paid','order_shipped','order_delivered','order_refunded'));
