CREATE TABLE scores (
  name   TEXT PRIMARY KEY,
  height INTEGER NOT NULL,
  at     INTEGER NOT NULL
);
CREATE INDEX scores_rank ON scores (height DESC, at ASC);
