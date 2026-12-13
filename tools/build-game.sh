#!/bin/sh
set -eu
cd "$(dirname "$0")/../indovina-il-comune-il-gioco"
if [ -z "${NODE_PATH:-}" ]; then
  temp=$(mktemp -d)
  trap 'rm -rf "$temp"' EXIT
  npm install --prefix "$temp" --no-audit --no-fund three@0.187.0 esbuild@0.28.2
  export NODE_PATH="$temp/node_modules"
fi
rm -rf dist game.js
"$NODE_PATH/.bin/esbuild" app.js --bundle --splitting --format=esm --minify --outdir=dist --entry-names=game --chunk-names='[name]-[hash]'
