#!/usr/bin/env bash
# Registers the native messaging host with Google Chrome.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ID="$(node "$ROOT/scripts/ext-id.js")"
chmod +x "$ROOT/host/host.js"
DIR="$HOME/.config/google-chrome/NativeMessagingHosts"
mkdir -p "$DIR"
OUT="$DIR/com.chessreview.stockfish.json"
cat > "$OUT" <<JSON
{
  "name": "com.chessreview.stockfish",
  "description": "Stockfish bridge for Game Review",
  "path": "$ROOT/host/host.js",
  "type": "stdio",
  "allowed_origins": ["chrome-extension://$ID/"]
}
JSON
echo "Wrote $OUT (extension id $ID)"
