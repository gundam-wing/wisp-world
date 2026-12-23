# Worker lifecycle

Run from the repository root with Node 24 and Spock 0.20.0.

```sh
npm install --prefix /tmp/wisp-tools spock-cli@0.20.0
export PATH="/tmp/wisp-tools/node_modules/.bin:$PATH"
node --test live.test.mjs
spock check verification/worker.spock
node verification/worker.mjs > /tmp/worker.jsonl &&
  spock trace verification/worker.spock /tmp/worker.jsonl --require-all-actions --require-all-fields
```

Spock explores four reachable states (cold, starting, running and warm).
The invariants require at most one worker, a worker for every pending request,
and handlers and exactly one deadline while pending. Source must have been
sent precisely when the execution timer is active.

The harness runs the real live.js with a fake Worker and timers in a standalone
process. It logs observations after promise callbacks run. Result and source
rejection both map to reply and retain the worker. Worker errors, unreadable
messages, early results and duplicate readiness map to failure. Both deadlines,
failure and cancellation discard the worker. Each scenario ends cold without
reloading live.js. The trace checks 32 observations including initialization.

The model explores all sequences of its abstract actions. The harness checks
selected concrete sequences with one request slot and synchronous rejection
of concurrent calls. It assumes serialized browser callbacks, delivery through
currently installed handlers and the worker.js message shapes. A timeout is an
input event. These checks do not establish real-time progress, browser isolation,
or safety against forged replies from a reused worker.
