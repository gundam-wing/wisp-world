#!/bin/sh
set -eu
mkdir -p runtime/dist
cd runtime
while read -r hash file; do
  curl -fsSL "https://mbrock.github.io/wisp/$file" -o "$file.tmp"
  echo "$hash  $file.tmp" | sha256sum -c -
  python3 ../limit.py "$file.tmp"
  mv "$file.tmp" "$file"
done <<'HASHES'
bd40b0d43a523a11e5156ff1d273d15f0a51d579fa53a1cf583ef6c2a4d6c082  dist/wisp.wasm
HASHES
