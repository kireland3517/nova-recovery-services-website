# NOVA proposal page: design

Draft for Katie's approval. Nothing is built yet. Size: a small project, because it copies a proposal page Katie already built for Faith House (`C:\Users\kirel\faith_house`).

## Why
Kristina asked for "a few different options" and trusts Katie not to overcharge. She has no ideas about websites, wants simple, and has only heard a $300 quote from a stranger. The proposal should feel warm, calm and low pressure, and be easy to read on a phone. She should be able to pick an option and add-ons, sign, and keep a PDF.

## Goals
- Three options (Basic $450, Standard $800 recommended, Premium $1,500) she can compare and tap.
- Add-ons she can tick, with a running total and the half-to-start, half-at-launch split. Monthly updates sit beside the total as a separate recurring line.
- A PDF she can download at any time, with or without a selection.
- A typed signature that records her choice, stores a signed PDF, and emails a copy to Kristina and Katie.
- Minimal and black and white: text only, no images, no brand boards, no palettes.

## Not in this page
- Colors, fonts, taglines and logos. Those are decided with Kristina after she chooses.
- Her bio, photo, consult length and permission to name her contracts. Asked after she chooses.
- A launch date, an expiry date, or any pressure wording.
- Isaiah's name or her husband's name. The page is a public link.
- HIPAA setup. One line says it isn't included.
- Slides, templates and growth features. Separate scope.

## Approaches considered
| Option | Good | Trade-off |
|---|---|---|
| **Copy the Faith House setup (chosen)** | Already works: totals, PDF, signing, emailed copies | Needs the options, add-ons and styling reworked |
| Tally or a form tool | Quick to build | No live totals or signed PDF, and it looks like a questionnaire |
| Canva or a static PDF | Simple to send | She can't pick options or sign inside it |

## Content
Source of truth for wording: `nova-proposal.md`. Keep the voice plain and warm, with no jargon.

**Options**
- **Basic, $450:** one page with her services, a contact form, light polish of her wording, her name styled simply, help setting up her web address, one round of changes.
- **Standard, $800, recommended:** Basic, plus "Book a free consult" connected to her calendar (she chooses the length), her message and tagline written together, separate sections for families and organizations, a QR code for her phone, a lesson on making edits, two rounds of changes, a month of small updates.
- **Premium, $1,500:** Standard, plus a trainings and supervision page with a request form, a one-page PDF of her services, an email signature design, basic search and AI searchability setup (no ranking promise), invoicing setup, three months of small updates.

**Add-ons she can tick** (each has a fixed price in the server table)
- Logo: $250. Two concepts and two revisions. *(Katie's call, see open items.)*
- Printed business card design with QR code: $150.
- Invoicing setup: $75. Hidden when Premium is selected, since it's included.
- Monthly updates: $125 a month for up to 3 hours of small updates, cancel anytime. This is a recurring add-on, so it never goes into the one-time total. It shows on its own line ("$125 a month") with the start noted: after launch for Basic, after the first month for Standard, after the third month for Premium. Nothing is charged at signing.

**Shown as text only, not tickable**
- Training slides and templates: a separate project, quoted on its own.
- New pages or features: quoted before any work starts.

**Good to know**
- Half to start, half at launch.
- She pays Squarespace, her web address, card processing fees and printing directly.
- She owns the site and accounts.
- This site isn't set up to collect health information, and HIPAA compliance isn't included.

## Look
Black text on white. One typeface (two at most), generous spacing, thin black rules, no color, images or icons. Selected cards use a heavier black border. Works on a phone first.

## Behavior
- No option is preselected. Standard carries a small "Recommended" label.
- Totals, deposit and balance update as she chooses.
- Download PDF works at any time. With nothing chosen, it shows all three options and the add-ons. With a choice, it shows her selection.
- Sign: full name, email, date, typed signature that must match her name, and an agreement checkbox ("I agree to the selected scope of work, project cost, and payment terms outlined in this proposal.").
- On signing, the server stores the signed PDF and record, emails copies to Kristina and Katie, and shows a download link. If email fails, signing still succeeds and says so honestly.
- Prices are recomputed on the server. The page never sets an amount.
- The page asks search engines not to index it.

## Build and hosting (reused from Faith House)
- A static page plus a small Cloudflare Worker that records signatures, builds the PDFs, and serves signed copies by an unguessable id.
- A new Worker and a new storage namespace for NOVA. Faith House is not touched.
- Email is sent from Katie's Gmail through a small Google Apps Script. Katie creates the script, then types its URL and secret into Cloudflare herself.
- The project uses Wrangler, because it has its own Wrangler configuration file.
- Location: a `proposal/` folder in this repository. Katie can change this.

## Open items for Katie
1. Logo as a fixed $250, or "starting at $250" shown as text only.
2. Whether Katie's contact email appears in the page footer, as it does on Faith House.
3. The name on the page: "Katie Ireland" (assumed), or a business name.
4. Katie runs the Apps Script setup and the Cloudflare login.

## Left to the builder
Typeface, spacing, the exact microcopy, and the PDF layout, within the black-and-white rule.
