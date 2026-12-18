# The hosted proposal: addresses, sign-in, backups and recovery

**Status, 18 December 2026:** both sites are online and refuse every visitor, because Cloudflare Access is not switched on yet. Nothing below about signing in works until it is.

## Addresses

| What | Address |
| --- | --- |
| Editor (private) | https://nova-proposal-admin.faith-house-proposal.workers.dev/editor/ |
| Proposal (private during review) | https://nova-proposal.faith-house-proposal.workers.dev/ |

`faith-house-proposal` is the workers.dev name of the whole Cloudflare account, so it appears in every address there.

## Sign in and bookmark in Chrome

1. Open the editor address. Cloudflare asks for your email address and sends a one-time code.
2. Enter the code. You stay signed in until the session ends, then it asks again.
3. Press **Ctrl+D**, name it "NOVA editor", choose **Bookmarks bar**. Do the same on the proposal page as "NOVA proposal".

It works the same way from any computer or browser. Your work is stored online, not on the computer.

## Everyday editing

Save draft, then Review and publish. Publishing changes the hosted proposal at once. Nothing is rebuilt or redeployed.

## Backups

- **From the editor:** press **Backup** and download the file. It holds your draft and its pictures, not the version history. Do this after any big change and keep a copy somewhere else, such as Google Drive.
- **Published versions** can never be changed or deleted, and **History** restores any of them.
- **The whole database:** Cloudflare can return it to an earlier moment (D1 Time Travel, about the last 7 days on the free plan), or export all of it:

      node node_modules/cf/bin/cf d1 export cbe926b7-ba9e-4ecb-89c7-287e30661ba8

  Returning the whole database to an earlier time discards everything saved since. Export first.
- **Before the move online:** `server/backups/2026-12-18-091732/` on your computer holds an exact copy of the old local database and the SQL that was loaded online. It is not in Git, so copy that folder somewhere safe too.

## One difference from the local copy

Version 1 was published when the proposal column was 920px wide with 40px margins. The online copy of version 1 has those two values saved with it, so restoring it looks as it did then. Versions 2 and 3 are unchanged.

A later change to the app's own default styling would also change how older versions look, unless their values are saved with them in the same way.

## Changing the app itself

Only code changes need a deployment: `node deploy.mjs` in `server/`, with settings in `server/.local/deploy.json` (not in Git). `npm start` still runs a separate practice copy on your computer. It does not share data with the online one.

## Not switched on

Signing. The acceptance form says so, and it sends and saves nothing.
