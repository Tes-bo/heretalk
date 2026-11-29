#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
APP="$ROOT/mac/HereTalk.app"
CONTENTS="$APP/Contents"
MACOS="$CONTENTS/MacOS"
mkdir -p "$MACOS"
cp "$ROOT/mac/HereTalk-Info.plist" "$CONTENTS/Info.plist"
mkdir -p "$CONTENTS/Resources"
if [[ -f "$ROOT/mac/AppIcon.icns" ]]; then
  cp "$ROOT/mac/AppIcon.icns" "$CONTENTS/Resources/AppIcon.icns"
fi
cat > "$MACOS/HereTalk" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
if [[ -d "$(dirname "$0")/../Resources/heretalk" ]]; then
  ROOT="$(cd "$(dirname "$0")/../Resources/heretalk" && pwd)"
else
  # Dev layout: mac/HereTalk.app/Contents/MacOS -> repo root
  ROOT="$(cd "$(dirname "$0")/../../../.." && pwd)"
fi
export HERETALK_OPEN=1
cd "$ROOT"
if [[ ! -d node_modules ]]; then
  /usr/bin/env npm install
fi
if [[ ! -x mac/HereTalkSTT.app/Contents/MacOS/HereTalkSTT ]]; then
  /usr/bin/env npm run build:stt
fi
exec /usr/bin/env node src/index.mjs --open
EOF
chmod +x "$MACOS/HereTalk"
codesign --force --deep -s - "$APP" 2>/dev/null || true
echo "Built $APP"
