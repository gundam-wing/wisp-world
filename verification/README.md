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

## Assembled WASM

Run `sh setup.sh && node verification/wasm.test.mjs` with Node 22.12+.
The Pages build runs this check before packaging. Setup pins the vendored input.
The test compiles and pins the patched output that worker.js loads. On upgrades,
review the import list, memory section and binary changes before updating the
expected SHA-256 from `sha256sum runtime/dist/wisp.wasm`.

The static checks require exactly the listed function imports and one defined,
unshared wasm32 memory capped at 1024 pages (64 MiB). The test observes two real
runtime.js instantiations, calls each non-diagnostic binding with no arguments
to check the denial path, and grows one memory to its limit while checking the
other stays unchanged. The two WASI write functions are exceptions for diagnostics.

These are artifact checks and runtime probes independent of Spock. They do not
prove the bindings safe for all arguments, bound browser or GPU allocations,
or verify interpreter semantics.

## Spock experiment on the host boundary

With Spock 0.20.0 on PATH, run `sh setup.sh && sh verification/verify.sh`.
This includes the worker checks. Spock runs locally, separately from the
dependency-free artifact tests in Pages.

* **Capabilities.** probe.mjs reads the pinned module's import names and calls
  each real binding once. The template fixes the policy independently of the
  observed normal returns. Making dom.get return normally produces a one-call
  counterexample. With constant probe outcomes the passing model has one state.
  A set comparison would suffice here. This cannot detect an effect before a
  throw, or a grant conditional on other arguments or call history.
* **Induction.** diagnostics.spock compares the two copy ranges with the suffix
  of the old buffer concatenated with one successful input vector. N and INDEX
  are arbitrary naturals. The inductive hypothesis depends on neither one, so
  the one-step result applies again with a different length and index. It
  establishes retained length and source position for each retained byte in
  the model, assuming normal copy semantics. Deadlock checking is disabled
  for the safety proof.
* **Finite search.** The replay model fixes INDEX to zero and explores seven
  input sizes, reaching all 513 lengths. Replacing `self.used - keep + INDEX`
  with `INDEX` preserves length but copies the wrong end. Induction failed on
  a hypothetical pre-state. Finite search gave a reachable shortest witness
  of 7 then 511 bytes. Only the last of the original seven should survive.
* **Implementation.** The probe instruments an in-memory copy of runtime.js at
  its return statement to access the bindings, memory and a snapshot of the
  private log. It alternates fd_write and fd_pwrite for the regression above
  and 64 generated inputs. Spock checks observed lengths. Node independently
  compares every retained byte with concatenation and truncation. The same
  prefix-copy fault in JavaScript failed on step two.

The probes call JavaScript directly with valid single-vector writes in a
fresh memory page. They do not establish equivalence for all JavaScript
executions, invalid pointers, partial failures or the WASM interpreter.

## GPU bytecode experiment

The same `sh verification/verify.sh` runs three complementary checks. No
browser or GPU is required. The harness calls the trusted backend directly
in the pinned WASM runtime, bypassing the editable compiler.

1. **Induction** in gpu/accounting.spock checks the operand depth fold in
   consume against one plus the deepest input, and checks conservation of
   96 units across charges and stream boundaries. The one-step proof uses
   arbitrary natural CHILD and COST independent of the invariant, so the
   argument can be applied with different values at each step. This assumes
   successful checks, correct per-op prices and correct placement of resets.
   It does not prove the stack machine or the Wisp source equivalent.
2. **Finite search** in gpu/machine.spock models a stack of scalar or vec2
   expressions carrying depths. Failure persists until finish, which checks
   for one scalar and reserves four units for a fixed RGB sky. The small
   model checks that stack size never exceeds spent cost and the budget
   never goes negative. Only run exhaustive search with `--model small`.
   Varying the small budget on Spock 0.20.0 gave the following state counts.

   | Budget | 4 | 6 | 8 | 10 |
   | --- | ---: | ---: | ---: | ---: |
   | Distinct states | 48 | 272 | 1,470 | 7,618 |

3. **Replay** uses the real 96 units. gpu/replay.mjs enumerates all 4,681
   streams of length zero through four over literal 1, sin, add, point,
   length, ridge, an unknown opcode and kernel-only water. Seven longer
   cases exercise depth 16 vs 17, asymmetric operands, high costs and the
   shared budget. Terrain costing 92 plus sky costing 4 fits exactly. Adding
   one sin stays within depth 16 but exceeds the combined budget. Spock
   receives instruction inputs and observes only acceptance at finish.
   Node separately compares accepted shader text with a reference renderer.

Six in-memory changes to backend.wisp independently weaken operand checks,
final stack shape, depth, ridge cost, variable scope and sky accounting.
Each must turn a rejection into an acceptance and cause Spock to disagree
at finish. These are targeted regression cases, not automatically discovered
bugs. The experiment covers a terrain subset with fixed sky. It leaves
general shader emission, other instructions, kernels, scenes and GPU
execution outside the proof.

### Write-once SSA registers

`gpu/ssa_accounting.spock`, `gpu/ssa.spock`, and `gpu/ssa.mjs` extend the same
inductive + finite + mutation-replay methodology to `backend.wisp`'s write-once
SSA registers (`tee` and `v0`–`v7`):

1. **Induction** in `gpu/ssa_accounting.spock` proves 88/88 obligations across
   arbitrary `CHILD`, `COST`, and `LIMIT <= 192`: `tee` and register reads
   preserve expression depth (`<= 16`), cap locals at `8` (bounding emitted
   WGSL statement count linearly), and conserve the budget.
2. **Finite search** in `gpu/ssa.spock --model small` exhaustively checks 8,792
   distinct states (149,465 transitions) over literals, unary/binary scalar &
   vec2 ops, `tee`, register loads, and scene-only opcodes.
3. **Replay & mutations** in `gpu/ssa.mjs` replays 837 concrete SSA programs
   (including depth-16 vs depth-17 SSA aliasing attempts, vec2 type confusion,
   9-local overflow, balanced 92/93-unit budget boundaries, and scene-scope
   leaks) against the real canonical `backend`, independently verifying exact
   emitted WGSL bodies and `[used, limit, depth, locals]` stats. Six targeted
   in-memory mutations (`ssa-local-cap`, `ssa-depth-reset`, `ssa-type-erase`,
   `ssa-tee-free`, `ssa-load-free`, `ssa-scene-scope`) must each be caught by
   Spock at `finish`.

### Scene shapes (192-unit budget)

`gpu/cave.spock` and `gpu/cave.mjs` model well-typed `vault` (21), `drips`
(27), `poincare` (25), and `hopf` (17) distance pushes and `smooth` (4)
reductions against the canonical 192-unit `scene-backend` shape budget (1,138
distinct states, 3,804 replayed trace states including exact 191/192 boundary
checks). Run `node shader.test.mjs` for full primitive table parity, scope, and
malformed operands.
