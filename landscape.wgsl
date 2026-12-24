struct Frame {
  size: vec2f, time: f32, offsetX: f32,
  seed: f32, relief: f32, tide: f32, age: f32,
  eye: vec4f, view: vec4f,
  ground: f32, metalness: f32, skyHaze: f32, impactRings: f32,
}
@group(0) @binding(0) var<uniform> frame: Frame;
// Six periodic strips. Channels are rain, cumulative wear, biomass, moisture preference.
@group(0) @binding(1) var<storage,read> cells: array<vec4f>;
@group(0) @binding(2) var<storage,read_write> nextCells: array<vec4f>;

fn hash(p: vec2f) -> f32 {
  var q = fract(p.xyx * vec3f(.1031,.1030,.0973));
  q += vec3f(dot(q,q.yzx + vec3f(33.33)));
  return fract((q.x+q.y)*q.z);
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
fn terrain(x:f32) -> f32 {
  let t = frame.time;
  return EXPRESSION;
}
fn bounded(n:f32) -> f32 {
  return select(0.,clamp(n,0.,1.),n==n);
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
  // Every 80 steps, inherit the most successful local moisture preference
  // with a small deterministic mutation. This feeds the next growth rule.
  let neighbor = select(left,right,right.z>left.z);
  let parent = select(affinity,neighbor.w,neighbor.z>plants);
  let generation = frame.age>0. && fract(frame.age/80.)==0.;
  let mutation = (hash(vec2f(x+frame.age,frame.seed))-.5)*.08;
  let offspring = select(affinity,bounded(parent+mutation),generation);
  let storm = bounded(WEATHER);
  let loss = bounded(EROSION);
  let birth = bounded(GROWTH);
  let preference = bounded(ADAPTATION);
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
    let linear=view3d(uv);
    let exposed=linear*max(.1,1.-.76*dot(uv,uv));
    let mapped=pow(max(vec3f(0.),vec3f(1.)-exp(-1.25*exposed)),vec3f(.61));
    return vec4f(mix(linear,mapped,frame.metalness),1.);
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
  let top:vec3f = SKY_COLOR;
  var sky = mix(vec3f(1.,.55,.34),clamp(top,vec3f(0.),vec3f(1.)),smoothstep(.09,.69,y));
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
  return vec4f(c+vec3f(.035*(hash(pixel)-.5)),1.);
}
