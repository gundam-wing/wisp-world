# Caldera

Run `sh setup.sh`, then `python3 -m http.server 8111 --bind 127.0.0.1` from the repository root on Linux with Python 3 and sha256sum. Open http://127.0.0.1:8111 in a WebGPU browser. The header shows the renderer and simulation step count. Use localhost or HTTPS. WebGPU starts in 3D. Switch to 2D for the original panorama and drag to pan.

## Obsidian

Choose **Obsidian** in the header, or open http://127.0.0.1:8111/?world=obsidian.
Both worlds share the WebGPU renderer and 3D flight controls,
including during pause. **New seed** moves the drips. **Home** brings you back
if you fly into a wall. Use **Caldera** to switch back. Switching worlds reloads
the page and discards unsaved edits.

Open **λ Edit** to change the scene. Both new primitives take a vec3 position,
a radius clamped to 2–6, and a scalar clock. Both return a distance field.
`(vault p 4 "t")` forms an inward-facing fluted tunnel (18 units), while
`(drips p 4 "t")` forms hanging stems with falling beads (24 units).
Including their arguments and the smooth union, the default shape costs 54
of 64 units. Replace both clock arguments with `(mul "t" 2)` to double
the geometry speed. The pool uses the original clock for its impact rings.

### Environment controls

Every world can override these functions from lisp/library.wisp. The worker
checks their integer ranges and passes the values as WebGPU uniforms.

| Function | Default | Obsidian | Effect |
| --- | ---: | ---: | --- |
| ground-enabled | 1 | 0 | Set to 0 to hide the hills in 3D |
| metalness | 0 | 100 | Blend polished highlights into the shape and water |
| sky-haze | 0 | 100 | Tint the atmosphere and distance fog with the sky color |
| impact-rings | 0 | 100 | Blend in water rings aligned with the default drip field |

The last three settings are percentages from 0 to 100. Material controls
the metal tint, relief distorts normals and tide sets water roughness.
With ground hidden, the simulation still runs. Obsidian uses the default
zero kernels. The 2D view shows the world's terrain and sky.
Two fixed 76-step ray marches bound work for direct and reflected rays.
The visual effects approximate liquid motion and reflections. Thin silhouettes
can shimmer at grazing angles.

## Exploring 3D

Drag to look around. Fly with WASD, use Q/E to descend or ascend, and hold left Shift to accelerate. Scroll to move or hold the arrow buttons on touchscreens. Home restores the starting camera. Pause freezes time while you explore. Flight has no collision detection.

In caldera.wisp replace the entire scene definition with this hollow arch, then press Run.

```lisp
(defscene scene (p)
  (let ((q (translate p (vec3 0 1 0))))
    (cut (box q (vec3 3 3 1))
         (sphere q 2))))
```

The scene returns a signed distance field. The point p is a vec3 in world space. Translate takes a point and offset vector, rotate-y takes a point and angle in radians. Sphere takes a point and radius, box takes a point and half-extents, torus takes a point, ring radius and tube radius. Union, cut and intersect combine two distances. Smooth-union takes an extra smoothing width. Use lowercase names as shown in the shipped example. Material returns an RGB color at each surface point. Use (coord-x p), (coord-y p) and (coord-z p) in scene and material expressions to read world coordinates. For example, (defun material (p) (rgb 1 (fract (coord-y p)) 0)) paints repeating vertical color gradients. Sun-direction returns a vec3 and sun-power is a scalar clamped to 0–4. The scalar inputs "x" and "t" supply horizontal position and time for animation.

The trusted backend checks the shape, material, light direction and power separately with budgets of 64, 32, 24 and 16. The 3D template limits each primary and reflection ray to 76 iterations and shadows to 12. Resolution is capped at 960 pixels on the long side, or 600 for software adapters. Thin or steep surfaces may show gaps. The 3D hills use a procedural height field with the first simulation strip mapped across it for erosion and vegetation. Terrain still drives the 2D mountains and simulation slope. Switching views and editing the scene preserve the simulation.

## World programs

Choose λ Edit and press Ctrl or Cmd + Enter to run. Raw shader strings are not supported. Define four zero-argument functions. Terrain returns a scalar, sky returns the upper sky color, relief and tide return Wisp integer percentages from 0 to 200. For example, try these moving peaks and pulsing sky.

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

On software WebGPU adapters, frames pass through a readback buffer for display. Hardware adapters present directly to the WebGPU canvas. Both views require WebGPU. After device loss, press Run to reconnect with your edited buffers. The simulation starts fresh.

## Editing the language

The file picker switches between four in-memory buffers. Run evaluates all four in order. Restart heap clears bindings and reruns all current edits. Reset all discards every edit and starts a new heap.

1. **lisp/compiler.wisp** defines the defprimitive macro, checks expression types, removes redundant multiplication by one and addition of zero, then emits postfix instructions.
2. **lisp/primitives.wisp** declares constructors. Each signature lists the result first, followed by operand types. For example, `(defprimitive scale (a b) (scalar scalar scalar) "mul")` creates an alias for multiplication.
3. **lisp/library.wisp** defines wave, pulse and a turbulence macro using the constructors. Add functions and macros here.
4. **worlds/caldera.wisp** supplies the terrain, sky and numeric controls.

Try replacing `(ridge "x")` in Caldera with `(turbulence "x")`. Edit the second octave in library.wisp and run again. To try a compiler change, edit the final compile-world function to emit 77 instead of (relief). Reset all restores the shipped program.

The editable Wisp compiler emits separate terrain and sky instruction vectors and two percentages. For example, `(mul (sin "t") 2)` emits `["t","sin",2,"mul"]`. A second Wisp instance loads only backend.wisp. It checks each stack operation, type, cost and final stack shape independently and emits expressions in WGSL. The backend is deliberately absent from the editor. Extending the language with existing instructions needs only Lisp edits. A new GPU opcode still requires trusted host support. Wisp controls shader expressions within the fixed scene.wgsl and landscape.wgsl templates.

## Isolation and limits

One worker instantiates the same compiled Wasm module twice with separate memories and host imports. runtime.js decodes the world output, then reconstructs integers, byte strings and quoted lists in the backend heap. Guest text never enters the trusted reader. The JavaScript host passes validated output to WebGPU. Host imports trap except for diagnostic writes captured in a 512-byte buffer. There is no JS object bridge. Setup caps Wasm linear memory at 64 MiB per instance (128 MiB combined maximum). Source is limited to 8192 UTF-16 units per file, evaluation to 8 million steps per call and worker startup to 30 seconds and execution to four seconds per request. The bounded result decoder accepts only integers, short strings and small vectors. No user source is spliced into shader source.

Runs share Wisp definitions. Deleting a definition from a buffer does not unbind it until Restart heap or Reset all. Failed shader validation keeps the previous view but can change definitions. Validation errors preserve both heaps. Worker failures discard both heaps. Reset starts a clean worker with the example. Reload clears the session.

This is defense in depth for local experiments. The worker shares the page origin. The page CSP does not govern the worker script's own network access. The memory limit excludes browser and GPU allocations. Shader compilation and rendering still run on the browser graphics stack. Use a dedicated origin with restrictive response headers and independent security review before hosting arbitrary third-party programs.

## Dependencies and tests

Setup runs offline. It checks the SHA-256 of the bundled Wisp binary before applying the memory cap to a temporary copy. See [runtime provenance](vendor/wisp/NOTICE.txt). To upgrade, review the upstream source and update the binary, notice, license and checksum together. Review the assembled digest and import list in verification/wasm.test.mjs. Run setup, the Node tests and the Chromium smoke test before merging. [Wisp](https://github.com/mbrock/wisp) uses AGPL-3.0-or-later. Review licensing and corresponding source obligations before distribution or hosting.

After setup, run `node verification/wasm.test.mjs && node shader.test.mjs && node compiler.test.mjs && node live.test.mjs` with Node 22.12+ for compiler tests. With Playwright installed and the local server running, run `node smoke.cjs` for the editor and Obsidian and `node gpu-smoke.cjs` for software WebGPU integration tests. The latter reads the simulation buffers, runs a generation, and verifies reconnection after forced device loss. Set CHROMIUM to use a system browser.

The page CSP keeps WebAssembly compilation off the main thread. When setting HTTP headers, allow the worker script to compile Wasm with `script-src 'self' 'wasm-unsafe-eval'` and fetch local assets with `connect-src 'self'`. Keep the document policy separate.
