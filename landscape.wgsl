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
// Six periodic strips. Channels are rain, cumulative wear, biomass, moisture preference.
@group(0) @binding(1) var<storage,read> cells: array<vec4f>;
@group(0) @binding(2) var<storage,read_write> nextCells: array<vec4f>;

@group(1) @binding(0) var fieldTex: texture_2d<f32>;
@group(1) @binding(1) var fieldSampler: sampler;
@group(1) @binding(2) var<uniform> ext: ExtControls;

const M2 = mat2x2f(0.8, 0.6, -0.6, 0.8);
const M3 = mat3x3f(
   0.00,  0.80,  0.60,
  -0.80,  0.36, -0.48,
  -0.60, -0.48,  0.64
);

fn safeFinite(x: f32) -> f32 {
  return select(0.0, x, (bitcast<u32>(x) & 0x7f800000u) != 0x7f800000u);
}
fn safeFinite3(v: vec3f) -> vec3f {
  return vec3f(safeFinite(v.x), safeFinite(v.y), safeFinite(v.z));
}
fn sanitizeHDR(c: vec3f) -> vec3f {
  return clamp(safeFinite3(c), vec3f(0.0), vec3f(65000.0));
}

fn hash(p: vec2f) -> f32 {
  var q = fract(p.xyx * vec3f(.1031,.1030,.0973));
  q += vec3f(dot(q,q.yzx + vec3f(33.33)));
  return fract((q.x+q.y)*q.z);
}
fn hash31(p: vec3f) -> f32 {
  var q = fract(p * 0.1031);
  q += vec3f(dot(q, q.zyx + vec3f(31.32)));
  return fract((q.x + q.y) * q.z);
}
fn hash33(p: vec3f) -> vec3f {
  var q = fract(p * vec3f(0.1031, 0.1030, 0.0973));
  q += vec3f(dot(q, q.yxz + vec3f(33.33)));
  return fract((q.xxy + q.yxx) * q.zyx);
}
fn noise(x: f32) -> f32 {
  return mix(hash(vec2f(floor(x),frame.seed)),hash(vec2f(floor(x)+1.,frame.seed)),
             smoothstep(0.,1.,fract(x)));
}
fn ridge(p: f32) -> f32 {
  var x = p;
  var h = 0.;
  var a = .52;
  for(var i=0;i<8;i++){
    h += a * noise(x);
    x = x*2.13+7.;
    a *= .53;
  }
  return h;
}
fn safeDiv(a:f32,b:f32) -> f32 {
  return a/select(b,select(.0001,-.0001,b<0.),abs(b)<.0001);
}
fn safeExp(x: f32) -> f32 { return exp(clamp(x, -20.0, 20.0)); }
fn safeClamp(x: f32, lo: f32, hi: f32) -> f32 {
  return clamp(x, min(lo, hi), max(lo, hi));
}
fn safeSmoothstep(e0: f32, e1: f32, x: f32) -> f32 {
  let lo = min(e0, e1);
  let hi = max(e0, e1);
  return smoothstep(lo, max(hi, lo + 1e-4), x);
}
fn bell(x: f32, mu: f32, s: f32) -> f32 {
  let d = (x - mu) / max(abs(s), 0.001);
  return exp(-0.5 * min(d * d, 40.0));
}

// C2 quintic 2D noise with analytic derivatives (value, d/dx, d/dy)
fn noise2D_d(p: vec2f) -> vec3f {
  let i = floor(p);
  let f = fract(p);
  let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  let du = 30.0 * f * f * (f - 1.0) * (f - 1.0);
  let a = hash(i);
  let b = hash(i + vec2f(1.0, 0.0));
  let c = hash(i + vec2f(0.0, 1.0));
  let d = hash(i + vec2f(1.0, 1.0));
  let k1 = b - a;
  let k2 = c - a;
  let k3 = a - b - c + d;
  return vec3f(a + k1 * u.x + k2 * u.y + k3 * u.x * u.y,
               du * vec2f(k1 + k3 * u.y, k2 + k3 * u.x));
}

// 3-octave Musgrave ridged-hybrid + Quilez slope-damped eroded terrain
fn ridgedTerrain(p0: vec2f) -> vec3f {
  var p = p0;
  var h = 0.0;
  var grad = vec2f(0.0);
  var amp = 0.56;
  var weight = 1.0;
  var m = mat2x2f(1.0, 0.0, 0.0, 1.0);
  for (var i = 0; i < 3; i++) {
    let n = noise2D_d(p);
    let cen = 2.0 * n.x - 1.0;
    let s = 1.0 - abs(cen);
    let ds = -2.0 * sign(cen) * n.yz;
    let s2 = s * s;
    let erosion = 1.0 / (1.0 + 1.5 * dot(grad, grad));
    let k = amp * weight * erosion;
    h += k * s2;
    grad += m * (ds * (2.0 * s * k));
    weight = clamp(s2 * 1.35, 0.18, 1.0);
    p = M2 * p * 2.03 + vec2f(1.7, 9.2);
    m = M2 * m * 2.03;
    amp *= 0.48;
  }
  return vec3f(h, grad);
}

fn gyroid(p: vec3f) -> f32 { return dot(sin(p), cos(p.zxy)); }
fn gyroidGrad(p: vec3f) -> vec3f { return cos(p) * cos(p.zxy) - sin(p) * sin(p.yzx); }
fn gyroidFbm(p0: vec3f) -> f32 {
  var p = p0;
  var v = 0.0;
  var a = 0.5;
  for (var i = 0; i < 4; i++) {
    let g = gyroid(p);
    v += a * g;
    p = M3 * p * 2.03 + vec3f(g * 0.22);
    a *= 0.5;
  }
  return v * 0.68;
}
fn noise3D(p: vec3f) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  let n000 = hash31(i);
  let n100 = hash31(i + vec3f(1., 0., 0.));
  let n010 = hash31(i + vec3f(0., 1., 0.));
  let n110 = hash31(i + vec3f(1., 1., 0.));
  let n001 = hash31(i + vec3f(0., 0., 1.));
  let n101 = hash31(i + vec3f(1., 0., 1.));
  let n011 = hash31(i + vec3f(0., 1., 1.));
  let n111 = hash31(i + vec3f(1., 1., 1.));
  return mix(mix(mix(n000, n100, u.x), mix(n010, n110, u.x), u.y),
             mix(mix(n001, n101, u.x), mix(n011, n111, u.x), u.y), u.z);
}
fn fbm3(p0: vec3f) -> f32 {
  var p = p0;
  var v = 0.0;
  var a = 0.5;
  for (var i = 0; i < 4; i++) {
    v += a * noise3D(p);
    p = M3 * p * 2.02 + vec3f(11.3, 5.7, 19.1);
    a *= 0.5;
  }
  return v;
}
fn voronoi3(p: vec3f) -> vec3f {
  let n = floor(p);
  let f = fract(p);
  var d1 = 8.0; var d2 = 8.0; var id = 0.0;
  for (var z = -1; z <= 1; z++) {
    for (var y = -1; y <= 1; y++) {
      for (var x = -1; x <= 1; x++) {
        let g = vec3f(f32(x), f32(y), f32(z));
        let o = hash33(n + g);
        let r = g + o - f;
        let d = dot(r, r);
        if d < d1 { d2 = d1; d1 = d; id = o.x; }
        else if d < d2 { d2 = d; }
      }
    }
  }
  let f1 = sqrt(d1);
  return vec3f(f1, sqrt(d2) - f1, id);
}
fn voronoi3Edge(p: vec3f) -> f32 { return voronoi3(p).y; }

// Hygienic function wrappers for trusted SSA-block or bare-expression Wisp outputs.
fn terrainRaw(x: f32, t: f32) -> f32 {
  EXPRESSION
}
fn terrain(x: f32) -> f32 {
  return safeFinite(terrainRaw(x, frame.time));
}
fn evalSkyRaw(x: f32, t: f32) -> vec3f {
  SKY_COLOR
}
fn evalWeather(x: f32, t: f32, water: f32, slope: f32, plants: f32, affinity: f32, offspring: f32, rain: f32, wear: f32) -> f32 {
  WEATHER
}
fn evalErosion(x: f32, t: f32, water: f32, slope: f32, plants: f32, affinity: f32, offspring: f32, rain: f32, wear: f32) -> f32 {
  EROSION
}
fn evalGrowth(x: f32, t: f32, water: f32, slope: f32, plants: f32, affinity: f32, offspring: f32, rain: f32, wear: f32) -> f32 {
  GROWTH
}
fn evalAdaptation(x: f32, t: f32, water: f32, slope: f32, plants: f32, affinity: f32, offspring: f32, rain: f32, wear: f32) -> f32 {
  ADAPTATION
}
fn bounded(n: f32) -> f32 {
  let f = safeFinite(n);
  return clamp(f, 0.0, 1.0);
}

@compute @workgroup_size(64)
fn evolve(@builtin(global_invocation_id) id:vec3u) {
  let i = id.x;
  let base = id.y*1024u;
  let x = f32(i)/64. + f32(id.y)*19.;
  let t = frame.time;
  let cell = cells[base+i];
  let left = cells[base+(i+1023u)%1024u];
  let right = cells[base+(i+1u)%1024u];
  let rain = cell.x;
  let wear = cell.y;
  let plants = cell.z;
  let affinity = select(cell.w,hash(vec2f(x,frame.seed)),frame.age==0.);
  let water = (2.*rain+left.x+right.x)*.25;
  let slope = bounded(abs(terrain(x+.016)-terrain(x-.016))*5.);
  let neighbor = select(left,right,right.z>left.z);
  let parent = select(affinity,neighbor.w,neighbor.z>plants);
  let generation = frame.age>0. && fract(frame.age/80.)==0.;
  let mutation = (hash(vec2f(x+frame.age,frame.seed))-.5)*.08;
  let offspring = select(affinity,bounded(parent+mutation),generation);
  let storm = bounded(evalWeather(x, t, water, slope, plants, affinity, offspring, rain, wear));
  let loss = bounded(evalErosion(x, t, water, slope, plants, affinity, offspring, rain, wear));
  let birth = bounded(evalGrowth(x, t, water, slope, plants, affinity, offspring, rain, wear));
  let preference = bounded(evalAdaptation(x, t, water, slope, plants, affinity, offspring, rain, wear));
  let colonists = (left.z+right.z)*.5;
  let moisture = mix(water,storm,.09);
  let damage = bounded(wear + .006*loss - .0006*wear);
  let biomass = bounded(plants + .04*(birth*moisture*(1.-plants)
                + .12*(colonists-plants) - plants*(.08+loss)));
  nextCells[base+i] = vec4f(moisture, damage, biomass, mix(affinity,preference,select(.04,.8,generation)));
}

@vertex fn vertex(@builtin(vertex_index) i:u32) -> @builtin(position) vec4f {
  return vec4f(select(-1.,3.,i==1u), select(-1.,3.,i==2u),0.,1.);
}

@fragment fn fragment(@builtin(position) pos:vec4f) -> @location(0) vec4f {
  let pixel = vec2f(pos.x,frame.size.y-pos.y);
  let uv = (pixel-.5*frame.size)/frame.size.y;
  if frame.view.y>0. {
    return vec4f(sanitizeHDR(view3d(uv, pixel)), 1.0);
  }
  let t = frame.time;
  var x = uv.x;
  var y = uv.y+.15;
  let lake = y<0.;
  let ripple = noise(y*350.+t*1.6+x*7.)-.5;
  if lake {
    y = -y*.84+ripple*.04;
    x += ripple*.055;
  }
  let d = length(vec2f(x-.09,y-.235));
  let top = clamp(safeFinite3(evalSkyRaw(x, t)), vec3f(0.), vec3f(1.));
  var sky = mix(vec3f(1.,.55,.34),top,smoothstep(.09,.69,y));
  sky += vec3f(.38,.21,.06)*exp(-5.*d);
  sky += vec3f(step(.998,hash(floor(vec2f(x,y)*420.)))*smoothstep(.27,.6,y));
  var c = mix(vec3f(1.,.91,.63),sky,smoothstep(.129,.131,d));
  var mist = 0.;
  for(var i=0u;i<6u;i++){
    let z = f32(i)/5.;
    let local = (x+frame.offsetX*(.3+z))*3.+t*.006*(1.+z);
    let p = local+f32(i)*19.;
    let k = fract(local/16.)*1024.;
    let j = u32(k)%1024u;
    let cell = mix(cells[i*1024u+j],cells[i*1024u+(j+1u)%1024u],fract(k));
    let h = .19-.21*z + frame.relief*.24*(terrain(p)-.38) + z*.24*abs(x) - cell.y*.09;
    var rock = mix(vec3f(.82,.36,.39),vec3f(.065,.055,.15),sqrt(z));
    rock += vec3f(.08*exp(-10.*abs(x-.09)) + .04*noise(p*32.));
    rock = mix(rock,vec3f(.08,.34,.26),cell.z*(.35+.55*z));
    mist += cell.x/6.;
    c = mix(rock,c,smoothstep(h-.002,h+.001,y));
  }
  c = mix(c,vec3f(.62,.65,.78),mist*.46);
  if lake {
    c = mix(c,vec3f(.05,.07,.21),.31+y);
    c += vec3f(1.,.59,.23)*frame.tide*exp(-14.*abs(x-.09))*smoothstep(.08,.4,ripple);
  }
  return vec4f(clamp(c, vec3f(0.0), vec3f(1.0)), 1.0);
}
