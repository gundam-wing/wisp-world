// World-space signed distance primitives, domain folds, fractals, non-Euclidean geometry,
// enhanced sphere tracing + cone AA, physical atmosphere/aurora/cosmos, GGX + Belcour-Barla
// thin-film iridescence, Snell chromatic dispersion, volumetric god rays, and dual caustics.

const PI: f32 = 3.14159265;
const INV_4PI: f32 = 0.0795774715;
const RE: f32 = 6360.0;
const RA: f32 = 6460.0;

// ---- Coordinate & Domain Operators ----
fn coordX(p:vec3f)->f32 { return p.x; }
fn coordY(p:vec3f)->f32 { return p.y; }
fn coordZ(p:vec3f)->f32 { return p.z; }
fn movePoint(p:vec3f,v:vec3f)->vec3f { return p-v; }
fn rotateX(p:vec3f,a:f32)->vec3f {
  let c=cos(a); let s=sin(a);
  return vec3f(p.x, c*p.y-s*p.z, s*p.y+c*p.z);
}
fn rotateY(p:vec3f,a:f32)->vec3f {
  let c=cos(a); let s=sin(a);
  return vec3f(c*p.x-s*p.z, p.y, s*p.x+c*p.z);
}
fn rotateZ(p:vec3f,a:f32)->vec3f {
  let c=cos(a); let s=sin(a);
  return vec3f(c*p.x-s*p.y, s*p.x+c*p.y, p.z);
}
fn twistY(p:vec3f,k:f32)->vec3f {
  let a=clamp(k,-4.,4.)*p.y;
  let c=cos(a); let s=sin(a);
  return vec3f(c*p.x-s*p.z, p.y, s*p.x+c*p.z);
}
fn bendX(p:vec3f,k:f32)->vec3f {
  let a=clamp(k,-4.,4.)*p.x;
  let c=cos(a); let s=sin(a);
  return vec3f(c*p.x-s*p.y, s*p.x+c*p.y, p.z);
}
fn repeatPolar(p:vec3f,n:f32)->vec3f {
  let count=max(round(n),1.);
  let sector=6.2831853/count;
  let a=atan2(p.z,p.x)+sector*.5;
  let r=length(p.xz);
  let w=a-sector*floor(a/sector)-sector*.5;
  return vec3f(cos(w)*r, p.y, sin(w)*r);
}
fn repeat3(p:vec3f,s:vec3f)->vec3f {
  let repMask=abs(s)>vec3f(.001);
  let c=select(vec3f(1.),abs(s),repMask);
  return select(p, p-c*round(p/c), repMask);
}
fn foldMirror(p:vec3f,o:vec3f)->vec3f { return abs(p)-o; }
fn foldPlane(p:vec3f,n:vec3f)->vec3f {
  let u=n/max(length(n),1e-4);
  return p-2.*min(0.,dot(p,u))*u;
}
fn foldOcta(p:vec3f)->vec3f {
  var q=abs(p);
  if q.x<q.y { q=q.yxz; }
  if q.x<q.z { q=q.zyx; }
  if q.y<q.z { q=q.xzy; }
  return q;
}
fn foldIcosa(p:vec3f)->vec3f {
  let n=vec3f(-0.80901699,-0.5,0.30901699);
  var q=p;
  for(var i=0;i<5;i++){
    q=vec3f(abs(q.x),abs(q.y),q.z);
    q-=2.*min(0.,dot(q,n))*n;
  }
  return q;
}
fn foldTwist(p:vec3f,period:f32,twist:f32)->vec3f {
  let s=max(abs(period),1.);
  let iz=floor(p.z/s+.5);
  let a=iz*twist;
  let c=cos(a); let sn=sin(a);
  let xy=vec2f(c*p.x-sn*p.y, sn*p.x+c*p.y);
  return vec3f(xy-s*floor(xy/s+.5), p.z-s*iz);
}

// ---- Core, TPMS, Fractal & Non-Euclidean SDF Primitives ----
fn sdSphere(p:vec3f,r:f32)->f32 { return length(p)-r; }
fn sdBox(p:vec3f,b:vec3f)->f32 {
  let q=abs(p)-b;
  return length(max(q,vec3f(0.)))+min(max(q.x,max(q.y,q.z)),0.);
}
fn sdTorus(p:vec3f,r:f32,w:f32)->f32 { return length(vec2f(length(p.xy)-r,p.z))-w; }
fn sdOctahedron(p:vec3f,s:f32)->f32 {
  let size=max(s,0.);
  let q=abs(p);
  let m=q.x+q.y+q.z-size;
  var r=q;
  if 3.*q.x<m { r=q.xyz; }
  else if 3.*q.y<m { r=q.yzx; }
  else if 3.*q.z<m { r=q.zxy; }
  else { return m*.57735027; }
  let k=clamp(.5*(r.z-r.y+size),0.,size);
  return length(vec3f(r.x,r.y-size+k,r.z-k));
}
fn sdCapsule(p:vec3f,a:vec3f,b:vec3f,r:f32)->f32 {
  let pa=p-a; let ba=b-a;
  let h=clamp(dot(pa,ba)/max(dot(ba,ba),1e-6),0.,1.);
  return length(pa-ba*h)-max(r,0.);
}
fn sdGyroid(p:vec3f,freq:f32)->f32 {
  let s=max(abs(freq),.05);
  let q=p*s;
  return dot(sin(q),cos(q.yzx))*(.57735027/s);
}
fn sdSchwarzP(p:vec3f,freq:f32)->f32 {
  let s=max(abs(freq),.05);
  let c=cos(p*s);
  return (c.x+c.y+c.z)*(.57735027/s);
}
fn sdKifs(p:vec3f,angle:f32,offset:vec3f)->f32 {
  let dB=length(p)-(length(offset)+2.1);
  if dB>.20 { return dB; }
  var q=p; var s=1.;
  let c=cos(angle); let sn=sin(angle);
  for(var i=0;i<6;i++){
    q=abs(q);
    if q.x<q.y { q=q.yxz; }
    if q.x<q.z { q=q.zyx; }
    if q.y<q.z { q=q.xzy; }
    q=vec3f(c*q.x-sn*q.z,q.y,sn*q.x+c*q.z);
    q=q*2.-offset;
    s*=2.;
  }
  return sdBox(q,vec3f(1.))/s;
}
fn sdMenger(p:vec3f,angle:f32)->f32 {
  let dB=length(p)-1.80;
  if dB>.18 { return dB; }
  var q=p; var s=1.;
  let c=cos(angle); let sn=sin(angle);
  for(var i=0;i<4;i++){
    q=abs(q);
    if q.x<q.y { q=q.yxz; }
    if q.x<q.z { q=q.zyx; }
    if q.y<q.z { q=q.xzy; }
    q=vec3f(c*q.x-sn*q.z,q.y,sn*q.x+c*q.z);
    q=q*3.-vec3f(2.);
    if q.z<-1. { q.z+=2.; }
    s*=3.;
  }
  return sdBox(q,vec3f(1.))/s;
}
fn sdApollonian(p:vec3f,scaleFactor:f32)->f32 {
  let c=clamp(scaleFactor,.8,1.8);
  var q=p; var s=1.;
  for(var i=0;i<7;i++){
    q=-1.+2.*fract(.5*q+.5);
    let k=c/max(dot(q,q),.05);
    q*=k; s*=k;
  }
  return .25*abs(q.y)/s-.005;
}
// Exact {4,3,5} Order-5 Hyperbolic Cubic Honeycomb in the Poincare Ball with periodic Mobius geodesic flow
fn sdPoincare(p:vec3f,r:f32,clock:f32)->f32 {
  let R=clamp(r,2.,16.);
  let dB=length(p)-R*.80;
  if dB>.12 { return dB; }
  var q=p/R;
  var scale=1./R;
  let a=tanh((fract(clock*.11)-.5)*.53063753);
  let q2=dot(q,q);
  let denom=max(1.+2.*a*q.z+a*a*q2,.0001);
  let kM=(1.-a*a)/denom;
  q=vec3f(q.x*kM, q.y*kM, ((1.+2.*a*q.z+q2)*a+(1.-a*a)*q.z)/denom);
  scale*=kM;
  let C=2.05817103;
  let R2=3.23606798;
  for(var i=0;i<8;i++){
    q=abs(q);
    if q.x<q.y { q=q.yxz; }
    if q.y<q.z { q=q.xzy; }
    if q.x<q.y { q=q.yxz; }
    let d=q-vec3f(C,0.,0.);
    let d2=dot(d,d);
    if d2<R2 {
      let k=R2/max(d2,.0001);
      q=vec3f(C,0.,0.)+d*k;
      scale*=k;
    } else { break; }
  }
  let df=max(0.,length(q-vec3f(C,0.,0.))-1.79890744);
  let de=(q.x-q.y)*.70710678;
  let rib=length(vec2f(df,de))-.026;
  let node=length(q-vec3f(.3154617))-.048;
  let cell=smoothMin(rib,node,.018);
  return max(.78*cell/scale, dB);
}
// Exact 4D Stereographic S^3 Clifford Torus & Braided Hopf Fibration (zero loops!)
fn sdHopf(p:vec3f,r:f32,clock:f32)->f32 {
  let R=clamp(r,1.,8.);
  let u=p/R;
  let u2=dot(u,u);
  let inv=1./(1.+u2);
  var q=vec4f(2.*u*inv, (u2-1.)*inv);
  let c1=cos(clock*.42); let s1=sin(clock*.42);
  let c2=cos(clock*.29); let s2=sin(clock*.29);
  q=vec4f(c1*q.x-s1*q.w, q.y, q.z, s1*q.x+c1*q.w);
  q=vec4f(q.x, c2*q.y-s2*q.z, s2*q.y+c2*q.z, q.w);
  let theta=atan2(length(q.xy),length(q.zw))-.78539816;
  let braid=sin(6.*(atan2(q.y,q.x)-atan2(q.w,q.z)))*.09;
  let dS3=length(vec2f(theta,braid))-.082;
  return R*(1.+u2)*dS3/(2.+sqrt(u2)*abs(dS3));
}
fn sdKleinian(p:vec3f,r:f32,clock:f32)->f32 {
  let R=clamp(r,1.,6.);
  let dB=length(p)-R*2.4;
  if dB>.15 { return dB; }
  var q=p/R; var scale=1./R;
  let bend=1.+.08*sin(clock*.38);
  for(var i=0;i<7;i++){
    q=2.*clamp(q,vec3f(-1.),vec3f(1.))-q;
    let k=max(bend/max(dot(q,q),.0001),1.);
    q*=k; scale*=k;
  }
  return max(.75*(length(q.xz)-.42)/scale, dB);
}
fn cutShape(a:f32,b:f32)->f32 { return max(a,-b); }
fn smoothMin(a:f32,b:f32,k:f32)->f32 {
  let width=max(.001,k);
  let h=clamp(.5+.5*(b-a)/width,0.,1.);
  return mix(b,a,h)-width*h*(1.-h);
}
fn smoothCut(a:f32,b:f32,k:f32)->f32 { return -smoothMin(-a,b,k); }
fn smoothIntersect(a:f32,b:f32,k:f32)->f32 { return -smoothMin(-a,-b,k); }
fn chamferUnion(a:f32,b:f32,r:f32)->f32 {
  return min(min(a,b),(a-max(r,0.)+b)*.70710678);
}
fn stairsUnion(a:f32,b:f32,r:f32,n:f32)->f32 {
  if r<=0. { return min(a,b); }
  let s=r/max(n,1.);
  let u=b-r;
  let x=u-a+s;
  let m=x-2.*s*floor(x/(2.*s));
  return min(min(a,b),.5*(u+a+abs(m-s)));
}
fn shellSdf(d:f32,t:f32)->f32 { return abs(d)-max(t,.001); }
fn pipeSdf(a:f32,b:f32,r:f32)->f32 { return length(vec2f(a,b))-max(r,0.); }
fn roundSdf(d:f32,r:f32)->f32 { return d-r; }
fn relaxSdf(d:f32,k:f32)->f32 { return d*clamp(k,.1,4.); }

// Hygienic wrappers for Wisp-compiled 3D expressions
fn evalShapeRaw(p:vec3f,x:f32,t:f32)->f32 {
  SHAPE
}
fn shape(p:vec3f)->f32 {
  return clamp(safeFinite(evalShapeRaw(p, p.x, frame.time)), -64., 64.);
}
fn evalMaterialRaw(p:vec3f,x:f32,t:f32)->vec3f {
  MATERIAL
}
fn evalMaterial(p:vec3f)->vec3f {
  return clamp(safeFinite3(evalMaterialRaw(p, p.x, frame.time)), vec3f(0.), vec3f(4.));
}
fn evalSunDirRaw(x:f32,t:f32)->vec3f {
  SUN_DIR
}
fn evalSunPowerRaw(x:f32,t:f32)->f32 {
  SUN_POWER
}

// ---- 1D Ecosystem + 2D GPU Field Sampling ----
fn ecosystem(p:vec3f)->vec4f {
  let k=fract((p.x+p.z*.37)/32.+.5)*1024.;
  let i=u32(k)%1024u;
  return mix(cells[i],cells[(i+1u)%1024u],fract(k));
}
fn sampleField2D(xz:vec2f)->vec4f {
  let uv=fract((xz-vec2f(-16.,-20.))/32.);
  return textureSampleLevel(fieldTex, fieldSampler, uv, 0.0);
}
fn domainFade2D(xz:vec2f)->f32 {
  let rel=(xz-vec2f(-16.,-20.))/32.;
  let d=min(min(rel.x,1.-rel.x),min(rel.y,1.-rel.y));
  return smoothstep(0., .10, d);
}

// ---- Slab-Culled Musgrave Ridged-Hybrid + Living 2D Terrain ----
fn landBoundY()->f32 {
  return 0.72 + 2.65*frame.relief + 0.90*ext.matB.w;
}
fn land(p:vec3f)->f32 {
  let r=length(p.xz*vec2f(1.,.52));
  let bank=smoothstep(2.5,10.,r);
  let eco=ecosystem(p);
  let simMode=i32(round(ext.matB.z));
  var height=-.84 - eco.y*.55;
  var slope=.35;
  if bank>0. {
    let q=p.xz+vec2f(frame.seed*3.7,frame.seed);
    let rt=ridgedTerrain(q*.21);
    let baseWave=sin(q.x*.34+sin(q.y*.29))*cos(q.y*.25)*.45;
    let hills=baseWave + (rt.x-.42)*2.1;
    height+=bank*(1.30+hills*frame.relief*1.55);
    slope=.55+(1.95*bank+.4*select(0.,1.,r<10.))*frame.relief;
  }
  if simMode>=1 {
    let f2=sampleField2D(p.xz);
    if simMode==1 || simMode==2 {
      height+=ext.matB.w*(.55*f2.z + .32*f2.y)*smoothstep(1.2,5.5,r);
      slope+=ext.matB.w*.65;
    } else if simMode==3 {
      height-=f2.x*.65*domainFade2D(p.xz);
    }
  }
  return (p.y-height)*inverseSqrt(1.+slope*slope);
}
fn field(p:vec3f)->f32 {
  let d=shape(p);
  if frame.ground==0. { return d; }
  let yGap=p.y-landBoundY();
  if yGap>=d { return d; }
  return min(max(yGap,land(p)),d);
}

// ---- Optional Thurston Nil Closed-Form Helical Geodesic ----
fn nilPoint(origin:vec3f,dir:vec3f,s:f32,kappa:f32)->vec3f {
  let c=dir.y;
  let om=2.*kappa*c;
  let a=om*s;
  var g:vec3f;
  if abs(a)<.001 { g=dir*s; }
  else {
    let rh2=max(0.,1.-c*c);
    g=vec3f((dir.x*sin(a)-dir.z*(1.-cos(a)))/om,
            c*s+(rh2/(2.*c))*(s-sin(a)/om),
            (dir.z*sin(a)+dir.x*(1.-cos(a)))/om);
  }
  return vec3f(origin.x+g.x, origin.y+g.y+kappa*(origin.x*g.z-origin.z*g.x), origin.z+g.z);
}
fn rayPos(origin:vec3f,dir:vec3f,t:f32)->vec3f {
  let curv=ext.atmB.x;
  if curv>.001 { return nilPoint(origin,dir,t,curv*.09); }
  return origin+dir*t;
}

// ---- Depth-Adaptive Shimmer-Free Normal + Free Local Lipschitz Scale ----
fn normalAndScale(p:vec3f,depth:f32,dir:vec3f,pixelRadius:f32,isPrimary:bool)->vec4f {
  let eps=clamp(depth*pixelRadius*.55, .001, .035);
  var grad=vec3f(0.);
  for(var i=0u;i<4u;i++){
    let e=.57735*(2.*vec3f(f32(((i+3u)>>1u)&1u), f32((i>>1u)&1u), f32(i&1u))-1.);
    grad+=e*field(p+e*eps);
  }
  let mag=length(grad);
  if mag<1e-6 { return vec4f(0.,1.,0.,1.); }
  let L=clamp(mag/(4.*.57735*.57735*eps), .25, 1.35);
  let geoN=grad/mag;
  if !isPrimary || frame.metalness<=0. || frame.relief<=0. { return vec4f(geoN, L); }
  let ndotv=max(0.,dot(geoN,-dir));
  let footprint=depth*pixelRadius/max(ndotv,.12);
  let rippleFade=exp(-footprint*10.)*smoothstep(.02,.30,ndotv);
  let q=p*vec3f(4.,7.,4.);
  let ripple=sin(q.yzx+sin(q.zxy+vec3f(frame.time))+vec3f(frame.time));
  let tangentRipple=ripple-geoN*dot(ripple,geoN);
  return vec4f(normalize(geoN+(.065*frame.relief*frame.metalness*rippleFade)*tangentRipple), L);
}

// ---- Physical Atmosphere (Nishita + Chapman + Ozone + Hillaire Multi-Scatter), Clouds, Aurora & Cosmos ----
struct SkyParams {
  betaR: vec3f, betaO: vec3f,
  turbidity: f32, mieG: f32,
  cloudCover: f32, cloudDark: f32,
  auroraAmt: f32, cosmosAmt: f32,
  solarE: f32, mood: i32,
}
fn skyTint(dir:vec3f)->vec3f {
  return clamp(safeFinite3(evalSkyRaw(dir.x, frame.time)), vec3f(0.), vec3f(1.));
}
fn getSkyParams(sunY:f32, tint:vec3f, rain:f32)->SkyParams {
  let mood=i32(round(ext.atmA.x));
  // Calibrated solarE (~8.5) so AgX preserves rich saturated sunset/dawn hues without chalky washout
  var p=SkyParams(vec3f(.005802,.013558,.0331), vec3f(.00065,.001881,.000085),
                  1.95, .82, .36, 0., 0., 1., 8.5, mood);
  let storm=smoothstep(.35,.85,rain);
  if mood==0 {
    let night=smoothstep(.04,-.16,sunY);
    p.turbidity=mix(2.1,4.2,storm)*(1.-.3*night);
    p.cloudCover=mix(.34,.78,storm)*(1.-.55*night);
    p.cloudDark=storm*.62;
    p.auroraAmt=night*.85;
  } else if mood==1 { // Golden Dawn
    p.betaO*=1.55; p.turbidity=1.65; p.mieG=.82; p.cloudCover=.34; p.solarE=9.2;
  } else if mood==2 { // Storm
    p.turbidity=4.2; p.mieG=.58; p.cloudCover=.82; p.cloudDark=.72; p.solarE=6.5;
  } else if mood==3 { // Alien Twilight (vivid magenta-indigo zenith + warm amber horizon)
    let w=max(tint,vec3f(.06));
    p.betaR=normalize(w*vec3f(1.45,.75,1.25))*.038;
    p.betaO=vec3f(.0018,.0028,.0008);
    p.turbidity=1.85; p.mieG=.84; p.cloudCover=.28; p.cosmosAmt=1.5; p.auroraAmt=.35; p.solarE=7.0;
  } else if mood==4 { // Aurora Night
    p.turbidity=.85; p.cloudCover=.06; p.auroraAmt=1.35; p.cosmosAmt=1.8; p.solarE=2.2;
  } else if mood==5 { // Deep Abyss / Bioluminescent Night
    p.betaR=vec3f(.003,.014,.032); p.turbidity=.7; p.cloudCover=.0; p.auroraAmt=.35; p.cosmosAmt=1.5; p.solarE=1.6;
  } else { // High-Key Sanctuary
    p.betaR=vec3f(.0045,.011,.028); p.turbidity=1.4; p.mieG=.72; p.cloudCover=.22; p.solarE=10.5;
  }
  return p;
}

fn raySphereTop(r:f32,mu:f32,rad:f32)->f32 {
  let d=r*r*(mu*mu-1.)+rad*rad;
  return max(0.,-r*mu+sqrt(max(d,0.)));
}
fn chapmanOD(h:f32,muS:f32,H:f32)->f32 {
  let r=RE+h;
  if muS<0. {
    let rMin=r*sqrt(max(0.,1.-muS*muS));
    if rMin<RE { return 1e5; }
    let hMin=rMin-RE;
    let kMin=sqrt(1.5707963*rMin*H);
    let kCur=sqrt(1.5707963*r*H);
    let c=-muS;
    let mCur=H/(c+(H/kCur)*exp(-5.*c));
    return max(0.,2.*exp(-hMin/H)*kMin-exp(-h/H)*mCur);
  }
  let k=sqrt(1.5707963*r*H);
  return exp(-h/H)*H/(muS+(H/k)*exp(-5.5*muS));
}
fn ozoneOD(h:f32,muS:f32)->f32 {
  let r=RE+h;
  if muS<0. {
    let rMin=r*sqrt(max(0.,1.-muS*muS));
    if rMin<RE { return 1e5; }
    let above=clamp((40.-(rMin-RE))/30.,0.,1.);
    return 170.*above*select(0.,2.,h<40.);
  }
  let rem=select(select(1.,1.-.5*pow((h-10.)/15.,2.),h>=10.),
                 select(0.,.5*pow((40.-h)/15.,2.),h<40.), h>=25.);
  return 15.*rem*inverseSqrt(muS*muS+.0076);
}
fn phaseRayleigh(c:f32)->f32 { return .0596831*(1.+c*c); }
fn phaseHG(mu:f32,g:f32)->f32 {
  let g2=g*g;
  let d=max(1.+g2-2.*g*mu,1e-4);
  return INV_4PI*(1.-g2)/(d*sqrt(d));
}
fn phaseDualHG(mu:f32,gFwd:f32,gBack:f32,w:f32)->f32 {
  return mix(phaseHG(mu,gBack), phaseHG(mu,gFwd), w);
}
fn beerPowder(tau:f32,mu:f32)->f32 {
  let b=exp(-tau);
  let p=1.-exp(-2.*tau);
  return b*mix(2.*p,1.,clamp(.5+.5*mu,0.,1.));
}
fn sunTransmittance(sunY:f32,sp:SkyParams)->vec3f {
  if sunY<-.08 { return vec3f(0.); }
  let odR=chapmanOD(.05,max(sunY,0.),8.0);
  let odM=chapmanOD(.05,max(sunY,0.),1.2)*sp.turbidity;
  let odO=ozoneOD(.05,max(sunY,0.));
  let tau=sp.betaR*odR+vec3f(.008396*odM)+sp.betaO*odO;
  return exp(-min(tau,vec3f(40.)))*smoothstep(-.06,.015,sunY);
}
struct SunSkyCache {
  tSun: vec3f,
  tSunClamped: vec3f,
  tHigh: vec3f,
  day: f32,
}
fn makeSunSky(sunY:f32,sp:SkyParams)->SunSkyCache {
  let sy=max(sunY,0.);
  let mS=1./(sy+.035*exp(-5.*sy));
  let tHigh=exp(-(sp.betaR*(.18*mS)+sp.betaO*(14.*inverseSqrt(sy*sy+.008))));
  let tSun=sunTransmittance(sunY,sp);
  var tSunC=tSun;
  if sunY<.005 { tSunC=sunTransmittance(.005,sp); }
  return SunSkyCache(tSun, tSunC, tHigh, smoothstep(-.16,.04,sunY));
}
fn fastSkyCached(dir:vec3f,sun:vec3f,power:f32,sp:SkyParams,sc:SunSkyCache)->vec3f {
  let muV=max(dir.y,.003);
  let cosT=dot(dir,sun);
  let mV=1./(muV+.035*exp(-5.*muV));
  let rayleigh=sp.betaR*(8.*mV)*phaseRayleigh(cosT)*sc.tHigh*exp(-sp.betaR*(2.5*mV));
  let horizon=vec3f(1.)-exp(-sp.betaR*(7.*mV)-vec3f(.01*sp.turbidity*mV));
  let mie=vec3f(phaseHG(cosT,sp.mieG)*.0048*sp.turbidity*mV)*sc.tSunClamped;
  let ms=(sp.betaR*18.+vec3f(.08))*sc.tHigh*(.12+.22*pow(1.-muV,3.));
  let col=(rayleigh+horizon*sc.tSunClamped*.34+mie+ms)*(sp.solarE*.48*power*sc.day);
  let lum=dot(col,vec3f(.2126,.7152,.0722));
  return mix(col,vec3f(lum)*vec3f(.82,.88,.98),sp.cloudDark*.55);
}
fn fastSky(dir:vec3f,sun:vec3f,power:f32,sp:SkyParams)->vec3f {
  return fastSkyCached(dir,sun,power,sp,makeSunSky(sun.y,sp));
}
fn physicalSky(dir:vec3f,sun:vec3f,power:f32,sp:SkyParams)->vec3f {
  let muV=max(dir.y,.002);
  let cosT=dot(dir,sun);
  let pR=phaseRayleigh(cosT);
  let pM=mix(phaseHG(cosT,sp.mieG),phaseHG(cosT,.35),.25);
  let tMax=raySphereTop(RE+.05,muV,RA);
  var Tv=vec3f(1.); var L=vec3f(0.); var prevT=0.;
  for(var i=1;i<=6;i++){
    let u=f32(i)/6.;
    let currT=tMax*u*u;
    let dt=currT-prevT;
    let midT=.5*(prevT+currT);
    prevT=currT;
    let pos=vec3f(dir.x*midT,(RE+.05)+muV*midT,dir.z*midT);
    let r=length(pos);
    let h=max(0.,r-RE);
    let muS=dot(pos,sun)/r;
    let dR=exp(-h/8.0);
    let dM=exp(-h/1.2)*sp.turbidity;
    let dO=max(0.,1.-abs(h-25.)/15.);
    let odR=chapmanOD(h,muS,8.0);
    let odM=chapmanOD(h,muS,1.2)*sp.turbidity;
    let odO=ozoneOD(h,muS);
    let extC=sp.betaR*dR+vec3f(.008396*dM)+sp.betaO*dO;
    let stepT=exp(-extC*dt);
    let tauS=sp.betaR*odR+vec3f(.008396*odM)+sp.betaO*odO;
    let Tsun=exp(-min(tauS,vec3f(40.)));
    let scatSingle=(sp.betaR*(dR*pR)+vec3f(.003996*dM*pM))*Tsun;
    let msVis=smoothstep(-.20,.14,muS);
    let Tms=exp(-min(sp.betaR*(odR*.28)+vec3f(.008396*odM*.22)+sp.betaO*(odO*.55),vec3f(40.)));
    let scatMS=(sp.betaR*dR+vec3f(.003996*dM))*(.048*msVis)*Tms;
    let scat=scatSingle+scatMS;
    L+=Tv*(scat-scat*stepT)/max(extC,vec3f(1e-6));
    Tv*=stepT;
  }
  let sunDisc=smoothstep(.9992,.99985,cosT)*smoothstep(-.01,.02,dir.y);
  let sunGlow=sunTransmittance(sun.y,sp)*sunDisc*26.*(1.-sp.cloudDark*.85);
  let twilightBoost=mix(1.,1.9,smoothstep(.04,-.08,sun.y)*smoothstep(-.20,-.06,sun.y));
  let skyCol=(L*sp.solarE*twilightBoost+sunGlow)*power;
  let lum=dot(skyCol,vec3f(.2126,.7152,.0722));
  return mix(skyCol,vec3f(lum)*vec3f(.82,.88,.98),sp.cloudDark*.55);
}

fn fbmCloud(pIn:vec2f)->f32 {
  var p=pIn; var a=.52; var s=0.;
  for(var i=0;i<3;i++){
    s+=a*noise2D_d(p).x;
    p=M2*p*2.04+vec2f(17.1,31.7);
    a*=.5;
  }
  return s;
}
fn skyClouds(dir:vec3f,sun:vec3f,sunCol:vec3f,skyAmb:vec3f,sp:SkyParams,t:f32)->vec4f {
  if dir.y<.015 || sp.cloudCover<.02 { return vec4f(0.); }
  let dist=sqrt(RE*RE*dir.y*dir.y+2.*RE*3.2)-RE*dir.y;
  let p=dir.xz*(dist*.036)+vec2f(t*.020,t*.008);
  let cover=1.-sp.cloudCover;
  let base=fbmCloud(p);
  if base<cover-.16 { return vec4f(0.); }
  let detail=fbmCloud(p*2.6-vec2f(t*.025,0.));
  let density=smoothstep(cover,cover+.42,base*.78+detail*.22);
  if density<.001 { return vec4f(0.); }
  let dSun=smoothstep(cover,cover+.42,fbmCloud(p+sun.xz*.28));
  let optical=mix(density,dSun,.65)*mix(1.4,3.4,sp.cloudDark);
  let phase=phaseDualHG(dot(dir,sun),.74,-.22,.78);
  let direct=sunCol*(beerPowder(optical,dot(dir,sun))*(.45+3.4*phase))*(1.-sp.cloudDark*.42);
  let ambient=skyAmb*mix(.32,.14,sp.cloudDark)*(.6+.4*(1.-density));
  let alpha=clamp(density*mix(.68,.92,sp.cloudDark)*smoothstep(.015,.22,dir.y),0.,1.);
  return vec4f((direct+ambient)*alpha, alpha);
}

// Stratified Geomagnetic Aurora Borealis (Oxygen 557.7nm/630nm + Nitrogen violet edge)
fn triW(x:f32)->f32 { return abs(fract(x)-.5); }
fn tri2(p:vec2f)->vec2f { return vec2f(triW(p.x)+triW(p.y), triW(p.y+triW(p.x))); }
fn auroraField(pIn:vec2f,t:f32)->f32 {
  var p=pIn; var z=1.6; var rz=0.; var bp=p;
  let rot=mat2x2f(.73,.68,-.68,.73);
  for(var i=0;i<3;i++){
    p-=tri2(bp*1.85)*.65/z;
    bp*=1.35; z*=1.55;
    p=rot*p*1.22+vec2f(t*.042,-t*.018);
    rz+=triW(p.x+triW(p.y))/z;
  }
  return clamp(1./pow(max(rz*24.,.35),1.35),0.,1.);
}
fn auroraSkySteps(dir:vec3f,t:f32,amount:f32,steps:i32)->vec3f {
  if dir.y<.01 || amount<.01 { return vec3f(0.); }
  var accum=vec3f(0.);
  let hf=smoothstep(.01,.20,dir.y)*smoothstep(.98,.25,dir.y);
  let invS=1./f32(max(steps-1,1));
  for(var i=0;i<steps;i++){
    let u=f32(i)*invS;
    let alt=.95+u*1.35;
    let p=dir.xz/(dir.y+.18)*alt;
    let fold=auroraField(p*.55+vec2f(t*.018,0.),t);
    let rays=.65+.35*sin(p.x*19.+sin(p.y*7.+t*.6)*2.5);
    let band=fold*rays*exp(-2.1*u);
    let baseEdge=vec3f(.55,.14,.85)*exp(-22.*u*u);
    let mainGlow=mix(vec3f(.08,.98,.52),vec3f(.12,.72,.95),smoothstep(.1,.65,u));
    let upperRed=vec3f(.72,.12,.52)*smoothstep(.45,.95,u);
    accum+=(baseEdge+mainGlow+upperRed)*band;
  }
  return accum*(.34*amount*hf*(8./f32(max(steps,1))));
}
fn auroraSky(dir:vec3f,t:f32,amount:f32)->vec3f {
  return auroraSkySteps(dir,t,amount,select(7,5,ext.atmB.w>.5));
}

// Anti-Aliased 3D Blackbody Starfield & Galactic Nebula Cosmos
fn starBlackbody(u:f32)->vec3f {
  let r=select(1.-.38*(u-.65)/.35,1.,u<.65);
  let g=.62+.38*min(u/.55,1.)-.18*max((u-.65)/.35,0.);
  let b=.35+.65*min(u/.65,1.);
  return vec3f(r,g,b);
}
fn starLayer(dir:vec3f,scale:f32,density:f32,t:f32)->vec3f {
  let p=dir*scale;
  let id=floor(p);
  let h=hash33(id);
  if h.x<density { return vec3f(0.); }
  let center=.18+.64*hash33(id+vec3f(17.3));
  let d=length(fract(p)-center);
  let mag=pow(max((h.x-density)/(1.-density),0.),3.2);
  let core=exp(-d*d*mix(55.,26.,mag));
  let tw=1.-mix(.10,.32,pow(1.-clamp(dir.y,0.,1.),3.))*(.5+.5*sin(t*(2.5+5.*h.y)+h.z*62.8));
  return starBlackbody(h.z)*(core*(.25+2.4*mag)*tw);
}
fn cosmosFbm(pIn:vec3f)->f32 {
  var p=pIn; var s=0.; var a=.5;
  for(var i=0;i<3;i++){
    s+=a*(.5+.5*dot(sin(p),cos(p.yzx))*.577);
    p=p.yzx*2.07+vec3f(1.7,3.1,2.3);
    a*=.5;
  }
  return s;
}
fn cosmosSky(dir:vec3f,skyLuma:f32,t:f32,cosmosAmt:f32)->vec3f {
  let vis=cosmosAmt*smoothstep(.01,.24,dir.y)/(1.+14.*skyLuma);
  if vis<.005 { return vec3f(0.); }
  var col=starLayer(dir,95.,.90,t)*1.25+starLayer(dir,210.,.85,t)*.48;
  let gal=normalize(vec3f(dir.x*.82-dir.y*.57, dir.x*.48+dir.y*.69-dir.z*.54, dir.x*.31+dir.y*.44+dir.z*.84));
  let band=exp(-12.*gal.y*gal.y);
  if band>.025 {
    let warp=cosmosFbm(gal*3.2);
    let clouds=cosmosFbm(gal*5.4+vec3f(warp*1.7));
    let rift=1.-.70*smoothstep(.42,.74,cosmosFbm(gal*7.0+vec3f(4.1)))*exp(-36.*gal.y*gal.y);
    let mw=mix(vec3f(.14,.22,.48),vec3f(.82,.72,.64),smoothstep(.38,.78,clouds))*(band*clouds*rift*.26);
    let hA=pow(max(0.,cosmosFbm(gal*5.8+vec3f(9.2,warp,2.1))-.57)*2.4,2.);
    let o3=pow(max(0.,cosmosFbm(gal*4.8+vec3f(2.4,7.7,warp))-.59)*2.5,2.);
    let neb=(vec3f(.85,.20,.38)*hA+vec3f(.14,.68,.82)*o3)*(band*.42);
    col+=(mw+neb)/(1.+7.*skyLuma);
  }
  return col*vis;
}

// Fast loop-free ambient/IBL sky (zero aurora or Nishita march loops)
fn moodSkyBlend(baseSky:vec3f,dir:vec3f,sun:vec3f,topLin:vec3f,mood:i32)->vec3f {
  if mood==0 {
    let sunsetBand=vec3f(1.25,.38,.14)*exp(-4.2*max(dir.y,0.))*(.5+.7*pow(max(dot(dir,sun),0.),3.));
    let duskZenith=mix(vec3f(.05,.07,.20), topLin*.9+.04, .55);
    return mix(baseSky*.85, mix(sunsetBand, duskZenith, smoothstep(-.02,.48,dir.y)), .42);
  } else if mood==1 {
    let dawnBand=vec3f(1.35,.58,.24)*exp(-3.8*max(dir.y,0.))*(.45+.75*pow(max(dot(dir,sun),0.),3.));
    return mix(baseSky*.82, mix(dawnBand, vec3f(.07,.14,.34), smoothstep(0.,.52,dir.y)), .40);
  } else if mood==3 {
    let alienHor=vec3f(.95,.36,.28)*exp(-3.6*max(dir.y,0.));
    let alienZen=mix(vec3f(.08,.02,.18), topLin*.8, .65);
    return mix(baseSky*.65, mix(alienHor, alienZen, smoothstep(0.,.5,dir.y)), .58);
  } else if mood==4 {
    return baseSky*.5+mix(vec3f(.015,.035,.075), vec3f(.006,.012,.038), smoothstep(0.,.6,max(dir.y,0.)));
  } else if mood==5 {
    return mix(vec3f(.006,.018,.045), topLin*.25+vec3f(.006,.016,.040), smoothstep(0.,.7,max(dir.y,0.)));
  } else if mood==6 {
    return mix(vec3f(.86,.80,.72), mix(vec3f(.48,.58,.76), topLin, .35), smoothstep(0.,.65,max(dir.y,0.)));
  }
  return baseSky;
}
fn ambientSkyCached(dir:vec3f,sun:vec3f,power:f32,sp:SkyParams,sc:SunSkyCache,top:vec3f,topLin:vec3f)->vec3f {
  let glow=top*(.08+1.45*pow(max(-dir.z,0.),52.));
  if frame.skyHaze>=.995 { return glow; }
  var sky=moodSkyBlend(fastSkyCached(dir,sun,power,sp,sc),dir,sun,topLin,sp.mood);
  if sp.auroraAmt>.05 {
    sky+=vec3f(.06,.34,.28)*(sp.auroraAmt*smoothstep(-.05,.45,dir.y)*.28);
  }
  return mix(sky,glow,frame.skyHaze);
}
fn ambientSky(dir:vec3f,sun:vec3f,power:f32,sp:SkyParams,top:vec3f)->vec3f {
  if frame.skyHaze>=.995 { return top*(.08+1.45*pow(max(-dir.z,0.),52.)); }
  let topLin=pow(max(top,vec3f(0.)),vec3f(2.0));
  return ambientSkyCached(dir,sun,power,sp,makeSunSky(sun.y,sp),top,topLin);
}
fn atmosphere(dir:vec3f,sun:vec3f,power:f32,isPrimary:bool)->vec3f {
  let top=skyTint(dir);
  let glow=top*(.08+1.45*pow(max(-dir.z,0.),52.));
  if frame.skyHaze>=.995 { return glow; }
  let sp=getSkyParams(sun.y,top,cells[0].x);
  if !isPrimary {
    var sky=ambientSky(dir,sun,power,sp,top);
    if sp.auroraAmt>.05 && dir.y>.01 {
      sky+=auroraSkySteps(dir,frame.time,sp.auroraAmt,3)*.55;
    }
    return sky;
  }
  let topLin=pow(max(top,vec3f(0.)),vec3f(2.0));
  var sky=moodSkyBlend(physicalSky(dir,sun,power,sp),dir,sun,topLin,sp.mood);
  let skyLum=dot(sky,vec3f(.2126,.7152,.0722));
  sky+=cosmosSky(dir,skyLum,frame.time,sp.cosmosAmt);
  sky+=auroraSky(dir,frame.time,sp.auroraAmt);
  let sunCol=sunTransmittance(sun.y,sp)*(power*2.2);
  let skyAmb=fastSky(vec3f(0.,.5,.866),sun,power,sp)+vec3f(.015,.025,.04);
  let cl=skyClouds(dir,sun,sunCol,skyAmb,sp,frame.time);
  sky=sky*(1.-cl.a)+cl.rgb;
  return mix(sky,glow,frame.skyHaze);
}

// ---- Enhanced Sphere Tracing (Keinert 2014 + Balint/Valasek 2018 + Galin 2020) + Cone AA ----
struct TraceHit {
  depth: f32,
  edge0Depth: f32, edge0Alpha: f32,
  edge1Depth: f32, edge1Alpha: f32,
}
fn refineHit(origin:vec3f,dir:vec3f,tLo:f32,tHi:f32)->f32 {
  var lo=tLo; var hi=tHi;
  for(var j=0;j<4;j++){
    let mid=.5*(lo+hi);
    if field(rayPos(origin,dir,mid))>0. { lo=mid; } else { hi=mid; }
  }
  return .5*(lo+hi);
}
fn tracePrimary(origin:vec3f,dir:vec3f,limit:f32,pixelRadius:f32)->TraceHit {
  var hit=TraceHit(limit,-1.,0.,-1.,0.);
  var t=.015;
  var prevR=0.;
  var stepLen=0.;
  var omega=1.;
  var cooldown=0;
  var inCone=false;
  var candDepth=-1.;
  var candRatio=1.;
  let curved=ext.atmB.x>.001;
  let maxSteps=select(60,46,ext.atmB.w>.5);
  let omegaMax=select(1.58,1.25,curved);
  let groundCeil=landBoundY()+.15;
  let upwardStraight=!curved && dir.y>=0.;
  for(var i=0;i<maxSteps;i++){
    let pos=rayPos(origin,dir,t);
    var signedD: f32;
    if upwardStraight && pos.y>groundCeil { signedD=shape(pos); }
    else { signedD=field(pos); }
    if omega>1. && (signedD<0. || (signedD+prevR)<stepLen) {
      t-=(stepLen-prevR);
      stepLen=0.; omega=1.; cooldown=2;
      continue;
    }
    let coneR=max(.0004,t*pixelRadius);
    let hitEps=.35*coneR;
    if signedD<=hitEps {
      if signedD<=0. && stepLen>0. && t<24. { hit.depth=refineHit(origin,dir,t-stepLen,t); }
      else { hit.depth=min(limit,t+max(0.,signedD)); }
      return hit;
    }
    let ratio=signedD/(2.*coneR);
    if inCone && ratio>candRatio {
      let alpha=clamp(1.-candRatio,0.,1.);
      if alpha>.08 {
        if hit.edge0Alpha<=0. { hit.edge0Depth=candDepth; hit.edge0Alpha=alpha; }
        else if alpha>hit.edge1Alpha { hit.edge1Depth=candDepth; hit.edge1Alpha=alpha; }
      }
      inCone=false; candRatio=1.;
    }
    if ratio<1. && (!inCone || ratio<candRatio) {
      inCone=true; candDepth=t; candRatio=ratio;
    }
    if cooldown>0 { cooldown-=1; omega=1.; }
    else if stepLen>1e-6 {
      let c=(prevR-signedD)/stepLen;
      if c>1.05 { omega=1./min(c,2.2); }
      else { omega=clamp(1.85/(1.+max(c,0.)),1.,omegaMax); }
    } else { omega=select(1.25,1.1,curved); }
    if ratio<1.5 { omega=min(omega,1.22); }
    prevR=signedD;
    stepLen=signedD*omega;
    t+=stepLen;
    if t>=limit { break; }
  }
  if inCone {
    let alpha=clamp(1.-candRatio,0.,1.);
    if alpha>.08 {
      if hit.edge0Alpha<=0. { hit.edge0Depth=candDepth; hit.edge0Alpha=alpha; }
      else if alpha>hit.edge1Alpha { hit.edge1Depth=candDepth; hit.edge1Alpha=alpha; }
    }
  }
  return hit;
}
fn traceReflection(origin:vec3f,dir:vec3f,limit:f32,baseCone:f32,pixelRadius:f32)->f32 {
  var t=.02; var prevR=0.; var stepLen=0.; var omega=1.; var cooldown=0;
  let steps=select(34,26,ext.atmB.w>.5);
  let groundCeil=landBoundY()+.15;
  let upward=dir.y>=0.;
  for(var i=0;i<steps;i++){
    let pos=origin+dir*t;
    var signedD: f32;
    if upward && pos.y>groundCeil { signedD=shape(pos); }
    else { signedD=field(pos); }
    if omega>1. && (signedD<0. || (signedD+prevR)<stepLen) {
      t-=(stepLen-prevR); stepLen=0.; omega=1.; cooldown=2; continue;
    }
    if signedD<=max(.002,.5*(baseCone+t*pixelRadius)) { return min(limit,t+max(0.,signedD)); }
    if cooldown>0 { cooldown-=1; omega=1.; }
    else if stepLen>1e-6 {
      let c=(prevR-signedD)/stepLen;
      omega=select(clamp(1.9/(1.+max(c,0.)),1.,1.65), 1./min(c,2.2), c>1.05);
    } else { omega=1.28; }
    prevR=signedD; stepLen=signedD*omega; t+=stepLen;
    if t>=limit { return limit; }
  }
  return limit;
}

// ---- GGX PBR + Belcour & Barla (2017) Thin-Film Iridescence + Snell Chromatic Dispersion ----
fn pow5(x:f32)->f32 { let t=clamp(x,0.,1.); let t2=t*t; return t2*t2*t; }
fn D_GGX(NoH:f32,a:f32)->f32 {
  let a2=a*a; let d=(NoH*NoH)*(a2-1.)+1.;
  return a2/(PI*max(d*d,1e-6));
}
fn V_SmithGGXFast(NoV:f32,NoL:f32,a:f32)->f32 {
  return .5/max(mix(2.*NoL*NoV,NoL+NoV,a),1e-5);
}
fn F_Schlick(VoH:f32,f0:vec3f)->vec3f { return f0+(vec3f(1.)-f0)*pow5(1.-VoH); }
fn envBRDFApprox(f0:vec3f,r:f32,NoV:f32)->vec3f {
  let r4=r*vec4f(-1.,-.0275,-.572,.022)+vec4f(1.,.0425,1.04,-.04);
  let a004=min(r4.x*r4.x,exp2(-9.28*NoV))*r4.x+r4.y;
  let ab=vec2f(-1.04,1.04)*a004+r4.zw;
  return f0*ab.x+vec3f(ab.y);
}
const XYZ_TO_REC709 = mat3x3f(
  vec3f( 2.689655, -1.022108,  0.061224),
  vec3f(-1.275862,  1.978287, -0.224490),
  vec3f(-0.413793,  0.043822,  1.163265)
);
fn evalSensitivity(opdUm:f32,shift:f32)->vec3f {
  let opd2=opdUm*opdUm;
  var xyz=vec3f(.846590,1.000222,1.001122)*cos(vec3f(10.5620,11.2802,13.8758)*opdUm+shift)
         *exp(-vec3f(.170855,.367331,.261035)*opd2);
  xyz.x+=.153868*cos(14.0737*opdUm+shift)*exp(-.178766*opd2);
  return XYZ_TO_REC709*xyz;
}
fn F_Iridescence(cosTheta1:f32,filmIor:f32,dUm:f32,baseF0:vec3f)->vec3f {
  let eta2=max(filmIor,1.001);
  let cosTheta2=sqrt(max(0.,1.-(1.-cosTheta1*cosTheta1)/(eta2*eta2)));
  let opdUm=2.*eta2*dUm*cosTheta2;
  let r0_12=(eta2-1.)/(eta2+1.);
  let R12=r0_12*r0_12+(1.-r0_12*r0_12)*pow5(1.-cosTheta1);
  let T121=1.-R12;
  let s=sqrt(clamp(baseF0,vec3f(0.),vec3f(.999)));
  let eta3=(vec3f(1.)+s)/(vec3f(1.)-s);
  let r0_23=(eta3-vec3f(eta2))/(eta3+vec3f(eta2));
  let f0_23=r0_23*r0_23;
  let R23=f0_23+(vec3f(1.)-f0_23)*pow5(1.-cosTheta2);
  let phi23=select(0.,PI,dot(eta3,vec3f(1./3.))>eta2);
  let Rs=(T121*T121*R23)/max(vec3f(1.)-R12*R23,vec3f(1e-5));
  var I=vec3f(R12)+Rs;
  var Cm=Rs-vec3f(T121);
  let r123=sqrt(max(R12*R23,vec3f(0.)));
  for(var m=1;m<=2;m++){
    Cm*=r123;
    I+=2.*Cm*evalSensitivity(f32(m)*opdUm, f32(m)*phi23);
  }
  return clamp(I,vec3f(0.),vec3f(1.));
}

// Single-march 3-channel chromatic dispersion & Snell refraction with Beer-Lambert absorption
fn traceInterior(origin:vec3f,dir:vec3f)->f32 {
  var t=.02;
  let steps=select(24,14,ext.atmB.w>.5);
  for(var i=0;i<steps;i++){
    let d=-field(origin+dir*t);
    if d<.005+t*.002 { return t; }
    t+=max(d*.9,.01);
    if t>=14. { return 14.; }
  }
  return t;
}
fn refractDispersion(p:vec3f,dir:vec3f,n:vec3f,albedo:vec3f,sun:vec3f,power:f32)->vec3f {
  let ior=1.48; let disp=.048;
  let tG=refract(dir,n,1./ior);
  let tR=refract(dir,n,1./(ior-disp));
  let tB=refract(dir,n,1./(ior+disp));
  let enterP=p-n*.025;
  let exitDist=traceInterior(enterP,tG);
  let pOut=enterP+tG*exitDist;
  let nOut=-normalAndScale(pOut,exitDist,tG,.003,false).xyz;
  var eR=refract(tR,nOut,ior-disp); if dot(eR,eR)<.001 { eR=reflect(tR,nOut); }
  var eG=refract(tG,nOut,ior);      if dot(eG,eG)<.001 { eG=reflect(tG,nOut); }
  var eB=refract(tB,nOut,ior+disp); if dot(eB,eB)<.001 { eB=reflect(tB,nOut); }
  let dR=normalize(eR); let dG=normalize(eG); let dB=normalize(eB);
  let top=skyTint(dG);
  let topLin=pow(max(top,vec3f(0.)),vec3f(2.0));
  let sp=getSkyParams(sun.y,top,cells[0].x);
  let sc=makeSunSky(sun.y,sp);
  var refr=vec3f(
    ambientSkyCached(dR,sun,power,sp,sc,top,topLin).r,
    ambientSkyCached(dG,sun,power,sp,sc,top,topLin).g,
    ambientSkyCached(dB,sun,power,sp,sc,top,topLin).b
  );
  if frame.skyHaze<.995 && sp.auroraAmt>.05 && dG.y>.01 {
    refr+=auroraSkySteps(dG,frame.time,sp.auroraAmt,3)*.55;
  }
  let sigma=-log(max(albedo,vec3f(.04)))*1.1;
  return refr*exp(-sigma*min(exitDist,8.));
}

// ---- Lipschitz-Calibrated AO, Aaltonen Soft Shadows, Slab-Thickness SSS, Caustics, God Rays ----
fn calcAO(p:vec3f,n:vec3f,invL:f32)->f32 {
  let hs=array<f32,4>(.04,.14,.32,.62);
  var occ=0.; var w=1.;
  for(var i=0;i<4;i++){
    let h=hs[i];
    occ+=max(0.,h-field(p+n*h)*invL)*w;
    w*=.60;
  }
  return clamp(1.-2.0*occ, .10, 1.);
}
fn multiBounceAO(ao:f32,albedo:vec3f)->vec3f {
  return vec3f(ao)/max(vec3f(1.)-.8*albedo*(1.-ao),vec3f(.2));
}
fn specOcclusion(ndv:f32,ao:f32,rough:f32)->f32 {
  return clamp(pow(max(ndv+ao,1e-4),exp2(-16.*rough-1.))-1.+ao, 0., 1.);
}
fn softShadow(p:vec3f,n:vec3f,sun:vec3f,bias:f32)->f32 {
  var res=1.; var t=max(.025,bias*2.); var ph=1e10; var prevStep=1e10;
  let ro=p+n*bias;
  let steps=select(16,12,ext.atmB.w>.5);
  let groundCeil=landBoundY();
  let upward=sun.y>=0.;
  for(var i=0;i<steps;i++){
    let q=ro+sun*t;
    var d: f32;
    if upward && q.y>groundCeil { d=shape(q); }
    else { d=field(q); }
    if d<.0008 { return 0.; }
    var y=0.;
    if i>0 && abs(d-ph)<prevStep { y=(d*d-ph*ph+prevStep*prevStep)/(2.*prevStep); }
    let h=sqrt(max(0.,d*d-y*y));
    res=min(res, 10.*h/max(.0001,t-y));
    ph=d; prevStep=clamp(d,.02,1.4); t+=prevStep;
    if res<.005 || t>=16. { break; }
  }
  res=clamp(res,0.,1.);
  return res*res*(3.-2.*res);
}
fn calcSSS(p:vec3f,n:vec3f,dir:vec3f,sun:vec3f,invL:f32,tint:vec3f)->vec3f {
  let hLT=normalize(sun+n*.35);
  let backLobe=pow(clamp(dot(dir,hLT),0.,1.),3.);
  let w1=max(0., .24-field(p+sun*.24)*invL);
  let w2=max(0., .68-field(p+sun*.68)*invL);
  let sigma=vec3f(4.8,2.2,1.6)/(max(tint,vec3f(.15)));
  let trans=.55*exp(-sigma*w1)+.45*exp(-sigma*w2);
  let wrapBack=clamp((.45-dot(n,sun))/1.45,0.,1.);
  return trans*(.25+1.35*backLobe)*wrapBack;
}

// Fast single-pass 3-octave wave-interference chromatic caustics (Taylor RGB phase dispersion)
fn causticRGB(pos:vec2f,t:f32,disp:vec2f)->vec3f {
  var p=pos; var acc=vec3f(0.); var amp=1.;
  let dPhase=vec3f(disp.x+disp.y, 0., -(disp.x+disp.y))*1.6;
  for(var i=0;i<3;i++){
    p=M2*p*1.28;
    let s=p+vec2f(t*.85,-t*.65)+.55*cos(p.yx*1.15-t*.5);
    let w=sin(s);
    let c=cos(s);
    let sum0=w.x+w.y;
    let dsum=(c.x+c.y)*dPhase;
    acc+=amp*(vec3f(1.)-smoothstep(vec3f(0.),vec3f(.58),abs(vec3f(sum0)+dsum)*.5));
    amp*=.52;
  }
  let v=clamp(acc*.62,vec3f(0.),vec3f(1.));
  return v*v*v;
}
fn ceilingCaustics(p:vec3f,n:vec3f,sun:vec3f,power:f32)->vec3f {
  let amt=ext.atmA.w;
  let facingDown=clamp(-n.y+.18,0.,1.);
  if amt<.01 || p.y<=0. || facingDown<=0. || frame.tide<=.01 { return vec3f(0.); }
  let proj=(p.xz+p.y*sun.xz/max(sun.y,.25))*1.42;
  let c=causticRGB(proj,frame.time,vec2f(.024,-.018));
  let atten=exp(-p.y*.34)*facingDown*frame.tide*power*amt;
  let tint=mix(vec3f(.62,.88,1.), skyTint(sun)*1.15, frame.skyHaze);
  return tint*c*atten*.38;
}

// Analytic exponential height fog + Dual-lobe HG + IGN-jittered Volumetric God Rays
fn expFogOpticalDepth(oy:f32,dy:f32,dist:f32,rho0:f32,falloff:f32)->f32 {
  let x=falloff*dist*dy;
  let f=select((1.-exp(-x))/x, 1.-.5*x+(x*x)/6., abs(x)<1e-3);
  return rho0*exp(-falloff*max(oy,-2.))*dist*f;
}
fn ignScene(pixel:vec2f)->f32 {
  return fract(52.9829189*fract(dot(pixel,vec2f(.06711056,.00583715))));
}
fn volShadow(q:vec3f,sun:vec3f)->f32 {
  if frame.ground==0. && dot(q,q)>144. { return 1.; }
  let d1=field(q+sun*1.05);
  return smoothstep(0.,.45,d1);
}
fn godRays(eye:vec3f,dir:vec3f,depth:f32,sun:vec3f,power:f32,pixel:vec2f)->vec3f {
  let strength=ext.atmA.z;
  if strength<.01 || power<=.01 { return vec3f(0.); }
  let mu=dot(dir,sun);
  if mu<-.35 && frame.skyHaze<.25 { return vec3f(0.); }
  if frame.ground==0. && eye.y>10. && dir.y>.35 { return vec3f(0.); }
  let tMax=min(depth,22.);
  let phase=.05+1.15*phaseDualHG(mu,.80,-.18,.84);
  let jitter=ignScene(pixel);
  let steps=select(4,3,ext.atmB.w>.5);
  let N=f32(steps);
  let simMode=i32(round(ext.matB.z));
  let hasMist=simMode==1 || simMode==2;
  var scat=0.; var trans=1.;
  let baseSigma=mix(.016,.032,frame.skyHaze)*strength;
  for(var i=0;i<steps;i++){
    let u0=f32(i)/N; let u1=f32(i+1)/N;
    let s0=u0*u0*tMax; let s1=u1*u1*tMax;
    let ds=s1-s0;
    let q=eye+dir*mix(s0,s1,jitter);
    var mistBoost=1.;
    if hasMist { mistBoost=1.+.8*sampleField2D(q.xz).w; }
    let density=baseSigma*exp(-.34*max(q.y,0.))*mistBoost;
    let vis=volShadow(q,sun);
    let inScat=density*vis*beerPowder(.32*density*max(4.-q.y,.5),mu)*phase;
    let stepT=exp(-density*ds);
    scat+=trans*inScat*(1.-stepT)/max(density,1e-5);
    trans*=stepT;
  }
  let shaftTint=mix(vec3f(1.,.64,.32), skyTint(dir)*1.05, frame.skyHaze);
  return shaftTint*scat*power*.62;
}

// ---- Studio Strip-Light + Belcour-Barla Iridescent Metallic BRDF ----
fn polished(p:vec3f,n:vec3f,dir:vec3f,sun:vec3f,power:f32,depth:f32,pixelRadius:f32,ao:f32)->vec3f {
  let pigment=evalMaterial(p);
  let v=reflect(dir,n);
  let NoV=clamp(dot(-dir,n),0.,1.);
  let rim=pow(1.-NoV,4.);
  let stripe=abs(v.y-.31+.19*v.x);
  let glow=max(dot(v,sun),0.);
  let specFilter=1./(1.+depth*pixelRadius*14.);
  var fTint=vec3f(1.);
  if ext.matA.y>.001 {
    let f0=clamp(pigment*1.6+vec3f(.16),vec3f(.08),vec3f(.95));
    let filmVar=ext.matA.z+(.16*sin(p.y*2.4+p.z*1.3+frame.time*.7)+.08*cos(p.x*3.1));
    let irid=F_Iridescence(NoV, 1.68, max(.06,filmVar), f0);
    fTint=mix(vec3f(1.), .42+1.45*irid, ext.matA.y);
  }
  let so=specOcclusion(NoV,ao,max(ext.matA.x,.08));
  let pigLin=pow(clamp(pigment,vec3f(0.),vec3f(1.)),vec3f(1.8));
  var c=pigLin*(.08+.36*max(n.y,0.))*multiBounceAO(ao,pigLin);
  c+=skyTint(dir)*(.06*rim+.09*exp(-8.*stripe)+.45*pow(glow,8.))*so;
  let strip=(.18+1.2*smoothstep(-.65,.8,-v.z))*exp(-42.*specFilter*stripe);
  c+=vec3f(.76,.9,1.)*fTint*(strip+2.8*pow(glow,64.*specFilter))*power*so;
  c+=vec3f(.42,.28,.84)*fTint*(.08+.48*rim)*exp(-11.*abs(v.y+.4+.25*v.z))*so;
  c+=vec3f(1.,.63,.42)*fTint*pow(max(0.,dot(v,vec3f(-.84,.1,.53))),22.)*.8*so;
  c+=pigLin*ext.matA.w*1.6;
  return c;
}

// ---- Unified Surface Shading (GGX + Iridescence + Dispersion + Geological Strata + Living Biolum) ----
fn shade(p:vec3f,dir:vec3f,sun:vec3f,power:f32,depth:f32,pixelRadius:f32,isPrimary:bool)->vec3f {
  let ns=normalAndScale(p,depth,dir,pixelRadius,isPrimary);
  var n=ns.xyz;
  let invL=1./ns.w;
  let topTint=skyTint(dir);
  let artifact=frame.ground==0. || p.y>landBoundY() || shape(p)<land(p);
  var ao=.82;
  if isPrimary { ao=calcAO(p,n,invL); }
  let metalAmt=select(0.,frame.metalness,artifact);

  // Pure haze-metal fast path (Obsidian vault): skips ecosystem, getSkyParams, and SunSkyCache completely!
  if metalAmt>=.995 && ext.matB.x<.01 && frame.skyHaze>=.995 {
    var pol=polished(p,n,dir,sun,power,depth,pixelRadius,ao);
    if isPrimary { pol+=ceilingCaustics(p,n,sun,power)*.8; }
    let glow=topTint*(.08+1.45*pow(max(-dir.z,0.),52.));
    return mix(pol,glow,smoothstep(8.,34.,depth)*.76);
  }

  let state=ecosystem(p);
  let sp=getSkyParams(sun.y,topTint,state.x);
  let topLin=pow(max(topTint,vec3f(0.)),vec3f(2.0));
  let sc=makeSunSky(sun.y,sp);
  let sky=ambientSkyCached(dir,sun,power,sp,sc,topTint,topLin);

  var gloss=vec3f(0.);
  if metalAmt>0. {
    var pol=polished(p,n,dir,sun,power,depth,pixelRadius,ao);
    if isPrimary { pol+=ceilingCaustics(p,n,sun,power)*.8; }
    gloss=mix(pol,sky,smoothstep(8.,34.,depth)*.76);
    if metalAmt>=.995 && ext.matB.x<.01 { return gloss; }
  }

  let pigment=evalMaterial(p);

  // Convert Wisp sRGB pigment to linear for rich, cinematic AgX contrast
  var albedo=pow(clamp(pigment,vec3f(0.),vec3f(1.)),vec3f(2.1));
  var rough=clamp(ext.matA.x,.05,1.);
  var emissive=vec3f(0.);
  let simMode=i32(round(ext.matB.z));

  if !artifact {
    var strataY=p.y*4.8;
    if isPrimary { strataY+=1.4*gyroidFbm(p*vec3f(.32,.14,.32)); }
    let band=.5+.5*sin(strataY+.55*sin(strataY*2.5));
    // Deep volcanic basalt & iron-oxide strata in linear space
    let rockA=vec3f(.045,.024,.048);
    let rockB=vec3f(.145,.062,.052);
    var earth=mix(rockA,rockB,band);
    if isPrimary && ext.atmB.w<.5 {
      let bump=gyroidGrad(p*5.5)*.08*(1.-smoothstep(.55,.92,n.y));
      n=normalize(n+bump);
    }
    let mossMask=clamp(state.z*smoothstep(.35,.85,n.y)*1.2,0.,1.);
    earth=mix(earth,vec3f(.025,.14,.065),mossMask);
    if simMode==1 || simMode==2 {
      let f2=sampleField2D(p.xz);
      let coralTint=mix(vec3f(.015,.08,.14), vec3f(.04,.55,.52), f2.y);
      earth=mix(earth, coralTint, clamp(f2.z*1.1,0.,1.));
      emissive+=mix(vec3f(.06,.98,.88),vec3f(.62,.28,1.),f2.y)*(f2.w*ext.atmB.z*2.8);
    } else if simMode==3 {
      let f2=sampleField2D(p.xz);
      earth=mix(earth, vec3f(.18,.11,.06), f2.z*.55);
      rough=mix(.82, .18, smoothstep(.05,.35,f2.y));
    } else {
      rough=.80;
    }
    albedo=earth;
  } else {
    emissive+=albedo*(ext.matA.w*1.9);
    if ext.atmB.z>.01 && (simMode==1 || simMode==2) {
      let tri=sampleField2D(p.xz+p.xy*.35);
      emissive+=mix(vec3f(.08,.98,.86),vec3f(.58,.26,1.),tri.y)*(tri.w*ext.atmB.z*1.8);
    }
  }

  let NoV=max(dot(n,-dir),1e-4);
  let NoL=max(dot(n,sun),0.);
  var shadow=1.;
  if NoL>0. {
    if isPrimary {
      let sBias=clamp(depth*pixelRadius*2., .005, .04);
      shadow=softShadow(p,n,sun,sBias);
    }
  } else {
    shadow=0.;
  }
  let sunCol=select(
    sc.tSun*(power*2.4)+vec3f(.06,.09,.18)*smoothstep(.05,-.15,sun.y),
    vec3f(1.15,.98,.80)*power,
    sp.mood==6
  );

  let a=max(rough*rough,.004);
  let f0=mix(vec3f(.04),albedo,metalAmt);
  let h=normalize(sun-dir);
  let NoH=max(dot(n,h),0.);
  let VoH=max(dot(-dir,h),0.);
  let F_base=F_Schlick(VoH,f0);
  var F=F_base;
  if artifact && ext.matA.y>.001 {
    let filmVar=ext.matA.z+.14*sin(p.y*2.2+p.x*1.5+frame.time*.5);
    F=mix(F_base, F_Iridescence(VoH, mix(1.42,1.95,metalAmt), max(.06,filmVar), f0), ext.matA.y);
  }
  let spec=D_GGX(NoH,a)*V_SmithGGXFast(NoV,NoL,a)*F;
  let diff=(vec3f(1.)-F)*(1.-metalAmt)*albedo*(1./PI);
  var direct=(diff+spec)*sunCol*NoL*shadow;

  if artifact && ext.matB.y>.001 {
    let Fc=(.04+.96*pow5(1.-VoH))*ext.matB.y;
    let coatSpec=D_GGX(NoH,.0064)*(.25/max(VoH*VoH,1e-4))*Fc;
    direct=direct*(1.-Fc)+sunCol*coatSpec*NoL*shadow;
  }

  // Deep sculptural 3-point hemisphere ambient + Jimenez multi-bounce AO + Split-Sum IBL (cached sun sky)
  var skyTop=sky*.85;
  var skyHor=sky;
  if isPrimary {
    skyTop=ambientSkyCached(vec3f(0.,.92,.38),sun,power,sp,sc,topTint,topLin);
    skyHor=ambientSkyCached(normalize(vec3f(n.x,.12,n.z)),sun,power,sp,sc,topTint,topLin);
  }
  let nightFloor=vec3f(.012,.018,.038)+vec3f(.025,.10,.08)*sp.auroraAmt;
  let groundBounce=albedo*(sunCol*.08+skyTop*.12+nightFloor);
  let hemi=mix(groundBounce, mix(skyHor,skyTop,smoothstep(0.,.8,max(n.y,0.)))*.24+nightFloor, smoothstep(-.35,.75,n.y));
  let aoCol=multiBounceAO(ao,albedo);
  let reflDir=reflect(dir,n);
  var envSpecCol=ambientSkyCached(reflDir,sun,power,sp,sc,topTint,topLin);
  if isPrimary && rough<.35 && sp.auroraAmt>.05 && reflDir.y>.01 {
    envSpecCol+=auroraSkySteps(reflDir,frame.time,sp.auroraAmt,3)*.5;
  }
  let so=specOcclusion(NoV,ao,rough);
  var F_ibl=F_Schlick(NoV,f0);
  if artifact && ext.matA.y>.001 {
    F_ibl=mix(F_ibl, F_Iridescence(NoV, mix(1.42,1.95,metalAmt), max(.06,ext.matA.z), f0), ext.matA.y);
  }
  let specIBL=envSpecCol*envBRDFApprox(F_ibl,rough,NoV)*so*mix(.55,1.,metalAmt);
  var lit=direct + albedo*(1.-metalAmt)*hemi*aoCol + specIBL + emissive;

  if isPrimary && artifact && metalAmt<.5 {
    let sss=calcSSS(p,n,dir,sun,invL,albedo);
    lit+=sss*sunCol*.48*(.25+.75*ext.matB.x+.45*ext.atmB.z);
  }
  if isPrimary && artifact && ext.matB.x>.01 {
    let refr=refractDispersion(p,dir,n,albedo,sun,power);
    let glassCol=refr*(vec3f(1.)-F_ibl)+specIBL+direct;
    lit=mix(lit, glassCol+emissive, ext.matB.x*(1.-metalAmt));
  }
  if isPrimary { lit+=ceilingCaustics(p,n,sun,power); }

  // Calibrated analytic exponential height fog (preserves foreground darkness & distant depth)
  let fogDens=(.008+.016*ext.atmA.y+.012*state.x)*mix(.7,1.4,frame.skyHaze);
  let tau=expFogOpticalDepth(frame.eye.y, dir.y, depth, fogDens, .32);
  let fogT=exp(-tau);
  let fogInScat=mix(sky*.85, sunCol*.22+sky*.75, clamp(phaseHG(dot(dir,sun),.70)*.5,0.,1.));
  let fogged=mix(fogInScat, lit, fogT);
  return mix(mix(fogged, sky, smoothstep(30.,58.,depth)), gloss, metalAmt);
}

// ---- Physically-Based Water (2D Simulated Ripples + Beer-Lambert + Seabed Caustics + Reflections) ----
fn waterNormal(p:vec3f,t:f32)->vec3f {
  let simMode=i32(round(ext.matB.z));
  var slope=.048*vec2f(
    sin(10.*p.z+t*2.+sin(p.x*3.))+noise(p.x*9.+p.z*21.)-.5,
    cos(16.*p.z+t*2.8+p.x)+noise(p.z*37.+p.x*4.)-.5
  );
  if simMode==0 {
    let fade=domainFade2D(p.xz);
    if fade>.001 {
      let e=.25;
      let hL=sampleField2D(p.xz-vec2f(e,0.)).x;
      let hR=sampleField2D(p.xz+vec2f(e,0.)).x;
      let hB=sampleField2D(p.xz-vec2f(0.,e)).x;
      let hF=sampleField2D(p.xz+vec2f(0.,e)).x;
      slope+=vec2f(hR-hL,hF-hB)*(2.4*fade);
    }
  }
  if frame.impactRings>0. {
    let drop=pendant(p.xz,t);
    let radius=length(drop.xy);
    let wave=cos(26.*radius-32.*drop.w)*exp(-3.*drop.w-8.*abs(radius-drop.w*3.));
    let swell=.020*sin(6.*p.zx+sin(6.*p.xz+vec2f(t))+vec2f(t))+.005*cos(21.*p.xz-vec2f(t));
    slope=mix(slope, swell+slope*.65+.20*wave*drop.xy/max(radius,.001), frame.impactRings);
  }
  let waves=frame.tide*slope;
  return normalize(vec3f(waves.x,1.,waves.y));
}

fn shadeWater(p:vec3f,n:vec3f,dir:vec3f,sun:vec3f,power:f32,depth:f32,pixelRadius:f32,reflection:vec3f)->vec3f {
  var lake: vec3f;
  if frame.metalness>=.995 {
    // Pure liquid-metal mirror pool (Obsidian): skip completely discarded seabed refraction & caustics
    lake=.52*reflection+.18*polished(p,n,dir,sun,power,depth,pixelRadius,1.);
  } else {
    let NoV=clamp(dot(-dir,n),0.,1.);
    let fresnel=.0204+.9796*pow5(1.-NoV);
    let rDir=refract(dir,n,.75);
    var bedDepth=1.4;
    if frame.ground>0. { bedDepth=max(.04,-land(p)*2.2); }
    let waterPath=bedDepth/max(-rDir.y,.16);
    let bedPos=p+rDir*waterPath;
    let waterTrans=exp(-vec3f(.44,.14,.065)*waterPath);
    var caust=vec3f(0.);
    if ext.atmA.w>=.01 && bedDepth<8. {
      let sunRefr=refract(-sun,vec3f(0.,1.,0.),.75);
      let cUV=(bedPos.xz-bedDepth*sunRefr.xz/min(sunRefr.y,-.2))*1.62;
      caust=causticRGB(cUV,frame.time,sunRefr.xz*.035)*exp(-.18*bedDepth)*ext.atmA.w;
    }
    let bedAlbedo=select(vec3f(.025,.035,.065), vec3f(.22,.17,.14), frame.ground>0.);
    var bedLit=bedAlbedo*(.32+.68*max(sun.y,0.)*power)+vec3f(.82,.95,1.)*caust*power*(.35+.65*frame.tide);
    // Underwater bioluminescence when living 2D reef is active
    let simMode=i32(round(ext.matB.z));
    if ext.atmB.z>.01 && (simMode==1 || simMode==2) {
      let f2=sampleField2D(bedPos.xz);
      bedLit+=mix(vec3f(.06,.92,.85),vec3f(.55,.28,1.),f2.y)*(f2.w*ext.atmB.z*1.6*exp(-.35*bedDepth));
    }
    let deepScatter=vec3f(.014,.048,.105)*(.28+.72*power);
    let refracted=bedLit*waterTrans+deepScatter*(vec3f(1.)-waterTrans);
    var foam=0.;
    if simMode==0 { foam=sampleField2D(p.xz).z*.18*domainFade2D(p.xz); }
    lake=mix(refracted, reflection, clamp(fresnel+.15,0.,1.))+vec3f(.75,.88,1.)*foam;
    if frame.metalness>0. {
      lake=mix(lake, .52*reflection+.18*polished(p,n,dir,sun,power,depth,pixelRadius,1.), frame.metalness);
    }
  }
  let haze=mix(smoothstep(24.,54.,depth), smoothstep(10.,34.,depth), frame.skyHaze);
  let topTint=skyTint(dir);
  if frame.skyHaze>=.995 {
    return mix(lake, topTint*(.08+1.45*pow(max(-dir.z,0.),52.)), haze);
  }
  let sp=getSkyParams(sun.y,topTint,cells[0].x);
  return mix(lake, ambientSky(dir,sun,power,sp,topTint), haze);
}

fn view3d(uv:vec2f, pixel:vec2f)->vec3f {
  let heading=frame.eye.w;
  let pitch=frame.view.x;
  let f=vec3f(sin(heading)*cos(pitch),sin(pitch),-cos(heading)*cos(pitch));
  let r=vec3f(cos(heading),0.,sin(heading));
  let ray=f*.84+r*uv.x+cross(r,f)*uv.y;
  let dir=normalize(ray);
  let pixelRadius=.5/(frame.size.y*length(ray));
  let eye=frame.eye.xyz;
  let light=safeFinite3(evalSunDirRaw(uv.x, frame.time));
  let sun=light/max(length(light),.0001);
  let power=clamp(safeFinite(evalSunPowerRaw(uv.x, frame.time)),0.,4.);
  let curved=ext.atmB.x>.001;
  let water=select(60., min(60.,-eye.y/min(dir.y,-.0001)), dir.y<0. && !curved);
  let hit=tracePrimary(eye,dir,water,pixelRadius);

  var color: vec3f;
  let effDepth=hit.depth;
  if hit.depth<water {
    let p=rayPos(eye,dir,hit.depth);
    color=shade(p,dir,sun,power,hit.depth,pixelRadius,true);
  } else if hit.depth<60. && !curved {
    let p=eye+dir*hit.depth;
    let n=waterNormal(p,frame.time);
    let bounce=reflect(dir,n);
    let reflected=normalize(vec3f(bounce.x,max(abs(bounce.y),.001),bounce.z));
    let start=p+vec3f(0.,.04,0.);
    let baseCone=hit.depth*pixelRadius*(1.+2.*frame.tide);
    let rHit=traceReflection(start,reflected,32.,baseCone,pixelRadius*1.6);
    var reflection: vec3f;
    if rHit<32. {
      reflection=shade(start+rHit*reflected,reflected,sun,power,rHit+hit.depth*(1.-frame.metalness),pixelRadius*2.,false);
    } else {
      reflection=atmosphere(reflected,sun,power,false);
    }
    color=shadeWater(p,n,dir,sun,power,hit.depth,pixelRadius,reflection);
  } else {
    color=atmosphere(dir,sun,power,true);
  }

  // Back-to-front cone-traced silhouette AA compositing (zero grazing shimmer!)
  if ext.atmB.w<.5 && hit.edge1Alpha>.14 {
    let minGap1=max(.05,hit.edge1Depth*pixelRadius*4.);
    if hit.depth>=water || (hit.depth-hit.edge1Depth)>minGap1 {
      let c1=shade(rayPos(eye,dir,hit.edge1Depth),dir,sun,power,hit.edge1Depth,pixelRadius,false);
      color=mix(color,c1,hit.edge1Alpha);
    }
  }
  if hit.edge0Alpha>.08 {
    let minGap0=max(.05,hit.edge0Depth*pixelRadius*4.);
    if hit.depth>=water || (hit.depth-hit.edge0Depth)>minGap0 {
      let c0=shade(rayPos(eye,dir,hit.edge0Depth),dir,sun,power,hit.edge0Depth,pixelRadius,false);
      color=mix(color,c0,hit.edge0Alpha);
    }
  }

  // World-space volumetric god rays (primary pass only)
  color+=godRays(eye,dir,effDepth,sun,power,pixel);
  return color;
}

// ---- Animated Obsidian Primitives ----
fn sdVault(p:vec3f,r:f32,clock:f32)->f32 {
  let q=p.xy-vec2f(1.16*sin(.36*p.z),1.15);
  let folds=sin(1.18*p.z+.8*sin(q.x*2.)+.6*q.y)
           +.55*sin(2.7*q.x+1.4*q.y+.9*p.z+clock*.45)
           +.23*cos(5.*q.y+3.*p.z+clock);
  return .53*(clamp(r,2.,6.)+.36*folds-length(q*vec2f(1.,.87)));
}
fn pendant(point:vec2f,clock:f32)->vec4f {
  let cell=floor(point/3.);
  let k=hash(cell+vec2f(frame.seed));
  let center=3.*(cell+vec2f(.5))+.92*(vec2f(k,hash(cell+vec2f(7.)))-vec2f(.5));
  return vec4f(point-center,k,fract(clock*.36+7.*k));
}
fn sdDrips(p:vec3f,r:f32,clock:f32)->f32 {
  let drop=pendant(p.xz,clock);
  let radial=length(drop.xy);
  let k=drop.z;
  let phase=drop.w;
  let tip=clamp(r,2.,6.)*(.31+.78*k);
  let h=p.y-tip;
  let width=.079+.023*sin(h*5.+clock*2.+k*13.)+.084*max(h,0.)+.042*max(h,0.)*max(h,0.);
  let stem=length(vec2f(radial,min(0.,h)))-min(width,.89);
  let fall=max(0.,(phase-.5)/.5);
  let bead=length(vec2f(radial,(h+(tip+.26)*fall*fall)*.68))-.167*smoothstep(0.,.46,phase);
  return .76*min(.74,smoothMin(stem,bead,.13));
}
