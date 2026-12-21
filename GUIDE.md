# Caldera

Run these commands from the repository root on Linux with curl, sha256sum and Python 3.

    sh setup.sh
    python3 -m http.server 8111 --bind 127.0.0.1

Visit http://127.0.0.1:8111 in a WebGL 2 browser. Drag across the lake to pan. New seed changes the mountain profiles. Pause freezes time while you edit.

Open λ Edit. Change (peaks 42) to (peaks 75), then press Ctrl or Cmd + Enter. Try replacing the terrain string with "abs(sin(x+t*0.2))*ridge(x)" for moving peaks. The shader provides x (layer coordinate), t (seconds), noise and ridge. Relief and tide return nonnegative integer percentages controlling mountain height and reflected light.

Each run evaluates the editor in the same Wisp heap and asks terrain for a GLSL float expression. Only a successfully linked shader replaces the current view. Lisp definitions can still change on a failed run. Reset reruns the starter source. Reload clears the heap. Only run trusted code. Heavy shaders or Wisp programs can stall the tab.

## Dependencies and checks

Setup downloads the [Wisp playground](https://mbrock.github.io/wisp/) runtime locally. It verifies SHA-256 hashes before installing each file. If upstream changes, review the new build and retest before updating hashes. [Wisp](https://github.com/mbrock/wisp) uses AGPL-3.0-or-later. Review licensing and corresponding source obligations before distribution or hosting.

For the optional smoke test, install Playwright and Chromium, keep the server running and run `node smoke.cjs`. Set CHROMIUM to use a system Chromium executable.
