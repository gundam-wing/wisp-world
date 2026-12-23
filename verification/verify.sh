#!/bin/sh
set -eu
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

spock check worker.spock
node worker.mjs > "$tmp/worker"
spock trace worker.spock "$tmp/worker" --require-all-actions --require-all-fields
spock prove diagnostics.spock --model accounting
spock check diagnostics.spock --model replay
spock trace gen diagnostics.spock --model replay --inputs-only --seed 1 --steps 64 > "$tmp/inputs"
node probe.mjs "$tmp" > "$tmp/trace"
spock check "$tmp/bindings.spock"
spock trace diagnostics.spock --model replay "$tmp/trace" --require-all-actions
