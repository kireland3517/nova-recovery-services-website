# NOVA proposal: content and editor architecture (for approval)

Status: proposal only. The editor and the signing service are **not built**. The public proposal prototype in this folder already uses the data model below.

Current state: the public proposal now uses the approved Stitch design (see `EDITING.md` for where everything lives). The editor and signing service remain unbuilt.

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

## 3. Versions and the signing service

Versions are immutable.

1. The editor saves **drafts** (mutable, one per proposal).
2. **Publish** runs checks, freezes the draft as `v(n)` and moves the proposal's `live` pointer. Nothing else changes what a client sees.
3. When a client signs, the browser sends only `{proposalId, publishedVersion, selection, signature}`. **Never an amount.**
4. The service loads that published version, runs `validateSelection` and `quote` itself, compares, and stores `acceptanceRecord`. A mismatch is refused.
5. The signed PDF and the record are built from the stored copy, not from the page.

This part is described, not built. It reuses `logic.js` unchanged.

## 4. Private editor: what it does

Edit text, headlines and rich text (bold and links only); packages, prices, highlights; comparison rows and the inclusion toggles; add-ons (including extra-page pricing); page lists and sitemaps; domain options and operating costs; payment split, timeline, support, terms, acceptance wording; reorder and hide sections (Investment and Acceptance are locked on); preview as the client, desktop and phone, live; save drafts (autosave); publish with a diff and recalculated totals; export and import JSON backups (import always becomes a new draft); duplicate for a future client (client fields cleared so nothing leaks). Wireframe: `editor-wireframe.html`.

Protections: the editor edits data fields only, never CSS; unknown fields are rejected by a schema check; publish is blocked on failed checks; changing an inclusion rule shows which add-on prices it affects.

## 5. Recommended stack (lightweight, no paid subscriptions)

The project has no Wrangler config, so Cloudflare work goes through the `cf` CLI.

| Need | Choice | Why |
|---|---|---|
| Public proposal | static files on Cloudflare Pages | free, already the hosting direction of the signing design |
| Content and versions | Cloudflare D1 (SQLite) tables: `proposals`, `drafts`, `versions`, `acceptances` | small, relational, versions are rows |
| Signed PDFs | R2 bucket | cheap object storage, unguessable ids |
| API | one Cloudflare Worker (editor API + signing) | same runtime as the signing plan |
| Sign-in | **Cloudflare Access** (one-time email code or Google), allow-list of Katie's address | real authentication in front of both the editor page and `/api/admin/*`; free for up to 50 users |
| Second check | Worker verifies the Access JWT and the allow-list on every admin call | a secret URL alone gives nothing |
| Backups | JSON export button, plus a weekly export to R2 | portable, no lock-in |
| Email copies | Resend (already in the signing plan) | free tier covers this volume |

Rejected: a hosted CMS or Git-based CMS (cost, setup, and they do not know about pricing rules); a hidden URL or a shared password (not authentication).

## 6. Implementation estimate

| Piece | Effort | Notes |
|---|---|---|
| Public proposal polish and approved copy | 1 to 2 days | the prototype is the base |
| Editor shell, forms, lists, drag order, preview | 6 to 8 days | vanilla JS or a small library, no framework needed |
| Draft/publish/versioning, checks, diff | 2 to 3 days | D1 + Worker |
| Access setup, admin API hardening | 1 day | mostly configuration |
| Backup, import, duplicate | 1 to 2 days | |
| Signing service + PDF + email | 4 to 6 days | per the existing design |
| Tests and device passes | 2 days | |

About 3 to 4 weeks of part-time work end to end; the editor alone is about 10 to 14 working days. Medium complexity: the risky part is the editor's usability, not the storage.

## 7. Expected recurring cost

- Cloudflare Pages, Workers, D1, R2 and Access: **$0** at this volume (free tiers).
- Resend: **$0** on the free tier.
- Domain: about **$10 to $20 a year**, the only fixed cost.
- Paid tiers would only matter at far higher volume.

## 8. Risks and open decisions

- Choose rich-text scope (bold and links only is proposed).
- Decide who may publish (only Katie, proposed).
- Backups are not auto-restored; importing creates a draft.
- Cloudflare Access requires adding a Cloudflare account/zone; confirm the domain is on Cloudflare before building.
