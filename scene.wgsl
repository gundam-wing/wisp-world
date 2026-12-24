// World-space signed distance primitives. Translation moves the shape, not the eye.
fn coordX(p:vec3f)->f32 { return p.x; }
fn coordY(p:vec3f)->f32 { return p.y; }
fn coordZ(p:vec3f)->f32 { return p.z; }
fn movePoint(p:vec3f,v:vec3f)->vec3f { return p-v; }
fn rotateY(p:vec3f,a:f32)->vec3f {
  return vec3f(cos(a)*p.x-sin(a)*p.z,p.y,sin(a)*p.x+cos(a)*p.z);
}
fn sdSphere(p:vec3f,r:f32)->f32 { return length(p)-r; }
fn sdBox(p:vec3f,b:vec3f)->f32 {
  let q=abs(p)-b;
  return length(max(q,vec3f(0.)))+min(max(q.x,max(q.y,q.z)),0.);
}
fn sdTorus(p:vec3f,r:f32,w:f32)->f32 { return length(vec2f(length(p.xy)-r,p.z))-w; }
fn cutShape(a:f32,b:f32)->f32 { return max(a,-b); }
fn smoothMin(a:f32,b:f32,k:f32)->f32 {
  let width=max(.001,k);
  let h=clamp(.5+.5*(b-a)/width,0.,1.);
  return mix(b,a,h)-width*h*(1.-h);
}
fn shape(p:vec3f)->f32 {
  let x=p.x;
  let t=frame.time;
  return SHAPE;
}

fn ecosystem(p:vec3f)->vec4f {
  let k=fract((p.x+p.z*.37)/32.+.5)*1024.;
  let i=u32(k)%1024u;
  return mix(cells[i],cells[(i+1u)%1024u],fract(k));
}
fn land(p:vec3f)->f32 {
  let q=p.xz+vec2f(frame.seed*3.7,frame.seed);
  let hills=sin(q.x*.48+sin(q.y*.43))*cos(q.y*.32)
          +.32*sin(q.x*1.3+q.y*.84)+.11*cos(q.y*2.4-q.x*2.1);
  let bank=smoothstep(2.5,10.,length(p.xz*vec2f(1.,.52)));
  let height=bank*(1.35+hills*frame.relief*1.7)-.84-ecosystem(p).y*.6;
  return (p.y-height)*.38;
}
fn field(p:vec3f)->f32 { return min(land(p),shape(p)); }
fn normal(p:vec3f)->vec3f {
  let e=vec2f(.008,-.008);
  let gradient=e.xyy*field(p+e.xyy)+e.yyx*field(p+e.yyx)
                  +e.yxy*field(p+e.yxy)+e.xxx*field(p+e.xxx);
  let magnitude=length(gradient);
  if magnitude<.00001 { return vec3f(0.,1.,0.); }
  return gradient/magnitude;
}
fn atmosphere(dir:vec3f,sun:vec3f,power:f32)->vec3f {
  let x=dir.x;
  let t=frame.time;
  let top:vec3f=SKY_COLOR;
  let d=length(dir-sun);
  let horizon=vec3f(1.,.51,.33);
  let sky=mix(horizon,clamp(top,vec3f(0.),vec3f(1.)),smoothstep(.0,.49,dir.y));
  return sky+power*vec3f(1.,.65,.32)*(.52*exp(-5.*d)+1.-smoothstep(.08,.084,d));
}
fn trace(origin:vec3f,dir:vec3f,limit:f32)->f32 {
  // A negative result is unresolved. Only a completed miss reaches limit.
  var closest=-1.;
  var best=4.;
  var depth=.015;
  for(var i=0;i<76;i++) {
    let distance=abs(field(origin+dir*depth));
    let ratio=distance/(.004+depth*.0016);
    if ratio<1. { return depth; }
    if ratio<best { closest=depth; best=ratio; }
    depth+=distance*.86;
    if depth>=limit { return limit; }
  }
  // Approximate only near-silhouette hits within four hit tolerances.
  return closest;
}
fn shade(p:vec3f,dir:vec3f,sun:vec3f,power:f32,depth:f32)->vec3f {
  let x=p.x;
  let t=frame.time;
  let n=normal(p);
  let state=ecosystem(p);
  let pigment:vec3f=MATERIAL;
  let artifact=shape(p)<land(p);
  let earth=mix(vec3f(.23,.13,.23),vec3f(.09,.35,.23),state.z*max(n.y,0.));
  let albedo=select(earth,clamp(pigment,vec3f(0.),vec3f(1.)),artifact);
  var shadow=1.;
  var s=.045;
  for(var i=0;i<12;i++){
    let d=field(p+n*.025+sun*s);
    shadow=min(shadow,clamp(10.*d/s,0.,1.));
    s+=clamp(d,.035,1.);
  }
  let light=max(0.,dot(sun,n))*shadow*power;
  let shine=pow(max(0.,dot(reflect(dir,n),sun)),36.)*shadow*power;
  let rim=pow(1.-clamp(dot(-dir,n),0.,1.),3.);
  let stone=albedo*(vec3f(.42,.38,.58)+vec3f(1.1,.85,.62)*light);
  let lit=stone+vec3f(1.,.72,.36)*(shine+rim*.36+select(0.,.24,artifact));
  let haze=mix(lit,vec3f(.94,.51,.48),1.-exp(-depth*(.032+state.x*.022)));
  return mix(haze,atmosphere(dir,sun,power),smoothstep(21.,49.,depth));
}
fn view3d(uv:vec2f)->vec3f {
  let x=uv.x;
  let t=frame.time;
  let heading=frame.eye.w;
  let pitch=frame.view.x;
  let f=vec3f(sin(heading)*cos(pitch),sin(pitch),-cos(heading)*cos(pitch));
  let r=vec3f(cos(heading),0.,sin(heading));
  let dir=normalize(f*.84+r*uv.x+cross(r,f)*uv.y);
  let eye=frame.eye.xyz;
  let light=SUN_DIR;
  let sun=light/max(length(light),.0001);
  let power=clamp(SUN_POWER,0.,4.);
  let water=select(60.,min(60.,-eye.y/min(dir.y,-.0001)),dir.y<0.);
  let depth=trace(eye,dir,water);
  if depth<0. { return atmosphere(dir,sun,power); }
  let p=eye+dir*depth;
  if depth<water { return shade(p,dir,sun,power,depth); }
  if depth>=60. { return atmosphere(dir,sun,power); }
  let waves=frame.tide*.055*vec2f(sin(11.*p.z+t*2.+sin(p.x*3.))+noise(p.x*9.+p.z*23.)-.5,cos(17.*p.z+t*3.+p.x)+noise(p.z*39.+p.x*4.)-.5);
  let bounce=reflect(dir,normalize(vec3f(waves.x,1.,waves.y)));
  let reflected=normalize(vec3f(bounce.x,max(abs(bounce.y),.001),bounce.z));
  let start=p+vec3f(0.,.04,0.);
  let hit=trace(start,reflected,30.);
  var reflection=atmosphere(reflected,sun,power);
  if hit>=0. && hit<30. { reflection=shade(start+hit*reflected,reflected,sun,power,hit+depth); }
  let lake=mix(vec3f(.04,.09,.19),reflection,.25+.65*pow(1.+dir.y,3.));
  return mix(lake,atmosphere(dir,sun,power),smoothstep(21.,49.,depth));
}

// The same two bounded primitives are available to ordinary WebGPU scenes.
fn sdVault(p:vec3f,r:f32,clock:f32)->f32 {
  let q=p.xy-vec2f(1.16*sin(.36*p.z),1.15);
  let folds=sin(1.18*p.z+.8*sin(q.x*2.)+.6*q.y)
           +.55*sin(2.7*q.x+1.4*q.y+.9*p.z+clock*.45)
           +.23*cos(5.*q.y+3.*p.z+clock);
  return .53*(clamp(r,2.,6.)+.36*folds-length(q*vec2f(1.,.87)));
}
fn sdDrips(p:vec3f,r:f32,clock:f32)->f32 {
  let cell=floor(p.xz/3.);
  let k=hash(cell+vec2f(frame.seed));
  let center=3.*(cell+vec2f(.5))+.92*(vec2f(k,hash(cell+vec2f(7.)))-vec2f(.5));
  let radial=length(p.xz-center);
  let phase=fract(clock*.36+7.*k);
  let tip=clamp(r,2.,6.)*(.31+.78*k);
  let h=p.y-tip;
  let width=.079+.023*sin(h*5.+clock*2.+k*13.)+.084*max(h,0.)+.042*max(h,0.)*max(h,0.);
  let stem=length(vec2f(radial,min(0.,h)))-min(width,.89);
  let fall=max(0.,(phase-.5)/.5);
  let bead=length(vec2f(radial,(h+(tip+.26)*fall*fall)*.68))-.167*smoothstep(0.,.46,phase);
  return .76*min(.74,smoothMin(stem,bead,.13));
}
