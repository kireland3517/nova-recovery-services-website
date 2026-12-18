-- NOVA proposal editor. Migrations are additive: never edit or delete an applied one,
-- and never DROP or rewrite drafts, versions or assets.

-- One working draft per proposal. `revision` stops an older tab overwriting newer work.
CREATE TABLE drafts (
  proposal_id  TEXT PRIMARY KEY,
  revision     INTEGER NOT NULL,
  format       INTEGER NOT NULL,
  content_json TEXT NOT NULL CHECK (json_valid(content_json)),
  styles_json  TEXT NOT NULL CHECK (json_valid(styles_json)),
  updated_at   TEXT NOT NULL,
  updated_by   TEXT NOT NULL
);

-- Every publication, kept forever. The live version is the highest number.
CREATE TABLE versions (
  proposal_id   TEXT NOT NULL,
  number        INTEGER NOT NULL,
  format        INTEGER NOT NULL,
  content_json  TEXT NOT NULL CHECK (json_valid(content_json)),
  styles_json   TEXT NOT NULL CHECK (json_valid(styles_json)),
  note          TEXT NOT NULL DEFAULT '',
  restored_from INTEGER,
  published_at  TEXT NOT NULL,
  published_by  TEXT NOT NULL,
  PRIMARY KEY (proposal_id, number)
);
CREATE TRIGGER versions_no_update BEFORE UPDATE ON versions BEGIN SELECT RAISE(ABORT, 'published versions are immutable'); END;
CREATE TRIGGER versions_no_delete BEFORE DELETE ON versions BEGIN SELECT RAISE(ABORT, 'published versions are immutable'); END;

-- Uploaded images, named by the hash of their bytes so a version always finds the same picture.
CREATE TABLE assets (
  sha256     TEXT PRIMARY KEY,
  mime       TEXT NOT NULL CHECK (mime IN ('image/png','image/jpeg','image/webp')),
  bytes      BLOB NOT NULL CHECK (length(bytes) <= 1048576),
  width      INTEGER NOT NULL,
  height     INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  created_by TEXT NOT NULL
);
CREATE TRIGGER assets_no_update BEFORE UPDATE ON assets BEGIN SELECT RAISE(ABORT, 'assets are immutable'); END;
CREATE TRIGGER assets_no_delete BEFORE DELETE ON assets BEGIN SELECT RAISE(ABORT, 'assets are immutable'); END;
