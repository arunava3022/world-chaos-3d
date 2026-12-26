export const common = /*glsl*/ `
uniform sampler2D detail,stoneMap;
uniform vec3 sun;
uniform float time,clouds,reflection;
uniform vec4 glade;
const vec3 hazeColor=vec3(.766,.844,.925);
float grain(vec2 p){return texture2D(detail,p).g;}
vec3 sky(vec3 dir){
  float elevation=clamp(dir.y,0.,1.);
  float spec=max(0.,dot(dir,sun));
  float horizon=pow(1.-elevation,5.);
  vec3 col=mix(vec3(.088,.282,.573),vec3(.68,.835,.94),horizon);
  col=mix(col,vec3(.97,.93,.798),pow(spec,6.)*.67+horizon*.09);
  if(clouds>.01&&dir.y>.0){
    vec2 uv=dir.xz/(dir.y+.062)*.048;
    uv.x+=time*.00085;
    float coverage=grain(uv)*.64+grain(uv*2.41)*.23+grain(uv*7.)*.13;
    float shape=smoothstep(.44,.70,coverage);
    vec3 vapor=mix(vec3(.745,.794,.86),vec3(1.,.984,.912),smoothstep(.48,.78,coverage+grain(uv+.003)*.15));
    col=mix(col,vapor,(shape*.84+.085)*clouds*smoothstep(.005,.12,dir.y));
  }
  col+=vec3(1.,.84,.53)*(.27*pow(spec,22.)+.4*pow(spec,170.)+smoothstep(.9995,.99988,spec));
  return mix(hazeColor,col,smoothstep(-.07,.07,dir.y));
}
vec3 mist(vec3 col,vec3 world){
  vec3 ray=world-cameraPosition;
  float distance=length(ray);
  float density=.0031+.0025*exp(-max(0.,world.y)*.18);
  float scatter=1.-exp(-distance*density);
  float fade=smoothstep(94.,160.,distance);
  vec3 air=mix(vec3(.492,.664,.817),hazeColor,smoothstep(15.,116.,distance));
  air+=vec3(.16,.098,.035)*pow(max(0.,dot(normalize(ray),sun)),8.);
  return mix(mix(col,air,scatter),hazeColor,fade);
}
`;
export const skyVS = /*glsl*/ `
varying vec3 ray;
void main(){
  ray=position;
  vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
  gl_Position=p.xyww;
}`;
export const skyFS =
  common +
  /*glsl*/ `
varying vec3 ray;
void main(){gl_FragColor=vec4(sky(normalize(ray)),1.);}
`;
export const landVS = /*glsl*/ `
attribute vec4 biome;
attribute float heat;
attribute vec3 bore;
varying vec3 pos,nor;
varying vec4 nature;
varying float volcanic;
varying vec3 passage;
void main(){
 pos=position;
 passage=bore;volcanic=heat;nature=biome;nor=normal;
 gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
}`;
export const landFS =
  common +
  /*glsl*/ `
varying vec3 pos,nor;
varying vec4 nature;
varying float volcanic;
varying vec3 passage;
uniform sampler2D riverMask;
uniform vec2 origin;
uniform float span;
void main(){
  if(pos.y<0.)discard;
  if(passage.z>.1 && abs(passage.x)<7.1 && abs(passage.y)<.528 &&
     pos.y<passage.z+.31+sqrt(max(0.,.28-passage.y*passage.y))) discard;
  vec3 n=normalize(nor);
  vec2 uv=(pos.xz+vec2(.34,.54)*pos.y);
  vec3 p=texture2D(detail,uv*.027).rgb;
  vec3 q=texture2D(detail,uv*.167+p.gg*.006).rgb;
  vec3 r=texture2D(detail,uv*.89).rgb;
  float micro=texture2D(detail,uv*4.).r;
  vec3 rockA=texture2D(stoneMap,uv*.036).rgb;
  vec3 rockB=texture2D(stoneMap,uv*.108).rgb;
  vec3 rockC=texture2D(stoneMap,uv*.0048).rgb;
  float ravines=rockA.g*.47+rockB.g*.28+rockC.g*.25-.5;
  float channel=(p.r-.5)*.27+(q.r-.5)*.21+(r.r-.5)*.135+(micro-.5)*.08+ravines*.5;
  float variation=(p.g-.5)*.41+(q.g-.5)*.28+(r.g-.5)*.17;
  float strata=rockA.r;
  float slope=n.y+variation*.52+channel*.66+ravines*.29;
  float wet=clamp(nature.r+variation*.36,0.,1.);
  float freeze=nature.g;
  float snowline=6.7-freeze*6.0+variation*2.9+rockC.b*.88+ravines*2.1;
  float snow=smoothstep(snowline-.65,snowline+.69,pos.y+2.4*(slope-.7)-.82*n.x)
                 *smoothstep(.17,.71,slope);
  vec3 stone=mix(vec3(.138,.142,.145),vec3(.516,.505,.481),.42+variation*.8+strata*.13);
  stone+=channel*.87+ravines*.18+vec3(.043,.034,.015)*(p.b-.5);
  vec3 grass=mix(vec3(.737,.567,.337),vec3(.363,.477,.208),smoothstep(.25,.88,wet));
  grass=mix(grass,vec3(.204,.318,.137),smoothstep(.56,.98,wet)*p.g);
  float grove=smoothstep(.50,.685,p.g*.45+q.g*.22+wet*.46-.18)*(1.-smoothstep(4.7,9.3,pos.y));
  grass=mix(grass,vec3(.047,.177,.123),grove*.91);
  grass+=channel*.54+variation*.22;
  float grow=smoothstep(.685,.935,slope)*(1.-smoothstep(2.7,5.5,pos.y+variation*2.+freeze*6.));
  vec3 col=mix(stone,grass,grow);
  col=mix(col,vec3(.82,.728,.53)+variation*.28,(1.-smoothstep(.035,.33,pos.y+variation*.19))*smoothstep(.62,.94,slope)*(1.-freeze));
  col=mix(col,vec3(.836,.892,.947)+channel*.60+variation*.084,snow);
  float light=max(0.,dot(normalize(n+vec3(channel,.0,-channel*.5)),sun));
  float stream=smoothstep(.08,.68,texture2D(riverMask,(pos.xz-origin)/span).r);
  float clearing=(1.-smoothstep(5.,23.,length(pos.xz-glade.xy)))*step(.5,glade.z);
  if(clearing>.0){
    float textureGrass=texture2D(detail,uv*14.).g;
    float patchiness=channel*.24+.18*variation+.16*(textureGrass-.5);
    vec3 turf=mix(vec3(.19,.315,.086),vec3(.66,.516,.204),step(1.5,glade.z));
    if(glade.w>.5) turf=mix(vec3(.174,.335,.086),vec3(.648,.514,.22),smoothstep(.31,.68,q.r));
    if(glade.z>2.5) turf=vec3(.825,.89,.98);
    col=mix(col,turf+patchiness,clearing*smoothstep(.55,.92,n.y));
  }
  vec3 waterTint=mix(vec3(.026,.25,.29),vec3(.66,.84,.91),max(smoothstep(.55,.91,freeze),snow*.82*(1.-clearing)));
  col=mix(col,waterTint+vec3(.06*(texture2D(detail,uv*.8+time*vec2(.012,.007)).g-.5)),stream);
  // Rough basalt, cooling crust and incandescent channels radiating from the rim.
  float ash=smoothstep(.06,.58,volcanic);
  col=mix(col,vec3(.111,.098,.087)+.16*channel+.075*rockA.rgb,ash);
  float direct=light*nature.b;
  vec3 ambient=vec3(.415,.542,.69)*(.81+.27*n.y);
  col*=(ambient+direct*vec3(.975,.829,.641))*(.09+.91*nature.a);
  col+=vec3(.013,.021,.034)*(1.-direct);
  if(volcanic>.08){
    float pulse=pow(.5+.5*sin(time*.69),4.);
    float cracks=abs(q.g*.52+p.r*.48+channel*.085-.49);
    float melt=1.-smoothstep(.013,.049,cracks);
    melt*=smoothstep(.20,.75,volcanic+.18*pulse);
    melt=max(melt,smoothstep(.812,.883,volcanic));
    float flow=sin(76.*volcanic+time*3.+rockB.r*5.);
    col=mix(col,vec3(1.,.22+.17*flow+.26*pulse,.015),melt);
  }
  gl_FragColor=vec4(mist(col,pos),1.);
}`;
export const waterVS = /*glsl*/ `
varying vec3 pos;
void main(){
  pos=position;
  gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
}`;
export const waterFS =
  common +
  /*glsl*/ `
uniform sampler2D depths,mirror;
uniform vec2 resolution,origin;
uniform float span;
varying vec3 pos;
void main(){
  vec3 v=normalize(cameraPosition-pos);
  vec2 uv=pos.xz;
  vec2 t=vec2(.007,-.019)*time;
  vec3 swell=texture2D(detail,uv*vec2(.053,.081)+t*.32).rgb;
  vec3 ripples=texture2D(detail,uv*vec2(.22,.46)+t).rgb;
  vec3 wind=texture2D(detail,uv*vec2(.87,1.36)-t*2.1).rgb;
  vec2 wave=(swell.rg-.5)*.42+(ripples.br-.5)*.53+(wind.rg-.5)*.23;
  vec3 n=normalize(vec3(wave.x*.21,1.,wave.y*.27));
  float distance=length(pos-cameraPosition);
  float depth=texture2D(depths,(pos.xz-origin)/span).r*12.;
  vec3 col=mix(vec3(.014,.193,.298),vec3(.045,.64,.637),exp(-depth*.48));
  col+=vec3(.018,.103,.088)*(swell.g-.39);
  vec3 reflected=reflect(-v,n);
  float fresnel=.21+.79*pow(1.-max(dot(v,n),0.),3.2);
  vec2 screen=gl_FragCoord.xy/resolution;
  vec2 st=vec2(screen.x,1.-screen.y)+wave*(.042+.018*smoothstep(0.,50.,distance));
  vec3 ref=reflection>.5?texture2D(mirror,clamp(st,.002,.998)).rgb:sky(reflected);
  col=mix(col,ref,fresnel);
  float glint=pow(max(dot(reflected,sun),0.),310.);
  col+=vec3(1.,.91,.66)*glint*1.05+(wind.r-.5)*.036+(ripples.r-.5)*.044;
  float foam=(1.-smoothstep(.04,.72,depth))*smoothstep(.31,.8,ripples.g+swell.g*.18);
  col=mix(col,vec3(.86,.962,.934),foam*.88);
  gl_FragColor=vec4(mist(col,pos),1.);
}`;
export const treeVS = /*glsl*/ `
varying vec3 pos,tint;
attribute vec3 tintValue;
uniform vec3 sun;
void main(){
  pos=(instanceMatrix*vec4(position,1.)).xyz;
  tint=instanceColor*tintValue*(.65+.47*max(0.,dot(normal,sun)));
  gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
}`;
export const treeFS =
  common +
  /*glsl*/ `
varying vec3 pos,tint;
void main(){gl_FragColor=vec4(mist(tint,pos),1.);}
`;
