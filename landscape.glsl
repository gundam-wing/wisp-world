#version 300 es
precision highp float;
uniform vec2 size;
uniform float t, offsetX, seed, relief, tide;
out vec4 color;

float hash(vec2 p) {
  vec3 q = fract(p.xyx * vec3(.1031,.1030,.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x+q.y)*q.z);
}
float noise(float x) {
  float f = fract(x);
  return mix(hash(vec2(floor(x),seed)),hash(vec2(floor(x)+1.,seed)),smoothstep(0.,1.,f));
}
float ridge(float x) {
  float h = 0., a = .52;
  for(int i=0;i<8;i++){
    h += a * noise(x);
    x = x*2.13+7.;
    a *= .53;
  }
  return h;
}
float safeDiv(float a, float b) { return a / (abs(b)<0.0001 ? (b < 0.0 ? -0.0001 : 0.0001) : b); }
float terrain(float x) { return EXPRESSION; }

void main(){
  vec2 uv = (gl_FragCoord.xy-.5*size)/size.y;
  float x = uv.x, y = uv.y+.15;
  bool lake = y<0.;
  float ripple = noise(y*350.+t*1.6+x*7.)-.5;
  if(lake){
    y = -y*.84+ripple*.04;
    x += ripple*.055;
  }
  float d = length(vec2(x-.09,y-.235));
  vec3 sky = mix(vec3(1.,.55,.34),clamp(SKY_COLOR, 0., 1.),smoothstep(.09,.69,y));
  sky += vec3(.38,.21,.06)*exp(-5.*d);
  sky += step(.998,hash(floor(vec2(x,y)*420.)))*smoothstep(.27,.6,y);
  vec3 c = mix(vec3(1.,.91,.63),sky,smoothstep(.129,.131,d));
  for(int i=0;i<6;i++){
    float z = float(i)/5.;
    float p = (x+offsetX*(.3+z))*3.+float(i)*19.+t*.006*(1.+z);
    float h = .19-.21*z + relief*.24*(terrain(p)-.38)
              + z*.24*abs(x);
    vec3 rock = mix(vec3(.82,.36,.39),vec3(.065,.055,.15),sqrt(z));
    rock += .08*exp(-10.*abs(x-.09)) + .04*noise(p*32.);
    c = mix(rock,c,smoothstep(h-.002,h+.001,y));
  }
  if(lake){
    c = mix(c,vec3(.05,.07,.21),.31+y);
    c += vec3(1.,.59,.23)*tide*exp(-14.*abs(x-.09))*smoothstep(.08,.4,ripple);
  }
  c += .035*(hash(gl_FragCoord.xy)-.5);
  color = vec4(c,1.);
}
