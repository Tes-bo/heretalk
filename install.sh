#!/usr/bin/env bash
# Install HereTalk on macOS into ~/Applications/HereTalk.app
set -euo pipefail

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "HereTalk currently supports macOS only." >&2
  exit 1
fi

need() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "Missing dependency: $1" >&2
    exit 1
  fi
}

need node
need npm
need curl

NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
if [[ "$NODE_MAJOR" -lt 22 ]]; then
  echo "Node.js 22+ is required (found $(node -v))." >&2
  exit 1
fi

ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

echo "Installing npm dependencies…"
npm install

echo "Building speech helper and app bundle…"
npm run build:app

DEST_DIR="${HERETALK_APP_DIR:-$HOME/Applications}"
mkdir -p "$DEST_DIR"
APP_SRC="$ROOT/mac/HereTalk.app"
APP_DST="$DEST_DIR/HereTalk.app"
rm -rf "$APP_DST"
mkdir -p "$APP_DST/Contents/MacOS" "$APP_DST/Contents/Resources"
cp "$APP_SRC/Contents/Info.plist" "$APP_DST/Contents/Info.plist"
cp "$APP_SRC/Contents/MacOS/HereTalk" "$APP_DST/Contents/MacOS/HereTalk"
chmod +x "$APP_DST/Contents/MacOS/HereTalk"

# Bundle a runnable copy of the project next to the launcher.
rsync -a --delete \
  --exclude node_modules \
  --exclude .git \
  --exclude mac/HereTalk.app \
  "$ROOT/" "$APP_DST/Contents/Resources/heretalk/"
mkdir -p "$APP_DST/Contents/Resources/heretalk/mac"
rsync -a "$ROOT/mac/HereTalkSTT.app" "$APP_DST/Contents/Resources/heretalk/mac/"
(
  cd "$APP_DST/Contents/Resources/heretalk"
  npm install --omit=dev
)

# Point the launcher at the bundled copy.
cat > "$APP_DST/Contents/MacOS/HereTalk" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../Resources/heretalk" && pwd)"
export HERETALK_OPEN=1
cd "$ROOT"
exec /usr/bin/env node src/index.mjs --open
EOF
chmod +x "$APP_DST/Contents/MacOS/HereTalk"
codesign --force --deep -s - "$APP_DST" 2>/dev/null || true

echo
echo "Installed: $APP_DST"
echo "Open it from Finder, or run: open \"$APP_DST\""
echo "Optional better TTS: pipx install edge-tts"
echo "Kiro users also need: brew install --cask kiro-cli && kiro-cli login"
