# Changelog

## Unreleased

- Fixed interest filtering so selected interests are a real candidate filter, with off-topic fallback disabled by default.
- Improved popup layout so the Stumble and feedback actions are immediately visible.
- Expanded the local interest list and kept NSFW opt-in with no explicit default sources.
- Added seed validation for duplicate URLs, tag validity, RSS permissions, and NSFW defaults.
- Prepared the 0.1.0 checkpoint for the Chrome MV3 MVP.

## 0.1.0

### Initial MVP

- Added the local-only Stumblr browser extension.
- Added toolbar popup controls for stumble, thumbs up, thumbs down, block domain, and options.
- Added options for interests, chaos, blocked domains, import/export, and reset.
- Added local storage for preferences, visited URLs, feedback URLs, blocked domains, and domain scores.

### RSS/Atom source support

- Added source metadata for static URL and RSS/Atom discovery sources.
- Added local feed refresh and cache support with a default 6-hour TTL.
- Added RSS item link and Atom entry link parsing.
- Added source toggles and manual feed refresh controls to options.

### Popup feedback target detection fix

- Updated thumbs up/down and block domain to prefer the active `http://` or `https://` tab.
- Added fallback to the stored last stumbled URL when the active tab URL is unavailable.
- Added popup feedback-target display and DEBUG troubleshooting notes.
