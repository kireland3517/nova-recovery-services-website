# Where to change things

Everyday changes are made in the editor: see `USER-GUIDE.md`. The files below are the starting content and design. Once the database exists, editing `content.json` no longer changes the saved draft or the published versions; it only supplies new wording settings.

## Words, prices and lists: `content.json`
| To change | Look in |
|---|---|
| Section names, headlines, short descriptions | `sections[]` (`title`, `headline`, `desc`; `visible:false` hides a section, array order is page order) |
| Greeting, NOVA meaning, three principles, who it is for | `intro` |
| Package names, prices, weeks, highlights, page lists (sitemaps) | `packages[]` |
| What each package includes | `comparison.groups[].rows[].values` (`true`, `false` or text) |
| Enhancements and their prices | `enhancements.items[]`; `includedBy` names the comparison row that makes it free |
| Platform wording, ownership points, platform assumption | `platform` |
| Domain ideas | `domains.options[]` |
| Yearly costs | `operating.items[]` (dollars; text such as "Included*" is allowed) |
| Payment split | `payment.beginPct` (the other share is calculated) |
| Timeline steps | `timeline.steps[]` |
| After-launch lists, ongoing support prices | `support` |
| Terms | `terms[]` |
| Button and label wording | `ui` |

Values like `{{payment.beginPct}}` fill in from the data. Only `**bold**` is allowed as markup. Never type a total anywhere: totals are always calculated.

## Colors, type, spacing: `tokens.css`
One list of variables (`--turquoise-deep`, `--headline-lg`, `--g-lg`, `--r`, ...). Primary buttons use `--c-primary` and `--c-on-primary`. Change a value here and the whole page follows.

## Layout of each piece: `styles.css` and `render.js`
`render.js` has one function per section, marked `SECTION 0N` (vision, packages, comparison, platform, catalog, investment, timeline, support, terms, acceptance). `styles.css` has matching `SECTION 0N` blocks. Shared pieces: `.btn` (buttons), `.badge` (Recommended label), `.card`, `.idx` (small mono labels), `.diagram`.

## Pricing rules: `logic.js`
Plain functions, no page code (`quote`, `validateSelection`, `acceptanceRecord`). Tests: `node --test tests/logic.test.mjs tests/content.test.mjs`.

## Developer-only URL options (no visible controls)
`?fixture=long|short|extra|reorder` stress-tests layouts with changed content (`fixtures.js`). `?state=none|pkg|enh|dom` starts with a ready-made selection.

## Not built in this phase
The signing service and the private content editor. The Acceptance form checks its fields and shows a notice that nothing is sent. See `architecture.md`.

## Photo
`images/placeholder-photo.svg` is a temporary neutral placeholder. Replace the file (or change `intro.figure` in `content.json`) when a photograph is chosen; the frame keeps a 16:10 crop.

## Visual editor (prototype)

Serve this folder and open `/editor/`. Changes stay in your browser; export a backup to keep them. All fixed labels are in `content.json` under `ui`; `ids.js` gives elements their permanent ids.
