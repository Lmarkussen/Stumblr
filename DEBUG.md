# Debugging Stumblr

## Load the unpacked extension

1. Open Chrome.
2. Go to `chrome://extensions`.
3. Turn on **Developer mode**.
4. Click **Load unpacked**.
5. Select the `extension` directory from this repository.
6. Confirm the Stumblr card appears without manifest errors.
7. After code changes, return to `chrome://extensions` and click the reload button on the Stumblr card.
8. Popup and options UI changes do not reliably appear until the unpacked extension is reloaded from `chrome://extensions`.

## Inspect popup console errors

1. Open `chrome://extensions`.
2. Find Stumblr and click **Details**.
3. Open the Stumblr toolbar popup.
4. Right-click inside the popup and choose **Inspect**.
5. Use the Console tab in the DevTools window that opens.
6. Keep the popup open while inspecting. Closing the popup closes its DevTools context.

## Inspect service worker/background errors

1. Open `chrome://extensions`.
2. Find the Stumblr extension card.
3. Click the **service worker** link.
4. Use the Console tab in the DevTools window that opens.
5. Click **Stumble**, **Thumbs up**, **Thumbs down**, or **Block this domain** from the popup to trigger background behavior.
6. If the service worker is inactive, click the service worker link again or reload the extension.

## Common Chrome extension debugging steps

1. Reload the extension after changing files.
2. Check the Stumblr card on `chrome://extensions` for manifest or service worker errors.
3. Test from a normal `https://` page first. Chrome internal pages such as `chrome://extensions` can block tab updates or feedback.
4. Open the popup console for UI errors.
5. Open the service worker console for storage, tab, and seed-loading errors.
6. Inspect `chrome.storage.local` from the service worker console:

   ```js
   chrome.storage.local.get(null).then(console.log)
   ```

7. Clear local extension state when testing defaults:

   ```js
   chrome.storage.local.clear()
   ```

8. Confirm the seed file loads from the extension context:

   ```js
   fetch(chrome.runtime.getURL("data/seed-sites.json")).then((r) => r.json()).then(console.log)
   ```

9. Use the options page to export settings JSON before testing resets or imports.

## Keyboard shortcut does not trigger Stumblr

If the keyboard shortcut does not run Stumblr:

1. Open `chrome://extensions/shortcuts` or `brave://extensions/shortcuts`.
2. Verify Stumblr has a shortcut assigned to its stumble command.
3. Avoid browser or OS reserved shortcuts. Stumblr defaults to `Alt+Shift+S` because Brave can intercept `Ctrl+Shift+S`.
4. Reload the unpacked extension from `chrome://extensions` or `brave://extensions` after manifest changes.
5. Test from a normal `http://` or `https://` tab. Internal browser pages can block extension tab updates.
6. Open the service worker console and press the shortcut again to check for command-handler errors.

## Interest filtering debugging

1. Reload the unpacked extension from `chrome://extensions` after changing source tags or interest logic.
2. Open Options and confirm **Allow off-topic fallback when no matches exist** is disabled for strict filtering tests.
3. Select a single interest, save, reopen the popup, and click **Stumble**.
4. Inspect the last stumble metadata in storage:

   ```js
   chrome.storage.local.get(["interests", "lastStumble", "allowOffTopicFallback"]).then(console.log)
   ```

5. Confirm selected interests are the only tags represented in the last stumbled candidate unless off-topic fallback is enabled.

## I selected an interest but get no results

Hard filtering means Stumblr will not open unrelated pages just because the selected tag has no candidates.

1. Open Options and verify at least one enabled source uses the selected tag.
2. Click **Refresh feeds now** if the selected interest depends on RSS/Atom items.
3. Enable one or two related interests, such as `security` with `pentesting`, or `linux` with `sysadmin`.
4. Check blocked domains. A broad block like `github.com` or `owasp.org` can remove many matching sources.
5. Confirm **Allow off-topic fallback when no matches exist** is disabled or enabled according to the test you are running.
6. Validate bundled seed tags after editing `seed-sites.json`:

   ```sh
   node scripts/validate-seeds.js
   ```

7. Inspect last-stumble metadata and local settings:

   ```js
   chrome.storage.local.get(["interests", "sourceStates", "blockedDomains", "feedCache", "lastStumble"]).then(console.log)
   ```

## Why do I keep seeing repeats?

Stumblr stores normalized visited URL keys and a bounded `recentStumbles` list in `chrome.storage.local`. It should prefer fresh matching URLs and repeat only when the matching pool is exhausted.

1. Open Options and click **Recalculate diagnostics**.
2. Check the candidate count beside each selected interest. Orange means fewer than five candidates; red means zero.
3. Check total valid candidates, matching candidates, fresh matches, top interests, and zero-candidate interests.
4. Remember that hard interest filtering intentionally narrows the pool and chaos does not bypass it.
5. Check whether RSS feeds are empty, stale, or failed.
6. Refresh feeds from Options so RSS/Atom candidates are current.
7. Add custom sources or enable more interests if the selected interest has a small source pool.
8. Check blocked domains. Blocking many source domains can exhaust matching candidates quickly.
9. Confirm **Allow off-topic fallback when no matches exist** is set the way you expect. When disabled, Stumblr will not use unrelated pages just to avoid repeats.
10. Inspect visited and recent history from the service worker console:

   ```js
   chrome.storage.local.get(["visitedUrls", "recentStumbles", "recentDomains", "recentSources", "lastStumble"]).then(console.log)
   ```

11. Check `lastStumble.poolStats` for total candidates, matching candidates, fresh matches, and diverse fresh matches.
12. Run source coverage diagnostics from the repo root:

   ```sh
   node scripts/source-coverage.js
   ```

13. Clear local extension storage if repeated manual testing intentionally exhausted the pool:

   ```js
   chrome.storage.local.clear()
   ```

## My custom source does not appear

1. Confirm the source is enabled in Options.
2. Confirm it has at least one tag matching the selected interests.
3. Confirm the URL uses `http://` or `https://`.
4. Check that the same normalized URL is not already a built-in or custom source.
5. Click **Recalculate diagnostics** and inspect custom source coverage.
6. Inspect local custom sources:

   ```js
   chrome.storage.local.get(["userSources"]).then(console.log)
   ```

## My RSS feed has no items

1. Confirm the custom RSS source is enabled.
2. Click **Refresh feeds now**.
3. Confirm Chrome or Brave granted access to the feed host.
4. Check the custom source row for last refresh, item count, and last error.
5. Open the Options or service worker console and inspect:

   ```js
   chrome.storage.local.get(["feedCache", "userSources"]).then(console.log)
   ```

6. Confirm the feed contains RSS `<item><link>` or Atom `<entry><link href="...">` entries.

## Import skipped sources

The import summary reports imported, duplicate, and invalid counts.

1. Duplicate normalized URLs are skipped, including URLs already present in built-in sources.
2. Invalid entries must include a valid type, name, HTTP/HTTPS URL, at least one known tag, and valid source-pack metadata.
3. Validate a pack from the repository:

   ```sh
   node scripts/validate-source-pack.js path/to/source-pack.json
   ```

## Custom source repeats too often

1. Add more custom sources with the same selected tag.
2. Refresh custom RSS feeds to expand cached candidates.
3. Check matching and fresh candidate counts in Options diagnostics.
4. Confirm the custom source does not point to a single static landing page when you expect article-level variety.
5. Review `recentStumbles`, `recentDomains`, and `recentSources` in local storage.

## Source has unknown tags

Custom source tags are currently limited to Stumblr's built-in interests. Edit the source and choose tags from the Options checkbox list. Source-pack entries containing unknown tags are rejected.

## Thumbs up/down or block cannot find a page

If **Thumbs up**, **Thumbs down**, or **Block this domain** reports that no page was found:

1. Confirm the active tab is a normal `http://` or `https://` page.
2. Chrome internal pages and unsupported URLs are intentionally ignored:
   - `chrome:`
   - `chrome-extension:`
   - `about:`
   - `file:`
   - `data:`
   - `javascript:`
3. Confirm `manifest.json` includes the permissions needed to read the active tab URL:
   - `storage`
   - `tabs`
4. Open the Stumblr popup and check **Feedback target**.
5. If the current tab URL is unavailable, Stumblr falls back to the stored `lastStumble` candidate.
6. Inspect stored fallback data from the service worker console:

   ```js
   chrome.storage.local.get(["lastStumble", "likedUrls", "dislikedUrls", "blockedDomains", "domainScores"]).then(console.log)
   ```

7. If `lastStumble` is empty, click **Stumble** once from a normal webpage, reopen the popup, and try feedback again.
