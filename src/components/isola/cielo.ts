import * as THREE from 'three';
import { modelloDi, voce, type Meteo } from '../../mondo/catalogo';
import type { Stanza } from '../../mondo/regole';
import { arco, BORDO, CELLA, costa, emerse, LARGO_PONTE, natura, ponti, sulPonte, type Ponte, type Ritocchi } from '../../mondo/terreno';
import { ALTE, verdura } from './arredi';
import { butta, caso, Fucina, tela } from './fucina';
import { BUIO, conMateria, copri, GRANA, NEVE, RUMORE, soloFuori, TEMPO } from './materia';
import { attachRoomEnvironment } from '../three/threeUtils';
import { all_aperto, PASSO, posata } from './stanze';

/** Tutto ciò che sta intorno: cielo, mare, terra, nuvole, pioggia, uccelli, lucciole. */
const lerp = THREE.MathUtils.lerp;
/** Questi disegni sono i più pesanti da preparare: si fanno una volta e non si buttano mai, o a ogni cambio si congela tutto. */
const SUOLO = conMateria(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }), 'suolo'); SUOLO.userData.condiviso = true;
const ERBA: { filo?: THREE.Material; fiore?: THREE.Material } = {};
/** Il livello del prato: un dito sotto i pavimenti, che stanno a zero. */
const TERRA = -0.018;
type Chiave = { h: number; alto: string; basso: string; sole: string; forza: number; cielo: number; mare: string; esp: number };
const GIORNATA: Chiave[] = [
  { h: 0, alto: '#101a3c', basso: '#2b3c70', sole: '#a9c0ff', forza: 1.05, cielo: 0.85, mare: '#163760', esp: 1.02 }, { h: 5, alto: '#1a2550', basso: '#5a5a90', sole: '#a9c0ff', forza: 1, cielo: 0.85, mare: '#1c4070', esp: 1.02 },
  { h: 6.6, alto: '#6f93cf', basso: '#ffc9a0', sole: '#ffc08a', forza: 2, cielo: 0.95, mare: '#4a8fb5', esp: 1.02 }, { h: 9, alto: '#5fb0ea', basso: '#d6f0fb', sole: '#fff2d6', forza: 2.8, cielo: 1.1, mare: '#35a6c8', esp: 1 },
  { h: 13, alto: '#4aa6ec', basso: '#cdeefc', sole: '#fffaf0', forza: 3, cielo: 1.15, mare: '#2fa9cf', esp: 1 }, { h: 17, alto: '#5aa2e0', basso: '#ffe6bd', sole: '#ffe0ae', forza: 2.7, cielo: 1.05, mare: '#389cc0', esp: 1 },
  { h: 19, alto: '#5a5fa8', basso: '#ff9e70', sole: '#ff9a5a', forza: 2.1, cielo: 0.9, mare: '#5a7fa8', esp: 1.03 }, { h: 20.4, alto: '#27306a', basso: '#8a5f90', sole: '#b0a8f0', forza: 1.15, cielo: 0.85, mare: '#28497c', esp: 1.03 }, { h: 24, alto: '#101a3c', basso: '#2b3c70', sole: '#a9c0ff', forza: 1.05, cielo: 0.85, mare: '#163760', esp: 1.02 },
];
const COPERTO: Record<Meteo, { grigio: number; luce: number; nebbia: number; nuvole: number }> = {
  sereno: { grigio: 0, luce: 1, nebbia: 1, nuvole: 0.55 }, nuvoloso: { grigio: 0.4, luce: 0.78, nebbia: 0.85, nuvole: 1 }, pioggia: { grigio: 0.62, luce: 0.62, nebbia: 0.65, nuvole: 1 },
  temporale: { grigio: 0.8, luce: 0.48, nebbia: 0.55, nuvole: 1 }, nebbia: { grigio: 0.5, luce: 0.75, nebbia: 0.3, nuvole: 0.4 }, neve: { grigio: 0.45, luce: 0.85, nebbia: 0.6, nuvole: 0.9 },
};
/** Il profilo della costa: quanto manca alla riva, a che altezza si è, di che colore è il suolo. */
const PROFILO: Array<[number, number, string]> = [[-3.2, TERRA, '#5b9f45'], [-2.3, TERRA, '#61a54a'], [-1.75, -0.05, '#7db25c'], [-1.25, -0.14, '#ecd9a4'], [-0.42, -0.4, '#f0dfae'], [0.55, -0.75, '#d9c48c'], [2.4, -1.6, '#b8a878'], [5.5, -3, '#8f8a6a']];
/** Lato della mappa che dice al mare dove sono le rive. */
const MAPPA = 192;

export class Intorno {
  sole = new THREE.DirectionalLight('#fff', 2.5);
  buio = 0;
  private cielo: THREE.ShaderMaterial; private mare: THREE.ShaderMaterial; private emi = new THREE.HemisphereLight('#fff', '#8a7a5a', 1);
  private luna = new THREE.Mesh(new THREE.SphereGeometry(3.4, 20, 16), new THREE.MeshBasicMaterial({ color: '#fdf6dc', fog: false }));
  private astro = new THREE.Mesh(new THREE.SphereGeometry(4.4, 20, 16), new THREE.MeshBasicMaterial({ color: '#fff3c0', fog: false }));
  private terra = new THREE.Group(); private nuvole = new THREE.Group(); private uccelli = new THREE.Group(); private lucciole: THREE.Points; private gocce: THREE.LineSegments; private fiocchi: THREE.Points; private arco: THREE.Mesh; private scia: THREE.Mesh;
  private nuvolaMat = new THREE.MeshStandardMaterial({ color: '#fff', roughness: 1, transparent: true, opacity: 0.94 });
  private firma = ''; private lampo = 0; centro = new THREE.Vector3(); raggio = 14; /** Metri dalla riva: negativi sulla terra. */ riva: (x: number, z: number) => number = () => -9; /** Alberi e pietre, uno per uno: si possono prendere e spostare. */ piante = new THREE.Group();
  private mappa = new THREE.DataTexture(new Uint16Array(MAPPA * MAPPA * 4), MAPPA, MAPPA, THREE.RGBAFormat, THREE.HalfFloatType);
  private ora = 12; private meteo: Meteo = 'sereno'; private k = { grigio: 0, luce: 1, nebbia: 1, nuvole: 0.6 };
  private scena: THREE.Scene;

  constructor(scena: THREE.Scene, leggero: boolean, renderer: THREE.WebGLRenderer) {
    // Un ambiente da riflettere: senza, il metallo è grigio e basta.
    attachRoomEnvironment(renderer, scena);
    this.scena = scena;
    this.cielo = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { alto: { value: new THREE.Color() }, basso: { value: new THREE.Color() }, stelle: { value: 0 }, t: { value: 0 } },
      vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader: `varying vec3 d;uniform vec3 alto;uniform vec3 basso;uniform float stelle;uniform float t;float h(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}
        void main(){vec3 n=normalize(d);float y=n.y;vec3 c=mix(basso,alto,smoothstep(-0.12,0.55,y));if(stelle>0.01&&y>0.0){vec3 g=floor(n*95.0);float s=h(g);vec3 f=fract(n*95.0)-0.5;c+=step(0.988,s)*smoothstep(0.34,0.0,length(f))*stelle*(0.65+0.35*sin(t*2.0+s*400.0))*smoothstep(0.0,0.25,y);}gl_FragColor=vec4(c,1.0);\n#include <colorspace_fragment>\n}` });
    const volta = new THREE.Mesh(new THREE.SphereGeometry(150, 32, 20), this.cielo); volta.renderOrder = -10; volta.frustumCulled = false; scena.add(volta);
    this.mappa.minFilter = this.mappa.magFilter = THREE.LinearFilter;
    this.mare = new THREE.ShaderMaterial({ uniforms: { grana: GRANA, fondo: { value: new THREE.Color() }, riva: { value: new THREE.Color('#7fe0dc') }, orizzonte: { value: new THREE.Color() }, t: { value: 0 }, mappa: { value: this.mappa }, dove: { value: new THREE.Vector4(0, 0, 1, 1) }, luce: { value: 1 } },
      vertexShader: 'varying vec2 p;varying vec3 occhio;void main(){p=position.xy;occhio=cameraPosition-(modelMatrix*vec4(position,1.0)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader: `varying vec2 p;varying vec3 occhio;uniform vec3 fondo;uniform vec3 riva;uniform vec3 orizzonte;uniform float t;uniform sampler2D mappa;uniform vec4 dove;uniform float luce;${RUMORE}
        float onde(vec2 q){return rum(vec3(q*.55+vec2(t*.16,t*.1),t*.12))*.6+rum(vec3(q*1.5-vec2(t*.22,-t*.14),t*.2))*.3+rum(vec3(q*4.2+vec2(-t*.3,t*.36),t*.3))*.1;}
        void main(){float dist=length(p);vec2 uv=(p-dove.xy)/dove.zw;vec2 oltre=max(abs(uv-.5)-.5,0.)*dove.zw;float d=texture2D(mappa,clamp(uv,.003,.997)).r+length(oltre);float px=max(length(dFdx(p)),length(dFdy(p)));float o=onde(p);
        vec2 e=vec2(.09,0.);vec3 n=normalize(vec3(o-onde(p+e.xy),o-onde(p+e.yx),.055));
        float prof=smoothstep(-.4,8.,d+(o-.5)*1.6);vec3 c=mix(riva*luce,fondo,prof);
        // Sabbia sotto l'acqua bassa e i giochi di luce sul fondo.
        c=mix(vec3(.93,.86,.66)*luce,c,smoothstep(-.6,.7,d));
        float rete=1.-smoothstep(.0,.09,cella(p*1.25+n.xy*.7+t*.05));c+=rete*(1.-prof)*.1*luce*(1.-smoothstep(.1,.5,px));
        c*=.86+.3*o;
        // Increspature: da vicino rompono la superficie, e di taglio l'acqua riflette il cielo.
        float vic=1.-smoothstep(.03,.22,px);vec2 q=p*3.1+n.xy*.5;vec2 cr=vec2(rum(vec3(q*vec2(1.,2.1)+vec2(t*.5,-t*.3),t*.5))-rum(vec3(q*vec2(1.,2.1)+vec2(t*.5+.18,-t*.3),t*.5)),rum(vec3(q*vec2(2.3,1.)-vec2(t*.4,t*.35),t*.45))-rum(vec3(q*vec2(2.3,1.)-vec2(t*.4,t*.35-.18),t*.45)))*vic;
        vec3 nn=normalize(vec3(n.xy*.16+cr*.9,1.));vec3 v=normalize(vec3(occhio.x,-occhio.z,occhio.y));float fr=pow(1.-clamp(dot(nn,v),0.,1.),3.);c=mix(c,mix(orizzonte,fondo,.25)*mix(.8,1.,luce),fr*.42*smoothstep(-.2,2.5,d));c*=1.+(cr.x-cr.y)*.55;
        float sole=pow(max(0.,dot(n,normalize(vec3(.42,.5,.62)))),60.);c+=sole*vec3(1.,.95,.8)*.55*luce*(1.-smoothstep(.12,.7,px));
        float s1=.5+.42*sin(t*.7+rum(vec3(p*.22,0.))*6.);float bolle=rum(vec3(p*5.,t*.4))*.6+rum(vec3(p*13.,t*.7))*.4;
        float spuma=smoothstep(.34,.0,abs(d-s1+o*.4-.2))*smoothstep(.34,.62,bolle)+smoothstep(.09,.0,abs(d-s1+o*.4-.2))*.7+.5*smoothstep(.2,.0,abs(d-s1-1.05+o*.8))*smoothstep(.46,.7,bolle);
        spuma+=smoothstep(.73,.83,o)*smoothstep(.5,.72,bolle)*smoothstep(3.,9.,d)*.5;c=mix(c,vec3(1.)*mix(.5,1.,luce),clamp(spuma,0.,1.)*.86);
        c=mix(c,orizzonte,smoothstep(24.,120.,dist));gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}` });
    const acqua = new THREE.Mesh(new THREE.CircleGeometry(150, 64), this.mare); acqua.rotation.x = -Math.PI / 2; acqua.position.y = -0.55; this.acqua = acqua; scena.add(acqua);
    this.sole.castShadow = !leggero; this.sole.shadow.mapSize.set(2048, 2048); this.sole.shadow.bias = -0.0005; this.sole.shadow.normalBias = 0.03;
    const o = this.sole.shadow.camera; o.near = 1; o.far = 70; o.left = o.bottom = -13; o.right = o.top = 13;
    scena.add(this.sole, this.sole.target, this.emi, this.terra, this.nuvole, this.uccelli, this.luna, this.astro);
    const r = caso('nuvole');
    for (let i = 0; i < 13; i++) { const g = new THREE.Group(); for (let k = 0; k < 5; k++) { const s = new THREE.Mesh(new THREE.IcosahedronGeometry(1.2 + r() * 1.2, 2), this.nuvolaMat); s.position.set((k - 2) * 1.5, r() * 0.7, (r() - 0.5) * 1.6); s.scale.y = 0.62; g.add(s); } const a = r() * 6.3, d = 32 + r() * 38; g.position.set(Math.cos(a) * d, 9 + r() * 11, Math.sin(a) * d); g.userData = { a, d, v: 0.004 + r() * 0.007 }; this.nuvole.add(g); }
    const ala = new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide });
    for (let i = 0; i < 5; i++) { const g = new THREE.Group(); for (const l of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.16), ala); m.geometry.translate(0.31 * l, 0, 0); m.rotation.x = -Math.PI / 2; m.userData.lato = l; g.add(m); } g.userData = { a: i * 1.3, r: 13 + i * 2.4, h: 6 + i * 0.8 }; this.uccelli.add(g); }
    const tondo = tela(32, 32, (c) => { const g = c.createRadialGradient(16, 16, 2, 16, 16, 16); g.addColorStop(0, '#fff'); g.addColorStop(0.5, 'rgba(255,255,255,.85)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 32, 32); });
    const punti = (n: number, colore: string, size: number, h: number, l: number) => { const p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { p[i * 3] = (Math.random() - 0.5) * l; p[i * 3 + 1] = Math.random() * h; p[i * 3 + 2] = (Math.random() - 0.5) * l; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); const m = new THREE.Points(g, soloFuori(new THREE.PointsMaterial({ color: colore, size, map: tondo, transparent: true, depthWrite: false }))); m.frustumCulled = false; m.visible = false; scena.add(m); return m; };
    this.lucciole = punti(60, '#ffe98a', 0.16, 2, 20); this.fiocchi = punti(leggero ? 250 : 800, '#ffffff', 0.13, 12, 24);
    const n = leggero ? 220 : 700, p = new Float32Array(n * 6); for (let i = 0; i < n; i++) { const x = (Math.random() - 0.5) * 24, y = Math.random() * 12, z = (Math.random() - 0.5) * 24; p.set([x, y, z, x + 0.03, y + 0.42, z], i * 6); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); this.gocce = new THREE.LineSegments(g, soloFuori(new THREE.LineBasicMaterial({ color: '#cfe6f7', transparent: true, opacity: 0.5 }))); this.gocce.frustumCulled = false; scena.add(this.gocce);
    this.arco = new THREE.Mesh(new THREE.RingGeometry(34, 39, 80, 6, 0, Math.PI), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false, fog: false }));
    { const pos = this.arco.geometry.attributes.position, c = new Float32Array(pos.count * 3), k = new THREE.Color(); for (let i = 0; i < pos.count; i++) { k.setHSL(lerp(0.78, 0, (Math.hypot(pos.getX(i), pos.getY(i)) - 34) / 5), 0.9, 0.6); c.set([k.r, k.g, k.b], i * 3); } this.arco.geometry.setAttribute('color', new THREE.BufferAttribute(c, 3)); } this.arco.position.set(-22, -4, -52); this.arco.rotation.y = 0.5; scena.add(this.arco);
    this.scia = new THREE.Mesh(new THREE.PlaneGeometry(6, 0.09), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, fog: false })); scena.add(this.scia);
  }
  private acqua: THREE.Mesh;

  /** L'isola è fatta delle sue celle: la costa le segue, con gli angoli tondi e un bordo di prato, sabbia e pietre. */
  allarga(stanze: Stanza[], terreno: string[]) {
    this.gettaPonti(stanze, terreno);
    const firma = [...emerse(stanze, terreno)].sort().join('|');
    if (firma === this.firma || !stanze.length) return;
    this.firma = firma;
    const celle = firma.split('|').map((k) => { const [gridX, gridZ] = k.split(',').map(Number); return { gridX, gridZ }; }), xs = celle.map((c) => c.gridX * PASSO), zs = celle.map((c) => c.gridZ * PASSO), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, riva = this.riva = costa(celle);
    this.centro.set(cx, 0, cz); this.raggio = Math.hypot(x1 - x0, z1 - z0) / 2 + PASSO / 2 + BORDO;
    this.erba = null; this.erbaDi = this.cose = ''; while (this.terra.children.length) { const c = this.terra.children[0]; this.terra.remove(c); butta(c); }
    // Il suolo: una rete di quadretti, alta quanto dice il profilo in quel punto.
    const L = PASSO / 2 + BORDO + 6.5, passo = 0.45, nx = Math.ceil((x1 - x0 + 2 * L) / passo), nz = Math.ceil((z1 - z0 + 2 * L) / passo), p = new Float32Array((nx + 1) * (nz + 1) * 3), c = new Float32Array(p.length), quanto = new Float32Array((nx + 1) * (nz + 1)), idx: number[] = [], A = new THREE.Color(), B = new THREE.Color(), caso2 = caso(firma);
    for (let k = 0, j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++, k++) {
      const x = x0 - L + i * passo, z = z0 - L + j * passo, d = quanto[k] = riva(x, z); let f = PROFILO.findIndex(([q]) => q > d); if (f < 0) f = PROFILO.length - 1; f = Math.max(1, f);
      const [d0, y0, c0] = PROFILO[f - 1], [d1, y1, c1] = PROFILO[f], t = THREE.MathUtils.clamp((d - d0) / (d1 - d0), 0, 1); A.set(c0).lerp(B.set(c1), t).multiplyScalar(0.97 + caso2() * 0.06); p.set([x, lerp(y0, y1, t), z], k * 3); c.set([A.r, A.g, A.b], k * 3);
      if (i < nx && j < nz) idx.push(k, k + nx + 1, k + 1, k + 1, k + nx + 1, k + nx + 2);
    }
    const dentro: number[] = []; for (let q = 0; q < idx.length; q += 3) if (Math.min(quanto[idx[q]], quanto[idx[q + 1]], quanto[idx[q + 2]]) < 5.4) dentro.push(idx[q], idx[q + 1], idx[q + 2]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setIndex(dentro); g.computeVertexNormals();
    const suolo = new THREE.Mesh(g, SUOLO); suolo.receiveShadow = true; suolo.userData.terra = true; this.terra.add(suolo);
    // La stessa costa, detta al mare: da lì sa dove fare schiuma e dove l'acqua è bassa.
    const W = x1 - x0 + 2 * L + 8, H = z1 - z0 + 2 * L + 8, dati = this.mappa.image.data as unknown as Uint16Array;
    for (let j = 0; j < MAPPA; j++) for (let i = 0; i < MAPPA; i++) dati[(j * MAPPA + i) * 4] = THREE.DataUtils.toHalfFloat(THREE.MathUtils.clamp(riva(cx + ((i + 0.5) / MAPPA - 0.5) * W, cz - ((j + 0.5) / MAPPA - 0.5) * H), -20, 40));
    this.mappa.needsUpdate = true; (this.mare.uniforms.dove.value as THREE.Vector4).set(-W / 2, -H / 2, W, H); this.acqua.position.x = cx; this.acqua.position.z = cz;
    // Un pontile con la barca, sul davanti: si cammina dal centro verso l'acqua finché si trova la riva.
    const f = new Fucina(); for (let i = 0; i < 9; i++) f.cubo(1.1, 0.07, 0.36, 0, 0.02, i * 0.42, i % 2 ? '#b07f54' : '#a9744a'); for (const z of [0.2, 1.8, 3.4]) for (const x of [-0.5, 0.5]) f.cil(0.06, 0.07, 1.2, x, -0.85, z, '#6f4a30', { lati: 7 });
    f.cubo(0.8, 0.3, 1.9, 1.35, -0.42, 2.6, '#d9614f', { r: 0.14 }).cubo(0.62, 0.1, 1.6, 1.35, -0.16, 2.6, '#f6ecd8', { r: 0.05 }).cil(0.03, 0.035, 1.7, 1.35, -0.1, 2.4, '#6f4a30', { lati: 7 }).cono(0.55, 1.2, 1.35, 0.25, 2.72, '#fff8ea', { lati: 3, sx: 0.08 });
    const molo = f.fine(), O = stanze[0] ?? { gridX: 0, gridZ: 0 }, ox = O.gridX * CELLA, oz = O.gridZ * CELLA;
    // Si parte da casa e si va fuori: così il pontile tocca terra anche se l'isola è a pezzi, e non finisce addosso a un ponte.
    const verso = (g: number) => { let l = 0; const x = Math.cos(g), z = -Math.sin(g); while (l < 90 && riva(ox + x * l, oz + z * l) < -0.9) l += 0.1; return { l, x: ox + x * l, z: oz + z * l, libero: riva(ox + x * (l + 5), oz + z * (l + 5)) > 1.5 && this.ponti.every((p) => [0, 0.25, 0.5, 0.75, 1].every((t) => Math.hypot(p.x0 + (p.x1 - p.x0) * t - ox - x * (l + 2), p.z0 + (p.z1 - p.z0) * t - oz - z * (l + 2)) > 4.5)) }; };
    const am = [-1.05, -1.4, -0.7, -1.8, -0.35, -2.2, 0, -2.6, 0.5, 1.2, 2, 2.8].find((g) => verso(g).libero) ?? -1.05, P = verso(am);
    molo.position.set(P.x, -0.28, P.z); this.pontile = { x: P.x + Math.cos(am) * 3.1, z: P.z - Math.sin(am) * 3.1, giro: Math.PI / 2 + am }; molo.rotation.y = Math.PI / 2 + am; this.terra.add(molo); this.molo.copy(molo.position); this.pianteDi = '';
  }
  /** Seduti in casa davanti al fuoco la luce di fuori si abbassa: a illuminare resta il camino. */ intimo = false; private penombra = 1;
  /** La punta del pontile, da dove si guarda il mare. */ pontile = { x: 0, z: 0, giro: 0 };
  /** Dentro una casa non piove: la pioggia si ferma ai muri di quella cella. */
  riparo(c: { x: number; z: number } | null) { const B = CELLA / 2, l = c ? [new THREE.Plane(new THREE.Vector3(1, 0, 0), -(c.x + B)), new THREE.Plane(new THREE.Vector3(-1, 0, 0), c.x - B), new THREE.Plane(new THREE.Vector3(0, 0, 1), -(c.z + B)), new THREE.Plane(new THREE.Vector3(0, 0, -1), c.z - B)] : null; for (const o of [this.gocce, this.fiocchi]) { const m = o.material as THREE.Material; m.clippingPlanes = l; m.clipIntersection = true; m.needsUpdate = true; } }
  ponti: Ponte[] = []; private passerelle = new THREE.Group(); private pontiDi = '';
  /** Dove il mare divide l'isola: assi, corrimano di corda, lanterne, pali che scendono in acqua. Si ricostruiscono solo se cambiano. */
  private gettaPonti(stanze: Stanza[], terreno: string[]) {
    this.ponti = ponti(stanze, terreno); const firma = JSON.stringify(this.ponti); if (firma === this.pontiDi) return; this.pontiDi = firma; if (!this.passerelle.parent) this.scena.add(this.passerelle);
    for (const o of [...this.passerelle.children]) { this.passerelle.remove(o); butta(o); }
    for (const p of this.ponti) {
      const f = new Fucina(), L = p.lungo, W = LARGO_PONTE / 2, r = caso(`${p.a}${p.b}`), n = Math.round(L / 0.27), incl = (t: number) => Math.atan2(arco(p, t + 0.05) - arco(p, t - 0.05), 0.1);
      for (let i = 0; i < n; i++) { const t = ((i + 0.5) / n) * L; f.cubo(LARGO_PONTE + (r() - 0.5) * 0.09, 0.055, (L / n) * 0.9, (r() - 0.5) * 0.03, arco(p, t) - 0.05, t, ['#b9824f', '#a9744a', '#c08d5f'][Math.floor(r() * 3)], { r: 0.012, di: 'legno', rx: -incl(t) }); }
      const tratti = Math.max(2, Math.round(L / 1.35)), passo = L / tratti; for (const l of [-1, 1]) for (let i = 0; i < tratti; i++) {
        const t = i * passo, a = arco(p, t), b = arco(p, t + passo), m = Math.hypot(passo, b - a), rx = -Math.atan2(b - a, passo); f.cubo(0.1, 0.14, m + 0.04, l * (W - 0.12), (a + b) / 2 - 0.2, t + passo / 2, '#7a5236', { r: 0.02, di: 'legno', rx });
        // Due corde che si allentano fra un palo e l'altro.
        for (const [alto, molle] of [[0.78, 0.09], [0.42, 0.06]] as const) for (let k = 0; k < 5; k++) { const q = k / 5, w = (k + 1) / 5, y = (z: number) => a + (b - a) * z + alto - molle * Math.sin(z * Math.PI), y0 = y(q), y1 = y(w), lungo = passo / 5; f.cil(0.017, 0.017, Math.hypot(lungo, y1 - y0) + 0.01, l * W, (y0 + y1) / 2 - Math.hypot(lungo, y1 - y0) / 2, t + (q + w) / 2 * passo, '#e2c58d', { lati: 6, di: 'paglia', rx: Math.PI / 2 - Math.atan2(y1 - y0, lungo) }); }
      }
      for (const l of [-1, 1]) for (let i = 0; i <= tratti; i++) { const t = i * passo, a = arco(p, t), capo = i === 0 || i === tratti; f.cil(capo ? 0.07 : 0.05, capo ? 0.08 : 0.06, a + (capo ? 1.05 : 0.9) + 1.5, l * W, -1.5, t, '#8a5a38', { lati: 9, di: 'corteccia' }).sfera(capo ? 0.085 : 0.06, l * W, a + (capo ? 1.06 : 0.9), t, '#6f4a30'); if (capo || (i % 3 === 0 && l === 1)) f.cubo(0.13, 0.17, 0.13, l * (W + 0.13), a + 0.62, t, '#ffd98a', { luce: true, r: 0.02 }).cubo(0.17, 0.03, 0.17, l * (W + 0.13), a + 0.79, t, '#23262e', { r: 0.01 }); }
      const g = f.fine(); g.traverse((o) => { o.userData.terra = true; }); g.position.set(p.x0, 0, p.z0); g.rotation.y = Math.atan2(p.x1 - p.x0, p.z1 - p.z0); this.passerelle.add(g);
    }
  }
  /** A che altezza si cammina lì: zero a terra, l'arco della passerella sui ponti. */
  sopra(x: number, z: number) { return sulPonte(this.ponti, x, z) ?? 0; }
  private molo = new THREE.Vector3(); private pianteDi = '';
  /** Alberi, pietre e palme: quelli che ogni cella genera da sé, meno quelli tolti, con quelli spostati al loro posto. */
  pianta(stanze: Stanza[], terreno: string[], ritocchi: Ritocchi): THREE.Group[] {
    const firma = `${this.firma}#${stanze.map((s) => `${s.gridX},${s.gridZ}${all_aperto(s) ? 'f' : ''}`).join()}#${JSON.stringify(ritocchi)}`; if (firma === this.pianteDi) return []; this.pianteDi = firma;
    const l = natura(stanze.map((s) => ({ gridX: s.gridX, gridZ: s.gridZ, dentro: !all_aperto(s) })), terreno, ritocchi).filter((q) => Math.hypot(q.x - this.molo.x, q.z - this.molo.z) > 1.8), ci = new Map(this.piante.children.map((o) => [o.userData.natura.id as string, o as THREE.Group])), nuove: THREE.Group[] = [];
    for (const q of l) {
      let o = ci.get(q.id); if (o && o.userData.natura.tipo !== q.tipo) { this.piante.remove(o); o = undefined; }
      if (!o) { o = pianta(q.tipo, caso(q.id)); const id = `natura:${q.id}`; o.traverse((x) => { x.userData.oggetto = id; }); this.piante.add(o); nuove.push(o); } ci.delete(q.id);
      o.userData.natura = q; o.position.set(q.x, this.quota(q.riva), q.z); o.rotation.y = q.giro; o.scale.setScalar(q.scala);
    }
    for (const o of ci.values()) this.piante.remove(o); return nuove;
  }
  /** L'altezza del suolo a quella distanza dalla riva. */
  quota(d: number) { const f = Math.max(1, PROFILO.findIndex(([q]) => q > d)), [d0, y0] = PROFILO[f - 1], [d1, y1] = PROFILO[f]; return lerp(y0, y1, THREE.MathUtils.clamp((d - d0) / (d1 - d0), 0, 1)) - (d > -1.75 ? 0.04 : 0); }
  /** L'erba cresce ovunque tranne dove c'è qualcosa: case, pavimenti posati, sentieri, mobili. Si rifà quando qualcosa si sposta. */
  semina(stanze: Stanza[], leggero: boolean) {
    copri(stanze.filter((s) => !all_aperto(s)).map((s) => ({ x: s.gridX, z: s.gridZ })));
    const firma = this.firma + stanze.map((s) => `${s.luogo}${JSON.stringify(s.pavimento ?? '')}`).join('|'), cose = firma + stanze.map((s) => `${all_aperto(s) ? [...s.furniture, ...s.builtObjects].map((c) => `${c.kind ?? ''}${modelloDi(c.kind)?.t ?? ''}${c.x},${c.z},${c.rotDeg}`).join(';') : ''}`).join('|');
    if (cose === this.cose || !stanze.length) return; this.cose = cose;
    const celle = new Map(stanze.map((s) => [`${s.gridX},${s.gridZ}`, s])), M = PASSO / 360;
    const libera = (x0: number, z0: number, m: number): boolean => {
      const x = x0, z = z0, gx = Math.round(x / PASSO), gz = Math.round(z / PASSO), lx = x - gx * PASSO, lz = z - gz * PASSO, B = PASSO / 2 - m, nuda = (a: number, b: number) => { const s = celle.get(`${a},${b}`); return !s || (all_aperto(s) && !posata(s)); };
      if (!nuda(gx, gz)) return false;
      // Vicino a un muro il ciuffo si piegherebbe dentro la stanza accanto.
      if ((lx > B && !nuda(gx + 1, gz)) || (lx < -B && !nuda(gx - 1, gz)) || (lz > B && !nuda(gx, gz + 1)) || (lz < -B && !nuda(gx, gz - 1))) return false;
      const s = celle.get(`${gx},${gz}`); if (!s) return true;
      if ((Math.abs(lz) < 0.33 && celle.has(`${gx + Math.sign(lx)},${gz}`)) || (Math.abs(lx) < 0.33 && celle.has(`${gx},${gz + Math.sign(lz)}`))) return false;
      return true;
    };
    /** Un mobile, o il pavimento di un oggetto disegnato, copre l'erba che ha sotto. */
    const coperta = (x0: number, z0: number, m: number): boolean => {
      const x = x0, z = z0, gx = Math.round(x / PASSO), gz = Math.round(z / PASSO), s = celle.get(`${gx},${gz}`); if (!s) return false; const lx = x - gx * PASSO, lz = z - gz * PASSO;
      return [...s.furniture, ...s.builtObjects].some((c) => {
        const dx = lx - c.x * M, dz = lz - c.z * M, mod = modelloDi(c.kind); if (!mod) return Math.hypot(dx, dz) < (voce(c.kind)?.raggio ?? 36) * M * (c.kind === 'stagno' ? 1.1 : 0.62) + m * 0.6;
        // Di un oggetto disegnato conta ogni pezzo che tocca terra: il pavimento di una casa copre tutta l'erba che ha sotto.
        const g = ((c.rotDeg ?? 0) * Math.PI) / 180, px = dx * Math.cos(g) + dz * Math.sin(g), pz = -dx * Math.sin(g) + dz * Math.cos(g);
        return mod.pezzi.some((p) => (p.f === 'sfera' || p.f === 'sasso' || p.f === 'anello' ? p.p[1] - (p.d[1] ?? p.d[0]) : p.p[1]) < 0.35 && Math.abs(px - p.p[0]) < (p.f === 'cubo' ? p.d[0] / 2 : p.f === 'cilindro' ? Math.max(p.d[0], p.d[1]) : p.d[0]) + m && Math.abs(pz - p.p[2]) < (p.f === 'cubo' ? p.d[2] / 2 : p.f === 'cilindro' ? Math.max(p.d[0], p.d[1]) : p.d[2] ?? p.d[0]) + m);
      });
    };
    if (firma !== this.erbaDi || !this.erba) { this.erbaDi = firma; if (this.erba) { this.terra.remove(this.erba); butta(this.erba); } this.erba = prato(this.firma, this.riva, libera, caso(`erba${this.firma}`), leggero); this.terra.add(this.erba); this.dirada(this.folta); }
    // I ciuffi coperti si schiacciano a zero, gli altri tornano: è mille volte più svelto che riseminare.
    for (const o of this.erba.children as THREE.InstancedMesh[]) { const intere = o.userData.intere as Float32Array, a = o.instanceMatrix.array as Float32Array; let cambia = false; for (let i = 0; i < intere.length; i += 16) { const via = coperta(intere[i + 12], intere[i + 14], o.userData.m); if (via === (a[i + 15] === 1 && a[i] === 0 && a[i + 5] === 0)) continue; cambia = true; for (let k = 0; k < 12; k++) a[i + k] = via ? 0 : intere[i + k]; } if (cambia) o.instanceMatrix.needsUpdate = true; }
  }
  private folta = 1;
  /** Meno fili d'erba quando la scheda video fatica: 1 tutti, 0.5 metà. */
  dirada(quanta: number) { this.folta = quanta; this.erba?.children.forEach((o) => { const m = o as THREE.InstancedMesh; m.count = Math.round(m.userData.tutti * quanta); }); }
  private erba: THREE.Group | null = null; private erbaDi = ''; private cose = '';
  imposta(ora: number, meteo: Meteo) { this.ora = ora; this.meteo = meteo; }

  /** `vista` è il punto che si sta guardando: ombre, pioggia e lucciole lo seguono. */
  passa(dt: number, t: number, vista: THREE.Vector3, renderer: THREE.WebGLRenderer, fenomeno?: string) {
    const v = COPERTO[this.meteo], q = Math.min(1, dt * 0.8); for (const x of ['grigio', 'luce', 'nebbia', 'nuvole'] as const) this.k[x] = lerp(this.k[x], v[x], q);
    let i = GIORNATA.findIndex((x) => x.h > this.ora); if (i < 1) i = 1;
    const a = GIORNATA[i - 1], b = GIORNATA[i], f = (this.ora - a.h) / (b.h - a.h), C = (x: string, y: string) => new THREE.Color(x).lerp(new THREE.Color(y), f);
    this.buio = this.ora < 5 || this.ora > 20.4 ? 1 : this.ora < 6.8 ? 1 - (this.ora - 5) / 1.8 : this.ora > 18.8 ? (this.ora - 18.8) / 1.6 : 0;
    const spento = new THREE.Color('#8e9aa8').multiplyScalar(1 - this.buio * 0.78), alto = C(a.alto, b.alto).lerp(spento, this.k.grigio), basso = C(a.basso, b.basso).lerp(spento, this.k.grigio * 0.85);
    if (this.meteo === 'temporale' && Math.random() < dt * 0.12) this.lampo = 1; this.lampo = Math.max(0, this.lampo - dt * 3.5);
    if (this.lampo > 0.05) { alto.lerp(new THREE.Color('#fff'), this.lampo * 0.5); basso.lerp(new THREE.Color('#fff'), this.lampo * 0.5); }
    this.penombra = THREE.MathUtils.damp(this.penombra, this.intimo ? lerp(0.8, 0.3, this.buio) : 1, 4, dt); BUIO.value = this.buio; TEMPO.value = t; NEVE.value = THREE.MathUtils.clamp(NEVE.value + (this.meteo === 'neve' ? dt / 40 : -dt / 90), 0, 1); this.scena.environmentIntensity = lerp(0.2, 0.1, this.buio) * this.k.luce * this.penombra;
    const u = this.cielo.uniforms; u.alto.value.copy(alto); u.basso.value.copy(basso); u.stelle.value = this.buio * (1 - this.k.grigio); u.t.value = t;
    const m = this.mare.uniforms; m.fondo.value.copy(C(a.mare, b.mare)).lerp(spento, this.k.grigio * 0.4); m.orizzonte.value.copy(basso); m.t.value = t; m.luce.value = lerp(1, 0.42, this.buio) * (0.6 + 0.4 * this.k.luce);
    if (!this.scena.fog) this.scena.fog = new THREE.Fog('#fff', 30, 120); const n = this.scena.fog as THREE.Fog; n.color.copy(basso); n.near = 34 * this.k.nebbia; n.far = 130 * this.k.nebbia;
    // Di notte la luce viene dalla luna, dall'altra parte del cielo.
    const giro = ((this.ora - 6) / 12) * Math.PI, notte = this.buio > 0.5, ang = notte ? 1.15 : THREE.MathUtils.clamp(giro, 0.35, Math.PI - 0.35);
    this.sole.color.copy(C(a.sole, b.sole)); this.sole.intensity = lerp(a.forza, b.forza, f) * this.k.luce + this.lampo * 5; this.sole.intensity *= this.penombra; this.sole.position.set(vista.x + Math.cos(ang) * 17 + 3, 6 + Math.sin(ang) * 18, vista.z + 11); this.sole.target.position.copy(vista);
    this.emi.color.copy(alto).lerp(new THREE.Color('#ffffff'), 0.5); this.emi.groundColor.set('#a58a68').multiplyScalar(lerp(1, 0.55, this.buio)); this.emi.intensity = lerp(a.cielo, b.cielo, f) * lerp(0.86, 1, this.k.luce) * lerp(0.66, 1.25, this.buio) * this.penombra; renderer.toneMappingExposure = lerp(a.esp, b.esp, f);
    this.astro.visible = !notte; this.astro.position.set(Math.cos(giro) * 95, Math.sin(giro) * 62 - 4, -72); this.luna.visible = this.buio > 0.3; this.luna.position.set(-46, 38, -92);
    this.nuvole.visible = this.k.nuvole > 0.1; this.nuvolaMat.color.set('#ffffff').lerp(basso, 0.25 + this.buio * 0.55).multiplyScalar(lerp(1, 0.62, this.k.grigio)); this.nuvolaMat.emissive.copy(this.nuvolaMat.color); this.nuvolaMat.emissiveIntensity = lerp(0.42, 0.12, this.buio); this.nuvole.children.forEach((g, j) => { const d = g.userData; d.a += d.v * dt; g.position.x = Math.cos(d.a) * d.d; g.position.z = Math.sin(d.a) * d.d; g.visible = j / 13 < this.k.nuvole; });
    this.uccelli.visible = this.buio < 0.4 && this.k.grigio < 0.5; this.uccelli.children.forEach((g) => { const d = g.userData, x = t * 0.16 + d.a; g.position.set(this.centro.x + Math.cos(x) * d.r, d.h + Math.sin(t * 0.5 + d.a) * 0.6, this.centro.z + Math.sin(x) * d.r); g.rotation.y = -x; for (const w of g.children) w.rotation.y = Math.sin(t * 7 + d.a) * 0.6 * w.userData.lato; });
    const cade = (o: THREE.Points | THREE.LineSegments, passo: number, vel: number, onda = 0) => { const p = o.geometry.attributes.position as THREE.BufferAttribute; for (let j = 0; j < p.count; j += passo) { let giu = p.getY(j) - vel * dt; const su = giu < -0.2 ? 12 : 0; giu += su; for (let z = 0; z < passo; z++) { p.setY(j + z, giu + (z ? 0.42 : 0)); if (onda) p.setX(j + z, p.getX(j + z) + Math.sin(t + j) * dt * onda); } } p.needsUpdate = true; o.position.set(vista.x, 0, vista.z); };
    this.gocce.visible = this.meteo === 'pioggia' || this.meteo === 'temporale'; if (this.gocce.visible) cade(this.gocce, 2, this.meteo === 'temporale' ? 17 : 13);
    this.fiocchi.visible = this.meteo === 'neve'; if (this.fiocchi.visible) cade(this.fiocchi, 1, 1.3, 0.3);
    this.lucciole.visible = this.buio > 0.6 && this.k.grigio < 0.5; if (this.lucciole.visible) { this.lucciole.position.set(this.centro.x + Math.sin(t * 0.2) * 0.8, 0.3 + Math.sin(t * 0.5) * 0.2, this.centro.z + 6); (this.lucciole.material as THREE.PointsMaterial).opacity = 0.55 + Math.sin(t * 2.2) * 0.4; }
    this.arco.visible = fenomeno === 'arcobaleno';
    const s = (t * 0.22) % 1; this.scia.visible = fenomeno === 'stelle cadenti' && this.buio > 0.5 && s < 0.22; if (this.scia.visible) { const g = Math.floor(t * 0.22), y = Math.sin(g * 7.3) * 26; this.scia.position.set(y - 18 + s * 120, 42 - s * 60, -84); this.scia.rotation.z = -0.46; (this.scia.material as THREE.MeshBasicMaterial).opacity = Math.sin((s / 0.22) * Math.PI); }
  }
}

/** Quattro piante diverse per tipo, fatte una volta sola: le altre sono le stesse girate e ingrandite. */
const vivaio = new Map<string, THREE.Group>();
function pianta(tipo: Parameters<typeof verdura>[0], r: () => number): THREE.Group {
  const k = `${tipo}${Math.floor(r() * 4)}`; let m = vivaio.get(k);
  if (!m) { m = verdura(tipo, caso(k))!; m.traverse((o) => { const g = (o as THREE.Mesh).geometry; if (g) g.userData.condiviso = true; }); vivaio.set(k, m); }
  const o = m.clone(), [a, l] = ALTE[tipo]; o.children.forEach((c) => c.scale.set(l, a, l)); return o;
}
/** Fili d'erba e fiori che si muovono col vento: migliaia, ma per la scheda video sono due disegni soli. */
function prato(firma: string, riva: (x: number, z: number) => number, libera: (x: number, z: number, m: number) => boolean, r: () => number, leggero: boolean): THREE.Group {
  const gruppo = new THREE.Group(), v: number[] = [], n: number[] = [];
  // Un ciuffo: sette fili sottili, ognuno curvo, alti in modo diverso.
  for (let i = 0; i < 7; i++) {
    const a = i * 0.94, x = Math.cos(a), z = Math.sin(a), b = 0.012 + (i % 3) * 0.012, h = 0.1 + ((i * 5) % 7) * 0.017, l = 0.011, c = b + h * 0.16, p = b + h * 0.62;
    const S = [x * b - z * l, 0, z * b + x * l], D = [x * b + z * l, 0, z * b - x * l], S2 = [x * c - z * l * 0.75, h * 0.6, z * c + x * l * 0.75], D2 = [x * c + z * l * 0.75, h * 0.6, z * c - x * l * 0.75], P = [x * p, h, z * p];
    v.push(...S, ...D, ...D2, ...S, ...D2, ...S2, ...S2, ...D2, ...P); for (let k = 0; k < 9; k++) n.push(0, 1, 0);
  }
  const vento = (mat: THREE.MeshStandardMaterial, fiore: boolean) => { mat.onBeforeCompile = (s) => {
    s.uniforms.tempo = TEMPO; s.uniforms.grana = GRANA; s.uniforms.neve = NEVE;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float tempo;varying float vAlto;varying vec2 vDove;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlto=position.y*5.;{vec3 q=(instanceMatrix*vec4(0.,0.,0.,1.)).xyz;vDove=q.xz;float o=sin(tempo*1.1+q.x*.5+q.z*.35);transformed.xz+=(vec2(sin(tempo*1.9+q.x*1.1+q.z*.6),cos(tempo*1.5+q.z*.9))*.02+vec2(.03,.016)*o)*vAlto;}');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vAlto;varying vec2 vDove;uniform float neve;${RUMORE}`).replace('#include <color_fragment>', `#include <color_fragment>\n${fiore ? '' : 'float a=clamp(vAlto,0.,1.);diffuseColor.rgb*=mix(vec3(.34,.46,.34),vec3(1.2,1.16,.86),a);diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.35,1.1,.6),smoothstep(.5,.78,fbm(vec3(vDove*.62,2.)))*.7*a);'}diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.93,.96,1.),neve*smoothstep(.35,.95,vAlto)*.9);`).replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);');
  }; mat.customProgramCacheKey = () => `prato-${fiore}`; mat.userData.condiviso = true; return mat; };
  // Si semina cella per cella, bordo compreso: ogni pezzo di terra ha la sua erba, tanta quanta gli altri.
  const vive = new Set<string>(); for (const k of firma.split('|')) { const [x, z] = k.split(',').map(Number); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) vive.add(`${x + a},${z + b}`); } const zolle = [...vive].map((k) => k.split(',').map(Number));
  const semina = (g: THREE.BufferGeometry, mat: THREE.Material, quanti: number, prove: number, m: number, alto: () => number, tinta: () => THREE.Color, gruppi: boolean) => {
    const posti: THREE.Matrix4[] = [], tinte: THREE.Color[] = [], q = new THREE.Quaternion(), su = new THREE.Vector3(0, 1, 0); let cx = 0, cz = 0, resta = 0, col = tinta();
    for (let i = 0; i < prove && posti.length < quanti; i++) {
      let x: number, z: number;
      if (!resta) { const [gx, gz] = zolle[Math.floor(r() * zolle.length)]; cx = (gx - 0.5 + r()) * PASSO; cz = (gz - 0.5 + r()) * PASSO; resta = gruppi ? 3 + Math.floor(r() * 6) : 1; if (gruppi) col = tinta(); } resta--;
      x = cx + (gruppi ? (r() - 0.5) * 0.8 : 0); z = cz + (gruppi ? (r() - 0.5) * 0.8 : 0);
      if (!libera(x, z, m) || riva(x, z) > -1.85) continue; const h = alto();
      posti.push(new THREE.Matrix4().compose(new THREE.Vector3(x, TERRA - 0.004, z), q.setFromAxisAngle(su, r() * 6.3).clone(), new THREE.Vector3(0.9 + r() * 0.5, h, 0.9 + r() * 0.5))); tinte.push(gruppi ? col : tinta());
    }
    // A riquadri di sette metri: quelli fuori dalla vista non si disegnano.
    const riquadri = new Map<string, number[]>(), v3 = new THREE.Vector3(); posti.forEach((p, i) => { v3.setFromMatrixPosition(p); const k = `${Math.floor(v3.x / 7)},${Math.floor(v3.z / 7)}`; (riquadri.get(k) ?? riquadri.set(k, []).get(k)!).push(i); });
    for (const l of riquadri.values()) { const o = new THREE.InstancedMesh(g, mat, l.length); l.forEach((i, k) => { o.setMatrixAt(k, posti[i]); o.setColorAt(k, tinte[i]); }); o.computeBoundingSphere(); o.userData.tutti = l.length; o.userData.m = m; o.userData.intere = (o.instanceMatrix.array as Float32Array).slice(); o.receiveShadow = true; o.raycast = () => {}; gruppo.add(o); }
  };
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  const quanti = Math.min(leggero ? 2500 : 15000, 1800 + firma.split('|').length * 900);
  semina(g, ERBA.filo ??= vento(new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide }), false), quanti, quanti * 4, 0.17, () => 0.6 + r() * 0.75, () => new THREE.Color('#5da345').offsetHSL((r() - 0.5) * 0.06, (r() - 0.5) * 0.14, (r() - 0.5) * 0.12), false);
  // Fiori di campo a gruppetti: gambo verde, cinque petali, cuore giallo.
  const fv: number[] = [], fc: number[] = [], tri = (a: number[], b: number[], c: number[], k: number[]) => { fv.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) fc.push(...k); };
  for (const s of [0, 1.57]) tri([Math.cos(s) * 0.005, 0, Math.sin(s) * 0.005], [-Math.cos(s) * 0.005, 0, -Math.sin(s) * 0.005], [0, 0.17, 0], [0.22, 0.45, 0.16]);
  for (let i = 0; i < 5; i++) { const a = i * 1.2566, p = (g: number, d: number, y: number) => [Math.cos(g) * d, y, Math.sin(g) * d]; tri([0, 0.17, 0], p(a - 0.5, 0.03, 0.18), p(a, 0.046, 0.176), [1, 1, 1]); tri([0, 0.17, 0], p(a, 0.046, 0.176), p(a + 0.5, 0.03, 0.18), [1, 1, 1]); tri([0, 0.186, 0], p(a, 0.013, 0.182), p(a + 1.2566, 0.013, 0.182), [1.4, 0.85, 0.1]); }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fv, 3)); fg.setAttribute('color', new THREE.Float32BufferAttribute(fc, 3)); fg.setAttribute('normal', new THREE.Float32BufferAttribute(fv.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const colori = ['#ffffff', '#ffd84f', '#f59ac0', '#b7a0f2', '#ff8f6b', '#8fc0ff'], nf = leggero ? 120 : Math.round(quanti / 22);
  semina(fg, ERBA.fiore ??= vento(new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide, vertexColors: true }), true), nf, nf * 5, 0.12, () => 0.7 + r() * 0.6, () => new THREE.Color(colori[Math.floor(r() * colori.length)]), true);
  return gruppo;
}
