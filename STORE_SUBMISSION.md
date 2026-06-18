# Chrome Web Store Submission Checklist

## Release Package

- Create a Chrome Web Store ZIP with `./scripts/package-extension.sh`.
- Inspect the ZIP with `./scripts/inspect-package.sh dist/stumblr-<version>-chrome.zip`.
- Confirm `manifest.json` is at the ZIP root.
- Confirm `data/seed-sites.json` and all required icons are present.
- Upload the release ZIP to the Chrome Developer Dashboard.

## Listing

- Developer account: Chrome Web Store developer account required.
- Store listing name: Stumblr.
- Short description: Privacy-first local web discovery from curated sources.
- Category suggestion: Productivity or Search Tools.
- Language: English.
- Detailed description:
  Stumblr is a local-only StumbleUpon-like browser extension for discovering interesting webpages from curated static URLs and RSS/Atom sources. Users choose interests, press Stumble or use the keyboard shortcut, and Stumblr opens a matching page in the active tab. Preferences, feedback, visited history, source settings, and feed cache stay in browser storage.
- Screenshots needed:
  - Popup with Stumble button and Dracula-style theme.
  - Options page with grouped interests.
  - Source list and feed refresh controls.
  - Last-stumble metadata after a successful stumble.
- Icons needed:
  - 16x16
  - 32x32
  - 48x48
  - 128x128

## Privacy Disclosure

- Stumblr stores preferences, visited URLs, liked/disliked URLs, blocked domains, feed cache, and source settings locally in browser storage.
- Stumblr does not create accounts.
- Stumblr does not use analytics.
- Stumblr does not sell or transmit personal data to a Stumblr backend.
- Stumblr fetches configured RSS/Atom feeds directly from the user's browser to provide discovery results.
- Custom source lists remain in local browser storage and are not uploaded to Stumblr.
- Custom RSS/Atom feeds are fetched directly from user-configured hosts after the browser grants host access.
- Stumblr navigates the active tab to third-party webpages selected from local source metadata or cached feed items.

## Permissions Explanation

- `storage`: Saves local preferences, source toggles, feed cache, visited URLs, liked/disliked URLs, blocked domains, domain scores, and last-stumble metadata.
- `tabs`: Reads and updates the active tab for stumbling, thumbs up/down, and block-domain actions.
- Host permissions: Allows Stumblr to fetch the configured RSS/Atom feeds directly from the user's browser. Static URL sources do not require host permissions until the user navigates to them.
- Optional host permissions: Requested only for the specific hosts of custom RSS/Atom feeds added or enabled by the user.

## Manual Testing Before Submission

- Load the unpacked extension from `chrome://extensions`.
- Confirm there are no manifest errors.
- Confirm the popup opens and the Stumble button is visible without scrolling.
- Click Stumble from a normal `https://` tab and confirm the active tab navigates.
- Press `Alt+Shift+S` from a normal `https://` tab and confirm the command stumbles.
- Confirm thumbs up, thumbs down, and block domain target the active tab.
- Open Options, change interests, save, close, and reopen Options to confirm settings persist.
- Select only `pentesting` and confirm results are security/pentesting-tagged.
- Select only `linux` and confirm results are Linux/system-tagged.
- Select only `funny` and confirm results are humor/meme/weird-web tagged.
- Refresh feeds and confirm feed cache updates without service worker errors.
- Run `./scripts/package-extension.sh`.
- Run `./scripts/inspect-package.sh dist/stumblr-<version>-chrome.zip`.
