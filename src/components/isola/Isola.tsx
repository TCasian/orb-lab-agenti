import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { useLab } from '../../lab/contesto';
import { RAGGIO } from './opere';
import { muovi, suona } from './moto';
import { modelloDi, oraVista, voce, type Abitante, type LavoroVista, type Umore } from '../../mondo/catalogo';
import { conTerreno, versoDentro, davanti, LIMITE, percorso, porta, postoLibero, type Cosa, type Stanza } from '../../mondo/regole';
import type { Pezzo } from '../../mondo/modelli';
import { buildThreePartsGroup, BUILT_LOCAL_TO_M } from '../three/threeBuiltParts';
import { createStudioRenderer, detectSoftwareGl } from '../three/threeUtils';
import { arredo, type Vivo } from './arredi';
import { Intorno } from './cielo';
import { butta } from './fucina';
import { Hud, type Vicino } from './Hud';
import { conMateria } from './materia';
import { asciutte, chiave, ciSta, emerse, LARGO_MARE, NOMI, siPuo, sulPonte, uscite, type Cresciuta } from '../../mondo/terreno';
import { Poof, spunta } from './poof';
import { esploratore, gatto, orbo, type Corpo } from './personaggi';
import { passoSalvato } from './Giocatore';
import { Rilassati, ricordate, type Posto, type Relax } from './Rilassati';
import { all_aperto, guscio, OCCHI, regolaPareti, tinteDi, M, PASSO } from './stanze';
import { ostruisce, porteAperte } from '../../mondo/regole';
import { Fucina } from './fucina';
import { CARATTERI, caratteri } from './opere';

type Vivente = { /** Il libro che sta portando. */ tomo?: { o: THREE.Object3D; m: string }; corpo: Corpo; pos: THREE.Vector3; strada: THREE.Vector3[]; giro: number; meta: string; vel: number; muove: number; colore: string };
type Messo = { /** Da quanti secondi sta stampando. */ stampa?: number; firma: string; gruppo: THREE.Group; vivo: Vivo; stanza: string; cosa: Cosa };
const idDi = (c: Cosa) => String(c.instanceId ?? c.id);
const raggio = (c: Cosa) => (c.kind ? voce(c.kind)?.raggio ?? 34 : 36);
const scrive = (e: Event) => { const t = e.target as HTMLElement | null; return Boolean(t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)); };
/** Una stanza, o un pezzo di terra nuda: chi visita un'altra isola sta su "terra:3,-4". */
const luogoDi = (st: Stanza[], id: string): Stanza | undefined => { const m = /^terra:(-?\d+),(-?\d+)$/.exec(id); return m ? { id, name: 'un\'altra isola', gridX: Number(m[1]), gridZ: Number(m[2]), furniture: [], builtObjects: [] } : st.find((q) => q.id === id); };
const nelMondo = (s: Stanza, x: number, z: number) => new THREE.Vector3(s.gridX * PASSO + x * M, 0, s.gridZ * PASSO + z * M);
/** Cambia solo quando cambia ciò che le costruzioni mostrano del lavoro. */
const firmaLavoro = (l?: LavoroVista) => (l ? `${l.traguardo}${l.stato === 'finito'}${l.compiti.map((c) => c.titolo + c.stato + c.chi + c.colore).join()}` : '');
/** Quanto lontana sta la camera: accanto alla chat la vista è stretta, e si allontana. */
const distacco = (aspetto: number, vicino: boolean) => new THREE.Vector3(6.4, 7.4, 8.6).multiplyScalar((vicino ? 0.82 : 1.05) * (aspetto < 1.1 ? Math.min(1.7, (1.1 / aspetto) ** 0.7) : 1));

/** Porta il punto fuori dai pezzi che arrivano ad altezza d'uomo. Ciò che sta sopra la testa o sotto i piedi non ferma. */
function scostaDaiPezzi(q: { x: number; z: number }, g: THREE.Object3D, pezzi: Pezzo[]) {
  const a = g.rotation.y, ca = Math.cos(a), sa = Math.sin(a), io = 0.18;
  for (const p of pezzi) {
    const alto = p.f === 'cubo' ? p.d[1] : p.f === 'cilindro' ? p.d[2] : p.f === 'cono' ? p.d[1] : (p.d[1] ?? p.d[0]) * 2, sotto = p.f === 'cubo' || p.f === 'cilindro' || p.f === 'cono' ? p.p[1] : p.p[1] - alto / 2;
    if (sotto > 1.2 || sotto + alto < 0.3) continue;
    const cx = g.position.x + p.p[0] * ca + p.p[2] * sa, cz = g.position.z - p.p[0] * sa + p.p[2] * ca, dx = q.x - cx, dz = q.z - cz;
    if (p.f === 'cubo' && !p.g?.[0] && !p.g?.[2]) {
      const b = a + ((p.g?.[1] ?? 0) * Math.PI) / 180, c = Math.cos(b), s = Math.sin(b); let lx = dx * c - dz * s, lz = dx * s + dz * c; const ex = p.d[0] / 2 + io - Math.abs(lx), ez = p.d[2] / 2 + io - Math.abs(lz);
      if (ex <= 0 || ez <= 0) continue; if (ex < ez) lx += Math.sign(lx || 1) * ex; else lz += Math.sign(lz || 1) * ez;
      q.x = cx + lx * c + lz * s; q.z = cz - lx * s + lz * c;
    } else { const r = (p.f === 'cilindro' ? Math.max(p.d[0], p.d[1]) : p.f === 'cubo' ? Math.max(p.d[0], p.d[2]) / 2 : p.d[0]) + io, d = Math.hypot(dx, dz); if (d < r && d > 0.001) { q.x = cx + (dx / d) * r; q.z = cz + (dz / d) * r; } }
  }
}

/** Nel fumetto i segni del Markdown sarebbero solo rumore. */
const semplice = (t: string) => t.replace(/\*\*|__|`|^#+ /gm, '').replace(/^[-*] /gm, '• ');

/** L'isola in 3D. Lo stato arriva da useLab(); qui si disegna, si cammina, si tocca. */
export function Isola({ accanto, rivedi = 0, regia = '' }: { accanto: boolean; /** Si sta riguardando una registrazione, a questo ritmo: niente comandi. */ rivedi?: number; /** Chi inquadrare riguardando: un nome, '*' per tutta l'isola, vuoto per guardare liberamente. */ regia?: string }) {
  const lab = useLab();
  const { cantiere, setCantiere, avvisa } = useLab();
  const { rooms, setRooms, activeRoomId, setActiveRoomId, isola, sguardo, setSguardo, roomMode, setRoomMode, mood, speech, orbBusy, chiParla, faiMondo, resetCameraKey, handleInteractBuiltObject, handleEditBuiltObject, customObjects, activeCharacter, piazza, setPiazza, pensano } = lab;
  const tutto = useRef<HTMLDivElement>(null);
  const [intero, setIntero] = useState(false);
  const schermo = () => { if (document.fullscreenElement) void document.exitFullscreen(); else void tutto.current?.requestFullscreen?.().catch(() => lab.avvisa('Il browser non permette lo schermo intero.', 'male')); };
  useEffect(() => { const f = () => setIntero(document.fullscreenElement === tutto.current); document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f); }, []);
  const schermoRef = useRef(schermo); schermoRef.current = schermo;
  const posto = useRef<HTMLDivElement>(null);
  const etichette = useRef<Record<string, HTMLDivElement | null>>({});
  const [vicino, setVicino] = useState<Vicino | null>(null);
  const [scheda, setScheda] = useState<{ id: string } | null>(null);
  const [sopra, setSopra] = useState<string | null>(null);
  const [scelto, setScelto] = useState<string | null>(null);
  const [parlaCon, setParlaCon] = useState<string | null>(null);
  /** Dagli occhi dell'esploratore invece che dall'alto. */
  const [occhi, setOcchi] = useState(false);
  /** In "Arreda": toccare una cosa la demolisce. */
  const [ruspa, setRuspa] = useState(false);
  /** Il mouse guida lo sguardo. Falso quando il browser lo ha liberato, per esempio con Esc. */
  const [agganciato, setAgganciato] = useState(false);
  const [passo, setPasso] = useState(passoSalvato), [regolaPasso, setRegolaPasso] = useState(false);
  const stanze = rooms as unknown as Stanza[];
  /** Si stacca: niente interfaccia, seduti davanti al fuoco o al mare. */
  const [relax, setRelax] = useState<Relax | null>(null);
  const conFuoco = (kind: string) => { const l = stanze.filter((q) => q.furniture.some((c) => c.kind === kind)); return l.find((q) => q.id === activeRoomId) ?? l[0]; };
  const posti: Posto[] = [...(conFuoco('camino') ? ['camino' as const] : []), ...(conFuoco('falo') ? ['falo' as const] : []), 'mare'];
  const compagnia = (stanza: string) => void fetch('/api/mondo/compagnia', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Orb-Architetto': '1' }, body: JSON.stringify({ stanza }), keepalive: true }).catch(() => {});
  const siediti = () => { (document.activeElement as HTMLElement | null)?.blur(); if (document.pointerLockElement) document.exitPointerLock(); setScheda(null); setParlaCon(null); setScelto(null); setPiazza(null); setCantiere(null); setRoomMode('interact'); if (sguardo === 'io') setSguardo('orb'); setRelax({ posto: posti[0], luce: ricordate().luce, piove: false }); };
  const vivo = useRef({ stanze, isola, sguardo, roomMode, mood, orbBusy, activeRoomId, scelto, vicino, speech, parlaCon, scheda, occhi, ruspa, piazza, passo, chiParla, cantiere, relax, rivedi, regia });
  vivo.current = { stanze, isola, sguardo, roomMode, mood, orbBusy, activeRoomId, scelto, vicino, speech, parlaCon, scheda, occhi, ruspa, piazza, passo, chiParla, cantiere, relax, rivedi, regia };
  /** Appena demoliti: finché la risposta non arriva un secondo clic non deve dare errore. */
  const tolti = useRef(new Set<string>());
  const azioni = useRef({ usaVicino: () => {}, apri: (_: string) => {}, demolisci: (_: string) => {}, sposta: (_: string, __: number, ___: number, ____?: string) => {}, metti: (_: string, __: string, ___: number, ____: number, _____: number, ______: boolean) => {}, gira: (_: string) => {}, annulla: () => {}, lascia: () => {}, cella: (_: number, __: number) => {}, pianta: (_: Cresciuta, __: number, ___: number) => {}, avvisa: (_: string) => {} });
  const motore = useRef<ReturnType<typeof accendi> | null>(null);
  /** Usare una cosa: il suono dell'oggetto si sente solo se l'hai toccato tu, e subito. */
  const usaCosa = (x: { oggetto: string; uso?: string; testo?: string }) => { const k = trova(x.oggetto)?.c.kind, u = modelloDi(k)?.usi?.find((q) => q.id === (x.uso ?? modelloDi(k)?.usi?.[0]?.id)); if (u?.suona) suona(u.suona); return faiMondo('usa', x); };
  const trova = (id: string | null | undefined) => { if (id) for (const s of stanze) { const c = [...s.furniture, ...s.builtObjects].find((x) => idDi(x) === id); if (c) return { s, c }; } return null; };

  azioni.current = {
    demolisci: (id) => { if (id.startsWith('natura:')) { setScelto(null); void faiMondo('natura', { id: id.slice(7), via: true }); return; } if (tolti.current.has(id)) return; tolti.current.add(id); window.setTimeout(() => tolti.current.delete(id), 4000); setScelto(null); void faiMondo('togli', { oggetto: id }); },
    apri: (id) => setScheda({ id }),
    avvisa: (t) => avvisa(t, 'male'),
    cella: (gridX, gridZ) => { if (!cantiere) return; if (cantiere.cosa === 'stanza') void faiMondo('stanza', { tipo: cantiere.tipo, nome: cantiere.nome.trim() || undefined, di: cantiere.di || undefined, gridX, gridZ }).then((ok) => { if (ok && (cantiere.nome || cantiere.di)) setCantiere((c) => c && { ...c, nome: '', di: '' }); }); else void faiMondo('terreno', { gridX, gridZ, via: cantiere.cosa === 'togli' || undefined }); },
    pianta: (q, x, z) => void faiMondo('natura', { id: q.id, x, z, tipo: q.tipo, scala: q.scala }),
    usaVicino: () => { const v = vivo.current.vicino; if (!v) return; if (v.tipo === 'chi') setParlaCon(v.id); else { const usi = trova(v.id)?.c.kind ? voce(trova(v.id)!.c.kind)?.usi ?? [] : []; if (usi[0]?.id === 'rilassati') siediti(); else if (usi.length === 1 && !usi[0].chiede && !['lavagna', 'maxischermo', 'galleria', 'obsidian'].includes(String(trova(v.id)?.c.kind))) void usaCosa({ oggetto: v.id, uso: usi[0].id }); else setScheda({ id: v.id }); } },
    metti: (kind, stanza, x, z, rotDeg, ancora) => { if (!ancora) setPiazza(null); void faiMondo('costruisci', { cosa: kind, dove: stanza, posto: { x, z, rotDeg } }); },
    gira: (id) => gira(id), annulla: () => void faiMondo('annulla'), lascia: () => { setPiazza(null); setCantiere(null); },
    sposta: (id, x, z, stanza) => setRooms((prev) => {
      // Portato in un'altra stanza: esce da una lista ed entra nell'altra.
      const da = prev.find((s) => s.furniture.some((f) => f.instanceId === id) || s.builtObjects.some((b) => b.id === id)), f = da?.furniture.find((q) => q.instanceId === id), b = da?.builtObjects.find((q) => q.id === id);
      if (da && stanza && stanza !== da.id && prev.some((s) => s.id === stanza)) return prev.map((s) => (s.id === da.id ? { ...s, furniture: s.furniture.filter((q) => q !== f), builtObjects: s.builtObjects.filter((q) => q !== b) } : s.id === stanza ? { ...s, furniture: f ? [...s.furniture, { ...f, x, z }] : s.furniture, builtObjects: b ? [...s.builtObjects, { ...b, x, z }] : s.builtObjects } : s));
      return prev.map((s) => ({ ...s, furniture: s.furniture.some((f) => f.instanceId === id) ? s.furniture.map((f) => (f.instanceId === id ? { ...f, x, z } : f)) : s.furniture, builtObjects: s.builtObjects.some((b) => b.id === id) ? s.builtObjects.map((b) => (b.id === id ? { ...b, x, z } : b)) : s.builtObjects }));
    }),
  };

  // ── La scena: si crea una volta sola ──
  function accendi(dove: HTMLDivElement) {
    const leggero = detectSoftwareGl(), telefono = matchMedia('(pointer: coarse)').matches, renderer = createStudioRenderer(leggero, telefono);
    renderer.setSize(dove.clientWidth || 800, dove.clientHeight || 500);
    dove.replaceChildren(renderer.domElement);
    renderer.domElement.style.touchAction = 'none';
    const scena = new THREE.Scene(), camera = new THREE.PerspectiveCamera(36, (dove.clientWidth || 800) / (dove.clientHeight || 500), 0.2, 320);
    const intorno = new Intorno(scena, leggero, renderer), controlli = new OrbitControls(camera, renderer.domElement);
    controlli.enableDamping = true; controlli.dampingFactor = 0.1; controlli.minDistance = 3.5; controlli.maxDistance = 46; controlli.maxPolarAngle = 1.42; controlli.minPolarAngle = 0.25; controlli.enablePan = false;
    const mondo = new THREE.Group(); scena.add(mondo);
    renderer.shadowMap.autoUpdate = false;
    const sbuffi = new Poof(scena), nati = new Map<THREE.Object3D, number>(); let gia = false;
    /**
     * Quanto si può chiedere a questa scheda video. Si parte alti e si scende da soli se i fotogrammi arrivano in ritardo:
     * prima la nitidezza, poi l'erba, poi le ombre. Il livello resta per la prossima volta.
     */
    const LIVELLI = [{ px: 2, erba: 1, ombre: 3, luci: 5 }, { px: 1.6, erba: 0.6, ombre: 5, luci: 4 }, { px: 1.3, erba: 0.35, ombre: 8, luci: 3 }, { px: 1, erba: 0.15, ombre: 14, luci: 2 }], resa = { l: leggero ? 3 : telefono ? 2 : 0, somma: 0, n: 0, giro: 0, prima: 0, bene: 0, salite: 0 };
    try { resa.l = Math.max(resa.l, Math.min(3, Number(localStorage.getItem('orb-qualita')) || 0)); } catch { /* si riparte dal meglio */ }
    const qualita = (l: number) => { resa.l = l; const k = LIVELLI[l]; renderer.setPixelRatio(leggero ? 0.75 : Math.min(k.px, Math.max(window.devicePixelRatio || 1, [1.5, 1.25, 1, 1][l]))); intorno.dirada(k.erba); try { localStorage.setItem('orb-qualita', String(l)); } catch { /* pazienza */ } };
    const gusci = new Map<string, { firma: string; gruppo: THREE.Group }>(), messi = new Map<string, Messo>(), viventi = new Map<string, Vivente>(), micio: { v: Vivente | null } = { v: null };
    const luci = Array.from({ length: leggero || telefono ? 2 : 5 }, () => { const l = new THREE.PointLight('#ffca80', 0, 6.5, 1.7); scena.add(l); return l; });
    const segno = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.28, 28), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.8, depthWrite: false })); segno.rotation.x = -Math.PI / 2; segno.position.y = 0.05; segno.visible = false; scena.add(segno);
    const cerchio = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 40), new THREE.MeshBasicMaterial({ color: '#ffd24a', transparent: true, opacity: 0.95, depthWrite: false })); cerchio.rotation.x = -Math.PI / 2; cerchio.position.y = 0.05; cerchio.visible = false; scena.add(cerchio);
    let fermo = false;
    const tasti = new Set<string>(), leva = { x: 0, y: 0 }, mio = { salto: 0, y: 0, inviato: 0, ultimo: '', arrivo: null as null | string, vx: 0, vz: 0, occhi: 1.25, preso: null as null | string };
    const fuoco = new THREE.Vector3(), v = new THREE.Vector3(), raggioMouse = new THREE.Raycaster(), punta = new THREE.Vector2(), piano = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    /** Dove punta lo sguardo in prima persona. */
    const testa = { giro: 0, su: -0.08, passo: 0 };
    const daGliOcchi = () => vivo.current.occhi && vivo.current.sguardo === 'io';
    const volta = (dx: number, dy: number, k: number) => {
      // Qualche browser ogni tanto manda uno scatto enorme: si ignora, o lo sguardo salta.
      if (Math.abs(dx) > 400 || Math.abs(dy) > 400) return; const s = k * vivo.current.passo.sguardo;
      testa.giro -= dx * s; testa.su = THREE.MathUtils.clamp(testa.su - dy * s * (vivo.current.passo.inverti ? -1 : 1), -1.45, 1.45);
    };
    const aggancia = () => { if (document.pointerLockElement !== renderer.domElement) void Promise.resolve(renderer.domElement.requestPointerLock?.()).catch(() => { /* si guarda trascinando */ }); };
    /** L'oggetto da mettere, o quello che si sta spostando in prima persona: segue il mouse o il mirino. */
    const fant = { chiave: '', gruppo: null as THREE.Group | null, giro: 0, /** Si gira da solo secondo il muro vicino, finché non lo si gira a mano. */ solo: false, s: null as Stanza | null, x: 0, z: 0 };
    const mouse = new THREE.Vector2(0, 0);
    let inquadra = true, muoviCamera: THREE.Vector3 | null = null;

    /** Stanze e terreno insieme, per camminarci; e le case con una porta che dà fuori. */
    let vie: Stanza[] = [], porte = new Set<string>();
    const cella = (p: { x: number; z: number }) => vivo.current.stanze.find((s) => s.gridX === Math.round(p.x / PASSO) && s.gridZ === Math.round(p.z / PASSO));
    /** Si può stare in quel punto? Muri, steccati, riva. */
    const libero = (x: number, z: number): boolean => {
      const st = vivo.current.stanze, B = PASSO / 2;
      if (!cella({ x, z }) && intorno.riva(x, z) > -0.7 && !sulPonte(intorno.ponti, x, z, 0.56)) return false;
      for (const s of st) {
        const lx = x - s.gridX * PASSO, lz = z - s.gridZ * PASSO;
        if (Math.abs(lx) > B + 0.24 || Math.abs(lz) > B + 0.24) continue;
        for (const [dx, dz] of [[0, -1], [0, 1], [1, 0], [-1, 0]]) {
          const lungo = dx ? lx * dx : lz * dz, lato = dx ? lz : lx;
          if (Math.abs(lungo - B) > 0.24 || Math.abs(lato) > B + 0.1) continue;
          const w = st.find((q) => q.gridX === s.gridX + dx && q.gridZ === s.gridZ + dz), fuori = all_aperto(s);
          const passa = w ? porta(s, w) !== null && ((fuori && all_aperto(w)) || Math.abs(lato) < 0.6) : dz === 1 && (fuori ? Math.abs(lato) < 0.78 : porte.has(s.id) && Math.abs(lato) < 0.6);
          if (!passa) return false;
        }
      }
      return true;
    };
    const centro = new THREE.Vector3();
    /** Contro un oggetto si scivola di lato: il punto viene riportato sul suo bordo. */
    const scosta = (q: { x: number; z: number }) => {
      for (let giro = 0; giro < 2; giro++) for (const [k, m] of messi) {
        if (!m.gruppo.visible || k === mio.preso || m.cosa.kind === 'tappeto') continue;
        // Una casa disegnata è grande ma vuota dentro: contano i suoi muri uno per uno, non il cerchio che la contiene.
        const mod = modelloDi(m.cosa.kind); if (mod && mod.raggio >= 50) { scostaDaiPezzi(q, m.gruppo, mod.pezzi); continue; }
        const r = raggio(m.cosa) * M * 0.7 + 0.16, p = m.gruppo.position, dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
        if (d < r && d > 0.001) { q.x = p.x + (dx / d) * r; q.z = p.z + (dz / d) * r; }
      }
      return q;
    };

    /** Il razzo: trema, si accende e se ne va. Poi resta la rampa vuota, fino al prossimo traguardo. */
    let partito = { chiave: '', t: 0, fumo: 0 };
    const decolla = (r: THREE.Object3D, g: THREE.Object3D, l: typeof vivo.current.isola.lavoro, ades: number) => {
      const f = r.userData.fiamma as THREE.Object3D | undefined; if (l?.stato !== 'finito' || !l.finito) { r.visible = true; if (f) f.visible = false; return; }
      if (partito.chiave !== l.finito) partito = { chiave: l.finito, t: Date.now() - Date.parse(l.finito) < 45_000 ? ades + 1200 : -1, fumo: 0 };
      const t = partito.t < 0 ? 99 : (ades - partito.t) / 1000; if (t < 0) return; r.visible = t < 9; if (!r.visible) return; const su = Math.max(0, t - 1.6);
      r.position.set(t < 3 ? Math.sin(ades * 0.09) * 0.012 : 0, 0.2 + 1.35 * su * su, t < 3 ? Math.cos(ades * 0.11) * 0.012 : 0); if (f) { f.visible = true; f.scale.set(1 + Math.sin(ades * 0.05) * 0.12, (t < 1.6 ? 0.45 + t * 0.3 : 1.5) + Math.sin(ades * 0.07) * 0.2, 1); }
      if (t < 3.4 && ades - partito.fumo > 170) { partito.fumo = ades; sbuffi.fai(g.position.x + (Math.random() - 0.5) * 0.8, g.position.z + (Math.random() - 0.5) * 0.8, 0.9 + t * 0.35); }
    };
    // ── Tenere la scena uguale allo stato ──
    const aggiornaStanze = () => {
      const { stanze: st, isola: is } = vivo.current;
      // Finché non arriva l'isola vera non si disegna quella di prova: costava mezzo secondo per niente.
      if (!st.length || !is.versione) return;
      const adesso = performance.now(), prima = new Set(gusci.keys());
      const terreno = is.terreno ?? []; porte = uscite(st as Array<Stanza & { closedDoors?: string[] }>, all_aperto);
      intorno.allarga(st, terreno); vie = conTerreno(st, asciutte(st, terreno), porte, all_aperto, intorno.ponti); intorno.semina(st, leggero); { const nuove = intorno.pianta(st, terreno, is.natura ?? {}); if (gia) nuove.slice(0, 14).forEach((o, i) => window.setTimeout(() => { if (!fermo) sbuffi.fai(o.position.x, o.position.z, 0.7); }, i * 45)); } const xs = st.map((s) => s.gridX), zs = st.map((s) => s.gridZ); centro.set(((Math.min(...xs) + Math.max(...xs)) / 2) * PASSO, 0, ((Math.min(...zs) + Math.max(...zs)) / 2) * PASSO);
      const viste = new Set<string>(), cose = new Set<string>();
      for (const s of st) {
        viste.add(s.id);
        const intornoS = st.filter((q) => Math.abs(q.gridX - s.gridX) + Math.abs(q.gridZ - s.gridZ) === 1).map((q) => `${q.gridX},${q.gridZ},${q.luogo},${q.theme},${JSON.stringify([q.muri, q.finestre])},${q.closedDoors ?? ''}`).join(';');
        const pieni = Boolean(vivo.current.relax) || (vivo.current.occhi && vivo.current.sguardo === 'io'), firma = `${s.gridX},${s.gridZ},${s.luogo},${s.theme},${JSON.stringify([s.muri, s.pavimento, s.finestre])},${s.closedDoors ?? ''}${porte.has(s.id) ? 'esce' : ''}|${intornoS}`, g = gusci.get(s.id);
        if (g?.firma !== firma) { if (g) { mondo.remove(g.gruppo); butta(g.gruppo); } const n = guscio(s, st, porte.has(s.id)); n.position.set(s.gridX * PASSO, 0, s.gridZ * PASSO); n.traverse((o) => { o.userData.terra = true; }); mondo.add(n); gusci.set(s.id, { firma, gruppo: n });
          // Una stanza nuova sale da terra in mezzo alle nuvole.
          if (gia && !prima.has(s.id)) { nati.set(n, adesso); for (const [x, z] of [[-1.8, -1.8], [1.8, -1.8], [-1.8, 1.8], [1.8, 1.8], [0, 0]]) sbuffi.fai(s.gridX * PASSO + x, s.gridZ * PASSO + z, 1.3); } }
        for (const c of [...s.furniture, ...s.builtObjects]) {
          const id = idDi(c); cose.add(id);
          const p = c.stato, extra = c.kind === 'systasks' ? is.cronaca.at(-1)?.t ?? '' : c.kind === 'giradischi' ? is.musica?.stanza === s.id : ['lavagna', 'razzo', 'galleria'].includes(c.kind) ? `${firmaLavoro(is.lavoro)}${caratteri.pronti}` : c.kind === 'maxischermo' ? `${is.lavoro?.mostra?.file}${is.lavoro?.mostra?.v}${caratteri.pronti}` : c.kind === 'tappeto' ? tinteDi(s).tappeto : c.kind === 'obsidian' ? (is.libri ?? []).filter((l) => l.m === id).map((l) => l.f).join('|') : c.kind === 'desk' && s.di ? is.lavoro?.schermi?.[s.di]?.righe.join('').slice(0, 300) ?? '' : '';
          const firmaC = `${c.kind ?? JSON.stringify(c.parts)}|${modelloDi(c.kind)?.t ?? ''}${(modelloDi(c.kind)?.raggio ?? 0) >= 95 && !pieni ? 'taglia' : ''}|${c.active}|${p?.titolo ?? ''}|${extra}`;
          let m = messi.get(id); const nuovo = !m;
          if (!m || m.firma !== firmaC) {
            if (m) { mondo.remove(m.gruppo); butta(m.gruppo); }
            const n = c.kind ? arredo(c, { libri: c.kind === 'obsidian' ? (is.libri ?? []).filter((l) => l.m === id) : undefined, novita: is.cronaca.slice(-5).map((f) => `${f.chi === 'Architetto' ? 'Tu' : f.chi}: ${f.testo}`), musica: extra === true, tappeto: c.kind === 'tappeto' ? String(extra) : undefined, lavoro: is.lavoro, monitor: s.di ? is.lavoro?.schermi?.[s.di] : undefined, taglia: !pieni }) : { gruppo: buildThreePartsGroup(c.parts ?? [], { scale: BUILT_LOCAL_TO_M, activeGlow: c.active, withContactShadow: false }), vivo: {} };
            // Accendendosi si ridisegna: sportelli e pale ripartono da dov'erano, non da capo.
            { const era = m?.vivo.moto, ora = n.vivo.moto; if (era && ora && era.parti.length === ora.parti.length) { ora.parti.forEach((p, i) => { p.k = era.parti[i].k; p.giro = era.parti[i].giro; }); ora.visto = era.visto; ora.da = era.da; ora.quale = era.quale; } }
            n.gruppo.traverse((o) => { o.userData.oggetto = id; }); mondo.add(n.gruppo);
            m = { firma: firmaC, ...n, stanza: s.id, cosa: c }; messi.set(id, m);
          }
          m.cosa = c; m.stanza = s.id;
          // Compare con uno sbuffo; se sono tanti insieme, uno dopo l'altro.
          if (nuovo && gia) { const fra = [...nati.values()].filter((t) => t > adesso).length * 90 + (prima.has(s.id) ? 0 : 350); nati.set(m.gruppo, adesso + fra + 1); const x = s.gridX * PASSO + c.x * M, z = s.gridZ * PASSO + c.z * M, l = raggio(c) * M * 0.9; window.setTimeout(() => { if (!fermo) sbuffi.fai(x, z, l); }, fra); }
          if (trascina?.id !== id && mio.preso !== id) m.gruppo.position.set(s.gridX * PASSO + c.x * M, 0, s.gridZ * PASSO + c.z * M);
          if (mio.preso !== id) m.gruppo.rotation.y = -((c.rotDeg ?? 0) * Math.PI) / 180;
        }
      }
      for (const [id, g] of gusci) if (!viste.has(id)) { mondo.remove(g.gruppo); butta(g.gruppo); gusci.delete(id); }
      for (const [id, m] of messi) if (!cose.has(id)) { if (gia && gusci.has(m.stanza)) sbuffi.fai(m.gruppo.position.x, m.gruppo.position.z, raggio(m.cosa) * M * 0.8); nati.delete(m.gruppo); mondo.remove(m.gruppo); butta(m.gruppo); messi.delete(id); }
      if (!gia) riscalda();
      gia = true; renderer.shadowMap.needsUpdate = true;
    };
    /**
     * Prepara prima, e senza fermare niente, tutto ciò che potrebbe comparire dopo: pioggia, neve, quadri, schermi, vetri, sbuffi.
     * I materiali di prova restano nella scena, invisibili: finché ci sono la scheda video non dimentica come si disegnano.
     */
    const riscalda = () => {
      const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1), dadi = new THREE.Group(), g = new THREE.BoxGeometry(0.01, 0.01, 0.01); t.needsUpdate = true; dadi.visible = false;
      for (const m of [new THREE.MeshBasicMaterial({ map: t }), new THREE.MeshStandardMaterial({ map: t }), new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.5 }), new THREE.MeshStandardMaterial(), ...(['intonaco', 'metallo', 'liscio'] as const).map((x) => conMateria(new THREE.MeshStandardMaterial(), x))]) dadi.add(new THREE.Mesh(g, m));
      scena.add(dadi); void renderer.compileAsync(scena, camera).catch(() => { /* si preparano al momento */ });
    };
    /** Una persona vera si muove di continuo: le si va dietro dritti e alla sua velocità, senza cercare la strada. */
    const insegui = (w: Vivente, p: THREE.Vector3) => { const l = w.pos.distanceTo(p); if (l > 14) { w.pos.copy(p); w.strada = []; return; } w.strada = [p]; w.vel = THREE.MathUtils.clamp(l / 0.75, 0.6, 9); };
    const incammina = (w: Vivente, st: Stanza[], stanzaId: string, x: number, z: number) => {
      const k = chiave(Math.round(w.pos.x / PASSO), Math.round(w.pos.z / PASSO)), da = cella(w.pos)?.id ?? (vie.some((q) => q.id === `terra:${k}`) ? `terra:${k}` : stanzaId);
      w.strada = percorso(vie.length ? vie : st, da, stanzaId, { x, z }).map((p) => new THREE.Vector3(p.x * M, 0, p.z * M));
      let l = 0, u = w.pos; for (const p of w.strada) { l += u.distanceTo(p); u = p; }
      w.vel = Math.min(4.2, Math.max(1.5, l / 6));
    };
    const aggiornaGente = () => {
      const { stanze: st, isola: is } = vivo.current, qui = new Set<string>();
      const nasce = (id: string, corpo: Corpo, s: Stanza, x: number, z: number, colore: string): Vivente => { const n: Vivente = { corpo, pos: nelMondo(s, x, z), strada: [], giro: 0.5, meta: `${s.id}${x},${z}`, vel: 1.6, muove: 0, colore }; scena.add(corpo.gruppo); if (id) viventi.set(id, n); return n; };
      for (const a of is.abitanti) {
        const s = luogoDi(st, a.stanza); if (!s) continue;
        const io = a.id === 'Architetto'; if (io && vivo.current.sguardo === 'io') { qui.add(a.id); continue; }
        qui.add(a.id); let w = viventi.get(a.id);
        const colore = a.id === 'Orb' ? coloreOrb.current : a.colore;
        if (w && w.colore !== colore && !io && !a.amico) { scena.remove(w.corpo.gruppo); butta(w.corpo.gruppo); viventi.delete(a.id); const p = w.pos; w = nasce(a.id, orbo(colore, a.id === 'Orb'), s, a.x, a.z, colore); w.pos.copy(p); w.meta = ''; }
        w ??= nasce(a.id, io || a.amico ? esploratore(a.amico ? a.colore : undefined) : orbo(colore, a.id === 'Orb'), s, a.x, a.z, colore);
        const meta = `${a.stanza}${a.x},${a.z}`; if (w.meta !== meta) { w.meta = meta; if (io || a.amico) insegui(w, nelMondo(s, a.x, a.z)); else incammina(w, st, a.stanza, a.x, a.z); }
      }
      if (vivo.current.sguardo === 'io') { qui.add('Architetto'); if (!viventi.has('Architetto')) { const l = is.abitanti.find((a) => a.id === 'Orb'), s = st.find((q) => q.id === l?.stanza) ?? st[0]; if (s) { const n = nasce('Architetto', esploratore(), s, 0, 40, ''), q = scosta({ x: n.pos.x, z: n.pos.z }); n.pos.set(q.x, 0, q.z); n.giro = Math.PI; n.meta = ''; mio.inviato = 0; } } }
      for (const [id, w] of viventi) if (!qui.has(id)) { scena.remove(w.corpo.gruppo); butta(w.corpo.gruppo); viventi.delete(id); }
      const g = is.gatto, sg = st.find((q) => q.id === g.stanza); if (sg) { micio.v ??= nasce('', gatto(), sg, g.x, g.z, ''); const meta = `${g.stanza}${g.x},${g.z}`; if (micio.v.meta !== meta) { micio.v.meta = meta; incammina(micio.v, st, g.stanza, g.x, g.z); } }
    };

    // ── Toccare ──
    let giu: { x: number; y: number; t: number } | null = null, trascina: { id: string; dx: number; dz: number; s: Stanza } | null = null, sradica: { o: THREE.Object3D; q: Cresciuta; dx: number; dz: number; mosso: boolean } | null = null, ultimoSopra = 0;
    const mira = (e: PointerEvent) => { const r = renderer.domElement.getBoundingClientRect(); punta.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); raggioMouse.setFromCamera(punta, camera); };
    const colpito = () => { const h = raggioMouse.intersectObjects([...mondo.children], true); // Fuori dalla modalità Arreda piante e tappeti sono pavimento: ci si clicca sopra per camminare.
      const passa = vivo.current.roomMode !== 'arrange', o = h.find((x) => { const id = x.object.userData.oggetto as string | undefined; return id ? !(passa && (id.startsWith('natura:') || messi.get(id)?.cosa.kind === 'tappeto')) : x.object.userData.terra; }); return { id: o?.object.userData.oggetto as string | undefined }; };
    const gente = () => { for (const [id, w] of viventi) { if (id === 'Architetto') continue; const b = new THREE.Sphere(v.copy(w.pos).setY(0.65), 0.55); if (raggioMouse.ray.intersectsSphere(b)) return id; } return null; };
    const suGiu = (e: PointerEvent) => {
      giu = { x: e.clientX, y: e.clientY, t: performance.now() }; if (daGliOcchi()) return; if (e.button !== 0 || vivo.current.roomMode !== 'arrange' || vivo.current.ruspa || vivo.current.piazza || vivo.current.cantiere) return;
      mira(e); const { id } = colpito(), m = id ? messi.get(id) : null, p = new THREE.Vector3();
      if (id?.startsWith('natura:')) { const o = intorno.piante.children.find((x) => `natura:${x.userData.natura.id}` === id); if (o && raggioMouse.ray.intersectPlane(piano, p)) { sradica = { o, q: o.userData.natura, dx: o.position.x - p.x, dz: o.position.z - p.z, mosso: false }; controlli.enabled = false; setScelto(id); } return; }
      if (!m || !raggioMouse.ray.intersectPlane(piano, p)) return;
      trascina = { id: id!, dx: m.gruppo.position.x - p.x, dz: m.gruppo.position.z - p.z, s: vivo.current.stanze.find((s) => s.id === m.stanza)! }; controlli.enabled = false; setScelto(id!);
    };
    const suMuovi = (e: PointerEvent) => {
      if (e.target === renderer.domElement) { const r = renderer.domElement.getBoundingClientRect(); mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); }
      if (daGliOcchi()) {
        // Mouse agganciato: basta muoverlo. Altrimenti, e sul telefono, si trascina.
        if (document.pointerLockElement === renderer.domElement) volta(e.movementX, e.movementY, 0.0024);
        else if (giu) { volta(e.clientX - giu.x, e.clientY - giu.y, 0.006); giu.t += Math.abs(e.clientX - giu.x) + Math.abs(e.clientY - giu.y) > 2 ? -1e6 : 0; giu.x = e.clientX; giu.y = e.clientY; }
        return;
      }
      if (sradica) { mira(e); const p = new THREE.Vector3(); if (raggioMouse.ray.intersectPlane(piano, p)) { const x = p.x + sradica.dx, z = p.z + sradica.dz; if (Math.hypot(x - sradica.q.x, z - sradica.q.z) > 0.12) sradica.mosso = true; if (sradica.mosso) sradica.o.position.set(x, Math.max(-0.5, intorno.quota(intorno.riva(x, z))) + 0.08, z); } return; }
      if (trascina) { mira(e); const p = new THREE.Vector3(); if (raggioMouse.ray.intersectPlane(piano, p)) { const m = messi.get(trascina.id), L = LIMITE * M; trascina.s = cella({ x: p.x + trascina.dx, z: p.z + trascina.dz }) ?? trascina.s; m?.gruppo.position.set(trascina.s.gridX * PASSO + THREE.MathUtils.clamp(p.x + trascina.dx - trascina.s.gridX * PASSO, -L, L), 0.06, trascina.s.gridZ * PASSO + THREE.MathUtils.clamp(p.z + trascina.dz - trascina.s.gridZ * PASSO, -L, L)); } return; }
      if (e.target !== renderer.domElement || performance.now() - ultimoSopra < 90 || e.pointerType === 'touch') return; ultimoSopra = performance.now();
      mira(e); if (vivo.current.cantiere) { const c = suGriglia(); evidenzia(c); renderer.domElement.style.cursor = c && siPuo(vivo.current.cantiere.cosa, c, vivo.current.stanze, vivo.current.isola.terreno ?? []) === null ? 'pointer' : 'not-allowed'; return; }
      const chi = gente(), { id } = chi ? { id: undefined } : colpito(), m = id ? messi.get(id) : null;
      renderer.domElement.style.cursor = chi || m || id ? 'pointer' : ''; setSopra(chi ?? (m ? m.cosa.name ?? voce(m.cosa.kind)?.nome ?? null : null));
    };
    const suSu = (e: PointerEvent) => {
      if (sradica) {
        const { o, q, mosso } = sradica; sradica = null; controlli.enabled = true; if (!mosso) return; const { x, z } = o.position, no = ciSta(q.tipo, x, z, vivo.current.stanze.map((s) => ({ gridX: s.gridX, gridZ: s.gridZ, dentro: !all_aperto(s) })), intorno.riva);
        if (no) { o.position.set(q.x, intorno.quota(q.riva), q.z); azioni.current.avvisa(`${NOMI[q.tipo]}: ${no}.`); return; } o.position.y -= 0.08; azioni.current.pianta(q, x, z); renderer.shadowMap.needsUpdate = true; return;
      }
      if (trascina) { const t = trascina, m = messi.get(t.id); trascina = null; controlli.enabled = true; if (m) { m.gruppo.position.y = 0; uscita(t.s, { ...m.cosa, x: Math.round((m.gruppo.position.x - t.s.gridX * PASSO) / M), z: Math.round((m.gruppo.position.z - t.s.gridZ * PASSO) / M) }); azioni.current.sposta(t.id, Math.round((m.gruppo.position.x - t.s.gridX * PASSO) / M), Math.round((m.gruppo.position.z - t.s.gridZ * PASSO) / M), t.s.id); } return; }
      const g = giu; giu = null;
      if (daGliOcchi()) {
        if (!g || e.target !== renderer.domElement || performance.now() - g.t > 5e5) return;
        if (vivo.current.scheda || vivo.current.parlaCon) { setScheda(null); setParlaCon(null); aggancia(); }
        else if (document.pointerLockElement === renderer.domElement || e.pointerType === 'touch') {
          if (vivo.current.piazza || mio.preso) posa(e.shiftKey);
          else if (vivo.current.roomMode === 'arrange') { const k = mirato(); if (k) { if (vivo.current.ruspa) azioni.current.demolisci(k); else { mio.preso = k; const c = messi.get(k)?.cosa; fant.giro = c?.rotDeg ?? 0; fant.solo = Boolean(c) && fant.giro === versoDentro(c!.x, c!.z); } } }
          else azioni.current.usaVicino();
        } else aggancia();
        return;
      }
      if (!g || e.target !== renderer.domElement || e.button !== 0 || Math.hypot(e.clientX - g.x, e.clientY - g.y) > 7) return;
      if (vivo.current.cantiere) { mira(e); const c = suGriglia(); if (!c) return; const no = siPuo(vivo.current.cantiere.cosa, c, vivo.current.stanze, vivo.current.isola.terreno ?? []); if (no) azioni.current.avvisa(no.replace(/^./, (x) => `${x.toUpperCase()}`) + '.'); else azioni.current.cella(c.gridX, c.gridZ); return; }
      if (vivo.current.piazza) { if (e.pointerType === 'touch') muoviFantasma(); posa(e.shiftKey); return; }
      mira(e); const chi = gente(); const { id } = colpito(), io = vivo.current.sguardo === 'io' ? viventi.get('Architetto') : null;
      if (vivo.current.roomMode === 'arrange') { if (vivo.current.ruspa && id) azioni.current.demolisci(id); else setScelto(id ?? null); return; }
      if (chi) { setParlaCon(chi); return; }
      const st = vivo.current.stanze;
      if (id) { const m = messi.get(id)!; if (!io) { azioni.current.apri(id); return; } const p = davanti(m.cosa as { x: number; z: number }, raggio(m.cosa)); incammina(io, st, m.stanza, p.x, p.z); io.vel = 3; mio.arrivo = id; return; }
      setScheda(null); const p = new THREE.Vector3(); if (!io || !raggioMouse.ray.intersectPlane(piano, p)) return;
      const s = cella(p); if (s) incammina(io, st, s.id, THREE.MathUtils.clamp((p.x - s.gridX * PASSO) / M, -LIMITE, LIMITE), THREE.MathUtils.clamp((p.z - s.gridZ * PASSO) / M, -LIMITE, LIMITE)); else if (libero(p.x, p.z)) io.strada = [p.setY(0)];
      io.vel = 3; mio.arrivo = null; segno.position.set(p.x, 0.05, p.z); segno.visible = true; segno.userData.fino = performance.now() + 900;
    };
    mondo.add(intorno.piante);
    // ── La griglia del cantiere ──
    const griglia = new THREE.Group(), sagoma = new THREE.Mesh(new THREE.BoxGeometry(PASSO * 0.98, 2.5, PASSO * 0.98), new THREE.MeshBasicMaterial({ color: '#7db8ff', transparent: true, opacity: 0.22, depthWrite: false })); sagoma.visible = false; scena.add(griglia, sagoma);
    const PIASTRA = new THREE.PlaneGeometry(PASSO * 0.95, PASSO * 0.95).rotateX(-Math.PI / 2), TINTA = { terreno: '#a8f07a', stanza: '#7db8ff', togli: '#ff7a66' } as const; PIASTRA.userData.condiviso = true;
    const suGriglia = () => { const p = new THREE.Vector3(); return raggioMouse.ray.intersectPlane(piano, p) ? { gridX: Math.round(p.x / PASSO), gridZ: Math.round(p.z / PASSO) } : null; };
    const evidenzia = (c: { gridX: number; gridZ: number } | null) => {
      const k = c && chiave(c.gridX, c.gridZ); let trovata = false; for (const o of griglia.children as THREE.Mesh[]) { const qui = o.userData.k === k; trovata ||= qui; (o.material as THREE.MeshBasicMaterial).opacity = qui ? 0.62 : 0.2; }
      sagoma.visible = Boolean(trovata && c && vivo.current.cantiere?.cosa === 'stanza'); if (sagoma.visible) sagoma.position.set(c!.gridX * PASSO, 1.25, c!.gridZ * PASSO);
    };
    /** Accende i riquadri dove si può costruire adesso. */
    const aggiornaCantiere = () => {
      for (const o of [...griglia.children] as THREE.Mesh[]) { griglia.remove(o); (o.material as THREE.Material).dispose(); } sagoma.visible = false; const { cantiere: q, stanze: st, isola: is } = vivo.current; if (!q || !st.length) return;
      const terreno = is.terreno ?? [], celle = [...emerse(st, terreno)].map((k) => k.split(',').map(Number)), xs = celle.map((c) => c[0]), zs = celle.map((c) => c[1]);
      const B = q.cosa === 'terreno' ? LARGO_MARE : 1; for (let x = Math.min(...xs) - B; x <= Math.max(...xs) + B; x++) for (let z = Math.min(...zs) - B; z <= Math.max(...zs) + B; z++) { if (siPuo(q.cosa, { gridX: x, gridZ: z }, st, terreno) !== null) continue; const o = new THREE.Mesh(PIASTRA, new THREE.MeshBasicMaterial({ color: TINTA[q.cosa], transparent: true, opacity: 0.2, depthWrite: false })); o.scale.setScalar(q.cosa === 'terreno' ? 0.9 : 1); o.position.set(x * PASSO, q.cosa === 'togli' && st.some((s) => s.gridX === x && s.gridZ === z) ? 1.3 : 0.12, z * PASSO); o.userData.k = chiave(x, z); o.renderOrder = 3; griglia.add(o); }
    };
    /** Segue il puntatore e dice dove finirebbe l'oggetto. */
    const muoviFantasma = () => {
      const pz = vivo.current.piazza, chiave = pz ? `${pz.kind}${modelloDi(pz.kind)?.t ?? ''}` : mio.preso ?? '';
      if (chiave !== fant.chiave) {
        if (fant.gruppo && fant.gruppo.parent === scena && fant.gruppo.userData.finto) { scena.remove(fant.gruppo); butta(fant.gruppo); }
        fant.chiave = chiave; fant.s = null; fant.gruppo = null;
        if (pz) { fant.giro = pz.rotDeg ?? 0; fant.solo = pz.rotDeg === undefined; fant.gruppo = arredo({ kind: pz.kind, instanceId: 'finto' }, { novita: [], musica: false }).gruppo; fant.gruppo.userData.finto = true; scena.add(fant.gruppo); } else if (mio.preso) fant.gruppo = messi.get(mio.preso)?.gruppo ?? null;
      }
      if (!fant.gruppo) { mio.preso = null; return; }
      const p = new THREE.Vector3(), dagliOcchi = daGliOcchi(); raggioMouse.setFromCamera(punta.copy(dagliOcchi ? punta.set(0, 0) : mouse), camera);
      let bene = Boolean(raggioMouse.ray.intersectPlane(piano, p));
      // In prima persona si mette a portata di mano: guardando in alto o lontano si ferma lì.
      if (dagliOcchi) { const io = viventi.get('Architetto'); if (io) { const d = raggioMouse.ray.direction, l = Math.hypot(d.x, d.z) || 1, verso = new THREE.Vector3(d.x / l, 0, d.z / l);
        // Mai oltre un muro: finirebbe nella stanza accanto, dove non si vede.
        const guarda = new THREE.Raycaster(new THREE.Vector3(io.pos.x, 1, io.pos.z), verso, 0, 4.6), muro = guarda.intersectObjects([...gusci.values()].map((g) => g.gruppo), true)[0], lungo = Math.min(bene ? Math.hypot(p.x - io.pos.x, p.z - io.pos.z) : 4.2, 4.2, muro ? muro.distance - 0.35 : 4.2);
        p.copy(io.pos).addScaledVector(verso, Math.max(muro ? 0 : 0.9, lungo)); bene = true; } }
      const s = bene ? cella(p) : null; fant.s = s ?? null; if (pz) fant.gruppo.visible = Boolean(s); if (!s) return;
      const posto = (q: number, g: number) => THREE.MathUtils.clamp(Math.round((q - g * PASSO) / M / 5) * 5, -LIMITE + 3, LIMITE - 3); fant.x = posto(p.x, s.gridX); fant.z = posto(p.z, s.gridZ); if (fant.solo) fant.giro = all_aperto(s) ? 0 : versoDentro(fant.x, fant.z);
      fant.gruppo.position.set(s.gridX * PASSO + fant.x * M, 0.03, s.gridZ * PASSO + fant.z * M); fant.gruppo.rotation.y = (-fant.giro * Math.PI) / 180;
    };
    /** Davanti alle uscite non resta niente: il server lo sposta lì accanto, e qui si dice perché. */
    const uscita = (s: Stanza, c: Cosa) => { if (ostruisce(c, porteAperte(vivo.current.stanze, s, porte.has(s.id)), (x) => ({ kind: x.kind, raggio: raggio(x) }))) azioni.current.avvisa("Le uscite restano libere: l'ho messo lì accanto."); };
    const posa = (ancora: boolean) => {
      const pz = vivo.current.piazza; if (!fant.s) return; { const c = pz ? { kind: pz.kind } : messi.get(mio.preso ?? '')?.cosa; if (c) uscita(fant.s, { ...c, x: fant.x, z: fant.z, rotDeg: fant.giro } as Cosa); }
      if (pz) azioni.current.metti(pz.kind, fant.s.id, fant.x, fant.z, fant.giro, ancora);
      else if (mio.preso) { const k = mio.preso, era = messi.get(k)?.cosa.rotDeg ?? 0; mio.preso = null; azioni.current.sposta(k, fant.x, fant.z, fant.s.id); for (let i = 0; i < Math.round(((fant.giro - era + 360) % 360) / 45); i++) azioni.current.gira(k); }
    };
    /** L'oggetto al centro dello sguardo. */
    const mirato = () => { raggioMouse.setFromCamera(punta.set(0, 0), camera); const h = raggioMouse.intersectObjects([...mondo.children], true)[0]; return h && h.distance < 6 ? (h.object.userData.oggetto as string | undefined) : undefined; };
    const suAggancio = () => { const si = document.pointerLockElement === renderer.domElement; setAgganciato(si); if (!si) tasti.clear(); };
    const suTasto = (e: KeyboardEvent) => {
      if (vivo.current.relax || vivo.current.rivedi) return;
      if (scrive(e)) return; const k = e.key.toLowerCase(), arreda = vivo.current.roomMode === 'arrange';
      if (k === 'z' && (e.ctrlKey || e.metaKey) && arreda) { e.preventDefault(); azioni.current.annulla(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (k === 'r' && arreda && !e.repeat) { if (vivo.current.piazza || mio.preso) fant.solo = false, fant.giro = (fant.giro + (e.shiftKey ? 315 : 45)) % 360; else if (vivo.current.scelto) azioni.current.gira(vivo.current.scelto); return; }
      if (k === 'escape' && vivo.current.cantiere) { azioni.current.lascia(); return; }
      if (k === 'escape' && (vivo.current.piazza || mio.preso)) { if (mio.preso) { mio.preso = null; aggiornaStanze(); } azioni.current.lascia(); return; }
      if ((k === 'delete' || k === 'backspace') && vivo.current.roomMode === 'arrange' && vivo.current.scelto) { azioni.current.demolisci(vivo.current.scelto); return; }
      if (k === 'f' && !e.repeat) { schermoRef.current(); return; }
      if (vivo.current.sguardo !== 'io') return;
      if (k === 'o' && !e.repeat) { if (document.pointerLockElement) document.exitPointerLock(); tasti.clear(); setRegolaPasso(true); return; }
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) { tasti.add(k); if (k !== 'shift') e.preventDefault(); }
      else if (k === 'e' && !e.repeat) { e.preventDefault(); if (vivo.current.piazza || mio.preso) posa(e.shiftKey); else azioni.current.usaVicino(); } else if (k === 'v' && !e.repeat) { if (!vivo.current.occhi) aggancia(); setOcchi((o) => !o); } else if (k === ' ' && !e.repeat) { e.preventDefault(); if (mio.y <= 0) mio.salto = Math.sqrt(20 * vivo.current.passo.salto); } else if (k === 'escape') { if (vivo.current.scheda || vivo.current.parlaCon) { setScheda(null); setParlaCon(null); } else setSguardo('orb'); }
    };
    const viaTasto = (e: KeyboardEvent) => tasti.delete(e.key.toLowerCase()), viaTutti = () => tasti.clear();
    renderer.domElement.addEventListener('pointerdown', suGiu); window.addEventListener('pointermove', suMuovi); window.addEventListener('pointerup', suSu); window.addEventListener('keydown', suTasto); window.addEventListener('keyup', viaTasto); window.addEventListener('blur', viaTutti); document.addEventListener('pointerlockchange', suAggancio);
    const ro = new ResizeObserver(() => { const w = Math.max(80, dove.clientWidth), h = Math.max(80, dove.clientHeight); if (Math.abs(w / h - camera.aspect) > 0.25) inquadra = true; camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.setSize(w, h); }); ro.observe(dove);

    const voli: Array<{ o: THREE.Object3D; da: THREE.Vector3; a: THREE.Vector3; t: number }> = [], tinta = new THREE.Color();
    /** Il libro appena stampato, col colore di chi l'ha scritto. */
    const tomo = (c: string) => new Fucina().cubo(0.22, 0.045, 0.28, 0, 0, 0, c, { r: 0.012, di: 'stoffa' }).cubo(0.2, 0.033, 0.27, 0.014, 0.006, 0, '#fff8ea', { r: 0.004 }).cubo(0.13, 0.003, 0.05, -0.01, 0.045, -0.04, '#f2b84b', { r: 0 }).fine();
    const corpo = { aria: 0, botta: 0, suolo: 0, alto: 0, piega: 0 };
    /** Dove ci si siede per staccare. */
    const seduta = { pos: new THREE.Vector3(), mira: new THREE.Vector3(), giro: 0, su: 0, mx: 0, my: 0, riparo: '' }; renderer.localClippingEnabled = true;
    const suGuarda = (e: PointerEvent) => { if (!vivo.current.relax) return; const b = renderer.domElement.getBoundingClientRect(); seduta.mx = THREE.MathUtils.clamp(((e.clientX - b.left) / b.width) * 2 - 1, -1, 1); seduta.my = THREE.MathUtils.clamp(((e.clientY - b.top) / b.height) * 2 - 1, -1, 1); }; window.addEventListener('pointermove', suGuarda);
    const siedi = (posto: Posto) => {
      const st = vivo.current.stanze, s = posto === 'mare' ? undefined : [...st].sort((a, b) => Number(b.id === vivo.current.activeRoomId) - Number(a.id === vivo.current.activeRoomId)).find((q) => q.furniture.some((c) => c.kind === posto)), f = s?.furniture.find((c) => c.kind === posto);
      if (!s || !f) { const p = intorno.pontile, g = p.giro; seduta.pos.set(p.x, 1.05, p.z); seduta.mira.set(p.x + Math.sin(g) * 30, 3.2, p.z + Math.cos(g) * 30); return; }
      const X = s.gridX * PASSO, Z = s.gridZ * PASSO, fx = X + f.x * M, fz = Z + f.z * M;
      if (posto === 'falo') { const l = Math.hypot(fx - intorno.centro.x, fz - intorno.centro.z), nx = l > 0.5 ? (fx - intorno.centro.x) / l : 0, nz = l > 0.5 ? (fz - intorno.centro.z) / l : 1; seduta.pos.set(fx - nx * 2.5, 1, fz - nz * 2.5); seduta.mira.set(fx, 0.78, fz); return; }
      const g = -((f.rotDeg ?? 0) * Math.PI) / 180, nx = Math.sin(g), nz = Math.cos(g), d = s.furniture.find((c) => { if (c.kind !== 'divano') return false; const a = ((c.x - f.x) * nx + (c.z - f.z) * nz) * M, lato = Math.abs((c.x - f.x) * nz - (c.z - f.z) * nx) * M; return a > 1.6 && a < 4.4 && lato < 1; });
      if (d) seduta.pos.set(X + d.x * M - nx * 0.12, 1.02, Z + d.z * M - nz * 0.12); else seduta.pos.set(THREE.MathUtils.clamp(fx + nx * 2.8, X - 2.3, X + 2.3), 1.02, THREE.MathUtils.clamp(fz + nz * 2.8, Z - 2.3, Z + 2.3));
      seduta.mira.set(fx, 0.9, fz);
    };

    // ── Il tempo che scorre ──
    const orologio = new THREE.Clock(); let id = 0, lento = 0, saltato = 0;
    const cammina = (w: Vivente, dt: number, corsa = 1) => {
      let resta = w.vel * corsa * dt, mosso = false;
      while (w.strada.length && resta > 0) { const p = w.strada[0], d = w.pos.distanceTo(p); if (d <= resta) { w.pos.copy(p); w.strada.shift(); resta -= d; } else { v.subVectors(p, w.pos).normalize(); w.pos.addScaledVector(v, resta); w.giro = gira(w.giro, Math.atan2(v.x, v.z), dt * 9); resta = 0; } mosso = true; }
      w.muove = THREE.MathUtils.damp(w.muove, mosso ? 1 : 0, 9, dt); return mosso;
    };
    const gira = (da: number, a: number, k: number) => { const d = Math.atan2(Math.sin(a - da), Math.cos(a - da)); return da + d * Math.min(1, k); };
    // Fuori dallo schermo non si disegna: dentro un'altra pagina l'isola continuava a girare anche dopo averla passata.
    let inVista = true; const vista = new IntersectionObserver(([e]) => { if (e.isIntersecting === inVista) return; inVista = e.isIntersecting; cancelAnimationFrame(id); if (inVista && !fermo) { resa.prima = performance.now(); id = requestAnimationFrame(passo); } }); vista.observe(dove);
    // Sul telefono 30 fotogrammi: fluido uguale, e non scalda.
    const minimo = telefono ? 30 : 11.5, tardi = telefono ? 42 : 21;
    const passo = () => {
      if (fermo || !inVista) return; id = requestAnimationFrame(passo);
      // Oltre i 60-80 fotogrammi non si vede differenza, e la scheda video scalda per niente.
      const ades = performance.now(), da = ades - resa.prima; if (da < minimo) return; resa.prima = ades;
      // Dentro un'altra pagina il fuoco non c'è finché non si tocca: lì basta che si veda.
      if (da < 200 && (document.hasFocus() || window.self !== window.top)) {
        // Conta quanti fotogrammi sono lenti, non quanto: uno scatto isolato non vuol dire che la scheda non ce la fa.
        // I primi secondi non contano (si sta ancora caricando), e quando torna veloce si risale: una volta scesa, prima restava sgranata per sempre.
        if (ades > (telefono ? 5_000 : 14_000) && da > tardi) resa.somma++; if (++resa.n >= (telefono ? 60 : 120)) { if (resa.somma > (telefono ? 30 : 70) && resa.l < 3) { qualita(resa.l + 1); resa.bene = 0; } else if (resa.somma < 6 && resa.l > 0 && !leggero && !telefono) { if (++resa.bene >= 4 + resa.salite * 10) { resa.bene = 0; resa.salite++; qualita(resa.l - 1); } } else resa.bene = 0; resa.somma = resa.n = 0; }
      }
      if (++resa.giro % LIVELLI[resa.l].ombre === 0) renderer.shadowMap.needsUpdate = true;
      const grezzo = orologio.getDelta(); saltato += grezzo; if (leggero && saltato < 0.09) return; const ritmo = vivo.current.rivedi || 1, dt = Math.min(0.06, saltato) * Math.min(1, ritmo), svelto = Math.min(0.06, saltato) * ritmo; saltato = 0; const t = orologio.elapsedTime;
      const { isola: is, sguardo: sg, stanze: st } = vivo.current;
      for (const [nome, w] of viventi) {
        const a = is.abitanti.find((x) => x.id === nome);
        if (nome === 'Architetto' && sg === 'io') { guido(w, dt); w.corpo.gruppo.visible = !vivo.current.occhi; w.corpo.gruppo.position.copy(w.pos).setY(mio.y + intorno.sopra(w.pos.x, w.pos.z)); w.corpo.gruppo.rotation.y = w.giro; w.corpo.anima({ t, dt, muove: w.muove }); continue; }
        if (!a) continue;
        w.corpo.gruppo.visible = true;
        const mosso = cammina(w, svelto), s = luogoDi(st, a.stanza);
        if (!mosso && !a.dorme) {
          // Si volta verso ciò che guarda, ma mai del tutto di spalle: la faccia si deve vedere.
          const q = a.verso && s ? nelMondo(s, a.verso.x, a.verso.z) : null, verso = Math.atan2(camera.position.x - w.pos.x, camera.position.z - w.pos.z), voluto = q ? Math.atan2(q.x - w.pos.x, q.z - w.pos.z) : verso + 0.25, d = Math.atan2(Math.sin(voluto - verso), Math.cos(voluto - verso));
          w.giro = gira(w.giro, verso + THREE.MathUtils.clamp(d, -0.95, 0.95), dt * 4);
        }
        if (a.dorme && !mosso) w.giro = gira(w.giro, 0, dt * 4);
        // Il libro in mano, dal tavolo allo scaffale; quando lo lascia, vola al suo posto.
        const tiene = a.porta?.fase === 'porta' ? a.porta : null; if (tiene && !w.tomo) { const o = tomo(tiene.c); o.position.set(0, w.corpo.alto * 0.42, 0.56); o.rotation.x = -0.5; w.corpo.gruppo.add(o); w.tomo = { o, m: tiene.m }; }
        if (!tiene && w.tomo) { const { o, m } = w.tomo, su = messi.get(m); w.tomo = undefined; const da = o.getWorldPosition(new THREE.Vector3()); scena.attach(o); if (su && su.gruppo.position.distanceTo(w.pos) < 3.2) voli.push({ o, da, a: su.gruppo.position.clone().setY(1.2), t: 0 }); else { scena.remove(o); butta(o); } }
        w.corpo.gruppo.position.copy(w.pos).setY(intorno.sopra(w.pos.x, w.pos.z)); w.corpo.gruppo.rotation.y = w.giro;
        const orb = nome === 'Orb', umore: Umore = orb ? (vivo.current.mood as Umore) : a.lavora ? 'energetic' : /compagnia|falò|musica|sta con/.test(a.fa) ? 'happy' : 'curious';
        w.corpo.anima({ t: t + w.colore.length, dt, muove: w.muove, umore, parla: Boolean(a.dice) || vivo.current.chiParla === nome, dorme: a.dorme && !mosso, lavora: a.lavora || Boolean(a.porta), legge: !a.porta && /legge|scrive|appunt|sfoglia|ricord/.test(a.fa) });
      }
      OCCHI.value = Boolean(vivo.current.relax) || (vivo.current.occhi && sg === 'io'); { const giu = Math.asin(THREE.MathUtils.clamp(-camera.getWorldDirection(new THREE.Vector3()).y, -1, 1)); for (const g of gusci.values()) regolaPareti(g.gruppo, camera.position, giu, dt); }
      if (micio.v) { cammina(micio.v, svelto); micio.v.corpo.gruppo.position.copy(micio.v.pos).setY(intorno.sopra(micio.v.pos.x, micio.v.pos.z)); micio.v.corpo.gruppo.rotation.y = micio.v.giro; micio.v.corpo.anima({ t, dt, muove: micio.v.muove, dorme: is.gatto.fa.startsWith('dorme') && micio.v.muove < 0.1 }); }
      for (const m of messi.values()) { const w = m.vivo; if (w.moto) muovi(w.moto, m.cosa, t, dt); if (w.gira) w.gira.rotation.y += dt * (m.cosa.kind === 'giradischi' ? 3 : 0.5); if (w.fuoco) { w.fuoco.scale.set(1 + Math.sin(t * 11) * 0.09, 1 + Math.sin(t * 8.3) * 0.16, 1 + Math.cos(t * 9.7) * 0.09); w.fuoco.rotation.y = t * 1.4; } if (w.galleggia) { w.galleggia.position.y += Math.sin(t * 2.4) * dt * 0.06; w.galleggia.rotation.y = Math.sin(t * 0.6) * 0.5; } if (w.acqua) w.acqua.scale.setScalar(1 + Math.sin(t * 1.3) * 0.006); }
      RAGGIO.opacity = intorno.buio * 0.2; for (const m of messi.values()) { const q = m.vivo.vortice; if (q) q.rotation.z -= dt * 0.8; if (m.vivo.lancio) decolla(m.vivo.lancio, m.gruppo, is.lavoro, ades); }
      sbuffi.passa(dt);
      for (const [id, m] of messi) if (m.vivo.stampa) {
        // La stampante: il foglio esce a scatti, si alza e si chiude in un libro.
        const f = m.vivo.stampa, a = is.abitanti.find((x) => x.porta?.fase === 'stampa' && x.oggetto === id), w = a && viventi.get(a.id), vicino = w && w.muove < 0.1; m.stampa = vicino ? (m.stampa ?? 0) + svelto : a ? m.stampa ?? 0 : 0; f.visible = Boolean(a) && m.stampa > 0.15; if (!f.visible) continue;
        const e = Math.min(1, m.stampa / 2.5), scatto = Math.min(1, Math.floor(e * 9) / 9 + Math.min(1, (e * 9 % 1) * 3) / 9), g = THREE.MathUtils.smoothstep(m.stampa, 2.6, 3.9); f.position.set(0.52, 0.868 + g * 0.3, -0.05 + scatto * 0.24 + g * 0.08); f.scale.set(1 - g * 0.12, 1 + g * 9, 1 - g * 0.08); f.rotation.set(g * 0.5, g * Math.PI * 2, 0); ((f as THREE.Mesh).material as THREE.MeshStandardMaterial).color.set('#ffffff').lerp(tinta.set(a!.porta!.c), THREE.MathUtils.smoothstep(g, 0.35, 0.9));
      }
      for (const q of [...voli]) { q.t += svelto / 0.7; const k = Math.min(1, q.t), e = k * k * (3 - 2 * k); q.o.position.lerpVectors(q.da, q.a, e); q.o.position.y += Math.sin(k * Math.PI) * 0.25; q.o.rotation.x = -0.5 * (1 - e); if (k >= 1) { scena.remove(q.o); butta(q.o); voli.splice(voli.indexOf(q), 1); } }
      for (const [g, t0] of nati) { const eta = (ades - t0) / 1000; if (eta > 0.55) { g.scale.setScalar(1); nati.delete(g); continue; } const k = spunta(eta); if ([...gusci.values()].some((x) => x.gruppo === g)) g.scale.set(1, Math.min(1, Math.max(0.01, k)), 1); else g.scale.setScalar(k); }
      if (vivo.current.piazza || mio.preso || fant.chiave) muoviFantasma();
      // Camera
      const seguito = vivo.current.rivedi ? (vivo.current.regia && vivo.current.regia !== '*' ? viventi.get(vivo.current.regia) ?? null : null) : sg === 'io' ? viventi.get('Architetto') : sg === 'orb' ? viventi.get('Orb') : null, prima = v.copy(controlli.target).clone();
      if (seguito) fuoco.copy(seguito.pos).setY(0.55); else if (muoviCamera) fuoco.copy(muoviCamera);
      controlli.enablePan = sg === 'libero';
      const io = daGliOcchi() ? viventi.get('Architetto') : null, rx = vivo.current.relax;
      const tetto = rx?.posto === 'camino' ? cella(seduta.pos) : io ? cella(io.pos) : null, coperta = tetto && !all_aperto(tetto) ? tetto.id : ''; if (coperta !== seduta.riparo) { seduta.riparo = coperta; intorno.riparo(coperta && tetto ? { x: tetto.gridX * PASSO, z: tetto.gridZ * PASSO } : null); }
      if (rx) {
        // Seduti: si respira appena, e lo sguardo segue piano il mouse.
        siedi(rx.posto); intorno.intimo = rx.posto === 'camino'; controlli.enabled = false; seduta.giro = THREE.MathUtils.damp(seduta.giro, -seduta.mx * 0.62, 1.6, dt); seduta.su = THREE.MathUtils.damp(seduta.su, -seduta.my * 0.24, 1.6, dt);
        const largo = camera.aspect < 1 ? 66 : 50; if (camera.fov !== largo) { camera.fov = largo; camera.near = 0.06; camera.updateProjectionMatrix(); } controlli.target.copy(seduta.mira);
        camera.position.copy(seduta.pos); camera.position.y += Math.sin(t * 0.9) * 0.008; camera.lookAt(seduta.mira); camera.rotation.order = 'YXZ'; const y = camera.rotation.y + seduta.giro + Math.sin(t * 0.17) * 0.018, x = camera.rotation.x + seduta.su + Math.sin(t * 0.23) * 0.009; camera.rotation.set(x, y, 0, 'YXZ');
      } else {
      intorno.intimo = false;
      if (Boolean(io) === controlli.enabled && !trascina) {
        // Si entra guardando dove guardava l'esploratore; si esce tornando dietro di lui.
        controlli.enabled = !io; if (io) { testa.giro = io.giro; testa.su = -0.08; } else inquadra = true;
        camera.fov = io ? vivo.current.passo.fov : 36; camera.near = io ? 0.06 : 0.2; camera.updateProjectionMatrix();
      }
      if (io) {
        // La corsa allarga appena la vista; il passo si sente ma non fa ballare lo schermo.
        testa.passo += dt * 9 * io.muove; controlli.target.copy(io.pos).setY(0.55);
        const largo = THREE.MathUtils.damp(camera.fov, vivo.current.passo.fov + (io.muove > 1.15 ? 7 : 0), 8, dt); if (Math.abs(largo - camera.fov) > 0.01) { camera.fov = largo; camera.updateProjectionMatrix(); }
        const g = vivo.current.passo, d = g.dondolio * Math.min(1, io.muove) * (mio.y > 0 ? 0 : 1), suolo = intorno.sopra(io.pos.x, io.pos.z);
        // Il terreno che sale non dà scatti, e quando si atterra le ginocchia si piegano un attimo.
        if (mio.y === 0 && corpo.aria > 0.05) corpo.botta = Math.min(0.16, corpo.aria * 0.13); corpo.aria = mio.y > 0 ? Math.max(corpo.aria, mio.y) : 0; corpo.botta = THREE.MathUtils.damp(corpo.botta, 0, 9, dt); corpo.suolo = Math.abs(corpo.suolo - suolo) > 0.7 ? suolo : THREE.MathUtils.damp(corpo.suolo, suolo, 14, dt); corpo.alto = THREE.MathUtils.damp(corpo.alto || g.altezza, g.altezza, 10, dt);
        const lato = Math.cos(testa.giro) * mio.vx - Math.sin(testa.giro) * mio.vz; corpo.piega = THREE.MathUtils.damp(corpo.piega, THREE.MathUtils.clamp(lato * 0.0035, -0.014, 0.014) * Math.min(1, g.dondolio), 7, dt);
        const fianco = Math.sin(testa.passo * 0.5) * 0.012 * d; camera.position.set(io.pos.x + Math.cos(testa.giro) * fianco, corpo.alto + mio.y + corpo.suolo + Math.sin(testa.passo) * 0.022 * d - corpo.botta, io.pos.z - Math.sin(testa.giro) * fianco); camera.rotation.set(testa.su, testa.giro + Math.PI, corpo.piega, 'YXZ');
      } else {
      if (inquadra && (seguito || sg === 'libero')) { controlli.target.copy(fuoco); camera.position.copy(fuoco).add(distacco(camera.aspect, sg === 'io').multiplyScalar(sg === 'io' ? vivo.current.passo.lontano : 1)); inquadra = false; }
      else if (seguito || muoviCamera) { const k = 1 - Math.exp(-dt * (sg === 'io' ? 7 : 2.4)); controlli.target.lerp(fuoco, k); camera.position.add(controlli.target.clone().sub(prima)); if (muoviCamera && controlli.target.distanceTo(fuoco) < 0.05) muoviCamera = null; }
      if (vivo.current.rivedi && vivo.current.regia) {
        // La regia: vicino a chi agisce, oppure abbastanza lontano da vedere tutto. Non fa mai scatti.
        const tutta = vivo.current.regia === '*', k = 1 - Math.exp(-dt * 1.5), d = tutta ? Math.min(95, intorno.raggio * 2.1) * Math.max(1, 1.5 / camera.aspect) : 13.5; if (tutta) { controlli.target.lerp(v.copy(intorno.centro).setY(0.5), k); muoviCamera = null; }
        const via = camera.position.clone().sub(controlli.target), ora = via.length(); camera.position.copy(controlli.target).add(via.normalize().multiplyScalar(THREE.MathUtils.lerp(ora, d, k)));
      }
      controlli.update();
      }
      }
      if (segno.visible && performance.now() > segno.userData.fino) segno.visible = false;
      const sm = vivo.current.roomMode === 'arrange' && vivo.current.scelto ? messi.get(vivo.current.scelto) : null; cerchio.visible = Boolean(sm) || Boolean(fant.gruppo && fant.s); if (fant.gruppo && fant.s) { const k = vivo.current.piazza?.kind ?? messi.get(mio.preso ?? '')?.cosa.kind; cerchio.position.set(fant.gruppo.position.x, 0.05, fant.gruppo.position.z); cerchio.scale.setScalar((voce(k)?.raggio ?? 36) * M); } else if (sm) { cerchio.position.set(sm.gruppo.position.x, 0.05, sm.gruppo.position.z); cerchio.scale.setScalar(raggio(sm.cosa) * M * 1.15 * (1 + Math.sin(t * 5) * 0.04)); }
      intorno.imposta(oraVista(rx && rx.luce !== 'vera' ? rx.luce : is.ora, is.adesso ? new Date(is.adesso) : undefined), rx?.piove ? 'pioggia' : is.meteo); intorno.passa(dt, t, controlli.target, renderer, is.fenomeno?.tipo);
      lento += dt; if (lento > 0.35) { lento = 0; ogniTanto(); }
      for (const l of luci) if (l.userData.forza) l.intensity = l.userData.forza * (0.25 + intorno.buio * 0.95) * (l.userData.fuoco ? 0.88 + Math.sin(t * 12) * 0.07 + Math.sin(t * 19) * 0.05 : 1); else l.intensity = 0;
      renderer.render(scena, camera);
      const W = dove.clientWidth, H = dove.clientHeight;
      for (const [nome, w] of viventi) { const el = etichette.current[nome]; if (!el) continue; v.copy(w.pos).setY(w.corpo.alto + (nome === 'Architetto' ? mio.y : 0) + intorno.sopra(w.pos.x, w.pos.z)).project(camera); const fuoriV = v.z > 1 || Math.abs(v.x) > 1.15 || Math.abs(v.y) > 1.2 || w.corpo.gruppo.userData.coperto; el.style.opacity = fuoriV ? '0' : '1'; const l = Number(el.dataset.l) || 0, alto = Number(el.dataset.a) || 0, x = ((v.x + 1) / 2) * W, y = ((1 - v.y) / 2) * H;
        // Un fumetto lungo non deve uscire dallo schermo: si sposta quanto basta per leggerlo.
        el.style.transform = `translate(-50%,-100%) translate(${alto > 40 ? THREE.MathUtils.clamp(x, l / 2 + 8, Math.max(l / 2 + 8, W - l / 2 - 8)) : x}px,${alto > 40 ? THREE.MathUtils.clamp(y, alto + 8, H - 8) : y}px)`; }
    };
    const guido = (w: Vivente, dt: number) => {
      // In prima persona le frecce di lato girano la testa: si gioca anche senza mouse.
      const testaTasti = daGliOcchi(); if (testaTasti) testa.giro += ((tasti.has('arrowleft') ? 1 : 0) - (tasti.has('arrowright') ? 1 : 0)) * dt * 2.4;
      let x = (tasti.has('d') || (!testaTasti && tasti.has('arrowright')) ? 1 : 0) - (tasti.has('a') || (!testaTasti && tasti.has('arrowleft')) ? 1 : 0) + leva.x, y = (tasti.has('w') || tasti.has('arrowup') ? 1 : 0) - (tasti.has('s') || tasti.has('arrowdown') ? 1 : 0) + leva.y;
      if (mio.y > 0 || mio.salto > 0) { mio.y = Math.max(0, mio.y + mio.salto * dt); mio.salto -= 10 * dt; if (mio.y === 0) mio.salto = 0; }
      const n = Math.hypot(x, y);
      if (n > 0.12 || Math.hypot(mio.vx, mio.vz) > 0.06) {
        if (n > 0.12) { w.strada = []; mio.arrivo = null; } const k = n > 0.12 ? Math.min(1, n) / n : 0; x *= k; y *= k;
        const az = daGliOcchi() ? testa.giro + Math.PI : Math.atan2(camera.position.x - controlli.target.x, camera.position.z - controlli.target.z), corre = tasti.has('shift') && n > 0.12, vel = vivo.current.passo.velocita * (corre ? vivo.current.passo.corsa : 1);
        // Parte e si ferma in un attimo, ma non di scatto: è questo che toglie la sensazione di scivolare o di incepparsi.
        const pronto = 1 - Math.exp(-dt * (n > 0.12 ? 13 : 17)); mio.vx += ((x * Math.cos(az) - y * Math.sin(az)) * vel - mio.vx) * pronto; mio.vz += ((-x * Math.sin(az) - y * Math.cos(az)) * vel - mio.vz) * pronto; const dx = mio.vx * dt, dz = mio.vz * dt;
        // Un asse per volta: contro un muro si scivola invece di piantarsi.
        const q = scosta({ x: w.pos.x + dx, z: w.pos.z + dz }); if (libero(q.x, w.pos.z)) w.pos.x = q.x; else mio.vx = 0; if (libero(w.pos.x, q.z)) w.pos.z = q.z; else mio.vz = 0;
        if (n > 0.12) w.giro = gira(w.giro, Math.atan2(dx, dz), dt * 12); w.muove = THREE.MathUtils.damp(w.muove, n > 0.12 ? (corre ? 1.5 : 1) : 0, 10, dt);
      } else if (!cammina(w, dt) && mio.arrivo) { const m = messi.get(mio.arrivo); if (m) w.giro = Math.atan2(m.gruppo.position.x - w.pos.x, m.gruppo.position.z - w.pos.z); azioni.current.apri(mio.arrivo); mio.arrivo = null; }
    };
    const ogniTanto = () => {
      const { sguardo: sg, isola: is, stanze: st } = vivo.current;
      // Le luci vere sono poche: vanno agli oggetti accesi più vicini a ciò che si guarda.
      const acc = [...messi.values()].filter((m) => m.vivo.luce && (!m.vivo.luce.notte || intorno.buio > 0.3)).sort((a, b) => a.gruppo.position.distanceTo(controlli.target) - b.gruppo.position.distanceTo(controlli.target));
      luci.forEach((l, i) => { const m = i < LIVELLI[resa.l].luci ? acc[i] : undefined;  l.userData.forza = m?.vivo.luce?.forza ?? 0; if (m) { const q = m.vivo.luce!; const g = m.gruppo.rotation.y; l.position.set(m.gruppo.position.x + q.x * Math.cos(g) + q.z * Math.sin(g), q.y, m.gruppo.position.z - q.x * Math.sin(g) + q.z * Math.cos(g)); l.color.set(q.colore); l.userData.fuoco = m.cosa.kind === 'falo' || m.cosa.kind === 'camino'; } });
      const seg = sg === 'io' ? viventi.get('Architetto') : sg === 'orb' ? viventi.get('Orb') : null, s = cella(seg?.pos ?? controlli.target); if (s && s.id !== vivo.current.activeRoomId) setActiveRoomId(s.id);
      const io = sg === 'io' ? viventi.get('Architetto') : null; let q: Vicino | null = null;
      if (io) {
        let meglio = 99;
        for (const [nome, w] of viventi) if (nome !== 'Architetto') { const d = w.pos.distanceTo(io.pos); if (d < 1.5 && d < meglio) { meglio = d; q = { tipo: 'chi', id: nome, nome: `Parla con ${nome}` }; } }
        for (const [k, m] of messi) { const usi = m.cosa.kind ? voce(m.cosa.kind)?.usi ?? [] : [{ nome: 'Usa' }]; if (!usi.length) continue; const d = m.gruppo.position.distanceTo(io.pos) - raggio(m.cosa) * M; if (d < 0.75 && d + 0.5 < meglio) { meglio = d + 0.5; q = { tipo: 'cosa', id: k, nome: usi.length === 1 && m.cosa.kind ? usi[0].nome : m.cosa.name ?? voce(m.cosa.kind)?.nome ?? 'Usa' }; } }
        const cx = Math.round(io.pos.x / PASSO), cz = Math.round(io.pos.z / PASSO), qui = cella(io.pos) ?? { id: `terra:${cx},${cz}`, gridX: cx, gridZ: cz }, pos = `${qui.id},${Math.round((io.pos.x - qui.gridX * PASSO) / M)},${Math.round((io.pos.z - qui.gridZ * PASSO) / M)}`;
        if ((pos !== mio.ultimo && Date.now() - mio.inviato > 450) || Date.now() - mio.inviato > 8000) { mio.ultimo = pos; mio.inviato = Date.now(); const x = Math.round((io.pos.x - qui.gridX * PASSO) / M), z = Math.round((io.pos.z - qui.gridZ * PASSO) / M), stanza = qui.id; void fetch('/api/mondo/passo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Orb-Architetto': '1' }, body: JSON.stringify({ stanza, x, z }) }).catch(() => {}); }
      }
      if (io && daGliOcchi()) {
        // In prima persona conta ciò che si ha davanti, non ciò che è più vicino alle spalle.
        raggioMouse.setFromCamera(punta.set(0, 0), camera); const chi = gente(), w = chi ? viventi.get(chi) : null, h = raggioMouse.intersectObjects([...mondo.children], true)[0], m = h?.object.userData.oggetto && h.distance < 3.4 ? messi.get(h.object.userData.oggetto) : null;
        const usi = m ? (m.cosa.kind ? voce(m.cosa.kind)?.usi ?? [] : [{ nome: 'Usa' }]) : [];
        q = chi && w && w.pos.distanceTo(io.pos) < 3.2 && (!h || h.distance > w.pos.distanceTo(io.pos) - 0.7) ? { tipo: 'chi', id: chi, nome: `Parla con ${chi}` } : m && usi.length ? { tipo: 'cosa', id: idDi(m.cosa), nome: usi.length === 1 && m.cosa.kind ? usi[0].nome : m.cosa.name ?? voce(m.cosa.kind)?.nome ?? 'Usa' } : null;
      }
      for (const el of Object.values(etichette.current)) if (el) { el.dataset.l = String(el.offsetWidth); el.dataset.a = String(el.offsetHeight); }
      // Con i muri interi il nome di chi sta in un'altra stanza non deve passare attraverso.
      for (const [nome, w] of viventi) { let coperto = false; if (io && daGliOcchi() && nome !== 'Architetto') { const da = camera.position, verso = v.copy(w.pos).setY(0.9).sub(da), lungo = verso.length(); raggioMouse.set(da, verso.normalize()); const h = raggioMouse.intersectObjects(mondo.children, true)[0]; coperto = lungo > 16 || Boolean(h && h.distance < lungo - 0.3); } w.corpo.gruppo.userData.coperto = coperto; }
      const p = vivo.current.vicino; if (p?.id !== q?.id || p?.nome !== q?.nome) setVicino(q);
      void is;
    };
    qualita(resa.l);
    // Le scritte sui tabelloni aspettano i loro caratteri: senza, resterebbero quelle di riserva.
    if (!caratteri.pronti) void Promise.all(CARATTERI.map((q) => document.fonts.load(q))).catch(() => {}).then(() => { caratteri.pronti = true; if (!fermo) aggiornaStanze(); });
    id = requestAnimationFrame(passo);
    return {
      aggiornaStanze, aggiornaGente, aggiornaCantiere, leva, inquadra: () => { inquadra = true; }, guarda: (s: Stanza) => { muoviCamera = new THREE.Vector3(s.gridX * PASSO, 0.55, s.gridZ * PASSO); },
      viaggia: (s: Stanza) => { const io = viventi.get('Architetto'); if (io) { const p = postoLibero(s, 14, raggio) ?? { x: 0, z: 150 }; incammina(io, vivo.current.stanze, s.id, p.x, p.z); io.vel = Math.max(3.4, io.vel); mio.arrivo = null; } },
      salta: () => { if (mio.y <= 0) mio.salto = Math.sqrt(20 * vivo.current.passo.salto); }, aggancia,
      spegni: () => { fermo = true; cancelAnimationFrame(id); vista.disconnect(); ro.disconnect(); window.removeEventListener('pointermove', suMuovi); window.removeEventListener('pointermove', suGuarda); window.removeEventListener('pointerup', suSu); window.removeEventListener('keydown', suTasto); window.removeEventListener('keyup', viaTasto); window.removeEventListener('blur', viaTutti); document.removeEventListener('pointerlockchange', suAggancio); controlli.dispose(); butta(scena); renderer.dispose(); renderer.forceContextLoss(); },
    };
  }
  const coloreOrb = useRef(activeCharacter.colorTheme.primary); coloreOrb.current = activeCharacter.colorTheme.primary;

  useEffect(() => { if (!posto.current) return; const m = motore.current = accendi(posto.current); m.aggiornaStanze(); m.aggiornaGente(); return () => { motore.current = null; m.spegni(); }; }, []);
  useEffect(() => { motore.current?.aggiornaStanze(); }, [rooms, isola.cronaca, isola.musica, isola.terreno, isola.natura, isola.libri?.length, isola.libri?.at(-1)?.f, occhi, sguardo, lab.modelli, Boolean(relax)]);
  const fuocoDi = relax && relax.posto !== 'mare' ? conFuoco(relax.posto)?.id ?? '' : '';
  const seduti = useRef('');
  useEffect(() => { const t = window.setTimeout(() => { if (seduti.current !== fuocoDi) { seduti.current = fuocoDi; compagnia(fuocoDi); } }, 250); return () => window.clearTimeout(t); }, [fuocoDi]);
  useEffect(() => { const via = () => { if (seduti.current) { seduti.current = ''; compagnia(''); } }; window.addEventListener('pagehide', via); return () => { window.removeEventListener('pagehide', via); via(); }; }, []);
  useEffect(() => { motore.current?.aggiornaCantiere(); }, [cantiere?.cosa, rooms, isola.terreno]);
  useEffect(() => { motore.current?.aggiornaGente(); }, [rooms, isola, sguardo, activeCharacter]);
  useEffect(() => { if (sguardo !== 'libero') motore.current?.inquadra(); setVicino(null); setScheda(null); }, [sguardo]);
  // Le finestre hanno bisogno del puntatore: si sgancia il mouse finché sono aperte.
  useEffect(() => { if (scheda || parlaCon || !occhi || sguardo !== 'io') document.exitPointerLock?.(); }, [scheda, parlaCon, occhi, sguardo]);
  useEffect(() => { if (resetCameraKey) motore.current?.inquadra(); }, [resetCameraKey]);
  useEffect(() => { if (roomMode !== 'arrange') { setScelto(null); setRuspa(false); setPiazza(null); setCantiere(null); } }, [roomMode]);
  useEffect(() => { if (piazza) { setScelto(null); setRuspa(false); setCantiere(null); } }, [piazza]);
  useEffect(() => { if (cantiere) { setScelto(null); setRuspa(false); setPiazza(null); if (sguardo === 'io') setSguardo('libero'); } }, [cantiere?.cosa]);
  useEffect(() => { try { localStorage.setItem('orb-passo', JSON.stringify(passo)); } catch { /* resta per questa volta */ } motore.current?.inquadra(); }, [passo]);

  const gira = (id: string) => setRooms((prev) => prev.map((s) => ({ ...s, furniture: s.furniture.map((f) => (f.instanceId === id ? { ...f, rotDeg: (f.rotDeg + 45) % 360 } : f)), builtObjects: s.builtObjects.map((b) => (b.id === id ? { ...b, rotDeg: (b.rotDeg + 45) % 360 } : b)) })));
  const abitanti = useMemo<Abitante[]>(() => (sguardo === 'io' && !isola.abitanti.some((a) => a.id === 'Architetto') ? [...isola.abitanti, { id: 'Architetto', nome: 'Tu' } as Abitante] : isola.abitanti), [isola.abitanti, sguardo]);
  // Suonato un campanello, appena arriva ci si parla: senza doverlo rincorrere.
  const suonati = useRef<number | null>(null);
  useEffect(() => { const u = isola.abitanti.reduce((p, a) => ((a.chiamato ?? 0) > (p?.chiamato ?? 0) ? a : p), undefined as Abitante | undefined), t = u?.chiamato ?? 0; if (suonati.current !== null && t > suonati.current && u && !rivedi && !(lab as { inPagina?: boolean }).inPagina) { const id = u.id; window.setTimeout(() => setParlaCon(id), 900); } if (isola.versione) suonati.current = Math.max(suonati.current ?? 0, t); }, [isola.abitanti]);
  const s = trova(scheda?.id), sel = trova(scelto);
  return (
    <div ref={tutto} className={`${relax ? 'fixed inset-0 z-[80]' : 'relative h-full w-full'} select-none overflow-hidden bg-slate-900`}>
      <div ref={posto} className="h-full w-full" />
      <div className={`pointer-events-none absolute inset-0 overflow-hidden ${relax ? 'hidden' : ''}`}>
        {abitanti.map((a) => {
          const orb = a.id === 'Orb', detto = orb ? speech || a.dice?.testo : a.dice?.testo;
          return (
            <div key={a.id} ref={(el) => { etichette.current[a.id] = el; }} className="absolute left-0 top-0 flex flex-col items-center gap-1 will-change-transform" style={{ opacity: 0 }}>
              {a.id === 'Architetto' && occhi ? null : <>
              {(detto || pensano.includes(a.id)) && <div className={`entra relative w-max rounded-2xl bg-white text-[13px] leading-snug text-[#2a2520] shadow-lg ${(detto?.length ?? 0) > 160 ? 'max-w-[380px]' : 'max-w-[260px]'}`}>{detto && !(pensano.includes(a.id) && a.id !== 'Orb') ? <button type="button" title={a.id === 'Architetto' ? undefined : 'Apri la conversazione'} onClick={() => a.id !== 'Architetto' && setParlaCon(a.id)} className="pointer-events-auto block max-h-[230px] w-full select-text overflow-y-auto whitespace-pre-line px-3.5 py-2 text-left cursor-pointer">{semplice(detto)}</button> : <span role="status" aria-label={`${a.nome} ci pensa`} className="flex gap-1 px-3.5 py-3">{[0, 1, 2].map((i) => <i key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#b3a897]" style={{ animationDelay: `${i * 130}ms` }} />)}</span>}<span className="absolute -bottom-1 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 bg-white" /></div>}
              <span className="whitespace-nowrap rounded-full bg-black/45 px-2 py-0.5 text-[11px] font-semibold text-white">{a.id === 'Architetto' ? 'Tu' : a.nome}{a.dorme ? ' · zzz' : ''}</span></>}
            </div>
          );
        })}
      </div>
      {relax && <Rilassati relax={relax} posti={posti} onCambia={setRelax} onEsci={() => setRelax(null)} />}
      {!relax && !rivedi && <Hud onRilassati={siediti} accanto={accanto && !intero} intero={intero} onIntero={schermo} occhi={occhi} agganciato={agganciato} passo={passo} onPasso={setPasso} regola={regolaPasso} onRegola={setRegolaPasso} onOcchi={() => { (document.activeElement as HTMLElement | null)?.blur(); if (!occhi) motore.current?.aggancia(); setOcchi((o) => !o); }} stanze={stanze} vicino={vicino} sopra={sopra} onVicino={() => azioni.current.usaVicino()} onLeva={(x, y) => { if (motore.current) { motore.current.leva.x = x; motore.current.leva.y = y; } }} onSalta={() => motore.current?.salta()}
        onLuogo={(q) => { if (sguardo === 'io') motore.current?.viaggia(q); else { setSguardo('libero'); window.setTimeout(() => motore.current?.guarda(q), 30); setActiveRoomId(q.id); } }}
        scheda={s ? { cosa: s.c, stanza: s.s } : null} onChiudi={() => setScheda(null)} onUsa={async (uso, testo) => { if (!s) return; setScheda(null); if (uso === 'rilassati') siediti(); else if (s.c.kind) await usaCosa({ oggetto: idDi(s.c), uso, testo }); else if (s.c.scriptPath || s.c.author === 'user') await handleInteractBuiltObject(s.c as never); else await usaCosa({ oggetto: idDi(s.c) }); }}
        parlaCon={parlaCon} onParla={setParlaCon} ruspa={ruspa} onRuspa={() => { setScelto(null); setCantiere(null); setRuspa((r) => !r); }} onArreda={() => setRoomMode((m) => (m === 'arrange' ? 'interact' : 'arrange'))} onCentra={() => { if (sguardo === 'libero') setSguardo('orb'); motore.current?.inquadra(); }}
        scelto={sel ? { nome: sel.c.name ?? voce(sel.c.kind)?.nome ?? '', modifica: !sel.c.kind, copia: sel.c.kind ? () => setPiazza({ kind: sel.c.kind, rotDeg: sel.c.rotDeg }) : undefined, gira: () => gira(idDi(sel.c)), togli: () => { setScelto(null); void faiMondo('togli', { oggetto: idDi(sel.c) }); }, apri: () => handleEditBuiltObject(sel.c as never) } : scelto?.startsWith('natura:') ? { nome: 'Pianta o pietra', modifica: false, copia: undefined, gira: () => {}, ferma: true, togli: () => azioni.current.demolisci(scelto), apri: () => {} } : null} />}
      {!relax && customObjects.length > 0 && <div className="pointer-events-none absolute bottom-16 left-3 flex gap-1.5">{customObjects.slice(-4).map((o) => <img key={o.id} alt={o.name} title={o.name} src={`data:image/svg+xml;utf8,${encodeURIComponent(o.svg)}`} className="h-9 w-9 rounded-lg bg-black/30 p-1" />)}</div>}
    </div>
  );
}
