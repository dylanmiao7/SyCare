#!/bin/sh
set -eu
target="${1:?Provide a temporary build directory}"
mkdir -p "$target"
node_modules/.bin/esbuild server/family-neon.js --bundle --platform=node --format=esm --minify \
 --banner:js="import {createRequire} from 'node:module';const require=createRequire(import.meta.url);" --outfile="$target/index.mjs"
(cd "$target" && zip -q family.zip index.mjs)
