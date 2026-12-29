export const worldVert = `
 varying vec3 at;
 varying vec2 st;
 void main(){
   at=(modelMatrix*vec4(position,1.)).xyz;
   st=uv;
   gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
 }`;
export const skyVert = `
 varying vec3 ray;
 void main(){
   ray=position;
   gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*ray,1.)).xyww;
 }`;
export const skyFrag = `
 varying vec3 ray;
 uniform sampler2D sky;
 uniform float dusk,elapsed;
 void main(){
   vec3 d=normalize(ray);
   float y=max(.001,d.y);
   vec2 uv=vec2(atan(d.z,d.x)*.159155+.887+elapsed*.000075,.501+asin(min(y,1.))*.31831);
   vec3 cloud=texture2D(sky,uv).rgb;
   float l=dot(cloud,vec3(.24,.57,.19));
   vec3 high=vec3(.095,.107,.276);
   vec3 warm=mix(vec3(1.,.548,.292),vec3(.87,.298,.47),smoothstep(.012,.20,y));
   vec3 twilight=mix(warm,high,smoothstep(.07,.55,y));
   twilight*=.61+.66*l;
   twilight+=smoothstep(.8,1.,l)*vec3(.31,.19,.08);
   float s=distance(d,normalize(vec3(-.28,.117,-1.)));
   vec3 c=mix(cloud,twilight,dusk);
   c+=dusk*(vec3(1.,.537,.172)*(.64*exp(-s*6.)+.52*exp(-s*24.))+vec3(1.,.98,.84)*(1.-smoothstep(.042,.045,s)));
   gl_FragColor=vec4(c,1.);
 }`;
export const surfaceFrag = `
 varying vec3 at;
 uniform sampler2D stone,mirror,shade;
 uniform mat4 reflectMatrix;
 uniform float elapsed,dusk,wet,reflecting;
 float band(float n,float edge,float feather){
   return 1.-smoothstep(edge,edge+feather,abs(n));
 }
 void main(){
   vec2 p=at.xz;
   vec2 q=abs(mod(p+50.,100.)-50.);
   float edge=min(q.x,q.y);
   float d=distance(at,cameraPosition);
   float aa=clamp(fwidth(edge),.012,.14);
   float n=texture2D(stone,p/7.4).g;
   float n2=texture2D(stone,p*.413).r;
   float coarse=texture2D(stone,p*.038).r;
   float noise=n-.4;
   vec3 sky=mix(vec3(.54,.725,.86),vec3(.86,.445,.39),dusk);
   vec4 pr=reflectMatrix*vec4(at,1.);
   vec2 st=pr.xy/max(.001,pr.w)*.5+.5;
   vec3 c;
   bool pier=p.x< -22.&&p.x> -132.&&abs(p.y+100.)<7.;
   bool ocean=p.x< -44.&&!pier;
   bool net=p.x>=-7.&&p.x<=507.&&abs(p.y)<=407.;
   float asphalt=net?1.-smoothstep(7.,7.+aa,edge):0.;
   vec2 shadowUV=(p-vec2(-100.,-512.))/1024.;
   float shadow=texture2D(shade,shadowUV).a;
   float shine=pow(1.-abs(normalize(cameraPosition-at).y),3.);
   if(ocean){
     float wave=texture2D(stone,p*.061+vec2(elapsed*.018,.01)).r-.37;
     float ripples=sin(p.x*2.+elapsed*1.45+sin(p.y*.5)+wave*5.)*.009+wave*.093;
     vec2 shift=vec2(ripples*.23,ripples);
     vec3 ref=mix(sky,texture2D(mirror,clamp(st+shift,.002,.998)).rgb,reflecting);
     c=mix(vec3(.036,.31,.374),ref,.27+.56*shine);
     c+=vec3(.83,.95,.96)*smoothstep(-48.,-44.,p.x+wave*4.)*(.23+.35*sin(2.4*p.x+elapsed*1.8+wave*9.));
     c+=wave*.28;
   }else{
     vec3 pavement=vec3(.655,.614,.55)*(.81+n*.46);
     float seam=max(abs(fract(p.x*.58)-.5),abs(fract(p.y*.58)-.5));
     pavement*=1.-.23*smoothstep(.48,.498,seam)*(1.-smoothstep(8.,44.,d));
     if(p.x< -18.||!net&&p.x>7.)pavement=vec3(.92,.79,.61)*(.73+n*.68);
     if(p.x>110.&&p.x<190.&&(abs(p.y+50.)<40.||abs(p.y-250.)<40.))pavement=vec3(.23,.44,.21)*(.6+n);
     if(pier)pavement=vec3(.64,.407,.263)*(.76+n*.58)*(.88+.12*sin(28.*p.x));
     vec3 tar=vec3(.198,.206,.235)*(.52+n*1.14+coarse*.24)+.16*(n2-.38);
     float axis=q.x<q.y?p.y:p.x;
     float through=step(9.,max(q.x,q.y));
     float dash=step(3.3,mod(axis,7.6))*band(edge-3.5,.04,aa);
     float shoulder=band(edge-6.58,.077,aa);
     float crosswalk=band(max(q.x,q.y)-10.,1.42,aa)*band(edge,6.,aa)*step(.52,fract(edge*.91));
     tar=mix(tar,vec3(.96,.94,.89),clamp((dash+shoulder)*through+crosswalk,0.,1.)*(.65+.59*noise));
     tar=mix(tar,vec3(1.,.64,.14),band(edge-.14,.054,aa)*through*(.79+noise));
     c=mix(pavement,tar,asphalt);
     c*=mix(vec3(1.),vec3(.84,.681,.78),dusk)*(1.-shadow*.61);
     if(wet>.01&&asphalt>.0){
       vec2 shift=vec2(noise*.012,(noise+n2-.35)*.052);
       vec3 ref=mix(sky,texture2D(mirror,clamp(st+shift,.002,.998)).rgb,reflecting);
       float puddle=smoothstep(.24,.54,coarse+noise*.34);
       c=mix(c*.79,ref,wet*asphalt*clamp(.08+shine*.37+.27*puddle,.05,.69));
     }
   }
   gl_FragColor=vec4(mix(c,sky,smoothstep(180.,970.,d)),1.);
 }`;

// Facades use local metre coordinates so the glazing, fins and recessed
// balconies line up with the same bays on each floor, even at corners.
export const facadeVert = `
 attribute vec3 tone;
 attribute float key;
 varying vec3 at,base,n;
 varying float seed;
 varying vec2 st;
 void main(){
   at=position;st=uv;base=tone;seed=key;n=normal;
   gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
 }`;
export const facadeFrag = `
 varying vec3 at,base,n;
 varying float seed;
 varying vec2 st;
 uniform float dusk;
 float hash(vec2 v){return fract(sin(dot(v,vec2(7.231,15.123))+floor(seed))*13512.313);}
 void main(){
   float d=distance(cameraPosition,at);
   vec3 view=normalize(cameraPosition-at);
   float side=dot(n,vec3(-.78,.18,-.55))*.5+.5;
   vec3 wall=base*(.55+.51*side);
   float tower=step(.53,fract(seed*.171));
   vec2 unit=vec2(st.x/(tower>.5?2.25:3.2),st.y/3.5);
   vec2 id=floor(unit),q=fract(unit);
   float r=hash(id);
   vec3 c=wall;
   if(n.y<.5){
     float frame=tower>.5?.045:.13;
     if(st.y<3.5)frame=.035;
     float sill=tower>.5?.075:.216;
     if(q.x>frame&&q.x<1.-frame&&q.y>sill&&q.y<.926){
       vec3 pane=mix(vec3(.052,.091,.17),vec3(.365,.531,.641),.34*q.y+.5*r);
       pane+=smoothstep(.2,.86,q.y)*.08;
       vec3 lit=mix(vec3(1.,.5,.14),vec3(1.,.902,.63),hash(id+2.))*(.7+.4*q.y);
       float room=step(.605,r);
       pane=mix(pane*mix(1.,.51,dusk),lit,dusk*room);
       if(q.x<.27&&hash(id-1.)>.55)pane*=.67+.14*sin(q.x*137.);
       if(abs(q.x-.5)<.011||abs(q.y-.719)<.012||q.x<frame+.018||q.y>.89)pane*=.33;
       c=pane;
     }else{
       c*=.9+.09*q.y;
       if(q.y<.075)c*=.63;
       if(q.y>.96)c*=1.23;
       if(q.y<.155&&q.y>.143)c*=.6;
     }
     if(st.y<.28)c*=.49;
   }
   vec3 haze=mix(vec3(.64,.81,.9),vec3(.967,.529,.43),dusk);
   vec3 tint=mix(vec3(1.),mix(vec3(.55,.53,.798),vec3(1.13,.784,.573),side),dusk);
   c=mix(c*tint,base*tint*.72,smoothstep(135.,500.,d)*.77);
   gl_FragColor=vec4(mix(c,haze,smoothstep(42.,780.,d)*.91),1.);
 }`;
