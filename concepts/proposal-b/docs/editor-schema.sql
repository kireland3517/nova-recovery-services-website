-- D1 schema for the NOVA proposal editor (proposed, not provisioned).

-- One working draft per proposal. `revision` stops an older tab overwriting newer work:
--   UPDATE drafts SET ..., revision = revision + 1 WHERE proposal_id = ?1 AND revision = ?2;
--   zero rows changed means somebody saved first (the API answers 409).
CREATE TABLE drafts (
  proposal_id  TEXT PRIMARY KEY,
  revision     INTEGER NOT NULL,
  content_json TEXT NOT NULL CHECK (json_valid(content_json)),
  styles_json  TEXT NOT NULL CHECK (json_valid(styles_json)),  -- { global, elements, order }
  updated_at   TEXT NOT NULL,
  updated_by   TEXT NOT NULL
);

-- Every publication, kept forever. The live version is the highest number.
-- Restoring copies an old row into a new one (restored_from records which).
CREATE TABLE versions (
  proposal_id   TEXT NOT NULL,
  number        INTEGER NOT NULL,
  content_json  TEXT NOT NULL CHECK (json_valid(content_json)),
  styles_json   TEXT NOT NULL CHECK (json_valid(styles_json)),
  note          TEXT NOT NULL DEFAULT '',
  restored_from INTEGER,
  sha256        TEXT NOT NULL,
  published_at  TEXT NOT NULL,
  published_by  TEXT NOT NULL,
  PRIMARY KEY (proposal_id, number)
);
CREATE TRIGGER versions_no_update BEFORE UPDATE ON versions BEGIN SELECT RAISE(ABORT, 'published versions are immutable'); END;
CREATE TRIGGER versions_no_delete BEFORE DELETE ON versions BEGIN SELECT RAISE(ABORT, 'published versions are immutable'); END;

-- Uploaded images, named by their hash so a published version always finds the same bytes.
CREATE TABLE assets (
  sha256     TEXT PRIMARY KEY,
  mime       TEXT NOT NULL CHECK (mime IN ('image/png','image/jpeg','image/webp')),
  bytes      BLOB NOT NULL CHECK (length(bytes) <= 1048576),
  created_at TEXT NOT NULL
);
CREATE TRIGGER assets_no_update BEFORE UPDATE ON assets BEGIN SELECT RAISE(ABORT, 'assets are immutable'); END;
CREATE TRIGGER assets_no_delete BEFORE DELETE ON assets BEGIN SELECT RAISE(ABORT, 'assets are immutable'); END;

-- Reserved for the future signing service. Not used by the editor.
CREATE TABLE acceptances (
  id             TEXT PRIMARY KEY,
  proposal_id    TEXT NOT NULL,
  version_number INTEGER NOT NULL,
  selection_json TEXT NOT NULL,
  quote_json     TEXT NOT NULL,
  signer_json    TEXT NOT NULL,
  accepted_at    TEXT NOT NULL,
  FOREIGN KEY (proposal_id, version_number) REFERENCES versions (proposal_id, number)
);
