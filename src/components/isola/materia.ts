import * as THREE from 'three';

/**
 * Di che cosa sono fatte le cose. Nessuna immagine: venature, trame e crepe le calcola la scheda
 * video dalla posizione, quindi restano nitide anche a un palmo di distanza, in prima persona.
 * Il colore lo dà il pezzo; qui si aggiungono disegno, rilievo e lucentezza.
 */
export const MATERIE = { liscio: 0, legno: 1, pietra: 2, stoffa: 3, metallo: 4, foglia: 5, intonaco: 6, erba: 7, sabbia: 8, tappeto: 9, terriccio: 10, ceramica: 11, perline: 12, corteccia: 13, pelo: 14, paglia: 15, feltro: 16, mattoni: 17, carta: 18, assi: 19, vetro: 20, suolo: 21 } as const;
export type Materia = keyof typeof MATERIE;
/** 0 di giorno, 1 di notte: accende le finestre. */
export const BUIO = { value: 0 };
export const TEMPO = { value: 0 };
/** Quanta neve è a terra: sale mentre nevica, poi si scioglie. */
export const NEVE = { value: 0 };
/** Una mappa 32 x 32 delle celle al coperto. Il soffitto non si vede, ma l'acqua si ferma lo stesso. */
const CELLE = 32, mappa = new Uint8Array(CELLE * CELLE * 4);
export const TETTI = { value: new THREE.DataTexture(mappa, CELLE, CELLE) };
export const copri = (celle: Array<{ x: number; z: number }>) => { mappa.fill(0); for (const c of celle) { const x = c.x + CELLE / 2, z = c.z + CELLE / 2; if (x >= 0 && z >= 0 && x < CELLE && z < CELLE) mappa[(z * CELLE + x) * 4] = 255; } TETTI.value.needsUpdate = true; };
/** `w` è un punto del mondo; ogni cella è larga 5.4 metri. */
export const COPERTO = `uniform sampler2D tetti;float coperto(vec2 w){return texture2D(tetti,(floor(w/5.4+.5)+${CELLE / 2}.5)/${CELLE}.).r;}`;
/** Gocce e fiocchi spariscono sopra le stanze. */
export function soloFuori<T extends THREE.Material>(mat: T): T {
  mat.onBeforeCompile = (s) => { s.uniforms.tetti = TETTI; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${COPERTO}`).replace('#include <fog_vertex>', '#include <fog_vertex>\nif(coperto((modelMatrix*vec4(position,1.)).xz)>.5)gl_Position=vec4(2.,2.,2.,1.);'); };
  mat.customProgramCacheKey = () => 'solo-fuori'; return mat;
}

/**
 * Il caso non si calcola a ogni punto: sta in una tabella di 256 x 256 numeri, e ogni casella porta anche le tre vicine.
 * Due letture invece di otto conti: la prima apertura è molto più rapida, perché la scheda video ha meno da preparare.
 */
export const GRANA = (() => {
  const L = 256, v = new Uint8Array(L * L), d = new Uint8Array(L * L * 4); let h = 1234567;
  for (let i = 0; i < v.length; i++) { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909) + i; v[i] = (h ^ (h >>> 16)) & 255; }
  for (let y = 0; y < L; y++) for (let x = 0; x < L; x++) { const x1 = (x + 1) % L, y1 = (y + 1) % L; d.set([v[y * L + x], v[y * L + x1], v[y1 * L + x], v[y1 * L + x1]], (y * L + x) * 4); }
  const t = new THREE.DataTexture(d, L, L); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return { value: t };
})();

export const RUMORE = `
float h31(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
uniform sampler2D grana;
float rum(vec3 p){vec3 i=floor(p),f=p-i;f=f*f*(3.-2.*f);vec2 u=(i.xy+i.z*vec2(37.,17.)+.5)/256.;vec4 m=mix(textureLod(grana,u,0.),textureLod(grana,u+vec2(37.,17.)/256.,0.),f.z);vec2 r=mix(m.xz,m.yw,f.x);return mix(r.x,r.y,f.y);}
float fbm(vec3 p){return rum(p)*.55+rum(p*2.03+7.1)*.29+rum(p*4.1+3.7)*.16;}
float cella(vec2 p){vec2 i=floor(p),f=fract(p);float a=9.,b=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y);float k=h31(vec3(i+g,1.7)),j=h31(vec3(i+g,9.2));float d=length(g+vec2(k,j)*.8+.1-f);if(d<a){b=a;a=d;}else if(d<b)b=d;}return b-a;}`;

/** x: quanto schiarire o scurire. y: rilievo in metri. z: ruvidezza in più o in meno. */
const DISEGNO = `
/* velo: un colore che copre quello del pezzo (malta, licheni). tono: lo scalda, lo raffredda, lo satura. */
vec4 velo=vec4(0.);vec3 tono=vec3(1.);
/* Un tessuto vero: i fili passano uno sopra l'altro. Torna altezza del filo e un numero a caso per filo. */
vec2 trama(vec2 t){vec2 c=floor(t),f=fract(t)-.5;float su=mod(c.x+c.y,2.);vec2 g=su<.5?f:f.yx;return vec2((1.-3.4*g.y*g.y)*(.55+.45*cos(g.x*3.1416)),h31(vec3(su<.5?c.y:c.x,su,4.)));}
vec3 disegno(float m,vec3 p,vec3 w,vec3 n){
  vec3 a=abs(n);vec2 q=a.x>a.y&&a.x>a.z?p.zy:a.y>a.z?p.xz:p.xy;
  // Il dettaglio fine sparisce da lontano, prima che cominci a sfarfallare.
  float px=max(length(dFdx(p)),length(dFdy(p)));
  #define FINE(f) (1.-smoothstep(.18,.6,px*(f)))
  velo=vec4(0.);tono=vec3(1.);if(m<.5)return vec3(1.,0.,0.);
  // Nessuna cosa vera è di un colore solo: ogni pezzo vira un poco verso il caldo o il freddo.
  tono=mix(vec3(1.045,1.,.945),vec3(.965,1.,1.04),smoothstep(.3,.7,rum(p*1.7+3.)));
  if(m<1.5){
    // Anelli di crescita tagliati per il lungo: legno chiaro che scurisce piano e finisce in una riga netta.
    float o=fbm(vec3(p.x*.55,p.yz*2.4)),e=(p.y*.8+p.z)*8.+o*7.+rum(vec3(p.x*3.,p.yz*9.))*.35,an=fract(e),aa=max(fwidth(e),.02),r=smoothstep(.05,.86,an)*(1.-smoothstep(1.-min(.5,aa*1.6+.05),1.,an));r=mix(r,.42,smoothstep(.35,.9,aa));
    float c=rum(vec3(p.x*4.,p.yz*120.)),poro=smoothstep(.74,.86,rum(vec3(p.x*13.,p.yz*230.)))*FINE(110.);vec2 kn=vec2(p.x*1.3,(p.y+p.z)*3.);vec2 ik=floor(kn);float hk=h31(vec3(ik,8.)),dk=length((fract(kn)-.5-(hk-.5)*.3)*vec2(1.6,1.));float nodo=step(.9,hk)*smoothstep(.2,.05,dk);
    tono*=mix(vec3(1.03,1.,.95),vec3(1.05,.93,.80),r*.8);return vec3(mix(1.09,.83,r)*mix(1.,mix(.88,1.08,c),FINE(60.))*(1.-poro*.13)*mix(1.,.55,nodo)*mix(.94,1.05,rum(p*1.3)),-r*.0012+c*.0009*FINE(60.)-poro*.0006,.1*r-.06);}
  if(m<2.5){float f=fbm(p*5.),g=rum(p*46.),z=rum(p*150.);float cr=smoothstep(.035,.0,abs(fbm(p*3.1+5.)-.5))*smoothstep(.35,.6,rum(p*2.));float gr=smoothstep(.72,.8,z)-smoothstep(.72,.8,1.-z);
    tono*=mix(vec3(.95,.98,1.05),vec3(1.07,1.,.91),smoothstep(.35,.65,fbm(p*2.2+9.)));float li=smoothstep(.6,.68,fbm(w*2.3+2.)+(rum(w*21.)-.5)*.16)*(1.-coperto(w.xz));velo=vec4(mix(vec3(.50,.55,.27),vec3(.72,.70,.42),rum(w*9.)),li*.5);
    return vec3(mix(.74,1.16,f)*mix(1.,mix(.84,1.12,g),FINE(30.))*(1.+gr*.13*FINE(70.))*(1.-cr*.4),f*.02+g*.003*FINE(30.)-cr*.009+li*.002,.12);}
  if(m<3.5){vec2 t=trama(q*150.);float d=fbm(vec3(q*7.,2.)),u=rum(vec3(q*46.,5.));return vec3(mix(.92,1.06,d)*mix(1.,mix(.74,1.16,t.x)*mix(.92,1.08,t.y),FINE(150.))*mix(1.,mix(.95,1.04,u),FINE(46.)),t.x*.0010*FINE(150.)+d*.006,.16);}
  if(m<4.5){float s=rum(vec3(p.x*3.,p.yz*160.));return vec3(mix(1.,mix(.86,1.12,s),FINE(90.))*mix(.94,1.05,rum(p*3.)),s*.0004,mix(-.12,.12,s));}
  if(m<5.5){float f=fbm(p*8.),g=rum(p*34.),v=rum(p*vec3(90.,30.,90.));tono*=mix(vec3(.86,.98,.92),vec3(1.12,1.04,.78),smoothstep(.32,.7,fbm(p*3.+4.)));return vec3(mix(.72,1.2,f)*mix(1.,mix(.84,1.14,g),FINE(24.))*mix(1.,mix(.93,1.06,v),FINE(60.)),f*.012+g*.003*FINE(24.),.02);}
  if(m<6.5){float f=fbm(vec3(q*2.4,1.)),g=fbm(vec3(q*vec2(9.,21.)+f*5.,4.)),b=smoothstep(.7,.8,rum(vec3(q*70.,2.)));return vec3(mix(.92,1.05,f)*mix(1.,mix(.93,1.05,g),FINE(17.))*(1.-b*.07*FINE(50.)),g*.005*FINE(17.)+f*.004-b*.0008*FINE(50.),.1);}
  if(m<7.5){float f=fbm(vec3(w.xz*.45,0.)),h=fbm(vec3(w.xz*2.6,5.)),g1=rum(vec3(w.x*44.+sin(w.z*5.)*2.,w.z*12.,1.)),g2=rum(vec3(w.x*12.,w.z*44.+sin(w.x*5.)*2.,2.)),g=max(g1,g2),t=rum(vec3(w.xz*110.,3.));
    return vec3(mix(.74,1.18,f)*mix(.84,1.12,h)*mix(1.,mix(.56,1.3,g),FINE(22.))*mix(1.,mix(.86,1.12,t),FINE(60.)),g*.014*FINE(22.)+h*.012,.1);}
  if(m<8.5){float z=fbm(vec3(w.xz*1.1,0.)),o=sin(w.x*11.+w.z*5.+z*11.)*.5+.5,g=h31(floor(vec3(w.xz*190.,1.))),s=rum(vec3(w.xz*17.,6.)),c=smoothstep(.86,.9,rum(vec3(w.xz*9.,8.)));
    return vec3(mix(.9,1.06,z)*mix(.95,1.05,o)*(1.+(g-.5)*.2*FINE(120.))*mix(1.,mix(.92,1.06,s),FINE(12.))*(1.-c*.16*FINE(9.)),o*.007+g*.0007*FINE(120.)+c*.006*FINE(9.),.1);}
  if(m<9.5){vec2 t=trama(q*110.);float s=t.x*1.5-.8;vec2 r=abs(fract(q*2.2)-.5);float l=r.x+r.y,k=smoothstep(.03,.0,abs(l-.36))+smoothstep(.03,.0,abs(l-.2))+smoothstep(.1,.07,l);
    return vec3((1.+k*.34)*(1.+s*.17*FINE(110.))*mix(.93,1.07,t.y)*mix(.9,1.06,fbm(vec3(q*5.,1.))),s*.0016*FINE(90.)+k*.002,.18);}
  if(m<10.5){float f=fbm(p*13.),g=rum(p*48.);return vec3(mix(.62,1.28,f)*mix(1.,mix(.8,1.15,g),FINE(40.)),f*.02,.15);}
  if(m<11.5){float f=fbm(p*3.);return vec3(mix(.95,1.04,f),f*.0012,-.42);}
  if(m<12.5){float x=fract(q.x*5.5),s=smoothstep(.0,.05,min(x,1.-x)),c=rum(vec3(q.x*70.,q.y*3.,floor(q.x*5.5)));return vec3(mix(.6,1.,s)*mix(.95,1.05,h31(vec3(floor(q.x*5.5),1.,2.)))*mix(1.,mix(.92,1.05,c),FINE(50.)),s*.007+c*.0009,-.05);}
  if(m<13.5){float s=fbm(vec3(p.x*3.,p.yz*17.)),c=smoothstep(.34,.6,s);return vec3(mix(.56,1.18,c)*mix(.9,1.1,rum(p*30.)),c*.017,.12);}
  if(m<14.5){float b=fbm(vec3(p.x*7.,p.yz*16.)),s=rum(vec3(p.x*26.+b*5.,p.yz*150.)),s2=rum(vec3(p.x*55.+b*9.,p.yz*290.+7.));tono*=mix(vec3(1.05,.99,.92),vec3(1.),b);return vec3(mix(.9,1.08,b)*mix(1.,mix(.84,1.13,s),FINE(80.))*mix(1.,mix(.9,1.08,s2),FINE(150.)),b*.003+s*.0011*FINE(80.),.14);}
  if(m<15.5){float r=length(p.yz),g=atan(p.y,p.z),s=sin(r*230.+p.x*160.)*sin(g*64.);return vec3(1.+s*.18*FINE(110.),s*.0014*FINE(110.),.1);}
  if(m<16.5){float f=fbm(p*6.),g=rum(vec3(p.x*30.+f*8.,p.yz*110.)),g2=rum(vec3(p.x*110.,p.y*30.+f*8.,p.z*110.));return vec3(mix(.95,1.04,f)*mix(1.,mix(.95,1.05,max(g,g2)),FINE(70.)),f*.002+max(g,g2)*.0004*FINE(70.),.04);}
  if(m<19.5){
    vec3 nw=abs(normalize(cross(dFdx(w),dFdy(w))+1e-9));vec2 g=nw.y>nw.x&&nw.y>nw.z?w.xz:nw.x>nw.z?w.zy:w.xy;
    if(m<17.5){
      // Mattoni a mano: bordi mossi, cotture diverse, malta chiara e incavata.
      const vec2 L=vec2(.235,.078);vec2 b=g/L;b+=(vec2(rum(vec3(g*24.,2.)),rum(vec3(g*24.,6.)))-.5)*vec2(.022,.045);b.x+=.5*mod(floor(b.y),2.);vec2 i=floor(b),f=fract(b);vec2 d=min(f,1.-f)*L;float bd=min(d.x,d.y),k=smoothstep(.0035,.0075,bd),t=h31(vec3(i,3.)),t2=h31(vec3(i,11.)),u=fbm(vec3(g*30.+t*20.,1.)),bu=smoothstep(.79,.86,rum(vec3(g*120.,t*9.)))*FINE(80.);
      tono*=mix(vec3(1.),t2<.16?vec3(.72,.62,.62):t2<.4?vec3(1.08,.90,.80):t2>.8?vec3(1.06,1.08,1.02):vec3(1.),k);velo=vec4(vec3(.735,.70,.635)*mix(.84,1.08,rum(vec3(g*120.,3.))),(1.-k)*mix(.35,.94,FINE(12.)));
      return vec3(mix(1.,mix(.80,1.10,t)*mix(.80,1.14,u)*(1.-bu*.22),k),k*.0065+smoothstep(.0075,.02,bd)*.002+(u*.004-bu*.002)*k*FINE(26.),.12);}
    if(m<18.5){float s=smoothstep(.46,.5,abs(fract(g.x*4.2)-.5)*2.);vec2 q2=vec2(g.x*4.2+.5,g.y*3.4);q2.x+=0.;vec2 f=fract(q2)-.5;float r=length(f*vec2(1.,1.2)),pet=.10+.045*cos(atan(f.y,f.x)*5.);float fi=smoothstep(pet+.02,pet,r)*(1.-smoothstep(.0,.04,.04-r));
      return vec3(mix(1.05,.86,s)*(1.+fi*.22*FINE(6.))*mix(.98,1.02,rum(vec3(g*60.,1.))),fi*.0006,.12);}
    float x=g.x/.21,z=floor(x),e=fract(x),c=rum(vec3(g.x*60.,g.y*2.4,z)),k=smoothstep(0.,.05,min(e,1.-e)),n2=smoothstep(.78,.88,rum(vec3(g.x*7.,g.y*2.1,z+4.)));
    return vec3(mix(.55,1.,k)*mix(.84,1.1,h31(vec3(z,1.,5.)))*mix(1.,mix(.84,1.08,c),FINE(50.))*mix(1.,.74,n2),k*.009+c*.0012*FINE(50.),0.);
  }
  return vec3(1.,0.,0.);
}`;

/** Aggiunge la materia a un materiale. `fissa` serve a chi non ha le informazioni nel modello: vale per tutto l'oggetto. */
export function conMateria<T extends THREE.Material>(mat: T, fissa?: Materia): T {
  const luminoso = (mat as unknown as THREE.MeshBasicMaterial).isMeshBasicMaterial === true;
  mat.onBeforeCompile = (s) => {
    s.uniforms.buio = BUIO; s.uniforms.neve = NEVE; s.uniforms.tetti = TETTI; s.uniforms.grana = GRANA;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${fissa ? '' : 'attribute float materia;attribute vec3 suo;'}varying float vMat;varying vec3 vSuo;varying vec3 vMondo;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvMat=${fissa ? `${MATERIE[fissa]}.` : 'materia'};vSuo=${fissa ? 'position' : 'suo'};vMondo=(modelMatrix*vec4(position,1.)).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vMat;varying vec3 vSuo;varying vec3 vMondo;uniform float buio;uniform float neve;${COPERTO}${RUMORE}${luminoso ? '' : DISEGNO}`);
    if (luminoso) {
      // Finestre: di giorno riflettono il cielo, di notte si vede la luce di dentro.
      s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        if(vMat>19.5&&vMat<20.5){float d=vMondo.x+vMondo.z+vMondo.y*1.3;float l=smoothstep(.46,.5,fract(d*.8))*smoothstep(.72,.66,fract(d*.8))+.6*smoothstep(.8,.82,fract(d*.8))*smoothstep(.88,.86,fract(d*.8));
          vec3 g=mix(vec3(.30,.55,.74),vec3(.62,.83,.93),clamp((vMondo.y-1.)*1.2,0.,1.))+l*.2;vec3 b=vec3(1.,.66,.30)*(.8+.25*rum(vec3(vMondo*3.)));diffuseColor.rgb=mix(g,b,buio);}`);
      return;
    }
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float mQui=floor(vMat+.5);float sabbiaQui=0.;
        vec3 nSuo=normalize(cross(dFdx(vSuo),dFdy(vSuo))+1e-9);
        ${fissa === 'suolo' ? 'sabbiaQui=smoothstep(.0,.09,vColor.r-vColor.g+(fbm(vMondo*2.3)-.5)*.16);vec3 dis=mix(disegno(7.,vSuo,vMondo,nSuo),disegno(8.,vSuo,vMondo,nSuo),sabbiaQui);' : 'vec3 dis=disegno(mQui,vSuo,vMondo,nSuo);'}
        diffuseColor.rgb*=dis.x*tono;diffuseColor.rgb=max(vec3(0.),mix(vec3(dot(diffuseColor.rgb,vec3(.2126,.7152,.0722))),diffuseColor.rgb,1.13));diffuseColor.rgb=mix(diffuseColor.rgb,velo.rgb*velo.rgb,velo.a);
        if(mQui==7.||(mQui==21.&&sabbiaQui<.98)){
          // Un prato vero non è di un verde solo: macchie secche, macchie folte, trifoglio, terra dove si passa.
          float e=1.-sabbiaQui*step(20.5,mQui),a=fbm(vec3(vMondo.xz*.62,2.)),b=fbm(vec3(vMondo.xz*1.9,7.)),t=smoothstep(.66,.74,fbm(vec3(vMondo.xz*.8,13.))+(b-.5)*.2);
          vec3 v=diffuseColor.rgb;v=mix(v,v*vec3(1.28,1.08,.62),smoothstep(.52,.78,a)*.75);v=mix(v,v*vec3(.68,.9,.72),smoothstep(.46,.26,a)*.8);v=mix(v,vec3(.36,.255,.155)*dis.x,t*.62);
          vec2 q=vMondo.xz*15.;vec2 f=fract(q)-.5;float k=h31(vec3(floor(q),4.)),cl=smoothstep(.34,.22,length(f+vec2(k-.5,fract(k*7.)-.5)*.3))*step(.55,k)*smoothstep(.5,.62,b);v=mix(v,v*vec3(.72,1.16,.8),cl*.8);
          diffuseColor.rgb=mix(diffuseColor.rgb,v,e);}
        if(mQui==5.)diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.14,1.05,.74),smoothstep(.5,.85,fbm(vMondo*1.7)));
        if(neve>.01&&(mQui==5.||mQui==7.||mQui==13.||mQui==21.)&&coperto(vMondo.xz)<.5){vec3 nM=normalize((vec4(vNormal,0.)*viewMatrix).xyz);float q=smoothstep(.75-neve*.7,1.-neve*.45,nM.y*.8+fbm(vMondo*4.)*.5);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.93,.96,1.)*mix(.92,1.04,rum(vMondo*30.)),q*neve);}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+dis.z,.05,1.);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);vec3 r1=cross(sy,normal),r2=cross(normal,sx);float dt=dot(sx,r1);vec3 gr=sign(dt)*(dFdx(dis.y)*r1+dFdy(dis.y)*r2);float f=length(gr)/max(abs(dt),1e-6);normal=normalize(abs(dt)*normal-gr*min(1.,1.1/max(f,1e-4)));}`);
  };
  mat.customProgramCacheKey = () => `materia-${fissa ?? 'pezzi'}-${luminoso}`;
  return mat;
}

/** I colori di base dicono già di che cosa è fatto un pezzo; chi vuole altro lo scrive con `di`. */
const DAL_COLORE: Record<string, Materia> = {
  '#a9744a': 'legno', '#6f4a30': 'legno', '#e8cfa6': 'legno', '#9a683f': 'corteccia', '#b07f54': 'legno',
  '#8c99a6': 'metallo', '#f2b84b': 'metallo', '#23262e': 'metallo', '#f6ecd8': 'ceramica', '#51718f': 'metallo',
  '#c9cdd0': 'pietra', '#b5babd': 'pietra', '#9aa3a8': 'pietra', '#b5bcbf': 'pietra', '#8f9599': 'pietra', '#a9aeb1': 'pietra', '#4a4458': 'pietra',
  '#6b4a34': 'terriccio', '#5a4030': 'terriccio', '#d98a5a': 'ceramica',
};
export const materiaDi = (colore: string, zolla: boolean, lucido: boolean): Materia => DAL_COLORE[colore] ?? (zolla ? 'foglia' : lucido ? 'ceramica' : 'feltro');
