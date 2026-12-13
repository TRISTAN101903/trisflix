export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS genres (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS movies (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  year INTEGER,
  overview TEXT NOT NULL DEFAULT '',
  poster TEXT,
  backdrop TEXT,
  source TEXT NOT NULL,
  source_ref TEXT NOT NULL,
  video_url TEXT,
  video_mime TEXT,
  runtime_min INTEGER,
  popularity INTEGER NOT NULL DEFAULT 0,
  featured INTEGER NOT NULL DEFAULT 0,
  unplayable INTEGER NOT NULL DEFAULT 0,
  credit TEXT,
  rating REAL,
  trailer_key TEXT,
  detail_fetched INTEGER NOT NULL DEFAULT 0,
  extra TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS movie_genres (
  movie_id TEXT NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
  genre_id TEXT NOT NULL REFERENCES genres(id) ON DELETE CASCADE,
  PRIMARY KEY (movie_id, genre_id)
);

CREATE TABLE IF NOT EXISTS movie_lists (
  movie_id TEXT NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
  list_id TEXT NOT NULL,
  rank INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (movie_id, list_id)
);

CREATE TABLE IF NOT EXISTS bookmarks (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  movie_id TEXT NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, movie_id)
);

CREATE TABLE IF NOT EXISTS history (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  movie_id TEXT NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
  position_sec REAL NOT NULL DEFAULT 0,
  duration_sec REAL NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, movie_id)
);

CREATE INDEX IF NOT EXISTS idx_movies_pop ON movies(popularity DESC);
CREATE INDEX IF NOT EXISTS idx_ml_list ON movie_lists(list_id, rank);
CREATE INDEX IF NOT EXISTS idx_mg_genre ON movie_genres(genre_id);
CREATE INDEX IF NOT EXISTS idx_hist_user ON history(user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_bm_user ON bookmarks(user_id, created_at DESC);
`;
