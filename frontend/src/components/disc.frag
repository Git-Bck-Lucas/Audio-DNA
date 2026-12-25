// Die CD, pro Bildpunkt berechnet: Licht beugt sich an den Rillen und zerfaellt in Farben.
// Fuenf Spuren, eine je Merkmal, aussen beginnend. In der Mitte eine gravierte Doppelhelix.
precision highp float;
uniform float size, rot, act[5];
const float PI = 3.14159265;
float sat(float x){ return clamp(x,0.,1.); }
float gap(float a, float b){ return abs(mod(a-b+PI,2.*PI)-PI); }
vec3 bump(vec3 x, vec3 y){ return clamp(1.-x*x-y,0.,1.); }
// Wellenlaenge zu Farbe
vec3 spectral(float w){ float x=(w-400.)/300.; if(x<0.||x>1.) return vec3(0.);
  return bump(vec3(3.54585104,2.93225262,2.41593945)*(x-vec3(.69549072,.49228336,.27699880)),vec3(.02312639,.15225084,.52607955))
       + bump(vec3(3.90307140,3.21182957,3.96587128)*(x-vec3(.11748627,.86755042,.66077860)),vec3(.84897130,.88445281,.73949448)); }
// Beugung an den Rillen: jedes Licht zieht einen weichen Faecher in Regenbogenfarben
vec3 beam(vec3 P, vec2 r, vec3 Lp, float s){
  vec3 L=normalize(Lp-P), V=normalize(vec3(.18,.09,3.4)-P);
  vec2 h=L.xy+V.xy; float u=abs(dot(h,r)), k=dot(h,vec2(-r.y,r.x))/s;
  vec3 c=vec3(0.); for(int n=1;n<=4;n++) c+=spectral(u*1650./float(n))/(.7+.3*float(n));
  return (c+exp(-u*u*90.)*1.1)*exp(-k*k); }
vec3 irid(vec2 p){
  vec2 r=normalize(p); vec3 P=vec3(p,0.), o=vec3(0.);
  o+=beam(P,r,vec3( 3.4, 3.6,5.6),.115)*1.15; o+=beam(P,r,vec3(-4.6, 1.5,5.2),.150)*.95;
  o+=beam(P,r,vec3( 1.2,-4.4,6.0),.100);      o+=beam(P,r,vec3(-2.6,-3.0,6.4),.060)*.9;
  o+=beam(P,r,vec3( 4.9,-1.4,5.0),.070)*.8;   o+=beam(P,r,vec3(-1.3, 4.6,5.8),.050)*.9;
  return o; }
// Doppelhelix, einmal rund um die Mitte graviert. Dreht sich mit der CD.
float helix(float r, float a, float px){
  const float R=.222, A=.044, N=8.;
  float p=N*a, c=cos(p)*A*N/R, k=1./sqrt(1.+c*c), w=.0042;
  float d1=abs(r-R-A*sin(p))*k, d2=abs(r-R+A*sin(p))*k;
  float l1=1.-smoothstep(w-px*.5,w+px,d1), l2=1.-smoothstep(w-px*.5,w+px,d2);
  // Der hintere Strang wird an der Kreuzung unterbrochen, dadurch wirkt es verschlungen
  float g1=smoothstep(w*2.2,w*2.2+px,d1), g2=smoothstep(w*2.2,w*2.2+px,d2);
  float front=step(0.,cos(p)); float v=front>.5 ? max(l1,l2*g1) : max(l2,l1*g2);
  // Sprossen
  float stepA=2.*PI/(N*8.), near=(floor(a/stepA)+.5)*stepA, reach=A*abs(sin(N*near));
  float rung=(1.-smoothstep(.0022-px*.5,.0022+px,abs(a-near)*r))*(1.-smoothstep(reach-px,reach+px,abs(r-R)));
  return max(v,rung*.62); }
float hash(float n){ return fract(sin(n*127.1)*43758.5453); }
// Rillen: jede etwas anders hell. Weich ueberblendet, damit nichts flimmert.
float grooves(float x){ float i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(hash(i),hash(i+1.),f); }
void main(){
  vec2 uv=(gl_FragCoord.xy*2.-size)/size*1.01; float px=2.02/size, r=length(uv), a=atan(uv.y,uv.x);
  const float HUB=.300, DATA=.385, OUT=.968, W=(OUT-DATA)/5.;
  float ct=cos(rot), st=sin(rot), w=a-rot; vec2 p=mat2(ct,-st,st,ct)*uv;
  float aniso=pow(.5+.5*cos(w*2.-1.1),1.6);
  vec3 I=irid(p), col; float al=1.;
  float q=w+.9*sin(r*2.6+3.7);
  vec3 tint=mix(mix(vec3(.99,.56,.20),vec3(.97,.27,.13),.5+.5*sin(q)),vec3(.52,.34,.96),sat(.5+.75*sin(q+5.8)));
  if(r>DATA && r<OUT){
    // Fuenf Spuren wie auf einer Platte, eine je Merkmal, aussen beginnend
    float f=(OUT-r)/W, idx=min(floor(f),4.), into=(f-idx)*W, off=min(into,W-into);
    vec3 silver=vec3(.25,.255,.275)+.50*aniso;
    col=mix(silver,silver*tint*1.55,.72)+I*.68*mix(vec3(1.),tint*1.4,.2);
    // Rillen, im Licht staerker zu sehen als im Schatten
    float n=grooves(r*size*.495/1.6), m=grooves(r*size*.495/7.+40.);
    float lum=dot(col,vec3(.33)); col*=1.+(n-.5)*(.10+.22*sat(lum))+(m-.5)*.13;
    // Die Spur, deren Name gerade hervorgehoben ist, leuchtet auf. Der Rest bleibt, wie er ist.
    float on=act[0]; if(idx>.5)on=act[1]; if(idx>1.5)on=act[2]; if(idx>2.5)on=act[3]; if(idx>3.5)on=act[4];
    col=mix(col*1.02,col*1.45+vec3(.13,.12,.11),on);
    // Glatte Leerrille zwischen den Spuren: spiegelt dunkel, mit einer feinen hellen Kante
    float g=1.-smoothstep(.0040-px,.0040+px,off); if(idx<.5 && into<W*.5) g=0.; if(idx>3.5 && into>W*.5) g=0.;
    col=mix(col,vec3(.055,.056,.065)+I*.16+.10*aniso,g*.92);
    float lip=(1.-smoothstep(.0012,.0012+px*1.4,abs(off-.0054)))*(1.-g); if((idx<.5 && into<W*.5)||(idx>3.5 && into>W*.5)) lip=0.;
    col+=lip*(.06+.20*aniso);
  } else if(r>=OUT){
    // Klarer Kunststoffrand
    col=vec3(.70,.71,.73)+.24*aniso+I*.10; col-=(1.-smoothstep(.0018,.0018+px,abs(r-.990)))*.22;
    al=1.-smoothstep(1.-px,1.+px,r);
  } else if(r>HUB){
    // Spiegelband vor den Spuren: glattes Metall ohne Rillen
    float s=pow(.5+.5*cos(w*2.-1.1),3.);
    col=vec3(.20,.205,.225)+.62*s+I*.30; col=mix(col,col*tint*1.4,.30);
    col*=smoothstep(DATA+px,DATA-.004,r)*.35+.65;
    col=mix(col,vec3(.62),1.-smoothstep(HUB,HUB+.005,r));
  } else {
    // Durchsichtige Mitte mit gravierter Helix und Stapelring
    float g=pow(.5+.5*cos(2.*w),5.);
    col=vec3(.885,.888,.895)+vec3(.085)*g+I*.05;
    col=mix(col,vec3(.10,.10,.12),helix(r,w,px)*(.42+.55*g));
    col+=(1.-smoothstep(.0030,.0030+px*1.5,abs(r-.122)))*-.34;
    col+=(1.-smoothstep(.0022,.0022+px*1.5,abs(r-.288)))*-.22;
    al=smoothstep(.115-px,.115+px,r);
  }
  gl_FragColor=vec4(clamp(col,0.,1.)*al,al); }
