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
