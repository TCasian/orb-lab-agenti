import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import './index.css';
import { Fucina } from './components/isola/fucina';
import { monta, muovi, suona, type Moto } from './components/isola/moto';
import { SCUOLA } from './mondo/scuola';
import type { UsoMio } from './mondo/modelli';

/**
 * Gli oggetti dell'isola, uno alla volta, da girare e da usare. È lo stesso codice che li disegna e li muove dentro Orb Lab:
 * un elenco di pezzi, le parti che si muovono, e che cosa succede usandoli. Non parla con nessun server.
 */
const QUALI = ['sistema-solare', 'drago', 'vulcano', 'catapulta', 'robottino', 'dinosauro', 'dna', 'astronave', 'abaco'].map((k) => SCUOLA[`scuola:${k}`]);

function Oggetti() {
  const tela = useRef<HTMLDivElement>(null), stato = useRef<{ active: boolean; uso?: { id: string; t: number } }>({ active: true }), cambia = useRef<(i: number) => void>(() => {}), [qui, setQui] = useState(0), [detto, setDetto] = useState(''), giri = useRef<Record<string, number>>({}), m = QUALI[qui];
  useEffect(() => {
    const dove = tela.current!, r = new THREE.WebGLRenderer({ antialias: true, alpha: true }), scena = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, 0.1, 60), mano = new OrbitControls(camera, r.domElement);
    r.setPixelRatio(Math.min(2, devicePixelRatio)); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.1; dove.append(r.domElement); r.domElement.setAttribute('aria-label', 'L\'oggetto, da girare col mouse o col dito');
    const sole = new THREE.DirectionalLight('#fff1d8', 3.2); sole.position.set(3.4, 6, 4); sole.castShadow = true; sole.shadow.mapSize.set(2048, 2048); sole.shadow.radius = 5; Object.assign(sole.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 }); scena.add(sole, new THREE.HemisphereLight('#e9f5ff', '#8aa56a', 1.5));
    const prato = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 1.8, 0.3, 64), new THREE.MeshStandardMaterial({ color: '#7fb95a', roughness: 1 })); prato.position.y = -0.15; prato.receiveShadow = true; scena.add(prato);
    mano.enablePan = false; mano.enableDamping = true; mano.minDistance = 3; mano.maxDistance = 16; mano.maxPolarAngle = 1.5; mano.autoRotate = !matchMedia('(prefers-reduced-motion: reduce)').matches; mano.autoRotateSpeed = 0.9; mano.addEventListener('start', () => { mano.autoRotate = false; });
    let moto: Moto | undefined, cosa: THREE.Group | null = null, prima = performance.now(), id = 0, tempo = 0;
    cambia.current = (i) => {
      if (cosa) scena.remove(cosa); const x = QUALI[i], p = monta(x.pezzi, x.anima ?? [], true); cosa = new THREE.Group(); cosa.add(new Fucina().daPezzi(p.fermi, true).fine(), ...p.gruppi); scena.add(cosa); moto = p.moto; stato.current = { active: true };
      const b = new THREE.Box3().setFromObject(cosa), c = b.getCenter(new THREE.Vector3()), largo = Math.max(b.max.y * 1.25, (b.max.x - b.min.x) * 0.9, 1.6); const base = Math.max(b.max.x - b.min.x, b.max.z - b.min.z) * 0.36 + 0.28; prato.scale.set(base, 1, base); mano.target.set(0, Math.max(0.5, c.y), 0); const k = Math.max(1, 0.95 / camera.aspect); camera.position.set(largo * 1.35 * k, c.y + largo * 1.05 * k, largo * 2.5 * k);
    };
    const misura = () => { const w = dove.clientWidth, h = dove.clientHeight; if (!w || !h) return; r.setSize(w, h); camera.aspect = w / h; camera.fov = w < h ? 44 : 32; camera.updateProjectionMatrix(); }, occhio = new ResizeObserver(misura); occhio.observe(dove); misura(); cambia.current(0);
    const giro = (t: number) => { const dt = Math.min(0.05, (t - prima) / 1000); prima = t; tempo += dt; if (moto) muovi(moto, stato.current, tempo, dt); mano.update(); r.render(scena, camera); id = requestAnimationFrame(giro); }; id = requestAnimationFrame(giro);
    return () => { cancelAnimationFrame(id); occhio.disconnect(); mano.dispose(); r.dispose(); r.domElement.remove(); };
  }, []);
  const scegli = (i: number) => { setQui(i); setDetto(''); cambia.current(i); };
  const usa = (u: UsoMio) => {
    if (u.suona) suona(u.suona); if (u.accende) stato.current.active = u.accende === 'cambia' ? !stato.current.active : u.accende === 'si';
    stato.current.uso = { id: u.id, t: Date.now() }; if (u.dice?.length) { const k = `${m.id}${u.id}`, n = giri.current[k] ?? 0; giri.current[k] = n + 1; setDetto(u.dice[n % u.dice.length]); } else setDetto('');
  };
  return (
    <main className="flex h-[100dvh] flex-col bg-[#d9ebf7] font-sans text-[#15181b]">
      <div role="group" aria-label="Scegli un oggetto" className="flex shrink-0 gap-1 overflow-x-auto px-3 pt-3 [scrollbar-width:none]">{QUALI.map((x, i) => <button key={x.id} type="button" aria-pressed={i === qui} onClick={() => scegli(i)} className={`shrink-0 rounded-lg px-3 py-2 text-[15px] cursor-pointer ${i === qui ? 'bg-[#15181b] font-semibold text-white' : 'hover:bg-white/60'}`}>{x.nome}</button>)}</div>
      <div ref={tela} className="min-h-0 flex-1 cursor-grab touch-none active:cursor-grabbing" />
      <div className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-3 bg-white px-4 py-3.5"><div className="flex flex-wrap gap-2">{(m.usi ?? []).map((u) => <button key={u.id} type="button" onClick={() => usa(u)} className="rounded-lg bg-[#1b4fd1] px-4 py-2.5 text-[15px] font-semibold text-white cursor-pointer hover:bg-[#1743b3] active:translate-y-px">{u.nome}</button>)}</div>
        <p aria-live="polite" className="min-h-[2.9em] min-w-[24ch] max-w-[62ch] flex-1 content-center text-[16px] leading-snug">{detto || m.cosa}</p></div>
    </main>
  );
}
createRoot(document.getElementById('root')!).render(<Oggetti />);
