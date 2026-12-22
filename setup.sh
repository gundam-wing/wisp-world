#!/bin/sh
set -eu
mkdir -p runtime/lib runtime/dist
cd runtime
while read -r hash file; do
  curl -fsSL "https://mbrock.github.io/wisp/$file" -o "$file.tmp"
  echo "$hash  $file.tmp" | sha256sum -c -
  python3 ../limit.py "$file.tmp"
  mv "$file.tmp" "$file"
done <<'HASHES'
efd6f5a695f78678ff363d3189baf8a5339dcc3c4a321891659543fe48be1aad  dist/wisp.wasm
HASHES
