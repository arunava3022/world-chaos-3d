export const vertex = `
 varying vec3 p,n;
 varying vec2 coord;
 void main(){
  p=position;n=normal;coord=uv;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
 }`;
export const air = `
 uniform sampler2D stone,rock,shadows;
 uniform float dusk,elapsed;
 varying vec3 p,n;
 varying vec2 coord;
 vec3 light(vec3 c){
   return c*mix(vec3(1.),vec3(1.07,.718,.552),dusk);
 }
 float shade(){
   vec2 uv=(p.xz+vec2(432.,5000.))/vec2(1024.,10000.);
   return 1.-.58*texture2D(shadows,uv).a;
 }
 vec3 fog(vec3 c){
   vec3 delta=p-cameraPosition;
   float d=length(delta);
   vec3 sun=normalize(vec3(-.62,.36,-.95));
   float glare=pow(max(0.,dot(normalize(delta),sun)),7.);
   vec3 tint=mix(vec3(.702,.813,.91),vec3(.96,.599,.427),dusk);
   // Closed-form optical depth through an exponential height layer.
   float a=(p.y-cameraPosition.y)*.0055;
   float density=abs(a)<.001?1.:(1.-exp(-a))/a;
   float depth=d*(.00016+.00042*exp(-max(0.,cameraPosition.y)*.0055)*density);
   return mix(c,tint+vec3(.24,.16,.08)*glare,1.-exp(-depth));
 }`;
export const terrainFrag =
  air +
  `
 void main(){
  vec3 N=normalize(n);
  if(N.y<0.)N=-N;
  vec3 face=normalize(cross(dFdx(p),dFdy(p)));
  N=normalize(mix(N,face,.28));
  vec2 uv=vec2(p.x*.73+p.z*.49,p.y*.93-p.x*.27+p.z*.13);
  vec3 stone1=texture2D(rock,uv*.051).rgb;
  vec3 stone2=texture2D(rock,uv*.0113).rgb;
  float v=texture2D(stone,p.xz*.072).g;
  float m=texture2D(stone,uv*.019).r;
  vec3 grass=mix(vec3(.072,.209,.143),vec3(.59,.604,.231),v*.77+m*.36);
  float cracks=smoothstep(.08,.49,stone1.g*stone2.r);
  vec3 basalt=(stone1*.71+stone2*.52)*vec3(.78,.845,.91)*(.61+cracks*.58);
  float ice=texture2D(rock,uv*.003).g;
  if(p.y>58.)basalt=basalt*.63+vec3(.042,.056,.087);
  float slope=abs(N.y);
  float green=max(smoothstep(240.,1200.,p.z),smoothstep(230.,830.,p.x)*(1.-smoothstep(140.,960.,-p.z)));
  float growth=smoothstep(.47,.91,slope+.35*(m-.46))*(1.-smoothstep(80.+green*180.,185.+green*270.,p.y));
  float grove=smoothstep(.29,.64,mix(texture2D(stone,p.xz*.003).g,stone2.g,.43));
  grass=mix(grass,vec3(.15,.337,.163)*(.68+v),grove*.71);
  grass+=vec3(.074,.065,.006)*green;
  grass*=.89+.25*texture2D(stone,p.xz*.018).r;
  vec3 base=mix(basalt,grass,growth);
  float sun=max(dot(N,normalize(vec3(-.84,.57,.03))),0.);
  float snow=(1.-green)*smoothstep(276.,358.,p.y+42.*slope+129.*(ice-.51))*smoothstep(.5,.95,slope+.39*m+.32*stone2.r);
  float trail=3050.+6.*sin((p.x+69.)*.07)+12.*sin((p.x+69.)*.025);
  float path=(1.-smoothstep(1.02,1.72,abs(p.z-trail)+.5*(v-.5)+.28*(m-.52)))*smoothstep(-91.,-84.,p.x)*(1.-smoothstep(215.,241.,p.x));
  base=mix(base,vec3(.61,.455,.28)*(.54+.74*v+.39*stone1.r),path);
  base=mix(base,vec3(.842,.934,1.)*(.9+.26*stone1.r),snow);
  float intensity=.63+.61*sun;
  vec3 c=base*intensity*shade();
  c*=mix(vec3(1.),vec3(.72,.84,1.04),smoothstep(50.,320.,p.y)*(1.-sun));
  if(p.y<54.&&growth>.28)c*=.82+.39*texture2D(stone,p.xz*.41).r;
  if(p.y<.36)c*=.85+.15*smoothstep(-.15,.36,p.y);
  // Broken sunlight between the leaves, reduced at the edge of a clearing.
  float canopy=1.-shade();
  c*=1.+canopy*(smoothstep(.27,.56,texture2D(stone,p.xz*.11+.0015*elapsed).r)-.17)*.83;
  gl_FragColor=vec4(fog(light(c)),1.);
 }`;
export const roadFrag =
  air +
  `
 void main(){
   #ifdef SUMMIT_LOOP
     if(abs(p.z)>1000. && abs(p.z)<1070. && p.x<6.324)discard;
   #endif
   float x=coord.x,z=coord.y,ax=abs(x);
   vec3 texel=texture2D(stone,vec2(x,z)*.128).rgb;
   float v=texture2D(stone,vec2(x,z)*.61).r;
   float aa=clamp(fwidth(x),.008,.15);
   float wear=abs(abs(ax-2.7)-.86);
   vec3 c=texel*vec3(.46,.48,.51)+.22*(v-.37);
   c*=.84+.2*smoothstep(.05,.52,wear);
   float lines=1.-smoothstep(.054,.054+aa,abs(ax-.14));
   c=mix(c,vec3(1.,.69,.21),lines*(.74+.44*v));
   if(abs(p.z)>1000.&&abs(p.z)<1060.&&p.x>1.&&p.x<15.)ax=min(ax,4.5);
   c=mix(c,vec3(.99,.98,.89),(1.-smoothstep(.09,.09+aa,abs(ax-5.08)))*(.76+.46*v));
   c=mix(c,texel*vec3(1.11,1.02,.86),smoothstep(5.37,5.64,ax));
   if(x>12.) c=texel*vec3(.46,.48,.51)+.22*(v-.37);
   c*=shade();
   gl_FragColor=vec4(fog(light(c)),1.);
 }`;
export const riverFrag =
  air +
  `
 uniform sampler2D mirror;
 uniform mat4 projection;
 uniform float mirrored;
 void main(){
  vec4 clip=projection*vec4(p,1.);
  vec2 uv=.5+.5*clip.xy/max(.01,clip.w);
  float t=elapsed;
  vec2 d=p.xz;
  float depth=smoothstep(0.,.147,min(coord.x,1.-coord.x));
  float v=texture2D(stone,d*vec2(.094,.194)+vec2(.012,-.239)*t).r-.37;
  float w=texture2D(stone,d*vec2(.25,.55)+vec2(.041,-.51)*t).r-.37;
  float ripple=sin(3.5*d.y+1.7*d.x-3.45*t+v*6.);
  vec2 shift=vec2(w*.026,.011*ripple+.097*v+.036*w);
  vec3 ref=mix(vec3(.513,.702,.787),texture2D(mirror,clamp(uv+shift,.002,.998)).rgb,mirrored);
  float fresnel=pow(1.-abs(normalize(cameraPosition-p).y),3.);
  vec3 water=mix(vec3(.26,.667,.612),vec3(.016,.434,.459),depth)*(.92+v*.6);
  vec3 c=mix(light(water),ref,.07+.46*fresnel);
  c+=smoothstep(.32,.48,w+.5*v)*vec3(.39,.44,.49);
  float fall=min(abs(p.z+105.),min(abs(p.z-505.),abs(p.z+748.)));
  float froth=1.-smoothstep(.012,.095,min(coord.x,1.-coord.x)+w*.087);
  froth+=exp(-.005*fall*fall-36.*coord.x*coord.x)*1.66;
  c=mix(c,vec3(.824,.964,.986),clamp(froth*(.53+w+v),0.,1.));
  gl_FragColor=vec4(fog(c),1.);
 }`;
export const fallsFrag =
  air +
  `
 void main(){
  float t=elapsed;
  float stream=texture2D(stone,vec2(coord.x*1.28,coord.y*.26+t*.52)).r;
  float a=texture2D(stone,vec2(coord.x*5.8,coord.y*.96+t*1.44)).g;
  float spray=1.-smoothstep(.24,.52,abs(coord.x-.5)-stream*.08);
  vec3 color=mix(vec3(.44,.69,.779),vec3(1.),.23+.8*stream+.54*a);
  gl_FragColor=vec4(fog(light(color)),spray*clamp(a*1.68+stream*.99,.25,1.));
 }`;
