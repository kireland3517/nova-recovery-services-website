/* All database access. Published versions are only ever inserted. */
import { published } from './published.js';
import { upgradeContent, upgradeStyles, FORMAT } from './upgrade.js';

const ID = 'nova';
const now = () => new Date().toISOString();
const open = (row, defaults) => ({ content: upgradeContent(JSON.parse(row.content_json), defaults), styles: upgradeStyles(JSON.parse(row.styles_json)) });

/* first run: the approved proposal becomes version 1 and the first draft. Safe to call every time. */
export async function seed(db, defaults) {
  if (await db.prepare('SELECT 1 FROM drafts WHERE proposal_id=?').bind(ID).first()) return;
  const content = JSON.stringify(defaults), styles = JSON.stringify({ global: {}, elements: {}, order: {} }), at = now();
  await db.batch([
    db.prepare('INSERT OR IGNORE INTO versions (proposal_id,number,format,content_json,styles_json,note,published_at,published_by) VALUES (?,1,?,?,?,?,?,?)').bind(ID, FORMAT, content, styles, 'Approved proposal', at, 'setup'),
    db.prepare('INSERT OR IGNORE INTO drafts (proposal_id,revision,format,content_json,styles_json,updated_at,updated_by) VALUES (?,1,?,?,?,?,?)').bind(ID, FORMAT, content, styles, at, 'setup'),
  ]);
}

export async function draft(db, defaults) {
  const r = await db.prepare('SELECT * FROM drafts WHERE proposal_id=?').bind(ID).first();
  return r && { revision: r.revision, updatedAt: r.updated_at, updatedBy: r.updated_by, ...open(r, defaults) };
}

export async function live(db, defaults) {
  const r = await db.prepare('SELECT * FROM versions WHERE proposal_id=? ORDER BY number DESC LIMIT 1').bind(ID).first();
  return r && { number: r.number, publishedAt: r.published_at, ...open(r, defaults) };
}

/* true only if the live version uses this picture: drafts and old versions stay private */
export async function liveUses(db, sha) {
  const r = await db.prepare('SELECT content_json FROM versions WHERE proposal_id=? ORDER BY number DESC LIMIT 1').bind(ID).first();
  return !!r && JSON.stringify(published(JSON.parse(r.content_json))).includes('"asset:' + sha + '"');
}

export async function versions(db) {
  const { results } = await db.prepare('SELECT number,note,restored_from AS restoredFrom,published_at AS publishedAt,published_by AS publishedBy FROM versions WHERE proposal_id=? ORDER BY number DESC').bind(ID).all();
  return results;
}

export async function version(db, number, defaults) {
  const r = await db.prepare('SELECT * FROM versions WHERE proposal_id=? AND number=?').bind(ID, number).first();
  return r && { number: r.number, note: r.note, publishedAt: r.published_at, ...open(r, defaults) };
}

/* returns the new revision, or null if somebody saved first */
export async function saveDraft(db, { revision, content, styles }, who) {
  const r = await db.prepare('UPDATE drafts SET revision=revision+1, format=?, content_json=?, styles_json=?, updated_at=?, updated_by=? WHERE proposal_id=? AND revision=?')
    .bind(FORMAT, JSON.stringify(content), JSON.stringify(styles), now(), who, ID, revision).run();
  return r.meta.changes ? { revision: revision + 1 } : null;
}

const NEXT = '(SELECT COALESCE(MAX(number),0)+1 FROM versions WHERE proposal_id=?1)';

/* publishes exactly the saved draft at this revision, in one statement */
export async function publish(db, revision, note, who) {
  const r = await db.prepare(`INSERT INTO versions (proposal_id,number,format,content_json,styles_json,note,published_at,published_by)
      SELECT proposal_id, ${NEXT}, format, content_json, styles_json, ?3, ?4, ?5 FROM drafts WHERE proposal_id=?1 AND revision=?2 RETURNING number`)
    .bind(ID, revision, note, now(), who).first();
  return r ? r.number : null;
}

/* loads an old version into the draft and publishes a copy of it, together or not at all */
export async function restore(db, number, revision, who) {
  const at = now();
  const [, published] = await db.batch([
    db.prepare(`UPDATE drafts SET revision=revision+1, content_json=v.content_json, styles_json=v.styles_json, format=v.format, updated_at=?4, updated_by=?5
        FROM versions v WHERE drafts.proposal_id=?1 AND drafts.revision=?2 AND v.proposal_id=?1 AND v.number=?3`).bind(ID, revision, number, at, who),
    db.prepare(`INSERT INTO versions (proposal_id,number,format,content_json,styles_json,note,restored_from,published_at,published_by)
        SELECT d.proposal_id, ${NEXT}, d.format, d.content_json, d.styles_json, ?3, ?4, ?5, ?6 FROM drafts d
        WHERE d.proposal_id=?1 AND d.revision=?2 AND d.updated_at=?5 RETURNING number`).bind(ID, revision + 1, `Restored version ${number}`, number, at, who),
  ]);
  const n = published.results?.[0]?.number;
  return n ? { number: n, revision: revision + 1 } : null;
}

export async function putAsset(db, sha, info, bytes, who) {
  await db.prepare('INSERT OR IGNORE INTO assets (sha256,mime,bytes,width,height,created_at,created_by) VALUES (?,?,?,?,?,?,?)')
    .bind(sha, info.mime, bytes, info.width, info.height, now(), who).run();
}

export const asset = (db, sha) => db.prepare('SELECT mime, bytes FROM assets WHERE sha256=?').bind(sha).first();

export async function hasAssets(db, names) {
  for (const n of names) if (!(await db.prepare('SELECT 1 FROM assets WHERE sha256=?').bind(n.slice(6)).first())) return false;
  return true;
}
