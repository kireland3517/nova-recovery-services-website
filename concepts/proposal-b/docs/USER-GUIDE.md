# Editing and publishing your proposal

**Everyday editing is online now:** see [HOSTING.md](HOSTING.md) for the address and sign-in. Skip "Start and stop" below; it is only for the practice copy on your computer.

Everything here runs on your computer. Nothing is on the internet until it is deployed, and signing is not built yet.

## Start and stop

In a terminal:

```powershell
cd "C:\Users\kirel\NOVA Recovery Services LLC\concepts\proposal-b\server"
npm start
```

The first time on a new computer, run `npm install` in that folder first (Node 22.18 or newer).

- Editor: http://127.0.0.1:8787/editor/
- Public copy: http://127.0.0.1:8788/

Press Ctrl+C in the terminal to stop.

## Change something

1. Click it in the preview, or pick it in **Layers** on the left.
2. Double-click text to type right on the page, or use the fields on the right.
3. Change type, colors, spacing and layout in the panel on the right. The small reset arrow beside a setting puts it back.
4. **Only this one** or **Every one like it** decides how far a style reaches. Choose all sizes, tablet and phone, or phone only before changing it.

**Global design** holds page-wide colors, type and spacing. **Desktop**, **Tablet** and **Mobile** change the preview width. **Preview** lets you click around as a visitor would.

## Page layout

Choose **Global design**, then **Page Layout** at the top. You can set the content width and its maximum, full or constrained width, left, center or right alignment, page margins, section padding and spacing, navigation width and the gap beside it. Pick px or % next to a number, or Auto to go back to the default. The preview changes as you type. Save draft, then Review and publish, as usual.

By default the content fills the window up to 1440px, with 32 to 48px at each side. Width, margin and navigation settings apply to screens 1024px and wider; phones and tablets keep their own layout.

## Preview sizes

- The buttons above the preview set a screen size. **Width** and **Height** take any size you like, from 320 to 2560 wide.
- **Fit to window** previews at the size of the space you have.
- **Zoom** only makes the picture bigger or smaller. It never changes the layout.
- **Layers panel** and **Properties panel** hide either side.
- **Full-screen preview** shows only the proposal. Press Esc to return.
- **Open published proposal** opens what visitors see.

Text can wrap very slightly differently between computers and browsers, so look at the published page once after a big change.

## Add text, pictures, buttons and dividers

1. Select a section, or a column inside one.
2. Under **Add a block**, choose Text, Picture, Button or Divider.
3. Fill in its fields. A picture needs a description for people using screen readers. A button needs a label and a place to go: a section, an `https://` address or a `mailto:` address.
4. **Duplicate block** and **Remove block** are with its fields.

Pictures can be PNG, JPEG or WebP. They are made smaller for you.

## Reorder

In **Layers**, drag the ⠿ handle, or click it and press the up or down arrow key. Added blocks can also be dragged into a column of the same section. The ↑ and ↓ buttons work too.

## Save

Your draft saves on its own a moment after each change. The top bar says **Draft saved** with the time. **Save draft** saves right away. **Undo** and **Redo** cover the changes made since you opened the page.

If it says **Not saved**, the message says why. Fix that and choose **Try again**. If it says a newer draft was saved somewhere else, choose **Load it** (another tab or window saved first).

## Publish

1. Choose **Review and publish**.
2. Read the list of changes and fix anything listed as a problem.
3. Write a short note and choose **Publish version**.

Visitors to the public copy see the last published version, never your draft.

## Go back

**History** lists every published version. **View** shows one without changing anything. **Restore** publishes a copy of it as a new version and replaces your draft. Undo brings the draft back.

## Backups and updates

- **Backup** saves your draft, its styling and its pictures to one file. Importing loads it into your draft, so you can check it before publishing.
- A backup holds the draft only, not the version history.
- Your work lives in `server\.state`. To keep everything, including history, stop the server and copy that folder. It is not stored in Git, so this copy is your only spare.
- Before the app is updated, make both copies. Updates are built to keep your work: database changes only add, and tests fail if an update would lose saved styling.

## Things the editor will not let you do

- Edit calculated totals, payments or section numbers. They come from your prices and lists.
- Hide Investment or Acceptance, or remove the payment, scope, ownership, privacy and validity terms.
- Publish with an empty block, a picture without a description, or a broken link.
