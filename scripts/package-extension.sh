#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
EXTENSION_DIR="$ROOT_DIR/extension"
DIST_DIR="$ROOT_DIR/dist"

cd "$ROOT_DIR"

node --check extension/background.js
node --check extension/popup.js
node --check extension/options.js
node --check extension/feed-utils.js

if [[ -f scripts/validate-seeds.js ]]; then
  node scripts/validate-seeds.js
fi

if [[ -f scripts/source-coverage.js ]]; then
  node scripts/source-coverage.js
fi

if [[ -f scripts/validate-source-pack.js && -f scripts/fixtures/source-pack-valid.json ]]; then
  node scripts/validate-source-pack.js scripts/fixtures/source-pack-valid.json
fi

VERSION="$(node -e 'const fs = require("fs"); const manifest = JSON.parse(fs.readFileSync("extension/manifest.json", "utf8")); process.stdout.write(manifest.version);')"
ZIP_PATH="$DIST_DIR/stumblr-${VERSION}-chrome.zip"

mkdir -p "$DIST_DIR"
rm -f "$ZIP_PATH"

(
  cd "$EXTENSION_DIR"
  zip -qr "$ZIP_PATH" . \
    -x ".git/*" \
    -x "node_modules/*" \
    -x "dist/*" \
    -x "scripts/*" \
    -x "README.md" \
    -x "DEBUG.md" \
    -x "*.log" \
    -x "*.tmp" \
    -x "*~" \
    -x ".DS_Store" \
    -x "*/.DS_Store" \
    -x "Thumbs.db" \
    -x "*/Thumbs.db"
)

SIZE="$(wc -c < "$ZIP_PATH" | tr -d ' ')"
echo "Package: $ZIP_PATH"
echo "Size: ${SIZE} bytes"
