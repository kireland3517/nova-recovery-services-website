# Component editability checklist

Audited December 17, 2026. The control sets below were swept component by component in the earlier browser-only prototype. The local build keeps the same controls and adds blocks, pointer and keyboard reordering, and database saving, which were tested as whole workflows.

## The standard control sets

Every component below offers these unless its row says otherwise. Columns in the tables refer to them.

- **Type:** font, size, weight, line height, letter spacing, alignment, text color.
- **Look:** background, border color, border width, corner radius, shadow, opacity.
- **Layout:** auto, fill or fixed width; max width; minimum height; padding; margin; place in parent. Containers also get gap, direction, item alignment and distribution. Grids also get column proportions.
- **Responsive:** each setting can apply to all sizes, to tablet and phone (under 1024px) or to phone only (under 768px).
- **Scope:** "Only this one" or "Every one like it".
- **Reset:** one property, or the whole component.

**Persists** means the setting survived autosave and a page refresh. In the browser sweep, a background, radius and padding were set on 59 components: all applied, and all survived a refresh except the two noted below. Publish, restore and backup carry the whole draft, and were tested on a mix of settings and blocks rather than on every component one by one.

**Full** = content (where it has any), Type, Look and Layout all editable. **Partial** = something is limited.

## Navigation

| Component | Content | Controls | Persists | Limits | Class |
|---|---|---|---|---|---|
| Side panel | Menu names | Standard, panel width 200 to 380px, current-item marker width | Yes | Stays fixed while scrolling; position is not editable | Full |
| Brand block | Kicker, business name, "Prepared" line | Standard | Yes | | Full |
| Menu items | Names (also in the phone menu) | Standard, plus pointer-over and current-section states | Yes | Numbers are automatic; order follows the sections. "Normal" background and color leave the current item's highlight alone: style it under "It is the section being read" | Full |
| Selected package box | Labels | Standard | Yes | Name and price are calculated | Full |
| Phone header and Index button | Short name, button label | Standard | Yes | Section title follows scrolling | Full |
| Phone menu | Names | Standard | Yes | Select it in Layers to open it | Full |
| Phone summary bar | "Review" label | Standard | Yes | Appears after a package is chosen | Full |

## Page and sections

| Component | Content | Controls | Persists | Limits | Class |
|---|---|---|---|---|---|
| Whole page | | Content width, side margin, section spacing, colors, type styles, spacing, borders, corners | Yes | | Full |
| Each section | Name, menu name, headline, description, its lists | Standard, hide, reorder | Yes | Investment and Acceptance cannot be hidden | Full |
| Section headings | Headline, description | Standard | Yes | Section numbers are automatic | Full |
| Columns and other containers | All text inside | Standard, column proportions | Yes | No free positioning | Full |

## 01 The Vision

| Component | Content | Controls | Persists | Limits | Class |
|---|---|---|---|---|---|
| Top bar | Text | Standard | Yes | | Full |
| Headline, greeting, lead paragraphs | Text | Standard, move | Yes | | Full |
| Name box and principles | Text; add, copy, remove, reorder principles | Standard, move | Yes | | Full |
| Photo | Upload, crop, zoom, position, alt text, caption | Proportions, fit, focus, width, height, Look | Yes | No Type controls | Full |
| "How it comes together" diagram | Labels and tags | Standard | Yes | Boxes cannot be added here | Full |
| Audience and purpose lists | Text | Standard | Yes | Add or remove items through the Vision section panel | Full |

## 02 Packages and 03 Deliverables

| Component | Content | Controls | Persists | Limits | Class |
|---|---|---|---|---|---|
| Package table and rows | Row labels | Standard; "every row like it" changes all column proportions together | Yes | Rows cannot be reordered | Partial |
| Package cells, names, prices, highlights | Name, price, weeks, description, highlights | Standard | Yes | Columns reorder through the package list | Full |
| Badge and select buttons | Labels | Standard, pointer-over state | Yes | | Full |
| Comparison table and cells | Categories, row labels, values, note | Type, Look, padding, width | Yes | Table cells have no margin or free placement; rows reorder in the content list | Partial |
| Sitemaps | Page names; add, remove, reorder | Standard | Yes | Connector lines follow the accent color | Full |

## 04 Platform, 05 Enhancements

| Component | Content | Controls | Persists | Limits | Class |
|---|---|---|---|---|---|
| Points and ownership diagram | Text | Standard | Yes | Diagram shape is fixed | Full |
| Domain choices | Names, availability, notes | Standard | Yes | Radio buttons keep the browser's shape | Full |
| Enhancement cards | Name, price, price type, detail, inclusion rule; add, copy, remove, reorder | Standard | Yes | | Full |
| Checkboxes and quantity buttons | | Size; color through the global palette | Yes | **Corner radius and padding do not apply to native checkboxes** | Partial |
| Ongoing support and receipt | Text, prices | Standard | Yes | Totals are calculated | Full |

## 06 Investment, 07 Timeline, 08 After launch, 09 Terms

| Component | Content | Controls | Persists | Limits | Class |
|---|---|---|---|---|---|
| Package switch, investment card, price list, payments, yearly costs | Labels, payment percentage, yearly items | Standard | Yes | Amounts are calculated. Nothing here can be hidden | Full |
| Phases | Titles, text, who | Standard | Yes | | Full |
| Timeline chart | "Week" and "Phase" labels | Standard | Yes | Bar lengths follow delivery weeks | Partial |
| Support cards | Text, hours | Standard | Yes | | Full |
| Terms | Title and text; add, copy, remove, reorder | Standard | Yes | Payment, scope, ownership, privacy and validity terms cannot be removed | Full |

## 10 Acceptance

| Component | Content | Controls | Persists | Limits | Class |
|---|---|---|---|---|---|
| Review column and summary | Labels | Standard | Yes | Values are calculated. Nothing here can be hidden | Full |
| Next steps | Text | Standard | Yes | | Full |
| Form fields | Labels and placeholders | Standard | Yes | Date picker is the browser's own. Fields cannot be added or removed | Partial |
| Agreement | Wording | Standard | Yes | | Full |
| Sign and print buttons | Labels | Standard, pointer-over state | Yes | Signing itself is not built | Full |
| Form messages | The listed "needs" messages | Standard (select in Layers) | Yes | Edit their wording under Acceptance or by selecting them | Partial |

## Added blocks

| Block | Content | Controls | Limits |
|---|---|---|---|
| Text | Text, `**bold**` | Standard | |
| Picture | Upload, crop, description, caption | Standard | The uncropped original stays private |
| Button | Label; a section, `https://` or `mailto:` | Standard, pointer-over | |
| Divider | | Standard | |

Up to 30 per section. They can be moved into a column of their own section, not between sections or into calculated areas.

## Not editable

| Item | Why |
|---|---|
| Calculated prices, totals, payments, page and section numbers | They come from your prices and lists, so they cannot drift apart |
| Icon shapes | Color and size only |
| Error messages from the pricing rules (for example, too many extra pages) | Written in the pricing logic |
| Screen breakpoints (1024px and 768px), sticky and fixed positioning | Protects the responsive layout |
| Keyboard focus outline, print layout | Accessibility and printing |

## Numbers in your own sentences

These update themselves: prices, totals, payment amounts, delivery weeks, page counts (highlights, table, sitemaps), revision rounds in highlights.

These are typed text and do **not** update: the comparison note ("up to five initial resources"), values such as "3 templates" or "1 hour within 30 days", and counts inside terms, support and timeline sentences.
