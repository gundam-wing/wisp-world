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

spock prove gpu/accounting.spock
spock check gpu/machine.spock --model small
node gpu/replay.mjs "$tmp" > "$tmp/gpu"
spock trace gpu/machine.spock --model backend "$tmp/gpu" --require-all-actions
for trace in "$tmp"/mutant-*.jsonl; do
  if spock trace gpu/machine.spock --model backend "$trace" > "$tmp/out" 2>&1; then
    echo "Missed mutation $trace" >&2
    exit 1
  fi
  last=$(awk 'END {print NR}' "$trace")
  grep -F "matches line $last " "$tmp/out" >/dev/null &&
    grep -F 'accepted = false' "$tmp/out" >/dev/null || { cat "$tmp/out"; exit 1; }
  echo "Detected ${trace##*/}"
done

spock prove gpu/ssa_accounting.spock
spock check gpu/ssa.spock --model small
node gpu/ssa.mjs "$tmp" > "$tmp/ssa"
spock trace gpu/ssa.spock --model backend "$tmp/ssa" --require-all-actions
for trace in "$tmp"/ssa-mutant-*.jsonl; do
  if spock trace gpu/ssa.spock --model backend "$trace" > "$tmp/out" 2>&1; then
    echo "Missed SSA mutation $trace" >&2
    exit 1
  fi
  last=$(awk 'END {print NR}' "$trace")
  grep -F "matches line $last " "$tmp/out" >/dev/null &&
    grep -F 'accepted = false' "$tmp/out" >/dev/null || { cat "$tmp/out"; exit 1; }
  echo "Detected ${trace##*/}"
done

spock check gpu/cave.spock
node gpu/cave.mjs > "$tmp/cave"
spock trace gpu/cave.spock "$tmp/cave" --require-all-actions
