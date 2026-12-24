// Obsidian uses the common scalar library from common.glsl.
uniform vec3 eye;
uniform vec2 angles;
#define vec3f vec3
float coordX(vec3 p){return p.x;}
float coordY(vec3 p){return p.y;}
float coordZ(vec3 p){return p.z;}
vec3 movePoint(vec3 p,vec3 v){return p-v;}
vec3 rotateY(vec3 p,float a){return vec3(cos(a)*p.x-sin(a)*p.z,p.y,sin(a)*p.x+cos(a)*p.z);}
float sdSphere(vec3 p,float r){return length(p)-r;}
float sdBox(vec3 p,vec3 b){
  vec3 q=abs(p)-b;
  return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.);
}
float sdTorus(vec3 p,float r,float w){return length(vec2(length(p.xy)-r,p.z))-w;}
float cutShape(float a,float b){return max(a,-b);}
float smoothMin(float a,float b,float k){
  float w=max(.001,k);
  float h=clamp(.5+.5*(b-a)/w,0.,1.);
  return mix(b,a,h)-w*h*(1.-h);
}

// Interior of a sinuous, fluted tube. Positive distance faces inward.
float sdVault(vec3 p,float r,float clock){
  vec2 q=p.xy-vec2(1.16*sin(.36*p.z),1.15);
  float folds=sin(1.18*p.z+.8*sin(q.x*2.)+.6*q.y)
             +.55*sin(2.7*q.x+1.4*q.y+.9*p.z+clock*.45)
             +.23*cos(5.*q.y+3.*p.z+clock);
  return .53*(clamp(r,2.,6.)+.36*folds-length(q*vec2(1.,.87)));
}

// Repeated pendant stems, a neck that thins, then a free-falling bead.
vec4 pendant(vec2 point,float clock){
  vec2 cell=floor(point/3.);
  float k=hash(cell+seed);
  vec2 center=3.*(cell+.5)+.92*(vec2(k,hash(cell+7.))-.5);
  return vec4(point-center,k,fract(clock*.36+7.*k));
}
float sdDrips(vec3 p,float r,float clock){
  vec4 drop=pendant(p.xz,clock);
  vec3 a=vec3(length(drop.xy),drop.zw);
  float tip=clamp(r,2.,6.)*(.31+.78*a.y);
  float h=p.y-tip;
  float width=.079+.023*sin(h*5.+clock*2.+a.y*13.)+.084*max(h,0.)+.042*max(h,0.)*max(h,0.);
  width=min(width,.89);
  float stem=length(vec2(a.x,min(0.,h)))-width;
  float fall=max(0.,(a.z-.5)/.5);
  float bead=length(vec2(a.x,(h+(tip+.26)*fall*fall)*.68))-.167*smoothstep(0.,.46,a.z);
  return .76*min(.74,smoothMin(stem,bead,.13));
}
float field(vec3 p){
  float x=p.x;
  return SHAPE;
}
vec3 normalAt(vec3 p){
  vec2 e=vec2(.005,-.005);
  vec3 g=e.xyy*field(p+e.xyy)+e.yyx*field(p+e.yyx)+e.yxy*field(p+e.yxy)+e.xxx*field(p+e.xxx);
  vec3 q=p*vec3(4.,7.,4.);
  return normalize(g+.00032*relief*sin(q.yzx+sin(q.zxy+t)+t)+vec3(0.,1e-7,0.));
}
float march(vec3 origin,vec3 d,float limit){
  float s=.018;
  for(int i=0;i<76;i++){
    float h=field(origin+d*s);
    if(h<.002+s*.00065) return s;
    s+=h*.88;
    if(s>=limit) break;
  }
  return limit;
}
vec3 metal(vec3 p,vec3 n,vec3 d,vec3 tint){
  float x=p.x;
  vec3 pigment=clamp(MATERIAL,0.,1.);
  vec3 v=reflect(d,n);
  vec3 sun=SUN_DIR;
  sun/=max(length(sun),.001);
  float power=clamp(SUN_POWER,0.,4.);
  float rim=pow(1.-clamp(dot(-d,n),0.,1.),4.);
  float stripe=abs(v.y-.31+.19*v.x);
  float glow=max(dot(v,sun),0.);
  vec3 c=pigment*(.05+.32*max(n.y,0.));
  c+=tint*(.06*rim+.09*exp(-8.*stripe)+.48*pow(glow,8.));
  c+=vec3(.76,.9,1.)*((.18+1.2*smoothstep(-.65,.8,-v.z))*exp(-42.*stripe)+3.*pow(glow,64.))*power;
  c+=vec3(.42,.28,.84)*(.08+.48*rim)*exp(-11.*abs(v.y+.4+.25*v.z));
  c+=vec3(1.,.63,.42)*pow(max(0.,dot(v,vec3(-.84,.1,.53))),22.)*.8;
  return c;
}
vec3 passage(vec3 ro,vec3 d,float limit,vec3 tint){
  float s=march(ro,d,limit);
  vec3 p=ro+d*s;
  vec3 fog=tint*(.08+1.45*pow(max(-d.z,0.),52.));
  if(s>=limit) return fog;
  return mix(metal(p,normalAt(p),d,tint),fog,smoothstep(8.,32.,s)*.77);
}
void main(){
  vec2 uv=(gl_FragCoord.xy-.5*size)/size.y;
  float x=uv.x;
  vec3 tint=clamp(SKY_COLOR,0.,1.);
  vec3 f=vec3(sin(angles.x)*cos(angles.y),sin(angles.y),-cos(angles.x)*cos(angles.y));
  vec3 r=vec3(cos(angles.x),0.,sin(angles.x));
  vec3 d=normalize(f*.75+r*uv.x+cross(r,f)*uv.y);
  float floorHit=min(32.,-eye.y/min(d.y,-.0001));
  float s=march(eye,d,floorHit);
  vec3 p=eye+d*s;
  vec3 c;
  if(s<floorHit){
    vec3 n=normalAt(p);
    c=metal(p,n,d,tint);
    c=mix(c,tint*(.08+1.45*pow(max(-d.z,0.),52.)),smoothstep(8.,32.,s)*.77);
  }else if(s<32.){
    vec4 drop=pendant(p.xz,t);
    vec3 a=vec3(length(drop.xy),drop.zw);
    float wave=cos(26.*a.x-32.*a.z)*exp(-3.*a.z-8.*abs(a.x-a.z*3.));
    vec2 slope=.024*sin(6.*p.zx+sin(6.*p.xz+t)+t)+.005*cos(21.*p.xz-t);
    slope+=.22*wave*drop.xy/max(a.x,.001);
    vec3 n=normalize(vec3(tide*slope.x,1.,tide*slope.y));
    vec3 bounce=reflect(d,n);
    bounce.y=abs(bounce.y);
    c=passage(p+vec3(0.,.025,0.),bounce,30.,tint)*.49+.16*metal(p,n,d,tint);
    c=mix(c,tint*(.08+1.45*pow(max(-d.z,0.),52.)),smoothstep(9.,32.,s));
  }else c=tint*(.08+1.45*pow(max(-d.z,0.),52.));
  c*=max(.1,1.-.76*dot(uv,uv));
  c=pow(max(vec3(0.),1.-exp(-1.25*c)),vec3(.61));
  color=vec4(c+.014*(hash(gl_FragCoord.xy)-.5),1.);
}
