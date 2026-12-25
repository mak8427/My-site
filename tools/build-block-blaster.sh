#!/bin/sh
set -eu
ROOT="$(cd "$(dirname "$0")/../block-blaster" && pwd)"

# 1. Build Rust core to wasm32-unknown-unknown
cd "$ROOT/rust"
cargo build --target wasm32-unknown-unknown --release
mkdir -p "$ROOT/dist"
cp target/wasm32-unknown-unknown/release/block_blaster_core.wasm "$ROOT/dist/block_blaster_core.wasm"

# 2. Bundle client JS with esbuild
cd "$ROOT"
ESBUILD=""
if [ -n "${NODE_PATH:-}" ] && [ -x "$NODE_PATH/.bin/esbuild" ]; then
  ESBUILD="$NODE_PATH/.bin/esbuild"
elif [ -x "$ROOT/../../.test/node_modules/.bin/esbuild" ]; then
  ESBUILD="$ROOT/../../.test/node_modules/.bin/esbuild"
elif command -v esbuild >/dev/null 2>&1; then
  ESBUILD="$(command -v esbuild)"
else
  temp=$(mktemp -d)
  trap 'rm -rf "$temp"' EXIT
  npm install --prefix "$temp" --no-audit --no-fund esbuild@0.28.2
  ESBUILD="$temp/node_modules/.bin/esbuild"
fi

"$ESBUILD" app.js --bundle --format=esm --minify --outfile=dist/app.js
ls -lh dist/app.js dist/block_blaster_core.wasm
