-- A released account keeps only where its holder stayed and when.
CREATE TABLE IF NOT EXISTS tenant_stays (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  landlord_name TEXT NOT NULL,
  property_name TEXT NOT NULL,
  room_code TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS tenant_stays_by_user ON tenant_stays(user_id,end_date);
