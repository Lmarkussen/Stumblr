# Stumblr

Stumblr is a privacy-first StumbleUpon-like browser extension. Press the toolbar button, click **Stumble**, and the current tab opens a semi-random interesting page from a local seed list weighted by your local preferences.

The current MVP targets Chrome Manifest V3 and uses only plain JavaScript, HTML, and CSS.

## Current MVP features

- Toolbar popup with Stumble, Thumbs up, Thumbs down, Block this domain, and Options controls.
- Keyboard stumbling with the default shortcut `Alt+Shift+S`.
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
17. Open a normal `https://` page and press `Alt+Shift+S`. Confirm the active tab navigates without opening the popup.
18. Open `chrome://extensions/shortcuts` or `brave://extensions/shortcuts` and confirm Stumblr has a shortcut assigned.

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

The UI uses a Dracula-inspired terminal palette with dark backgrounds, purple/cyan accents, green success states, and red/orange error states.

## Keyboard shortcut

The default Stumblr command shortcut is `Alt+Shift+S`. It runs the same local stumble selection logic as the popup button, opens the selected URL in the active tab, updates local visited history, and stores last-stumble metadata.

Browsers and operating systems may reserve or override some shortcuts. Brave, for example, can catch `Ctrl+Shift+S`, so Stumblr avoids that combination by default. To customize the shortcut, open:

- `chrome://extensions/shortcuts`
- `brave://extensions/shortcuts`

Find Stumblr, assign a shortcut to the stumble command, then reload the unpacked extension from the extensions page after manifest changes.

## Interests

Default interests:

- security
- pentesting
- programming
- linux
- open-source
- weird-web
- history
- science
- retro
- osint

The expanded taxonomy is grouped in Options:

- **Security & Hacking**: security, pentesting, red-team, blue-team, active-directory, web-security, appsec, cloud-security, malware-analysis, reverse-engineering, exploit-dev, vulnerability-research, ctf, bug-bounty, osint, threat-intel, forensics, incident-response, privacy, cryptography, social-engineering
- **Infrastructure & Systems**: linux, networking, sysadmin, devops, kubernetes, docker, homelab, self-hosting, hardware, radio, ham-radio, electronics, terminal
- **Programming & Tech**: programming, go, python, rust, javascript, databases, sqlite, cli-tools, open-source, ai, machine-learning, startups, crypto
- **Culture & Internet**: funny, memes, art, music, movies, gaming, books, philosophy, design, photography
- **Lifestyle**: psychology, health, fitness, food, travel, diy, sports
- **Science & Learning**: science, history, space, nature
- **Current Events**: news, politics, finance
- **Weird & Retro**: weird-web, retro, true-crime, paranormal

Selected interests are a strong filter. Stumblr first removes invalid, blocked, disabled, internal, and unsupported URLs, then keeps only candidates tagged with at least one selected interest. Source tags control discovery: if no enabled source or cached feed item has a selected tag, Stumblr shows a clear no-match message unless off-topic fallback is enabled. Chaos only randomizes within that filtered pool.

Security and pentesting sources are curated for education, research, advisories, writeups, and defensive/offensive methodology. Stumblr does not include exploit kits, malware downloads, illegal marketplaces, or adult sources by default.

Stumblr avoids repeats by storing normalized visited URL keys and a small local `recentStumbles` list. It removes fragments, lowercases hostnames, trims safe trailing slashes, and strips common tracking parameters such as `utm_source`, `utm_medium`, `utm_campaign`, `utm_term`, `utm_content`, `fbclid`, and `gclid` before comparing URLs. Fresh matching URLs are preferred. Repeats happen only when matching sources are exhausted, and then Stumblr prefers older visited URLs over recent ones.

Stumblr also tracks recent domains and recent source names locally. When enough alternatives exist, it avoids recently used URLs, then recently used domains, then recently used sources. Cached RSS/Atom items expand the pool, and source caps keep one noisy source or feed from dominating a narrow interest.

Repeats can still happen when selected interests are very narrow, feeds are stale or empty, many domains are blocked, or the matching pool has been exhausted by repeated testing. To improve freshness, enable related interests, refresh feeds in Options, enable more sources, or clear local extension storage during repetitive testing.

The Options page includes **Allow off-topic fallback when no matches exist**. It is disabled by default. When disabled, Stumblr will show a clear message instead of opening unrelated pages. When enabled, unrelated fallback is only used after no matching candidates exist.

Options includes **Recalculate diagnostics**. It shows source counts, static and RSS candidate counts, valid and matching candidates, fresh matches, recent URL/domain/source counts, top interests by candidate count, and any interests with zero candidates.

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

## Packaging for Chrome Web Store

Build a release ZIP from the repository root:

```sh
./scripts/package-extension.sh
```

Inspect the package before upload:

```sh
./scripts/inspect-package.sh dist/stumblr-0.1.0-chrome.zip
```

The ZIP must contain `manifest.json` at the ZIP root, not inside an `extension/` directory. Upload the resulting `dist/stumblr-<version>-chrome.zip` file to the Chrome Developer Dashboard.

The packaging script runs syntax and seed validation first, reads the version from `extension/manifest.json`, and excludes repository docs, scripts, `dist/`, `node_modules/`, Git metadata, and OS temporary files.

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
- Custom source lists remain in local browser storage and are never sent to a Stumblr backend.
- Custom RSS/Atom feeds are fetched directly from the user-configured host after browser permission is granted.
- No telemetry, analytics, accounts, backend calls, or remote tracking are added by interest selection or feedback.

Chrome still connects to enabled feed hosts during feed refresh and navigates to the selected third-party webpage when you stumble. Those destination sites may have their own logging, cookies, and privacy policies.

## Discovery sources

Stumblr combines built-in curated sources from `extension/data/seed-sites.json` with custom user sources stored in `chrome.storage.local`.

Both source groups support two source types.

Built-in sources ship with Stumblr and remain static until the extension is updated. RSS/Atom sources refresh over time and add current article-level candidates to the local feed cache. Custom sources remain local and are managed by the user.

More enabled sources generally mean fewer repeats. Narrow interests can still repeat when their matching URL and feed-item pool is small, stale, blocked, or exhausted.

Static URL sources use `"type": "url"` and point directly at a page that can be opened when selected. They work without fetching any remote metadata before stumbling.

RSS/Atom sources use `"type": "rss"` and point at a feed URL. Enabled feeds are fetched from the browser extension, parsed locally with `DOMParser`, and converted into cached item candidates. RSS `<item><link>` and Atom `<entry><link href="...">` links are supported.

Each source has:

- `type`: `url` or `rss`
- `name`: display name in options and last-stumble UI
- `url`: direct page URL or feed URL
- `tags`: local interest tags used for scoring
- `enabled`: default source state

The bundled sources include curated security references such as OWASP, PortSwigger, MITRE ATT&CK, LOLBAS, GTFOBins, PayloadsAllTheThings, HackTricks, The DFIR Report, Malware-Traffic-Analysis.net, CISA KEV, NVD, Google Project Zero, Trail of Bits, SpecterOps, NetSPI, Black Hills Information Security, TrustedSec, Mandiant, Microsoft Security, Elastic Security, Splunk Security, SANS ISC, Assetnote, and Bishop Fox. General technical discovery sources include Awesome Selfhosted, Kubernetes, Docker, Tailscale, Go, Python, Rust, Julia Evans, Raspberry Pi, Adafruit, 512 Pixels, Hackaday, retro computing, weird-web, and humor sources.

## Custom sources

Open Options and use the **Custom sources** editor:

1. Enter a source name.
2. Choose `URL` for a direct page or `RSS / Atom` for a feed.
3. Enter an `http://` or `https://` URL.
4. Select one or more known interests.
5. Choose whether the source is enabled.
6. Click **Add custom source**.

Built-in sources can be enabled or disabled but cannot be edited. Custom sources can be added, edited, deleted, enabled, or disabled.

Custom static URLs immediately participate in the same hard interest filtering, scoring, blocking, diagnostics, and repeat protection as built-in sources. Custom RSS/Atom feeds use the same local feed cache and refresh workflow. Chrome or Brave asks for access to the specific custom feed host when an RSS source is added or enabled.

Stumblr rejects duplicate custom URLs and built-in source URLs by default.

### Source packs

Options exports only custom sources using this local JSON wrapper:

```json
{
  "format": "stumblr-source-pack",
  "version": 1,
  "exportedAt": "2026-06-18T00:00:00.000Z",
  "sources": []
}
```

Import preserves existing custom sources, skips duplicate URLs, rejects invalid entries, and reports imported, duplicate, and invalid counts. Validate an exported pack with:

```sh
node scripts/validate-source-pack.js path/to/source-pack.json
```

Custom sources improve niche discovery and reduce repeats by adding more matching URLs and feed items to narrow interest pools.

## Candidate coverage

Options shows a live candidate count beside every interest. Counts include currently enabled built-in sources, enabled custom sources, and cached RSS/Atom items after invalid and blocked URLs are removed.

- Normal counts use the standard Dracula cyan badge.
- Fewer than five candidates uses an orange low-coverage badge.
- Zero candidates uses a red warning badge.

Counts update after feed refreshes, source changes, source imports, and settings changes. They explain discovery depth without automatically enabling related interests.

## Feed cache

Feed items are stored in `chrome.storage.local` under `feedCache`. Stumblr avoids refetching the same feed too often with a default cache TTL of 6 hours. Each feed caches up to 75 normalized item URLs with title, source metadata, tags, and published date when the feed provides one.

The popup attempts a TTL-respecting feed refresh before stumbling. The options page has **Refresh feeds now** for a forced refresh. If one or more feeds fail, Stumblr keeps existing cached items when available and continues using static URL sources.

## Stumble scoring

Each source and cached feed item has tags. Stumblr filters disabled sources and blocked domains, prefers fresh unvisited matching URLs, avoids recently used domains and sources when alternatives exist, caps oversized per-source candidate groups, scores each remaining candidate by matching tags to selected interests, adds the local domain score from thumbs up/down feedback, and then chooses a candidate.

Low chaos favors weighted matches. High chaos increases the chance of ignoring weights and picking randomly from the filtered pool. Chaos does not bypass interest filtering or repeat protection; it only applies after the eligible pool has been chosen.

## Roadmap

- More seed packs and optional import/export.
- Optional shared source-pack discovery without uploading local preferences.
- Per-interest enable/disable counts and better local explainability.
- Better duplicate handling across related URLs.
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
- Select only `pentesting`: Stumblr should only open pentesting or security-relevant content.
- Select only `active-directory`: Stumblr should only open AD/security-relevant content.
- Disable all interests: Stumblr should restore/use the default interests.
- Enable off-topic fallback: unrelated fallback is allowed only when no matches exist.
- Click Stumble repeatedly with a narrow interest. Stumblr should prefer fresh matching URLs and only repeat when the matching pool is exhausted.
- If repeats happen, expand interests or refresh feeds to add more fresh matching candidates.
- Open Options and click **Recalculate diagnostics** to inspect matching and fresh candidate counts.

## UI Theme Tests

- Open the popup and confirm the Dracula-style theme is applied.
- Confirm the **Stumble** button is visible without scrolling.
- Confirm selected interests display correctly as compact chips.
- Confirm Options uses the same Dracula-style theme.
