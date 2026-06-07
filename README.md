# Stumblr

Stumblr is a privacy-first StumbleUpon-like browser extension. Press the toolbar button, click **Stumble**, and the current tab opens a semi-random interesting page from a local seed list weighted by your local preferences.

The current MVP targets Chrome Manifest V3 and uses only plain JavaScript, HTML, and CSS.

## Current MVP features

- Toolbar popup with Stumble, Thumbs up, Thumbs down, Block this domain, and Options controls.
- Options page for interests, chaos level, source toggles, feed refresh, and blocked domains.
- Local seed list with curated static URLs and RSS/Atom feeds tagged by topic.
- Local scoring based on selected interests, recent visits, domain feedback, and chaos.
- Local storage for interests, source toggles, feed cache, chaos, blocked domains, visited URLs, liked URLs, disliked URLs, and domain scores.

## Load unpacked in Chrome

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Click **Load unpacked**.
4. Select the `extension` directory.
5. Pin Stumblr to the toolbar and click the extension icon.

## Manual Testing

1. Open Chrome and go to `chrome://extensions`.
2. Enable **Developer mode** in the top-right corner.
3. Click **Load unpacked** and select the `extension` directory.
4. Confirm the extension card appears with no manifest errors.
5. Pin Stumblr from the Chrome extensions menu.
6. Open a normal webpage in the active tab, such as `https://example.com/`.
7. Click the Stumblr toolbar icon and confirm the popup shows the app name, all four action buttons, an Options button, and selected interests.
8. Click **Options** and confirm the options page opens.
9. Toggle several interests, move the chaos slider, add `example.com` and `www.wikipedia.org` to blocked domains on separate lines, then click **Save settings**.
10. Close and reopen the options page and confirm the saved interests, chaos value, and normalized blocked domains are still present.
11. Return to a normal webpage, open the popup, and click **Stumble**. Confirm the active tab navigates to a curated URL.
12. Click the toolbar icon again, then click **Thumbs up**. Open DevTools for the extension service worker, inspect `chrome.storage.local`, and confirm the current URL is in `likedUrls` and its domain score increased.
13. Click **Thumbs down** on another stumbled page and confirm the current URL is in `dislikedUrls` and its domain score decreased.
14. Click **Block this domain** and confirm the current tab hostname is added to `blockedDomains` without a leading `www.`.
15. Add many seed domains to blocked domains, click **Stumble**, and confirm the popup reports that no unblocked seed sites are available instead of throwing an error.
16. Test from a Chrome internal page such as `chrome://extensions` and confirm feedback actions fail gracefully with a visible popup message.

## Feedback behavior

Thumbs up, thumbs down, and block domain target the current active tab first when its URL is `http://` or `https://`. If Chrome cannot expose a rateable active tab URL, Stumblr falls back to the stored last stumbled URL. The popup shows the current feedback target before you click a feedback button.

## Popup layout

The popup keeps the main action at the top:

1. Header with Stumblr and the local-only privacy reminder.
2. Large **Stumble** button.
3. Feedback buttons for thumbs up, thumbs down, and block domain.
4. Compact status and feedback-target messages.
5. Compact last-stumble metadata.
6. Selected interest chips.
7. Options button.

Long titles and URLs wrap inside compact panels so the main action stays visible in a normal extension popup.

## Interests

Default interests remain:

- security
- programming
- linux
- weird-web
- history
- science
- retro
- osint
- open-source

Additional available interests:

- funny
- memes
- nsfw
- art
- music
- movies
- gaming
- books
- philosophy
- psychology
- health
- fitness
- food
- travel
- photography
- design
- diy
- electronics
- privacy
- crypto
- finance
- startups
- ai
- space
- nature
- politics
- news
- sports
- true-crime
- paranormal

NSFW is opt-in. Stumblr does not include explicit default sources. Future NSFW-tagged sources must remain disabled by default and are only eligible when the NSFW interest is enabled.

Selected interests are a strong filter. Stumblr first removes invalid, blocked, disabled, internal, and unsupported URLs, then keeps only candidates tagged with at least one selected interest. Chaos only randomizes within that filtered pool.

The Options page includes **Allow off-topic fallback when no matches exist**. It is disabled by default. When disabled, Stumblr will show a clear message instead of opening unrelated pages. When enabled, unrelated fallback is only used after no matching candidates exist.

If NSFW is the only selected interest and there are no configured NSFW sources, Stumblr reports that no NSFW sources are configured. The default source list contains no explicit NSFW sources.

## RSS Manual Testing

1. Open `chrome://extensions` and reload Stumblr after changing source code.
2. Open Stumblr Options.
3. Confirm the **Sources** list shows both `URL` and `RSS` source rows.
4. Disable one or more RSS sources and click **Save settings**.
5. Click **Refresh feeds now** and confirm the saved state shows a recent refresh time and cached feed item count.
6. Open the service worker or options page DevTools console and inspect feed cache:

   ```js
   chrome.storage.local.get(["feedCache", "lastFeedRefreshAt"]).then(console.log)
   ```

7. Re-enable an RSS source, click **Refresh feeds now**, and confirm its feed URL appears in `feedCache`.
8. Open a normal webpage, click the Stumblr toolbar icon, and click **Stumble**.
9. Confirm Stumblr can open either a static URL source or a cached feed item.
10. Temporarily disable network access or block a feed host, refresh feeds again, and confirm static URL stumbling still works.

## Privacy model

Stumblr is local-only in this MVP.

- No accounts.
- No telemetry.
- No analytics.
- No backend.
- No AI API calls.
- Preferences and feedback stay in `chrome.storage.local`.
- The extension loads its bundled `data/seed-sites.json` file for source metadata.
- Enabled RSS/Atom sources are fetched directly by the extension and cached locally.
- No telemetry, analytics, accounts, backend calls, or remote tracking are added by interest selection or feedback.

Chrome still connects to enabled feed hosts during feed refresh and navigates to the selected third-party webpage when you stumble. Those destination sites may have their own logging, cookies, and privacy policies.

## Discovery sources

Stumblr supports two source types in `extension/data/seed-sites.json`.

Static URL sources use `"type": "url"` and point directly at a page that can be opened when selected. They work without fetching any remote metadata before stumbling.

RSS/Atom sources use `"type": "rss"` and point at a feed URL. Enabled feeds are fetched from the browser extension, parsed locally with `DOMParser`, and converted into cached item candidates. RSS `<item><link>` and Atom `<entry><link href="...">` links are supported.

Each source has:

- `type`: `url` or `rss`
- `name`: display name in options and last-stumble UI
- `url`: direct page URL or feed URL
- `tags`: local interest tags used for scoring
- `enabled`: default source state

## Feed cache

Feed items are stored in `chrome.storage.local` under `feedCache`. Stumblr avoids refetching the same feed too often with a default cache TTL of 6 hours.

The popup attempts a TTL-respecting feed refresh before stumbling. The options page has **Refresh feeds now** for a forced refresh. If one or more feeds fail, Stumblr keeps existing cached items when available and continues using static URL sources.

## Stumble scoring

Each source and cached feed item has tags. Stumblr filters disabled sources and blocked domains, avoids recently visited URLs when possible, scores each remaining candidate by matching tags to selected interests, adds the local domain score from thumbs up/down feedback, and then chooses a candidate.

Low chaos favors weighted matches. High chaos increases the chance of ignoring weights and picking randomly from the filtered pool.

## Roadmap

- More seed packs and optional import/export.
- Custom source management, including user-provided NSFW sources that remain local and opt-in.
- Per-interest enable/disable counts and better local explainability.
- Better duplicate handling across related URLs.
- Keyboard shortcuts.
- Optional Firefox-compatible manifest packaging.
- Optional backend later for shared public seed packs, still with privacy-preserving defaults.

## Firefox later

The MVP keeps browser calls isolated and simple so it can be ported to Firefox later. The likely Firefox work is:

- Add a Firefox manifest variant if needed.
- Check MV3 service worker support details.
- Replace Chrome-specific APIs with the `browser.*` promise API or a tiny compatibility wrapper.

## Backend later

There is no backend in this MVP. A future backend could host signed seed packs or community-curated lists, but user preferences, feedback, and browsing behavior should remain local by default.

## Interest Filtering Tests

- Select only `linux`: Stumblr should only open Linux-tagged content.
- Select only `funny`: Stumblr should only open funny, meme, or weird-web humor content.
- Select only `nsfw`: Stumblr should show `No NSFW sources are configured. Add your own NSFW sources in Options.` unless NSFW sources exist.
- Select `funny` plus `nsfw`: Stumblr should return funny and/or configured NSFW only, not Linux or space unless those tags are also selected.
- Disable all interests: Stumblr should restore/use the default interests.
- Enable off-topic fallback: unrelated fallback is allowed only when no matches exist.
