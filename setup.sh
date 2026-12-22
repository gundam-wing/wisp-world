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
c31cba73f4afb93765541d852c4af5bc969e728a5ff8e9eed42b28043c8c1725  dist/wisp.wasm
HASHES
