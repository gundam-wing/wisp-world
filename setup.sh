#!/bin/sh
set -eu
mkdir -p runtime/dist
tmp=$(mktemp runtime/dist/wisp.wasm.XXXXXX)
trap 'rm -f "$tmp"' EXIT
cp vendor/wisp/wisp.wasm "$tmp"
echo "bd40b0d43a523a11e5156ff1d273d15f0a51d579fa53a1cf583ef6c2a4d6c082  $tmp" | sha256sum -c -
python3 limit.py "$tmp"
chmod 644 "$tmp"
mv "$tmp" runtime/dist/wisp.wasm
cp vendor/wisp/COPYING vendor/wisp/NOTICE.txt limit.py runtime/
