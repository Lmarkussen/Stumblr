# Stumblr

Stumblr is a privacy-first StumbleUpon-like browser extension. Press the toolbar button, click **Stumble**, and the current tab opens a semi-random interesting page from a local seed list weighted by your local preferences.

The current MVP targets Chrome Manifest V3 and uses only plain JavaScript, HTML, and CSS.

## Current MVP features

- Toolbar popup with Stumble, Thumbs up, Thumbs down, Block this domain, and Options controls.
- Options page for interests, chaos level, and blocked domains.
- Local seed list with curated URLs tagged by topic.
- Local scoring based on selected interests, recent visits, domain feedback, and chaos.
- Local storage for interests, chaos, blocked domains, visited URLs, liked URLs, disliked URLs, and domain scores.

## Load unpacked in Chrome

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Click **Load unpacked**.
4. Select the `stumblr/extension` directory.
5. Pin Stumblr to the toolbar and click the extension icon.

## Manual Testing

1. Open Chrome and go to `chrome://extensions`.
2. Enable **Developer mode** in the top-right corner.
3. Click **Load unpacked** and select the `stumblr/extension` directory.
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

## Privacy model

Stumblr is local-only in this MVP.

- No accounts.
- No telemetry.
- No analytics.
- No backend.
- No AI API calls.
- Preferences and feedback stay in `chrome.storage.local`.
- The extension fetches only its bundled `data/seed-sites.json` file for candidate URLs.

Chrome still navigates to the selected third-party webpage when you stumble. Those destination sites may have their own logging, cookies, and privacy policies.

## Stumble scoring

Each seed URL has tags. Stumblr filters blocked domains, avoids recently visited URLs when possible, scores each remaining candidate by matching tags to selected interests, adds the local domain score from thumbs up/down feedback, and then chooses a candidate.

Low chaos favors weighted matches. High chaos increases the chance of ignoring weights and picking randomly from the filtered pool.

## Roadmap

- More seed packs and optional import/export.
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
