# NOVA proposal: content and editor architecture (for approval)

Status: proposal for approval. A **clickable editor prototype** is in `../editor/`. No Worker, database, sign-in or signing service exists yet, and nothing has been deployed.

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

## 3. Prototype: what works and what is simulated

Run `python -m http.server 8765` in this folder and open `/editor/`. Component by component detail is in `component-checklist.md`.

| Area | In the prototype |
|---|---|
| Preview | **Working.** The real `index.html`, renderer and pricing logic at any width from 320 to 1440 |
| Selection, layers, inline text, content lists | **Working**, including navigation |
| Type, appearance and layout controls; screen-size, pointer and current-section states; one or all like it | **Working** |
| Image upload, crop, optimisation | **Working**, stored in this browser (IndexedDB) by content hash |
| Undo, redo, checks, contrast measurement, export and import | **Working** |
| Autosave, overwrite protection, publish, version history, restore | **Simulated** in this browser. Nothing reaches a server |
| Sign-in, Workers, D1, public address | **Not present** |

### How the parts fit

- `ids.js` gives every element an id built from its content item (package, row, term) plus its place inside it. Both the public page and the editor use it, so styles follow items when they are reordered or copied.
- Styles are stored apart from content: `{ global, elements: { id or *kind: { size[:state]: { property: value } } }, order }`.
- All fixed wording now lives in `content.json` under `ui`.
- `editor/schema.js` (pure, no browser needs) validates content and styles and writes the CSS.

## 4. Production design

```
Cloudflare Access (your email only)
        |
  nova-editor Worker ----- writes -----+
  editor page + /api/admin/*           |
                                   D1: nova-proposal
  nova-proposal Worker ---- reads -----+
  public page, /content.json, /theme.css, /asset/:sha
```

- **Public Worker:** serves today's static files, sets `window.NOVA_STYLES` so `ids.js` can apply component order, and serves `/asset/:sha`. `/content.json` returns the live version from D1, so `app.js` needs no change. `/theme.css` is generated by `schema.js` from the version's styles. It has no write routes and never reads the `drafts` table.
- **Private Worker:** serves the editor and the API. It runs `schema.validate` and `logic.js` again on the server; the browser's checks are a convenience only.
- **Publish:** reads the draft at the revision you reviewed, validates it, and inserts a new immutable row. The public address shows it on the next load, with no redeploy. Short or no caching on `/content.json`.
- **Versions stay reproducible:** a version holds content and styles; images are stored by hash. The future signing service stores a copy of the accepted content and quote (`logic.acceptanceRecord`), and should also record the renderer's build so a signed page can be rebuilt after code changes.

### Admin API

| Route | Does |
|---|---|
| `GET /api/admin/draft` | draft, revision, live version number |
| `PUT /api/admin/draft` | save; requires the revision, answers 409 if stale |
| `POST /api/admin/publish` | publish a given revision with a note |
| `GET /api/admin/versions`, `GET .../:n` | history |
| `POST .../:n/restore` | publish a copy of version n as a new version, and load it into the draft |
| `POST /api/admin/assets` | upload a PNG, JPEG or WebP under 1 MB |

Database: `editor-schema.sql`.

### Safety

- The private Worker must run the same `schema.cleanStyles`, `schema.validate` and `logic.js` on every save, publish and import. It must also check uploaded images by their actual bytes (file signature and size), not the declared type, and compute the hash itself. None of this exists until the Worker is built.
- Content is escaped by the renderer; only `**bold**` is markup. Names of fields are restricted.
- Styles are an allow-list of properties, each with its own range or choice list. No free CSS, no URLs, no selectors from input. `tests/editor-schema.test.mjs` covers this.
- State-changing requests require a JSON content type and a matching `Origin`.
- Investment and Acceptance cannot be hidden; payment, scope, ownership, privacy and validity terms cannot be removed (their wording can be edited, and the review screen shows every change).

## 5. Sign-in setup (your steps, once)

1. In the Cloudflare dashboard, turn on Zero Trust and choose the Free plan. It may ask for a payment method. **Your account does not have Access turned on today.**
2. After the editor Worker exists: Workers & Pages, the editor Worker, Settings, Domains & Routes, then **Enable Cloudflare Access** for both the `workers.dev` address and preview addresses.
3. Allow only your email address. Sign-in by one-time code is enough.
4. Give me the Access "audience" tag and team domain (neither is a password). The Worker checks the signed Access token and your email on every request, and refuses everything if those settings are missing.

The `workers.dev` addresses need no domain purchase. The public proposal address is readable by anyone who has it; it is kept out of search engines but that is not privacy.

## 6. Separation from Faith House

New Worker names, new D1 database, new folder in this repository, its own `wrangler.jsonc` files. Nothing in `faith_house` is read at run time, edited or shared.

## 7. Implementation plan and estimate

| Step | Work | Done when |
|---|---|---|
| 1 | Publish styles to the public page: `theme.css` plus the saved component order | local public page matches the editor preview |
| 2 | D1 schema and public Worker, run locally | local public page renders from D1 |
| 3 | Admin API: draft, publish, history, restore, assets, token check | API tests including stale-revision and unauthorized cases |
| 4 | Move the editor from browser storage to the API | prototype behaviour against a local database |
| 5 | Browser tests at three widths, keyboard pass | recorded results |
| 6 | **With your go-ahead:** create D1, deploy both Workers, you turn on Access, seed version 1 | you sign in, publish a change, see it at the public address |

Steps 1 to 5 run on this computer and are roughly 1 to 2 hours of my working time, over one or two sessions. Step 6 depends on your dashboard steps. Signing is a separate project.

## 8. Recurring cost

| Item | Free allowance | Expected |
|---|---|---|
| Workers (two) | 100,000 requests a day | $0 |
| D1 | 500 MB per database, 5 million rows read and 100,000 written a day | $0 |
| Cloudflare Access | free plan, up to 50 users | $0 |
| Domain (optional, not needed for the editor) | | about $10 to $20 a year |

D1 limits were checked against Cloudflare's documentation on December 17, 2026. The Workers and Access allowances are from my general knowledge; confirm them on Cloudflare's pricing page when you turn Access on.
