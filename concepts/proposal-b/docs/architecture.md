# NOVA proposal: content and editor architecture

Status: built and running **on this computer only**. Nothing has been deployed and no signing service exists. How to use it: `USER-GUIDE.md`.

## 1. One source of truth

```
content.json  ──►  logic.js (money rules)  ──►  render.js (HTML)  ──►  public proposal
     ▲                    ▲
     │                    └──────────── signing service (same file, same functions)
     └──── private editor (writes drafts of this same file)
```

- `content.json` holds every word, price, list and rule. Prices are written once, in dollars.
- `logic.js` is plain functions with no browser code, so the browser, the editor preview and the signing service all run the **same** arithmetic (integer cents, 50% rounded half-up, the second payment is the remainder, so the two payments always add up).
- `render.js` turns the data into HTML and escapes every string. Only `**bold**` is allowed as markup, so an editor cannot break the layout or inject script.
- The design system (`styles.css`, three palettes) is separate and never exposed to the editor.

### Schema (v1, in this folder)

| Block | Holds | Notes |
|---|---|---|
| `meta` | version label, title, validity days, client, author | `version` is stamped at publish |
| `sections[]` | id, visible, nav label, title, headline | order in the array is the order on the page |
| `intro` | greeting, paragraphs, sign-off, audience, purposes | blocks marked `draft:true` await approval |
| `packages[]` | name, price, weeks, recommended, description, highlights, `pages[]` | page lists feed the sitemaps |
| `comparison` | groups of rows, `values{pkg: true/false/text}` | **the inclusion rules live here** |
| `enhancements.items[]` | price, `priceType` (fixed, from, quote), `includedBy` row id, `kind:page` + max | an add-on is free when its row is `true` for the chosen package |
| `platform`, `domains`, `operating` | ownership text, domain options, yearly costs (first year, following) | costs never enter the project total |
| `payment` | `beginPct` (50) | launch share is derived, never typed |
| `timeline`, `support`, `terms[]`, `acceptance` | steps, technical support days, content hours, optional $50/hour or $125/month, terms, closing wording | support options are two ways to pay for one service |
| `ui` | microcopy and stat tiles | |

Derived, never stored: totals, "already included" flags, "in every package" chips, sitemap differences, delivery estimates, section numbers, the "from" price, payment amounts.

Responsive behaviour is a property of the renderer: every region is Grid or Flex with intrinsic sizing and container queries, no fixed heights, no absolute positioning. Tested with `?fixture=long|short|extra|reorder` (longer text, shorter text, a fourth package, reordered and hidden sections): no overflow at 1440, 820 and 390, navigation and numbering update, no empty gaps.

## 2. Pricing and acceptance rules (already tested, 11 tests)

- Foundation $450, Professional $800, Business Growth $1,500 are data, unchanged.
- Included add-ons stay selected but are never charged; switching package re-evaluates them.
- Quote items add nothing; "from" prices are flagged as estimates.
- 50% to begin, rest before launch, both to two decimals; operating costs and optional support are separate lines.
- `validateSelection` rejects an unknown package or add-on, a domain that is taken, and an out-of-range page count.
- `acceptanceRecord` stores a deep copy of the published content, the computed quote, the selection and the published version, so later edits can never alter what a client accepted.

## 3. How it is built

```
Sign-in (Cloudflare Access when deployed; a key on this computer for now)
        |
  admin Worker  ---- writes ----+
  editor page + /api/*          |
                             D1: drafts, versions, assets
  public Worker ---- reads -----+
  proposal page, /asset/:sha
```

| Folder | Holds |
|---|---|
| `server/public` | public Worker: GET only, draws the page with the live version in it |
| `server/admin` | private Worker: editor files and the API |
| `server/shared` | sign-in check, database access, content checks, image checks, upgrades |
| `server/migrations` | the database. Add new files only; never edit or drop |
| `server/tests` | checks on validation, images, and protection of saved work |

| Route (private) | Does |
|---|---|
| `GET /api/session`, `/api/draft`, `/api/versions`, `/api/versions/:n` | read |
| `PUT /api/draft` | save; needs the revision |
| `POST /api/publish` | publish a reviewed revision with a note |
| `POST /api/versions/:n/restore` | publish a copy of version n and load it into the draft |
| `POST /api/assets` | upload a PNG, JPEG or WebP under 1 MB |

`ids.js` gives every element a permanent id, so styling follows items when they are reordered. Styles are stored apart from content: `{ global, elements: { id or *kind: { size[:state]: { property: value } } }, order }`.

### Updating without losing work

- Saved drafts, versions and pictures are in the database, not in the app files. Versions are never updated; pictures are protected by database triggers.
- `shared/upgrade.js` adds new wording settings when older work is read, without rewriting it. A renamed element id goes in `RENAMES`.
- `server/tests/preserve.test.mjs` fails if an element id used before disappears. After adding elements, record them with `RECORD_IDS=1 npm test`.
- Run `npm test` in `server/` before and after any change.

### Safety

- The private Worker runs the same `schema.cleanStyles`, `schema.validate` and a render check on every save and publish. Uploads are identified by their bytes (signature, size, dimensions) and named by a hash the server computes.
- Content is escaped by the renderer; only `**bold**` is markup. Names of fields are restricted.
- Styles are an allow-list of properties, each with its own range or choice list. No free CSS, no URLs, no selectors from input. `tests/editor-schema.test.mjs` covers this.
- Every request to the private Worker, static files included, needs a signed token checked on the server (signature, issuer, audience, email list). With no settings it refuses everything.
- Writes also need a matching `Origin` and the editor's own request header. Saving and publishing name a draft revision; a stale one gets 409.
- The public Worker has no write routes, never reads drafts, and serves only pictures used by the live version.
- Investment and Acceptance cannot be hidden; payment, scope, ownership, privacy and validity terms cannot be removed (their wording can be edited, and the review screen shows every change).

## 4. Before this can be deployed (needs your approval)

1. Turn on Cloudflare Zero Trust (Free plan; it may ask for a payment method).
2. Create the D1 database and put its real id in both `cloudflare.config.ts` files. The id there now is a placeholder.
3. Apply the migrations to it, then deploy both Workers. The first request creates version 1 from `content.json`.
4. Enable Cloudflare Access on the private Worker (its `workers.dev` and preview addresses), allowing only your email.
5. Set `NOVA_TEAM_DOMAIN`, `NOVA_POLICY_AUD` and `NOVA_ALLOWED_EMAILS` when building the private Worker. The local sign-in key must not be used.
6. Check sign-in, a test publish, and that signed-out requests are refused, at the real addresses.

Work saved on this computer does not move to Cloudflare by itself: use Backup, then import into the deployed editor. Version history stays behind.

The public address is readable by anyone who has it; it is kept out of search engines but that is not privacy.

## 5. Separation from Faith House

New Worker names, new D1 database, new folder in this repository, its own `cloudflare.config.ts` files. Nothing in `faith_house` is read at run time, edited or shared.

## 6. Recurring cost

| Item | Free allowance | Expected |
|---|---|---|
| Workers (two) | 100,000 requests a day | $0 |
| D1 | 500 MB per database, 5 million rows read and 100,000 written a day | $0 |
| Cloudflare Access | free plan, up to 50 users | $0 |
| Domain (optional, not needed for the editor) | | about $10 to $20 a year |

D1 limits were checked against Cloudflare's documentation on December 17, 2026. The Workers and Access allowances are from my general knowledge; confirm them on Cloudflare's pricing page when you turn Access on.
