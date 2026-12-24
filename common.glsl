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
