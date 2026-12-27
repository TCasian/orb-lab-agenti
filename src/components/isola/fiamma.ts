import * as THREE from 'three';
import { TEMPO } from './materia';

/**
 * Il fuoco: lingue che salgono, si strappano e buttano faville. È un piano solo, disegnato dalla scheda video.
 * `gira` lo tiene sempre rivolto a chi guarda (falò); nel camino resta fermo dentro la bocca.
 */
const FRAMMENTO = /* glsl */`
uniform float tempo, seme; varying vec2 u2;
float h(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
float onde(vec2 p){ return n(p)*.55 + n(p*2.1+3.7)*.3 + n(p*4.3+9.1)*.15; }
void main(){
  float t = tempo * 1.25 + seme * 17.; vec2 p = vec2(u2.x * 2. - 1., u2.y);
  p.x += (onde(vec2(p.x * 1.6 + seme, p.y * 1.7 - t * .8)) - .5) * .75 * p.y;
  // Tre lingue di altezza diversa che cambiano sempre.
  float alta = .5 + .28 * n(vec2(p.x * 2.4 + seme * 5., t * .9)) + .2 * n(vec2(p.x * 5. - 2., t * 1.7));
  float bordo = 1. - smoothstep(.45, .98, abs(p.x)), corpo = (alta * bordo - p.y) + (onde(vec2(p.x * 3.2, p.y * 2.6 - t * 1.9)) - .5) * .62;
  float f = smoothstep(0., .3, corpo) * smoothstep(-.02, .07, p.y);
  vec3 c = mix(vec3(.75,.1,.015), vec3(1.,.4,.06), smoothstep(.05,.3,corpo)); c = mix(c, vec3(1.,.78,.3), smoothstep(.25,.55,corpo)); c = mix(c, vec3(1.,.95,.72), smoothstep(.5,.85,corpo));
  // Faville: piccole, rare, spente prima di arrivare in cima.
  vec2 g = vec2(p.x * 9., p.y * 7. - t * 2.1), q = floor(g); float s = h(q + seme), sc = step(.93, s) * smoothstep(.16, .02, length(fract(g) - vec2(.3 + s * .4, .5))) * (1. - smoothstep(.55, 1., p.y)) * bordo;
  gl_FragColor = vec4(c * f * 1.25 + vec3(1.,.55,.18) * sc * 1.4, max(f, sc) * .96);
  #include <colorspace_fragment>
}`;
const VERTICE = /* glsl */`
uniform float gira; varying vec2 u2;
void main(){ u2 = uv; vec4 m = modelMatrix * vec4(position, 1.);
  if (gira > .5) { vec4 c = modelMatrix * vec4(0., 0., 0., 1.); vec3 d = vec3(viewMatrix[0][0], 0., viewMatrix[2][0]); m = vec4(c.xyz + normalize(d) * position.x + vec3(0., position.y, 0.), 1.); }
  gl_Position = projectionMatrix * viewMatrix * m; }`;
export function fiamma(largo: number, alto: number, seme: number, gira = false): THREE.Mesh {
  const g = new THREE.PlaneGeometry(largo, alto).translate(0, alto / 2, 0);
  const m = new THREE.ShaderMaterial({ uniforms: { tempo: TEMPO, seme: { value: seme }, gira: { value: gira ? 1 : 0 } }, vertexShader: VERTICE, fragmentShader: FRAMMENTO, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide });
  const o = new THREE.Mesh(g, m); o.castShadow = false; o.receiveShadow = false; o.raycast = () => {}; o.renderOrder = 3; return o;
}
