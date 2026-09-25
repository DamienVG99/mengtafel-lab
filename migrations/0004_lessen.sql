CREATE TABLE lessons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Welke ingebouwde demo-song (als multitrack_id NULL is)
ALTER TABLE assignments ADD COLUMN demo_song TEXT NOT NULL DEFAULT 'popsong';
ALTER TABLE assignments ADD COLUMN lesson_id INTEGER REFERENCES lessons(id) ON DELETE SET NULL;
ALTER TABLE assignments ADD COLUMN position INTEGER NOT NULL DEFAULT 0;
