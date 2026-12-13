#!/bin/sh
# Optional. Deployment uses the bundled, locally hosted module.
set -eu
cd "$(dirname "$0")/.."
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
npm install --prefix "$temp" --no-audit --no-fund three@0.187.0 esbuild@0.28.2
NODE_PATH="$temp/node_modules" "$temp/node_modules/.bin/esbuild" tools/satellite.js --bundle --format=esm --minify --supported:template-literal=false --splitting --chunk-names="[name]-[hash]" --outdir=assets/orbit
cp "$temp/node_modules/three/LICENSE" assets/orbit/three-LICENSE.txt
