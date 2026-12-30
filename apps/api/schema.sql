-- One database holds the runs of Oakspire. It can be rebuilt from the uploaded files, which are the originals.
CREATE TABLE runs (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL CHECK (source IN ('live', 'simulated')),
  game TEXT NOT NULL,
  version TEXT NOT NULL, -- of the player
  mode TEXT NOT NULL CHECK (mode IN ('casual', 'ranked')),
  ended INTEGER NOT NULL, -- Unix time in ms
  trophies INTEGER NOT NULL CHECK (trophies BETWEEN 0 AND 10),
  day INTEGER NOT NULL CHECK (day > 0),
  level INTEGER NOT NULL,
  hp INTEGER NOT NULL,
  rating INTEGER CHECK (rating IS NULL OR mode = 'ranked') -- after the run
) STRICT;
CREATE INDEX runs_shown ON runs (source, game, mode, ended);

CREATE TABLE packs (
  run TEXT NOT NULL REFERENCES runs ON DELETE CASCADE,
  id TEXT NOT NULL,
  PRIMARY KEY (run, id)
) STRICT, WITHOUT ROWID;

-- `first` are the items bought on day 1, `final` is the tower at the end, with its slot numbers.
CREATE TABLE items (
  run TEXT NOT NULL REFERENCES runs ON DELETE CASCADE,
  moment TEXT NOT NULL CHECK (moment IN ('first', 'final')),
  slot INTEGER NOT NULL,
  id TEXT NOT NULL,
  placed TEXT NOT NULL CHECK (json_valid(placed)), -- star, changed values and so on
  PRIMARY KEY (run, moment, slot)
) STRICT, WITHOUT ROWID;

CREATE TABLE days (
  run TEXT NOT NULL REFERENCES runs ON DELETE CASCADE,
  day INTEGER NOT NULL,
  won INTEGER NOT NULL CHECK (won IN (0, 1)),
  level INTEGER NOT NULL,
  hp INTEGER NOT NULL,
  spent INTEGER NOT NULL,
  rerolls INTEGER NOT NULL,
  bought INTEGER NOT NULL,
  PRIMARY KEY (run, day)
) STRICT, WITHOUT ROWID;
