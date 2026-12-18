# The hosted proposal: addresses, sign-in, backups and recovery

Hosted in the Cloudflare account **NOVA Recovery Services**, separate from Faith House. Free plan.

## Addresses

| What | Address |
| --- | --- |
| Editor (private) | https://proposal-editor.katie-proposals.workers.dev/editor/ |
| NOVA proposal (private during review) | https://nova-proposal.katie-proposals.workers.dev/ |

## Sign in and bookmark in Chrome

1. Open the editor address. Cloudflare Access shows a sign-in page. Choose Cloudflare and sign in with the account that owns this site, if you are not already signed in.
2. You stay signed in for 24 hours, then it asks again.
3. Press **Ctrl+D**, name it "Proposal editor", choose **Bookmarks bar**. Do the same on the proposal page as "NOVA proposal".

It works the same way from another computer or browser. Your work is stored online, not on the computer.

Only the one allowed email address gets in. To change it: Cloudflare dashboard, Zero Trust, Access, Applications, and also `allowedEmails` in `server/.local/deploy.json` followed by `node deploy.mjs`.

## Everyday editing

Save draft, then Review and publish. Publishing changes the hosted proposal at once. Nothing is rebuilt or redeployed.

## Backups

- **From the editor:** press **Backup** and download the file. It holds your draft and its pictures, not the version history. Do this after any big change and keep a copy somewhere else, such as Google Drive.
- **Published versions** can never be changed or deleted, and **History** restores any of them.
- **The whole database:** Cloudflare can return it to an earlier moment (D1 Time Travel, about the last 7 days on the free plan), or export all of it, from `server/`:

      node node_modules/cf/bin/cf d1 export e0e6b7b7-bb9f-4477-a920-dcd45ca1c344

  Returning the whole database to an earlier time discards everything saved since. Export first.
- **From before the move online:** `server/backups/` on your computer holds exact copies of the old local database and the SQL that was loaded online. It is not in Git, so copy that folder somewhere safe too.

## One difference from the local copy

Version 1 was published when the proposal column was 920px wide with 40px margins. The online copy of version 1 has those two values saved with it, so restoring it looks as it did then. Versions 2 and 3 are unchanged.

A later change to the app's own default styling would also change how older versions look, unless their values are saved with them in the same way.

## More clients later

Drafts and version history are already stored per proposal (`proposal_id`), with NOVA as `nova`. Serving several clients, reusable templates and a link per client are not built yet. Pictures are shared storage, named by their contents.

## Changing the app itself

Only code changes need a deployment: `node deploy.mjs` in `server/`, with settings in `server/.local/deploy.json` (not in Git). That folder is bound to the `nova` sign-in of the `cf` tool (`cf auth activate nova`). `npm start` still runs a separate practice copy on your computer. It does not share data with the online one.

## Fallback from the first deployment

An earlier copy of NOVA (Workers `nova-proposal` and `nova-proposal-admin`, database `nova-proposal`) is still in the original personal account. It refuses every visitor and does not receive your edits, so it only holds your work as it was on 18 December 2026. Delete it once you are happy with the new editor.

The test copy used to check the hosted version has been deleted.

## Not switched on

Signing. The acceptance form says so, and it sends and saves nothing.
