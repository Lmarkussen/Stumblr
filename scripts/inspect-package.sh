#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 1 ]]; then
  echo "Usage: $0 path/to/stumblr-<version>-chrome.zip" >&2
  exit 2
fi

ZIP_PATH="$1"

if [[ ! -f "$ZIP_PATH" ]]; then
  echo "Package not found: $ZIP_PATH" >&2
  exit 2
fi

echo "Listing: $ZIP_PATH"
unzip -l "$ZIP_PATH"

LISTING="$(unzip -Z1 "$ZIP_PATH")"

require_entry() {
  local entry="$1"
  if ! grep -Fxq "$entry" <<< "$LISTING"; then
    echo "Missing required package entry: $entry" >&2
    exit 1
  fi
}

reject_entry() {
  local entry="$1"
  if grep -Fxq "$entry" <<< "$LISTING"; then
    echo "Unexpected package entry: $entry" >&2
    exit 1
  fi
}

require_entry "manifest.json"
require_entry "icons/icon16.png"
require_entry "icons/icon32.png"
require_entry "icons/icon48.png"
require_entry "icons/icon128.png"
require_entry "data/seed-sites.json"

reject_entry "extension/manifest.json"

if grep -Eq '(^|/)(\.git|node_modules|dist|scripts)(/|$)' <<< "$LISTING"; then
  echo "Package contains a development directory." >&2
  exit 1
fi

if grep -Eq '(^|/)(README\.md|DEBUG\.md|\.DS_Store|Thumbs\.db)$' <<< "$LISTING"; then
  echo "Package contains a root doc or OS metadata file that should not be bundled." >&2
  exit 1
fi

echo "Package inspection passed."
