-- Fork (crazyhoesl/oksskolten): AI relevance per article for the "For you"
-- ranking. Own table, numbered 9xxx so it never collides with upstream
-- migrations (the runner applies files by name and remembers each one).
CREATE TABLE IF NOT EXISTS article_relevance (
  article_id INTEGER PRIMARY KEY REFERENCES articles(id) ON DELETE CASCADE,
  ai_score   REAL,          -- 0..10; NULL = asked, but the model gave no score
  ai_reason  TEXT,          -- a few words why, shown on the card
  model      TEXT,
  scored_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
