CREATE TABLE IF NOT EXISTS public_id_counters (
  entity VARCHAR(20) NOT NULL,
  year_num INTEGER NOT NULL,
  last_seq INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (entity, year_num)
);

CREATE TABLE IF NOT EXISTS events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  event_id VARCHAR(32) UNIQUE NOT NULL,
  event_code VARCHAR(100) UNIQUE NOT NULL,
  name VARCHAR(255) NOT NULL,
  category VARCHAR(100) NOT NULL,
  venue VARCHAR(255) NOT NULL,
  description TEXT,
  organizer_name VARCHAR(255),
  city VARCHAR(100),
  event_datetime TIMESTAMPTZ NOT NULL,
  ticket_price DECIMAL(12, 2) NOT NULL CHECK (ticket_price >= 0),
  total_capacity INTEGER NOT NULL CHECK (total_capacity >= 1),
  available_seats INTEGER NOT NULL CHECK (available_seats >= 0 AND available_seats <= total_capacity),
  status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'CANCELLED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_events_event_datetime ON events (event_datetime);
