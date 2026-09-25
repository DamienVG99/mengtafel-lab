CREATE TABLE classes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE students (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  name_key TEXT NOT NULL,
  pin_hash TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen TEXT,
  UNIQUE (class_id, name_key)
);

CREATE TABLE multitracks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  artist TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE stems (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  multitrack_id INTEGER NOT NULL REFERENCES multitracks(id) ON DELETE CASCADE,
  channel INTEGER NOT NULL,
  name TEXT NOT NULL,
  r2_key TEXT NOT NULL,
  size INTEGER,
  content_type TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (multitrack_id, channel)
);

-- multitrack_id NULL = ingebouwde demo-song
CREATE TABLE assignments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT,
  multitrack_id INTEGER REFERENCES multitracks(id),
  checks TEXT NOT NULL DEFAULT '[]',
  show_feedback INTEGER NOT NULL DEFAULT 1,
  start_fader REAL NOT NULL DEFAULT 0,
  start_state TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE class_assignments (
  class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  assignment_id INTEGER NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  PRIMARY KEY (class_id, assignment_id)
);

CREATE TABLE mixes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  assignment_id INTEGER NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  state TEXT,
  metrics TEXT,
  results TEXT,
  score INTEGER NOT NULL DEFAULT 0,
  max_score INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'bezig',
  time_spent INTEGER NOT NULL DEFAULT 0,
  feedback TEXT,
  grade TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  submitted_at TEXT,
  UNIQUE (student_id, assignment_id)
);

CREATE INDEX idx_students_class ON students(class_id);
CREATE INDEX idx_mixes_assignment ON mixes(assignment_id);
