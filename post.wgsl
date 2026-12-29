// Multi-Pass HDR Post-Processing: Dual Kawase Bloom (Karis Prefilter) + Minimal AgX + TPDF IGN Dithering.

struct PostUniforms {
  paramsA: vec4f, // threshold, knee, bloomIntensity, exposure
  paramsB: vec4f, // vignette, chromaAmt, mode2d, frameMod
}

@group(0) @binding(0) var<uniform> post: PostUniforms;
@group(0) @binding(1) var srcTex: texture_2d<f32>;
@group(0) @binding(2) var linSampler: sampler;

@group(0) @binding(3) var bloomTex: texture_2d<f32>;

struct VsOut {
  @builtin(position) pos: vec4f,
  @location(0) uv: vec2f,
}

@vertex fn vsPost(@builtin(vertex_index) i: u32) -> VsOut {
  let x = select(-1., 3., i == 1u);
  let y = select(-1., 3., i == 2u);
  var o: VsOut;
  o.pos = vec4f(x, y, 0., 1.);
  o.uv = vec2f(x * 0.5 + 0.5, 0.5 - y * 0.5);
  return o;
}

fn luma(c: vec3f) -> f32 {
  return dot(c, vec3f(0.2126, 0.7152, 0.0722));
}

fn softThreshold(c: vec3f, threshold: f32, knee: f32) -> vec3f {
  let br = max(c.r, max(c.g, c.b));
  let k = max(knee, 0.0001);
  let soft = clamp(br - threshold + k, 0.0, 2.0 * k);
  let contrib = max(br - threshold, (soft * soft) / (4.0 * k)) / max(br, 0.0001);
  return c * max(contrib, 0.0);
}

// Pass 0: Karis-weighted 5-tap prefilter downsample (suppresses single-pixel specular fireflies)
@fragment fn bloomPrefilter(v: VsOut) -> @location(0) vec4f {
  let h = 0.5 / vec2f(textureDimensions(srcTex));
  let t0 = min(textureSampleLevel(srcTex, linSampler, v.uv, 0.0).rgb, vec3f(12.0));
  let t1 = min(textureSampleLevel(srcTex, linSampler, v.uv - h, 0.0).rgb, vec3f(12.0));
  let t2 = min(textureSampleLevel(srcTex, linSampler, v.uv + h, 0.0).rgb, vec3f(12.0));
  let t3 = min(textureSampleLevel(srcTex, linSampler, v.uv + vec2f(h.x, -h.y), 0.0).rgb, vec3f(12.0));
  let t4 = min(textureSampleLevel(srcTex, linSampler, v.uv + vec2f(-h.x, h.y), 0.0).rgb, vec3f(12.0));
  let th = post.paramsA.x;
  let kn = post.paramsA.y;
  let c0 = softThreshold(t0, th, kn);
  let c1 = softThreshold(t1, th, kn);
  let c2 = softThreshold(t2, th, kn);
  let c3 = softThreshold(t3, th, kn);
  let c4 = softThreshold(t4, th, kn);
  let w0 = 4.0 / (1.0 + luma(c0));
  let w1 = 1.0 / (1.0 + luma(c1));
  let w2 = 1.0 / (1.0 + luma(c2));
  let w3 = 1.0 / (1.0 + luma(c3));
  let w4 = 1.0 / (1.0 + luma(c4));
  let sum = c0 * w0 + c1 * w1 + c2 * w2 + c3 * w3 + c4 * w4;
  return vec4f(sum / max(w0 + w1 + w2 + w3 + w4, 1e-4), 1.0);
}

// Dual Kawase 5-tap Downsample
@fragment fn bloomDown(v: VsOut) -> @location(0) vec4f {
  let h = 0.5 / vec2f(textureDimensions(srcTex));
  var s = textureSampleLevel(srcTex, linSampler, v.uv, 0.0).rgb * 4.0;
  s += textureSampleLevel(srcTex, linSampler, v.uv - h, 0.0).rgb;
  s += textureSampleLevel(srcTex, linSampler, v.uv + h, 0.0).rgb;
  s += textureSampleLevel(srcTex, linSampler, v.uv + vec2f(h.x, -h.y), 0.0).rgb;
  s += textureSampleLevel(srcTex, linSampler, v.uv + vec2f(-h.x, h.y), 0.0).rgb;
  return vec4f(s * 0.125, 1.0);
}

// Dual Kawase 8-tap Tent Upsample (blended via blendConstant for mip-count invariance)
@fragment fn bloomUp(v: VsOut) -> @location(0) vec4f {
  let h = 0.5 / vec2f(textureDimensions(srcTex));
  var s = textureSampleLevel(srcTex, linSampler, v.uv + vec2f(-h.x * 2.0, 0.0), 0.0).rgb;
  s += textureSampleLevel(srcTex, linSampler, v.uv + vec2f(h.x * 2.0, 0.0), 0.0).rgb;
  s += textureSampleLevel(srcTex, linSampler, v.uv + vec2f(0.0, h.y * 2.0), 0.0).rgb;
  s += textureSampleLevel(srcTex, linSampler, v.uv + vec2f(0.0, -h.y * 2.0), 0.0).rgb;
  s += textureSampleLevel(srcTex, linSampler, v.uv + vec2f(-h.x, h.y), 0.0).rgb * 2.0;
  s += textureSampleLevel(srcTex, linSampler, v.uv + vec2f(h.x, h.y), 0.0).rgb * 2.0;
  s += textureSampleLevel(srcTex, linSampler, v.uv + vec2f(h.x, -h.y), 0.0).rgb * 2.0;
  s += textureSampleLevel(srcTex, linSampler, v.uv + vec2f(-h.x, -h.y), 0.0).rgb * 2.0;
  return vec4f(s / 12.0, 1.0);
}

// Verified column-major Troy Sobotka Minimal AgX Tone Mapping
const AGX_INSET = mat3x3f(
  vec3f(0.842479062253094,  0.0423282422610123, 0.0423756549057051),
  vec3f(0.0784335999999992, 0.878468636469772,  0.0784336),
  vec3f(0.0792237451477643, 0.0791661274605434, 0.879142973793104)
);
const AGX_OUTSET = mat3x3f(
  vec3f( 1.19687900512017,  -0.0528968517574562, -0.0529716355144438),
  vec3f(-0.0980208811401368, 1.15190312990417,   -0.0980434501171241),
  vec3f(-0.0990297440797205,-0.0989611768448433,  1.15107367264116)
);

fn agxContrast(x: vec3f) -> vec3f {
  let x2 = x * x;
  let x4 = x2 * x2;
  return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4
       - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
}

fn agxTonemap(linearColor: vec3f) -> vec3f {
  const MIN_EV = -12.47393;
  const MAX_EV = 4.026069;
  var c = AGX_INSET * max(linearColor, vec3f(0.0));
  c = clamp(log2(max(c, vec3f(1e-10))), vec3f(MIN_EV), vec3f(MAX_EV));
  c = agxContrast((c - MIN_EV) / (MAX_EV - MIN_EV));
  // Subtle Punchy look preserving highlight roll-off & dark cave tonal separation
  let lum = luma(c);
  c = pow(max(c, vec3f(0.0)), vec3f(1.14));
  c = max(mix(vec3f(lum), c, 1.14), vec3f(0.0));
  return clamp(AGX_OUTSET * c, vec3f(0.0), vec3f(1.0));
}

// Jimenez (2014) Interleaved Gradient Noise + Triangular PDF dithering (±1/255)
fn ign(p: vec2f) -> f32 {
  return fract(52.9829189 * fract(dot(p, vec2f(0.06711056, 0.00583715))));
}

fn ditherTPDF(pixel: vec2f, frameMod: f32) -> f32 {
  let p = pixel + 5.588238 * frameMod;
  return (ign(p) + ign(p + vec2f(17.0, 31.0)) - 1.0) / 255.0;
}

@fragment fn composite(v: VsOut) -> @location(0) vec4f {
  if post.paramsB.z > 0.5 {
    // 2D panorama is display-referred sRGB; keep exact palette + clean IGN dither
    let col2d = textureSampleLevel(srcTex, linSampler, v.uv, 0.0).rgb;
    return vec4f(clamp(col2d + vec3f(ditherTPDF(v.pos.xy, post.paramsB.w)), vec3f(0.0), vec3f(1.0)), 1.0);
  }
  let centered = v.uv - vec2f(0.5);
  let r2 = dot(centered, centered);
  // Subtle radial lateral chromatic aberration in 3D
  let ca = centered * r2 * post.paramsB.y;
  var hdr = vec3f(
    textureSampleLevel(srcTex, linSampler, v.uv + ca, 0.0).r,
    textureSampleLevel(srcTex, linSampler, v.uv, 0.0).g,
    textureSampleLevel(srcTex, linSampler, v.uv - ca, 0.0).b
  );
  if post.paramsA.z > 0.001 {
    let bloom = textureSampleLevel(bloomTex, linSampler, v.uv, 0.0).rgb;
    hdr += bloom * post.paramsA.z;
  }
  // Natural cos^4-like optical vignette in linear HDR before tone mapping
  let vig = 1.0 / pow(1.0 + r2 * post.paramsB.x, 2.0);
  let exposed = max(hdr * vig * post.paramsA.w, vec3f(0.0));
  let srgb = agxTonemap(exposed);
  let dithered = clamp(srgb + vec3f(ditherTPDF(v.pos.xy, post.paramsB.w)), vec3f(0.0), vec3f(1.0));
  return vec4f(dithered, 1.0);
}
