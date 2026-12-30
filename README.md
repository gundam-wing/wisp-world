# Wisp World

A live, browser-native **Lisp-to-WGSL procedural world engine** with dual-instance WebAssembly isolation, write-once SSA DAG compilation, multi-pass HDR WebGPU raymarching, live 2D GPU artificial life / fluid simulation, procedural WebAudio soundscapes, and an interactive Live Wisp Studio.

## Highlights

- **Six Live Procedural Worlds** — switchable instantaneously via the **Worlds** gallery (`G`) or `?world=<id>`:
  - **Caldera** (`caldera`) — Volcanic twilight lake, Musgrave ridged peaks, drifting sun-lit clouds, and living watershed flora/erosion simulation.
  - **Obsidian** (`obsidian`) — Fluted basalt sea cave with animated falling drips, 9-point shallow-water impact ripples, oil-on-obsidian thin-film iridescence, ceiling caustics, and GPU-synced Minnaert drip acoustics.
  - **Aether** (`aether`) — Nested non-Euclidean $\mathbb{H}^3$ `{4,3,5}` Poincaré ball arches enclosing a 4D $\mathbb{S}^3$ braided Hopf fibration beneath a geomagnetic Aurora Borealis and blackbody starfield.
  - **Abyssal** (`abyssal`) — Schoen Gyroid triply-periodic minimal surface coral cathedral driven by a real-time 2D **Lenia** continuous cellular automaton bioluminescent reef.
  - **Heliostat** (`heliostat`) — Polar-repeated Menger sponge solar observatory framing a dispersive chromatic crystal prism in golden-hour volumetric god rays.
  - **Solstice** (`solstice`) — 120-fold icosahedral geodesic & KIFS desert temple over a live **Gray-Scott** reaction-diffusion coral canyon with bismuth thin-film iridescence and optional Thurston $\mathrm{Nil}$ helical light bending.
- **Editable Optimizing Lisp Compiler (`lisp/compiler.wisp`, `lisp/library.wisp`)** — 55 GPU primitives (`lisp/primitives.wisp`), zero-cost strict compile-time semantic units (`m`, `deg`, `rad`, `turns`, `sec`, `pct`, `freq`/`rad/m`, `rate`/`rad/s`, `count`, `unitless`), pinpoint type & unit diagnostics, exact rational constant folding, algebraic simplification, Szalinski SDF transform fusion, and exact DAG in-degree common-subexpression elimination (CSE) into bounded write-once SSA registers (`tee`, `v0`–`v7`).
- **Dual-Wasm Defense-in-Depth & Single-Source Manifest (`worker.js`, `backend.wisp`, `runtime.js`, `controls.js`)** — Untrusted Lisp compiler and trusted WGSL verifier run in two separate 64 MiB Wasm linear memories; no user string ever enters WGSL. A single declarative [`controls.js`](./controls.js) manifest drives validation, GPU uniform packing, audio, and Studio Tune/Bake controls. Preserves all Spock formal verification invariants.
- **Multi-Pass HDR WebGPU Pipeline (`gpu.js`, `scene.wgsl`, `sim2d.wgsl`, `post.wgsl`)** — Enhanced Sphere Tracing (Keinert over-relaxation + adaptive $\omega$ + Galin braking + 4-step bisection + 2-layer cone AA), 6-step Nishita + Hillaire physical atmosphere, GGX PBR + Belcour-Barla thin-film iridescence + single-march chromatic dispersion, Lipschitz-calibrated AO, Aaltonen soft shadows, 2-tap SSS, Dual Kawase bloom, and Troy Sobotka Minimal AgX tone mapping with TPDF IGN dithering.
- **CSP-Clean Procedural WebAudio (`audio.js`)** — Zero external audio assets: Just Intonation `PeriodicWave` harmonic drones, Chowning FM bells, Karplus-Strong + Thiran waveguides, and exact GPU-synced 3D spatialized Minnaert + modal water drips.
- **Live Wisp Studio (`studio/`)** — Syntax-highlighted Lisp editor with unit accents, rainbow parentheses, cursor-aware live signature/unit/cost hint bar, searchable `+ Ref` primitive/unit quick-insert palette, pinpoint error-line highlighting, `Alt+↑/↓` numeric scrubbing, 1-click recipes, **⚡ X-Ray** compiler pipeline & SSA bytecode inspector, **🎛 Tune** live uniform sliders with *Bake to Wisp*, **Tour** cinematic autopilot, **Snap** PNG export, and compressed `#s=` URL sharing.

## Quick Start

```sh
sh setup.sh
python3 -m http.server 8111 --bind 127.0.0.1
```

Open `http://127.0.0.1:8111` in a WebGPU-enabled browser. See [GUIDE.md](./GUIDE.md) for the full language reference, controls, and verification suite.

## Tests & Verification

```sh
node verification/wasm.test.mjs
node shader.test.mjs
node manifest.test.mjs
node compiler.test.mjs
node live.test.mjs
sh verification/verify.sh   # with spock-cli@0.20.0 on PATH
```