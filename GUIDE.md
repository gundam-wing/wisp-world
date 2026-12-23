# Caldera

Run `sh setup.sh`, then `python3 -m http.server 8111 --bind 127.0.0.1` from the repository root on Linux with Python 3 and sha256sum. Open http://127.0.0.1:8111 in a WebGPU browser. The header shows the renderer and simulation step count. Use localhost or HTTPS. Drag to pan, change seed to regenerate mountains, or pause time while editing.

## World programs

Choose λ Edit and press Ctrl or Cmd + Enter to run. Old raw GLSL strings are no longer supported. Define four zero-argument functions. Terrain returns a scalar, sky returns the upper sky color, relief and tide return Wisp integer percentages from 0 to 200. For example, try these moving peaks and pulsing sky.

```lisp
(defun pulse (speed)
  (add (div 1 2) (mul (div 1 2) (sin (div "t" speed)))))

(defun terrain ()
  (mix (ridge "x") (noise (mul 3 "x")) (pulse 4)))

(defun sky ()
  (blend (rgb 0 0 0) (rgb 0 (div 1 2) 1) (pulse 6)))

(defun relief () (* 2 55))
(defun tide () 65)
```

Ordinary Wisp calculations run when you submit. Shader constructors build vectors describing GPU calculations. For instance, (mul 2 "x") generates per-pixel multiplication. Inputs are "x" (horizontal position), "t" (seconds) and integers 0–10000. Use (div 1 4) for fractions and (sub 0 1) for negative numbers.

| Constructors | Inputs | Result |
| --- | --- | --- |
| sin, cos, gpu-abs, gpu-floor, fract, ridge, noise | scalar | scalar |
| add, sub, mul, div, gpu-min, gpu-max | two scalars | scalar |
| mix | two scalars and interpolation amount | scalar |
| point | two scalars | vec2 |
| gpu-length | vec2 | scalar |
| dot | two vec2 values | scalar |
| rgb | three scalars | color |
| blend | two colors and interpolation amount | color |

Division clamps the magnitude of near-zero denominators to 0.0001, preserving negative signs. Sky channels are clamped to 0–1. Arithmetic can still overflow. The compiler limits expression depth to 16 and total cost to 96 nodes with extra charges for ridge and noise.

## Living landscape

WebGPU runs a fixed compute pass followed by the landscape render pass. The editor exposes four scalar rules. Try changing the weather rule in caldera.wisp to `(defkernel weather 1)` for sustained rain, then to `(defkernel weather 0)` to dry out the slopes. The same noise, scalar and vector constructors used by terrain are available here.

| Rule | Effect of a higher result |
| --- | --- |
| weather | More rain and mist |
| erosion | Faster loss of ridge height |
| growth | Faster spread of green vegetation when water is available |
| adaptation | A shift toward vegetation that favors wet conditions |

All rules sample the previous step. In addition to "x" and "t", kernels can read "rain" (local moisture), "water" (neighbor average including this cell), "wear" (accumulated erosion), "slope", "plants" (biomass), "trait" (moisture preference) and "offspring". Every 80 steps, offspring inherits the preference of the most abundant local population plus a small seeded mutation. At other steps it equals the current preference. The shipped growth rule favors plants adapted to local moisture and the erosion rule gives planted slopes protection. This is a stylized simulation on six periodic strips, each 16 terrain units wide. Selection changes population traits within the editable rules. It never rewrites source.

Rule results are clamped to 0–1. All four rules share a separate 96-unit budget and the same depth limit as rendering. The host fixes the dispatch at 16 × 6 workgroups of 64 cells, at most 20 steps per second. Two 96 KiB storage buffers alternate reads and writes. Live recompilation replaces both pipelines together and preserves cells. Pause freezes the simulation. New seed clears the buffers. State lasts only for the current GPU session.

On software WebGPU adapters, frames pass through a readback buffer for display. Hardware adapters present directly to the WebGPU canvas. If WebGPU is unavailable or the device is lost, the WebGL 2 fallback renders the procedural landscape without the simulation. Append `?webgl` to force this path.

## Editing the language

The file picker switches between four in-memory buffers. Run evaluates all four in order. Restart heap clears bindings and reruns all current edits. Reset all discards every edit and starts a new heap.

1. **lisp/compiler.wisp** defines the defprimitive macro, checks expression types, removes redundant multiplication by one and addition of zero, then emits postfix instructions.
2. **lisp/primitives.wisp** declares constructors. Each signature lists the result first, followed by operand types. For example, `(defprimitive scale (a b) (scalar scalar scalar) "mul")` creates an alias for multiplication.
3. **lisp/library.wisp** defines wave, pulse and a turbulence macro using the constructors. Add functions and macros here.
4. **worlds/caldera.wisp** supplies the terrain, sky and numeric controls.

Try replacing `(ridge "x")` in Caldera with `(turbulence "x")`. Edit the second octave in library.wisp and run again. To try a compiler change, edit the final compile-world function to emit 77 instead of (relief). Reset all restores the shipped program.

The editable Wisp compiler emits separate terrain and sky instruction vectors and two percentages. For example, `(mul (sin "t") 2)` emits `["t","sin",2,"mul"]`. A second Wisp instance loads only backend.wisp. It checks each stack operation, type, cost and final stack shape independently and emits expressions in the common subset of WGSL and GLSL. The backend is deliberately absent from the editor. Extending the language with existing instructions needs only Lisp edits. A new GPU opcode still requires trusted host support. Wisp controls shader expressions within the fixed landscape.wgsl and landscape.glsl templates.

## Isolation and limits

One worker instantiates the same compiled Wasm module twice with separate memories and host imports. runtime.js decodes the world output, then reconstructs integers, byte strings and quoted lists in the backend heap. Guest text never enters the trusted reader. The JavaScript host passes validated output to WebGPU or WebGL 2. Host imports trap except for diagnostic writes captured in a 512-byte buffer. There is no JS object bridge. Setup caps Wasm linear memory at 64 MiB per instance (128 MiB combined maximum). Source is limited to 8192 UTF-16 units per file, evaluation to 8 million steps per call and worker startup to 30 seconds and execution to four seconds per request. The bounded result decoder accepts only integers, short strings and small vectors. No user source is spliced into shader source.

Runs share Wisp definitions. Deleting a definition from a buffer does not unbind it until Restart heap or Reset all. Failed shader validation keeps the previous view but can change definitions. Validation errors preserve both heaps. Worker failures discard both heaps. Reset starts a clean worker with the example. Reload clears the session.

This is defense in depth for local experiments. The worker shares the page origin. The page CSP does not govern the worker script's own network access. The memory limit excludes browser and GPU allocations. Shader compilation and rendering still run on the browser graphics stack. Use a dedicated origin with restrictive response headers and independent security review before hosting arbitrary third-party programs.

## Dependencies and tests

Setup runs offline. It checks the SHA-256 of the bundled Wisp binary before applying the memory cap to a temporary copy. See [runtime provenance](vendor/wisp/NOTICE.txt). To upgrade, review the upstream source and update the binary, notice, license and checksum together. Run setup, the Node tests and the Chromium smoke test before merging. [Wisp](https://github.com/mbrock/wisp) uses AGPL-3.0-or-later. Review licensing and corresponding source obligations before distribution or hosting.

After setup, run `node shader.test.mjs && node compiler.test.mjs && node live.test.mjs` with Node 22.12+ for compiler tests. With Playwright installed and the local server running, run `node smoke.cjs` for WebGL and `node gpu-smoke.cjs` for software WebGPU integration tests. The latter reads the simulation buffers, runs a generation, and forces device loss. Set CHROMIUM to use a system browser.

The page CSP keeps WebAssembly compilation off the main thread. When setting HTTP headers, allow the worker script to compile Wasm with `script-src 'self' 'wasm-unsafe-eval'` and fetch local assets with `connect-src 'self'`. Keep the document policy separate.
