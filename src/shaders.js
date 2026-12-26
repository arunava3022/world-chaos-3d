// Palette and lighting calculations use display-space RGB throughout the custom passes.
export const vertex = /* glsl */ `
varying vec2 tex;
varying vec3 surface;
void main(){
    tex=uv;
    surface=(modelMatrix*vec4(position,1.)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(surface,1.);
}`;

export const surface = /* glsl */ `
varying vec2 tex;
varying vec3 surface;
uniform sampler2D detail, shore, coast, daylight, terrain, clouds;
uniform vec3 sun;
#ifdef LAND
uniform sampler2D inside;
uniform float pairs[6];
uniform mat3 other[6];
#endif
uniform mat3 toCloud, toOcean, landToWorld;
uniform float cloudLevel, ambient, quality, landId, highlight, flight;
const vec3 blue=vec3(.17,.49,1.);
vec2 coords(vec3 p){
    return vec2(atan(p.x,p.z)*.159154943+.5,asin(clamp(p.y,-1.,1.))*.318309886+.5);
}
void main(){
    vec3 N=normalize(surface);
    vec3 eye=normalize(cameraPosition-surface);
    float facing=clamp(dot(N,eye),0.,1.);
    float a=dot(N,sun);
    float day=smoothstep(-.18,.28,a);
    float light=sqrt(max(a,0.));
    float rim=pow(1.-facing,3.0);
    #ifdef WEATHER
        float layer=texture2D(clouds,tex).r;
        float coverage=smoothstep(.01,.94,sqrt(layer)*1.04);
        vec3 color=mix(vec3(.067,.11,.19)+ambient*.22,
           vec3(.59,.71,.90)+light*vec3(.61,.5,.39),day);
        color=mix(color,vec3(.47,.79,1.1),rim*.7*day);
        gl_FragColor=vec4(color,coverage*cloudLevel*mix(.57,.94,day)*(1.-.48*rim));
    #else
        vec3 color=vec3(0.);
        float glow=0.;
        float shallow=0.;
        float shelf=0.;
        float distanceFromEdge=30.;
        float coverage=0.;
        #ifdef LAND
            float mask=floor(texture2D(coast,tex).r*255.+.5);
            if(floor(mask/32.)!=landId) discard;
            distanceFromEdge=mod(mask,32.)-16.;
            vec2 shoreline=texture2D(shore,tex).rg;
            coverage=shoreline.r;
            shelf=shoreline.g;
            shallow=distanceFromEdge<0.?1.:0.;
            // An ocean shelf may cover water, but must never paint a blue
            // strip over a neighboring landmass after the plates overlap.
            if(shallow>.5 && pairs[0]>.5) {
              for(int j=0;j<6;j++){
                if(pairs[j]<.5)break;
                vec2 otherUV=coords(normalize(other[j]*toOcean*N));
                float partner=floor(texture2D(coast,otherUV).r*255.+.5);
                if(floor(partner/32.)==pairs[j] && mod(partner,32.)>=16.)discard;
              }
            }
        #endif
        float shadow=0.;
        if(quality>.0 && cloudLevel>.01) {
            vec2 skyUV=coords(normalize(toCloud*(N+.008*sun/(max(.22,a)))));
            shadow=texture2D(clouds,skyUV).r*.47*cloudLevel;
        }
        #ifdef LAND
        if(shallow<.5 || coverage>.06){
            vec3 data=texture2D(terrain,tex).rgb;
            vec3 albedo=texture2D(daylight,tex).rgb;
            float occlusion=mix(1.,data.b,.74*quality);
            float noise=0.;
            if(quality>.0){
                vec2 pixel=vec2(1./4096.,1./2048.);
                float dx=texture2D(terrain,tex+vec2(pixel.x,0.)).g-texture2D(terrain,tex-vec2(pixel.x,0.)).g;
                float dy=texture2D(terrain,tex+vec2(0.,pixel.y)).g-texture2D(terrain,tex-vec2(0.,pixel.y)).g;
                vec3 east=normalize(cross(landToWorld[1],N));
                vec3 north=cross(N,east);
                vec3 bumpy=normalize(N-(dx*east+dy*north)*2.95);
                noise=clamp((dot(bumpy,sun)-a)*.87,-.49,.57);
            }
            vec3 nightLight=vec3(.019,.035,.067)+albedo*vec3(.027,.057,.115);
            float sand=smoothstep(.045,.26,albedo.r-albedo.b);
            albedo*=mix(vec3(.95,1.0,.97),vec3(1.,.88,.74),sand);
            vec3 bright=albedo*(vec3(.51,.59,.72)+light*vec3(.67,.58,.45)+noise)*occlusion;
            if(flight>.01){
                vec3 closeUp=texture2D(detail,tex*vec2(34.,17.)).rgb-.5;
                float fine=texture2D(detail,tex*vec2(151.,76.)).r-.5;
                bright*=1.+flight*quality*(closeUp.r*.55+fine*.24+closeUp.g*.18+closeUp.b*.13);
                bright*=1.-flight*.12;
            }
            bright+=vec3(.02,.05,.10)*(.68-.4*light);
            color=mix(nightLight+albedo*ambient,bright,day);
            glow=smoothstep(.08,.94,data.r)*pow(1.-smoothstep(-.27,.17,a),1.3);
            float windowLight=texture2D(detail,tex*vec2(11.,5.)).b;
            color+=vec3(1.44,.86,.39)*(1.-flight)*glow*(.43+windowLight*.94);
            // The same depth difference that cuts the flooded valley on
            // the surface draws its regional-scale signature on the globe.
            if(pairs[0]>0. && coverage>.5){
              float localDepth=pow(texture2D(inside,tex).r*51.,2.);
              for(int j=0;j<6;j++){
                if(pairs[j]<.5)break;
                vec2 otherUV=coords(normalize(other[j]*toOcean*N));
                float value=floor(texture2D(coast,otherUV).r*255.+.5);
                if(floor(value/32.)!=pairs[j]||mod(value,32.)<16.)continue;
                float foreignDepth=pow(texture2D(inside,otherUV).r*51.,2.);
                // From orbit each side owns its bank up to the new fault.
                // In the editor preserve the active piece for picking.
                if(flight>.5 && localDepth+1.<foreignDepth)discard;
                float seam=abs(localDepth-foreignDepth)*.5;
                float width=10.+6.*(texture2D(detail,coords(toOcean*N)*vec2(44.,22.)).g-.5);
                float stress=exp(-seam/53.)*smoothstep(0.,32.,min(localDepth,foreignDepth));
                float peak=texture2D(detail,coords(toOcean*N)*vec2(36.,18.)).r;
                vec3 stone=mix(vec3(.264,.254,.216),vec3(.98,1.,1.),smoothstep(.32,.82,peak));
                color=mix(color,stone*(.21+day*.88),stress*.94);
                color=mix(color,vec3(.015,.26,.46)*(.32+.68*day),stress*(1.-smoothstep(width,18.,seam))*(1.-smoothstep(32.,105.,min(localDepth,foreignDepth))));
              }
            }
            if(highlight>.0){
                float edge=1.-smoothstep(.25,4.5,distanceFromEdge);
                color=mix(color,vec3(1.,.36,.055),highlight*(.29+edge*.51));
                color+=vec3(.55,.33,.1)*edge*highlight;
            }
        }
        if(coverage<.996)
        #endif
        {
            #ifdef LAND
            vec2 seaUV=coords(toOcean*N);
            #else
            vec2 seaUV=tex;
            #endif
            vec3 pattern=texture2D(detail,seaUV*vec2(4.,2.)).rgb;
            float variation=pattern.g*.74-.16;
            float glitter=texture2D(detail,seaUV*vec2(18.,9.)).b;
            if(flight>.01)glitter+=texture2D(detail,seaUV*vec2(100.,70.)).r-.5;
            float spec=pow(max(0.,dot(N,normalize(sun+eye))),64.);
            float shallows=shelf*shelf;
            vec3 ocean=mix(vec3(.004,.045,.177),vec3(.017,.255,.59),.65*light+.25*variation+.053*glitter);
            ocean+=vec3(.012,.24,.20)*shallows;
            vec3 night=vec3(.003,.016,.054)+ocean*ambient;
            vec3 water=mix(night,ocean,day);
            water+=vec3(.45,.62,.79)*spec*(.31+.46*glitter+.22*variation);
            water+=vec3(1.,.46,.13)*highlight*shallows;
            color=mix(water,color,coverage);
        }
        color*=1.-shadow*day;
        vec3 haze=vec3(.06,.28,.65)*(day+.13)*(.24+.83*(1.-facing));
        color+=haze*(.30+.14*flight);
        color=mix(color,blue*(.18+day*.88),rim*.61);
        color+=vec3(.24,.53,.87)*pow(1.-facing,8.)*(.25+.9*day);
        color+=vec3(.31,.55,.77)*pow(1.-facing,16.)*day;
        gl_FragColor=vec4(color,1.);
    #endif
}`;

export const atmosphere = /* glsl */ `
varying vec3 surface;
uniform vec3 sun;
void main(){
    vec3 ray=normalize(surface-cameraPosition);
    vec3 foot=cameraPosition-dot(cameraPosition,ray)*ray;
    float altitude=length(foot)-1.;
    if(altitude<-.003||dot(cameraPosition,ray)>0.)discard;
    float incidence=dot(normalize(foot),sun);
    float lit=smoothstep(-.55,.88,incidence);
    float a=max(0.,altitude);
    float core=exp(-a*132.);
    float body=exp(-a*38.);
    float outer=exp(-a*12.)*(1.-smoothstep(.2,.32,a));
    vec3 color=(vec3(.45,.7,.95)*core+vec3(.074,.29,.72)*body+vec3(.029,.093,.26)*outer)*(.24+.98*lit);
    gl_FragColor=vec4(color,0.);
}`;
