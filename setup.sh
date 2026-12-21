#!/bin/sh
set -eu
mkdir -p runtime/lib runtime/dist
cd runtime
while read -r hash file; do
  curl -fsSL "https://mbrock.github.io/wisp/$file" -o "$file.tmp"
  echo "$hash  $file.tmp" | sha256sum -c -
  mv "$file.tmp" "$file"
done <<'HASHES'
767d263e2ae7cf05c738f019dd96437bf6cc5ad8a6ae2265d5b5634b54b85189  lib/idom.js
ad54f1a10543bf0489a6b45017b5a8025c9c0d0855269c8a8816182547f8c724  wisp.js
76ebae7b0cfd1099b4d8a4f13a4a30112742cfaeeabd3869f147a8be5a75d6fc  wasi.js
b8965c7859d3d24818560e2b864cadb8d2937a0836937d3e02c0e9420297f287  dist/wisp.wasm
HASHES
