// 2D GPU Physics & Artificial Life Compute Pass (Ping-Pong rgba16float Textures).
// Modes:
//   0: Shallow-water wave equation (9-point isotropic Laplacian + Neumann vault walls + Obsidian drip impacts + curl mist)
//   1: Gray-Scott reaction-diffusion coral & lichen reef
//   2: Continuous Lenia bioluminescent organism reef (inner core + annular ring convolution)
//   3: Hydraulic erosion & flowing canyons + curl mist

struct Frame {
  size: vec2f, time: f32, offsetX: f32,
  seed: f32, relief: f32, tide: f32, age: f32,
  eye: vec4f, view: vec4f,
  ground: f32, metalness: f32, skyHaze: f32, impactRings: f32,
}
struct ExtControls {
  matA: vec4f, // roughness, iridescence, filmUm, emission
  matB: vec4f, // transmission, clearcoat, simMode, reefRelief
  atmA: vec4f, // skyMood, fogDensity, godRays, caustics
  atmB: vec4f, // curvature, exposure, biolum, isSoftware
  simU: vec4f, // simTick, dtStep, gridSize, resetFlag
  padB: vec4f,
}

@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(1) var<uniform> ext: ExtControls;
@group(0) @binding(2) var prevField: texture_2d<f32>;
@group(0) @binding(3) var nextField: texture_storage_2d<rgba16float, write>;

fn hash21(p: vec2f) -> f32 {
  var q = fract(p.xyx * vec3f(.1031, .1030, .0973));
  q += vec3f(dot(q, q.yzx + vec3f(33.33)));
  return fract((q.x + q.y) * q.z);
}

fn loadWrap(ix: i32, iy: i32, N: i32) -> vec4f {
  let wx = ((ix % N) + N) % N;
  let wy = ((iy % N) + N) % N;
  return textureLoad(prevField, vec2i(wx, wy), 0);
}

fn sampleWrapBilinear(pos: vec2f, N: i32) -> vec4f {
  let nf = f32(N);
  let p = pos - vec2f(0.5);
  let f = fract(p);
  let i0 = vec2i(floor(p));
  let c00 = loadWrap(i0.x, i0.y, N);
  let c10 = loadWrap(i0.x + 1, i0.y, N);
  let c01 = loadWrap(i0.x, i0.y + 1, N);
  let c11 = loadWrap(i0.x + 1, i0.y + 1, N);
  return mix(mix(c00, c10, f.x), mix(c01, c11, f.x), f.y);
}

fn pendantSim(point: vec2f, clock: f32) -> vec4f {
  let cell = floor(point / 3.);
  let k = hash21(cell + vec2f(frame.seed));
  let center = 3. * (cell + vec2f(.5)) + .92 * (vec2f(k, hash21(cell + vec2f(7.))) - vec2f(.5));
  return vec4f(point - center, k, fract(clock * .36 + 7. * k));
}

fn bell2d(x: f32, mu: f32, s: f32) -> f32 {
  let d = (x - mu) / max(abs(s), 0.001);
  return exp(-0.5 * d * d);
}

fn sanitize4(v: vec4f) -> vec4f {
  let ok = (v == v);
  return clamp(select(vec4f(0.), v, ok), vec4f(-4.), vec4f(4.));
}

@compute @workgroup_size(8, 8)
fn step2d(@builtin(global_invocation_id) gid: vec3u) {
  let dim = textureDimensions(prevField);
  if gid.x >= dim.x || gid.y >= dim.y { return; }
  let N = i32(dim.x);
  let nf = f32(N);
  let ix = i32(gid.x);
  let iy = i32(gid.y);
  let uv = (vec2f(gid.xy) + 0.5) / nf;
  // World XZ domain [-16, +16] x [-20, +12]
  let wxz = vec2f(-16.0 + uv.x * 32.0, -20.0 + uv.y * 32.0);
  let mode = i32(round(ext.matB.z));
  let tick = ext.simU.x;
  let cur = loadWrap(ix, iy, N);

  // Mode 1: Gray-Scott Reaction-Diffusion (coral & lichen morphogenesis)
  if mode == 1 {
    if tick < 1.5 {
      // Deterministic multi-droplet seed ring around central basin
      var b = 0.0;
      for (var k = 0; k < 14; k++) {
        let fk = f32(k);
        let ang = fk * 2.39996 + frame.seed * 0.7;
        let rad = 0.08 + 0.28 * fract(hash21(vec2f(fk, frame.seed)) + 0.13);
        let c = vec2f(0.5 + rad * cos(ang), 0.5 + rad * sin(ang));
        let d = length(uv - c);
        b = max(b, smoothstep(0.036, 0.014, d));
      }
      textureStore(nextField, vec2i(ix, iy), vec4f(1.0 - 0.5 * b, b, b * 0.2, 0.0));
      return;
    }
    let lap = 0.2 * (loadWrap(ix-1, iy, N) + loadWrap(ix+1, iy, N) + loadWrap(ix, iy-1, N) + loadWrap(ix, iy+1, N))
            + 0.05 * (loadWrap(ix-1, iy-1, N) + loadWrap(ix+1, iy-1, N) + loadWrap(ix-1, iy+1, N) + loadWrap(ix+1, iy+1, N))
            - cur;
    let a = clamp(cur.x, 0., 1.);
    let b = clamp(cur.y, 0., 1.);
    // Spatial phase gradient: coral labyrinths near center, mitotic spots outward
    let radial = clamp(length(uv - vec2f(0.5)) * 2.2, 0., 1.);
    let F = mix(0.0545, 0.0365, radial);
    let K = mix(0.0620, 0.0645, radial);
    let uvv = a * b * b;
    let dt = 0.92;
    let na = clamp(a + dt * (0.21 * lap.x - uvv + F * (1.0 - a)), 0., 1.);
    let nb = clamp(b + dt * (0.105 * lap.y + uvv - (F + K) * b), 0., 1.);
    let reef = clamp(mix(cur.z, nb, 0.045), 0., 1.);
    let tips = clamp(abs(nb - reef) * 4.5 + max(0., lap.y * 2.5), 0., 1.);
    textureStore(nextField, vec2i(ix, iy), sanitize4(vec4f(na, nb, reef, tips)));
    return;
  }

  // Mode 2: Continuous Lenia Bioluminescent Reef (7x7 radial ring + core convolution)
  if mode == 2 {
    if tick < 1.5 {
      var a = 0.0;
      var b = 0.0;
      for (var k = 0; k < 10; k++) {
        let fk = f32(k);
        let c = vec2f(0.2 + 0.6 * hash21(vec2f(fk + 1.3, frame.seed)),
                      0.2 + 0.6 * hash21(vec2f(fk + 9.7, frame.seed + 3.1)));
        let r = length(uv - c);
        a = max(a, exp(-r * r * 260.0));
        b = max(b, exp(-pow(r - 0.05, 2.0) * 600.0) * 0.75);
      }
      textureStore(nextField, vec2i(ix, iy), vec4f(a, b, max(a, b) * 0.65, max(a * 0.8, b)));
      return;
    }
    var ringA = 0.0; var ringB = 0.0; var wRing = 0.0;
    var coreA = 0.0; var wCore = 0.0;
    for (var dy = -3; dy <= 3; dy++) {
      for (var dx = -3; dx <= 3; dx++) {
        let r2 = dx * dx + dy * dy;
        if r2 <= 12 {
          let s = loadWrap(ix + dx, iy + dy, N);
          let fr2 = f32(r2);
          let kr = bell2d(sqrt(fr2) * 0.285714, 0.56, 0.20);
          let kc = exp(-fr2 * 0.55);
          ringA += kr * s.x;
          ringB += kr * s.y;
          wRing += kr;
          coreA += kc * s.x;
          wCore += kc;
        }
      }
    }
    ringA /= max(wRing, 1e-4);
    ringB /= max(wRing, 1e-4);
    coreA /= max(wCore, 1e-4);
    let gA = 2.0 * bell2d(ringA, 0.24, 0.055) - 1.0;
    let gB = 2.0 * bell2d(mix(ringB, ringA, 0.32), 0.28, 0.068) - 1.0;
    let na = clamp(cur.x + 0.12 * gA, 0., 1.);
    let nb = clamp(cur.y + 0.10 * gB, 0., 1.);
    // Gentle self-seeding floor so organisms never die out completely
    let pulseSeed = select(0.0, 0.04 * exp(-dot(uv - vec2f(0.5), uv - vec2f(0.5)) * 180.0), coreA < 0.03);
    let reef = clamp(mix(cur.z, max(na, nb), 0.06), 0., 1.);
    let glow = clamp(mix(cur.w, abs(na - nb) * 1.4 + max(0., gA) * 0.8, 0.18), 0., 1.);
    textureStore(nextField, vec2i(ix, iy), sanitize4(vec4f(clamp(na + pulseSeed, 0., 1.), nb, reef, glow)));
    return;
  }

  // Mode 3: Hydraulic Erosion & Canyon Carving + Curl Mist
  if mode == 3 {
    let cL = loadWrap(ix - 1, iy, N);
    let cR = loadWrap(ix + 1, iy, N);
    let cT = loadWrap(ix, iy - 1, N);
    let cB = loadWrap(ix, iy + 1, N);
    let avg = 0.25 * (cL + cR + cT + cB);
    let q = wxz + vec2f(frame.seed * 3.7, frame.seed);
    let h = sin(q.x * .42 + sin(q.y * .39)) * cos(q.y * .31);
    let gx = cos(q.x * .42 + sin(q.y * .39)) * cos(q.y * .31) * .42;
    let gz = -sin(q.x * .42 + sin(q.y * .39)) * sin(q.y * .31) * .31;
    let slope = clamp(length(vec2f(gx, gz)), 0., 1.);
    let adv = sampleWrapBilinear(vec2f(f32(ix), f32(iy)) + vec2f(gx, gz) * 1.6, N);
    let rain = 0.025 * (0.5 + 0.5 * sin(frame.time * 0.4 + wxz.x * 0.25));
    let water = clamp(mix(adv.y, avg.y, 0.22) * 0.97 + rain * smoothstep(-0.3, 0.5, h), 0., 1.);
    let erode = clamp(cur.x + 0.008 * water * slope - 0.0005 * cur.x, 0., 0.85);
    let sed = clamp(mix(adv.z, water * slope, 0.15), 0., 1.);
    let wind = vec2f(cos(uv.y * 6.283 + frame.time * 0.35), -sin(uv.x * 6.283 - frame.time * 0.28)) * 0.9;
    let mist = clamp(sampleWrapBilinear(vec2f(f32(ix), f32(iy)) - wind, N).w * 0.985 + water * 0.025, 0., 1.);
    textureStore(nextField, vec2i(ix, iy), sanitize4(vec4f(erode, water, sed, mist)));
    return;
  }

  // Mode 0 (Default): Unconditionally Stable 9-Point Isotropic Shallow-Water Ripples + Curl Mist
  // Channels: .x = eta (wave height), .y = velY, .z = foam/agitation, .w = curl-advected mist
  // Vault wall solid mask for Obsidian (x meanders along 1.16 * sin(0.36 * z), radius ~3.8)
  var solid = 1.0;
  if frame.ground == 0.0 && frame.impactRings > 0.0 {
    let vx = wxz.x - 1.16 * sin(0.36 * wxz.y);
    solid = smoothstep(3.85, 3.35, abs(vx));
  }
  let etaC = cur.x;
  let cL = loadWrap(ix-1, iy, N); let cR = loadWrap(ix+1, iy, N);
  let cT = loadWrap(ix, iy-1, N); let cB = loadWrap(ix, iy+1, N);
  let cTL = loadWrap(ix-1, iy-1, N); let cTR = loadWrap(ix+1, iy-1, N);
  let cBL = loadWrap(ix-1, iy+1, N); let cBR = loadWrap(ix+1, iy+1, N);
  // 9-point isotropic Laplacian (exact Neumann wall reflection when solid == 0)
  let lap = 0.2 * (cL.x + cR.x + cT.x + cB.x)
          + 0.05 * (cTL.x + cTR.x + cBL.x + cBR.x) - etaC;

  var impulse = 0.0;
  var foamAdd = 0.0;
  // Exact Obsidian drip impact coupling via pendant()
  if frame.impactRings > 0.0 {
    let drop = pendantSim(wxz, frame.time);
    let tip = 4.0 * (0.31 + 0.78 * drop.z);
    let hitPhase = 0.5 + 0.5 * sqrt(tip / (tip + 0.26));
    let pNow = drop.w;
    let pPrev = fract(pNow - max(ext.simU.y, 0.016) * 0.36);
    let crossed = (pPrev < hitPhase && pNow >= hitPhase)
               || (pPrev > pNow && (hitPhase >= pPrev || hitPhase <= pNow));
    let r2 = dot(drop.xy, drop.xy);
    if crossed && r2 < 0.42 {
      let u = r2 / 0.11;
      impulse -= 0.32 * frame.impactRings * (1.0 - 0.5 * u) * exp(-u);
      foamAdd += 0.9 * exp(-u);
    }
  }
  // Gentle raindrop & breeze ripples for outdoor lakes
  if frame.ground > 0.0 {
    let rHash = hash21(vec2f(f32(ix + iy * N), floor(frame.time * 24.0) + frame.seed));
    if rHash < 0.0012 * (0.3 + frame.tide) {
      impulse -= 0.08 * (0.4 + 0.6 * frame.tide);
      foamAdd += 0.25;
    }
  }
  let edge = min(min(f32(ix), nf - 1.0 - f32(ix)), min(f32(iy), nf - 1.0 - f32(iy)));
  let gamma = mix(0.22, 0.018, smoothstep(0.0, 6.0, edge));
  var vNext = (cur.y + 0.30 * lap + impulse) / (1.0 + gamma);
  var etaNext = clamp(etaC + vNext, -0.35, 0.35);
  // Damp wave energy inside Obsidian walls to mimic smooth Neumann reflection
  if frame.ground == 0.0 && frame.impactRings > 0.0 {
    etaNext *= solid;
    vNext *= solid;
  }
  let foamNext = clamp(cur.z * 0.92 + foamAdd + 0.28 * max(0.0, abs(lap) - 0.03), 0., 1.);
  // Curl-noise advected mist in .w
  let wind = vec2f(
    cos(uv.y * 6.28318 + frame.time * 0.22 + sin(uv.x * 6.28318)),
    -sin(uv.x * 6.28318 - frame.time * 0.19 + cos(uv.y * 6.28318))
  ) * 0.55;
  let advMist = sampleWrapBilinear(vec2f(f32(ix), f32(iy)) - wind, N).w;
  let mistSrc = 0.025 * foamAdd + 0.012 * (0.4 + frame.skyHaze);
  let mistNext = clamp(advMist * 0.985 + mistSrc, 0., 1.);
  textureStore(nextField, vec2i(ix, iy), sanitize4(vec4f(etaNext, vNext, foamNext, mistNext)));
}
