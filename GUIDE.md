# Wisp World Guide

Run `sh setup.sh`, then `python3 -m http.server 8111 --bind 127.0.0.1` from the repository root on Linux with Python 3 and `sha256sum`. Open `http://127.0.0.1:8111` in a WebGPU browser. The header shows the renderer, simulation step count, and live FPS/resolution telemetry. Use `localhost` or HTTPS. WebGPU starts in 3D; switch to **2D** for the panorama and drag to pan.

## Showcase Worlds

Press **Worlds ▾** (`G`) to open the live Gallery modal, click the quick-switch pill in the header, or navigate directly via `?world=<id>`:

| World | Query | Geometry & Mathematics | 2D GPU Simulation | Atmosphere & Optics |
| --- | --- | --- | --- | --- |
| **Caldera** | `./` | Smooth-unioned arches, torus rings, Musgrave ridged peaks | 1D living watershed (rain, erosion, plants, adaptation) | Sunset sky, drifting clouds, god rays |
| **Obsidian** | `?world=obsidian` | Fluted basalt `vault` + falling `drips` | Mode 0: 9-point isotropic shallow-water ripples + curl mist | Oil-on-obsidian thin-film iridescence, ceiling caustics |
| **Aether** | `?world=aether` | Nested $\mathbb{H}^3$ `{4,3,5}` `poincare` ball + 4D $\mathbb{S}^3$ braided `hopf` fibration | Mode 0: resonant water mirror | Night blackbody starfield + geomagnetic Aurora Borealis |
| **Abyssal** | `?world=abyssal` | Schoen `gyroid` TPMS coral cathedral + `shell` | Mode 2: Continuous **Lenia** bioluminescent reef | Deep pelagic teal fog, subsurface scattering, chromatic caustics |
| **Heliostat** | `?world=heliostat` | `polar-repeat` `menger` sponge observatory + dispersive `octahedron` prism | Mode 0: reflecting basin | Golden-hour god rays, single-march chromatic dispersion |
| **Solstice** | `?world=solstice` | 120-fold `icosa-fold` geodesic + `kifs` fractal monolith | Mode 1: **Gray-Scott** reaction-diffusion coral canyon | Bismuth thin-film iridescence, alien twilight, Thurston $\mathrm{Nil}$ curvature |

## Live Wisp Studio & Controls

- **Flight & Camera**: Drag to look around; `WASD` to fly, `Q`/`E` to descend/ascend, `Shift` to boost, scroll to step forward/back. Click camera bookmark chips above the title, press **Home** to reset, or press **Tour** (`T`) for a cinematic autopilot orbit.
- **Audio & Capture**: Press **Sound** (`M`) for a 100% procedural WebAudio soundscape (Just Intonation drones, Chowning FM bells, Karplus-Strong harp, and GPU-synced 3D spatialized Minnaert drips). Press **Snap** (`Shift+P`) to save a PNG screenshot, **Share** to copy a compressed `#s=` URL of your edits, or **Pure** (`H`) for distraction-free art mode.
- **λ Code Tab (`λ Edit`)**: Transparent live editor with syntax highlighting (including mint-accented semantic units), rainbow parentheses, live balance indicator, `Alt+↑/↓` numeric scrubbing, cursor-aware **live signature / unit / cost hint bar**, searchable **`+ Ref` quick-insert palette** (primitives, units, combinators, controls), **pinpoint error-line highlighting**, **Auto-run** toggle, and 1-click Lisp geometry recipes. Press `Ctrl`/`Cmd + Enter` to compile.
- **⚡ X-Ray Tab**: Live compiler telemetry showing the full `Wisp → Strict Units & Types → DAG CSE → Trusted SSA → WGSL → WebGPU` pipeline, compile time in milliseconds, per-channel budget gauges (cost, depth, SSA locals), interactive bytecode tape with highlighted `tee`/`v0..v7` SSA registers, FPS sparkline, and full assembled WGSL inspection/copy.
- **🎛 Tune Tab**: Live 60fps uniform sliders (`Relief`, `Tide`, `Metalness`, `Iridescence`, `Sky Haze`, `God Rays`, `Fog`, `Exposure`, `Curvature Nil`) driven by the single-source [`controls.js`](./controls.js) manifest, playback clock speed (`0.25×`–`2×`), **+1 Step** single-stepping, and **Bake sliders into Wisp** to write your tuned values directly back into the Lisp source.

## Extended World Controls

Every world can override these integer functions from `lisp/library.wisp`. The single-source manifest in [`controls.js`](./controls.js) drives `worker.js` range validation, `gpu.js` uniform packing (`Frame` / `ExtControls`), `audio.js`, and the Studio Tune/Bake controls (verified for parity by `manifest.test.mjs`):

| Group | Function | Default | Range | Effect |
| --- | --- | ---: | --- | --- |
| Environment | `ground-enabled`, `metalness`, `sky-haze`, `impact-rings` | 1, 0, 0, 0 | 0–1 / 0–100 | Terrain toggle, metallic reflection, sky tint, drip rings |
| Material / Optics | `roughness`, `iridescence`, `film-thickness`, `emission`, `transmission`, `clearcoat` | 48, 0, 380, 0, 0, 0 | 0–100 / 0–1200 nm | GGX roughness, Belcour-Barla thin-film iridescence & nm thickness, emissive glow, Snell chromatic refraction, dielectric clearcoat |
| Atmosphere | `sky-mood`, `fog-density`, `god-rays`, `caustics`, `curvature`, `exposure` | 0, 45, 55, 60, 0, 100 | 0–6 / 0–100 / 50–200 | Sky preset (`0` sunset, `1` dawn, `2` storm, `3` alien, `4` aurora, `5` abyss, `6` sanctuary), height fog, volumetric shafts, water caustics, Thurston $\mathrm{Nil}$ curvature, AgX exposure |
| 2D Compute Sim | `sim-mode`, `sim-steps`, `reef-relief`, `biolum` | 0, 1, 0, 0 | 0–3 / 1–6 / 0–100 | `0` shallow-water ripples, `1` Gray-Scott coral, `2` Lenia reef, `3` canyon erosion; substeps, 3D extrusion, bioluminescent glow |
| Procedural Audio | `audio-root`, `audio-scale`, `audio-density`, `audio-timbre` | 38, 0, 45, 25 | 24–72 / 0–5 / 0–100 | MIDI root note, JI scale (`0` Lydian .. `5` Harmonic), chime/drip activity, woody harp → crystalline FM timbre |

## Lisp Shader Language, Semantic Units & Primitives

Ordinary Wisp runs at submit time; GPU constructors emit typed postfix bytecode verified by `backend.wisp`. Inputs are `"x"`, `"t"` (`time`), and integers `0..10000` (with `"p"` in 3D `scene`/`material` and `ratio` kernel channel inputs in `defkernel`). The compiler (`lisp/compiler.wisp` + `lisp/library.wisp`) runs **strict compile-time semantic unit checking** before erasing unit tags (zero GPU cost), followed by exact rational constant folding, algebraic identities, transform fusion (`translate`/`rotate-y`), and DAG CSE into write-once SSA locals (`tee`, `v0`–`v7`).

| Category | Primitives & Constructors (`lisp/primitives.wisp`, `lisp/library.wisp`) |
| --- | --- |
| Zero-Cost Semantic Units | `m` (`dist`), `deg`/`rad`/`turns` (`angle`), `sec` (`time`), `pct`/`ratio` (`ratio`), `freq`/`rad/m` (`1/m`), `rate`/`rad/s` (`1/s`), `count`, `unitless` |
| Scalar math & noise | `add`, `sub`, `mul`, `div`, `sin`, `cos`, `gpu-abs`, `gpu-floor`, `fract`, `gpu-min`, `gpu-max`, `mix`, `exp`, `clamp`, `smoothstep`, `bell`, `ridge`, `noise` |
| 2D / Color | `point`, `gpu-length`, `dot`, `rgb`, `blend` |
| 3D Coords & Noise | `vec3`, `coord-x`, `coord-y`, `coord-z`, `gyroid-noise`, `fbm3`, `voronoi3` |
| Domain Transforms & Folds | `translate`, `rotate-x`, `rotate-y`, `rotate-z`, `twist`, `bend`, `polar-repeat`, `repeat`, `mirror-fold`, `plane-fold`, `octa-fold`, `icosa-fold`, `twist-fold` |
| Primitives, Fractals & Non-Euclidean | `sphere`, `box`, `torus`, `octahedron`, `capsule`, `vault`, `drips`, `gyroid`, `schwarz-p`, `kifs`, `menger`, `apollonian`, `poincare`, `hopf`, `kleinian` |
| CSG & SDF Modifiers | `union`, `cut`, `intersect`, `smooth-union`, `smooth-cut`, `smooth-intersect`, `chamfer-union`, `stairs-union`, `shell`, `pipe`, `round-sdf`, `relax-sdf` |

Dimensional rules include `dist * rad/m → angle`, `time * rad/s → angle`, `q / q → ratio`, `q * ratio → q`, and strict rejection of mismatched units (such as passing `"t"` directly to `sin`, mixing `dist` and `angle` in `add`, or passing raw `coord-y` metres to `rgb`).

Helper combinators in `lisp/library.wisp` include `wave`, `pulse`, `turbulence`, balanced `union-all`, `with-shift`, `with-spin-y`, `with-twist`, and `with-smooth`.

## Rendering, Simulation & Budgets

- **Trusted Budgets**: The canonical `backend` shares `96` units across `terrain` + `sky`; `kernel-backend` shares `96` units across the four 1D ecological kernels; `scene-backend` budgets `192` (`scene`), `96` (`material`), `48` (`sun-direction`), and `24` (`sun-power`). All channels emit canonical WGSL function bodies (`[let v0..vK;] return <expr>;`), enforce expression depth `<= 16`, and cap write-once SSA locals at `8` (`v0`–`v7`) so generated WGSL stays linear in bytecode size.
- **Multi-Pass HDR Pipeline**: `gpu.js` renders 3D scenes to an `rgba16float` HDR buffer using Enhanced Sphere Tracing (Keinert over-relaxation + adaptive $\omega$ + Galin braking + 4-step bisection + 2-layer cone AA), runs ping-pong `rgba16float` 2D compute passes (`sim2d.wgsl`), and composites Karis-filtered Dual Kawase bloom, Troy Sobotka Minimal AgX tone mapping, optical vignette, and TPDF IGN dithering (`post.wgsl`).
- **Software Adapters**: On software WebGPU adapters, frames pass through a readback buffer for display (`600px` cap); hardware adapters present directly (`1080px` 3D / `1400px` 2D).

## Isolation, Provenance & Tests

One worker instantiates the reviewed, SHA-256-pinned Wisp Wasm binary twice with separate 64 MiB linear memories (`128 MiB` max combined) and trapping host imports (except a 512-byte diagnostic buffer). Source files are capped at `8192` UTF-16 units per buffer, evaluation at 8 million steps per call, startup at 30 s, and requests at 4 s. No untrusted source string is ever spliced into WGSL.

[Wisp](https://github.com/mbrock/wisp) is licensed under AGPL-3.0-or-later; see `vendor/wisp/NOTICE.txt`.

Run the full Node test suite and Spock 0.20.0 formal verification suite after `sh setup.sh`:

```sh
node verification/wasm.test.mjs
node shader.test.mjs
node manifest.test.mjs
node compiler.test.mjs
node live.test.mjs
sh verification/verify.sh
```

With Playwright and the local server on port `8111`, run `node smoke.cjs` and `node gpu-smoke.cjs` (set `CHROMIUM` to use a system browser).
