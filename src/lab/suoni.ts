/**
 * I suoni del Rifugio, generati al momento: niente file da scaricare, niente ripetizioni che si notano.
 * Ogni voce è un piccolo strumento con il suo volume. `accendi` lavora su qualunque contesto audio, anche uno che non suona:
 * così si possono misurare senza ascoltarli.
 */
export type Voce = 'fuoco' | 'pioggia' | 'mare' | 'notte' | 'fusa' | 'musica';
export const VOCI: Array<[Voce, string]> = [['fuoco', 'Fuoco'], ['pioggia', 'Pioggia'], ['mare', 'Mare'], ['notte', 'Grilli'], ['fusa', 'Fusa'], ['musica', 'Musica']];
export type Volumi = Record<Voce, number>;
export const VOLUMI: Volumi = { fuoco: 0.6, pioggia: 0, mare: 0.25, notte: 0, fusa: 0, musica: 0.35 };

const caso = (a: number, b: number) => a + Math.random() * (b - a);
/** Rumore bruno o rosa, senza giuntura: la coda si fonde con l'inizio. */
function rumore(c: BaseAudioContext, tipo: 'bruno' | 'rosa', secondi = 7): AudioBuffer {
  const n = Math.floor(c.sampleRate * secondi), f = Math.floor(c.sampleRate * 0.5), b = c.createBuffer(2, n, c.sampleRate);
  for (let k = 0; k < 2; k++) {
    const d = b.getChannelData(k), t = new Float32Array(n + f); let u = 0, b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < n + f; i++) { const w = Math.random() * 2 - 1; if (tipo === 'bruno') { u = (u + 0.02 * w) / 1.02; t[i] = u * 3.2; } else { b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; t[i] = (b0 + b1 + b2 + w * 0.1848) * 0.16; } }
    for (let i = 0; i < n; i++) { const s = i < f ? i / f : 1; d[i] = t[i] * Math.sqrt(s) + (i < f ? t[n + i] * Math.sqrt(1 - s) : 0); }
  }
  return b;
}
const filtro = (c: BaseAudioContext, type: BiquadFilterType, f: number, q = 0.7) => { const x = c.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; return x; };
const vol = (c: BaseAudioContext, v: number) => { const g = c.createGain(); g.gain.value = v; return g; };
type Strumento = { esce: GainNode; /** Mette in fila ciò che deve succedere fino a quel momento. */ fino?: (t: number) => void };

function giro(c: BaseAudioContext, b: AudioBuffer, catena: AudioNode[], esce: AudioNode, velocita = 1) { const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = velocita; let u: AudioNode = s; for (const n of catena) { u.connect(n); u = n; } u.connect(esce); s.start(0, Math.random() * 5); return s; }
/** Un'onda lenta che muove un parametro: è ciò che fa respirare i suoni. */
function onda(c: BaseAudioContext, p: AudioParam, hz: number, quanto: number) { const o = c.createOscillator(), g = vol(c, quanto); o.frequency.value = hz; o.connect(g).connect(p); o.start(); }

function fuoco(c: BaseAudioContext, bruno: AudioBuffer, rosa: AudioBuffer): Strumento {
  const esce = vol(c, 1), letto = vol(c, 0.5); giro(c, bruno, [filtro(c, 'lowpass', 420), letto], esce); onda(c, letto.gain, 0.23, 0.12); onda(c, letto.gain, 0.71, 0.07); giro(c, rosa, [filtro(c, 'bandpass', 900, 0.4), vol(c, 0.05)], esce, 0.7);
  let t = 0.3; return { esce, fino: (a) => { while (t < a) {
    // Uno scoppiettio: a volte uno solo, a volte una manciata.
    for (let i = Math.random() < 0.25 ? 4 : 1; i > 0; i--) { const s = c.createBufferSource(), f = filtro(c, 'bandpass', caso(1100, 4200), caso(1.5, 5)), g = c.createGain(), p = c.createStereoPanner(), k = t + (i - 1) * caso(0.015, 0.07), l = caso(0.012, 0.05); s.buffer = rosa; g.gain.setValueAtTime(0, k); g.gain.linearRampToValueAtTime(caso(0.25, 1.1) ** 2, k + 0.002); g.gain.exponentialRampToValueAtTime(0.0004, k + l); p.pan.value = caso(-0.5, 0.5); s.connect(f).connect(g).connect(p).connect(esce); s.start(k, caso(0, 5), l + 0.03); }
    t += caso(0.05, 0.75); } } };
}
function pioggia(c: BaseAudioContext, bruno: AudioBuffer, rosa: AudioBuffer): Strumento {
  const esce = vol(c, 1), g = vol(c, 0.42); giro(c, rosa, [filtro(c, 'highpass', 450), filtro(c, 'lowpass', 7200), g], esce); onda(c, g.gain, 0.07, 0.09); giro(c, bruno, [filtro(c, 'lowpass', 260), vol(c, 0.22)], esce);
  let t = 0.1; return { esce, fino: (a) => { while (t < a) { const o = c.createOscillator(), v = c.createGain(), p = c.createStereoPanner(), h = caso(900, 2600); o.frequency.setValueAtTime(h, t); o.frequency.exponentialRampToValueAtTime(h * 0.55, t + 0.05); v.gain.setValueAtTime(caso(0.004, 0.028), t); v.gain.exponentialRampToValueAtTime(0.0002, t + 0.06); p.pan.value = caso(-0.8, 0.8); o.connect(v).connect(p).connect(esce); o.start(t); o.stop(t + 0.07); t += caso(0.03, 0.22); } } };
}
function mare(c: BaseAudioContext, bruno: AudioBuffer, rosa: AudioBuffer): Strumento {
  const esce = vol(c, 1), risacca = vol(c, 0.32), f = filtro(c, 'lowpass', 620), schiuma = vol(c, 0.05); giro(c, bruno, [f, risacca], esce); giro(c, rosa, [filtro(c, 'highpass', 1500), schiuma], esce, 0.8);
  // Due ritmi che non coincidono mai: nessuna onda arriva uguale alla precedente.
  onda(c, risacca.gain, 0.095, 0.2); onda(c, risacca.gain, 0.061, 0.08); onda(c, f.frequency, 0.095, 300); onda(c, schiuma.gain, 0.095, 0.045); return { esce };
}
function notte(c: BaseAudioContext, _bruno: AudioBuffer, rosa: AudioBuffer): Strumento {
  const esce = vol(c, 1); giro(c, rosa, [filtro(c, 'bandpass', 500, 0.3), vol(c, 0.04)], esce, 0.6); const grilli = [[4150, -0.6, 0.9], [4480, 0.5, 1.35], [3890, 0.1, 2.1]].map(([hz, pan, ogni]) => ({ hz, pan, ogni, t: caso(0.1, 1) }));
  return { esce, fino: (a) => { for (const g of grilli) while (g.t < a) { const o = c.createOscillator(), v = vol(c, 0), p = c.createStereoPanner(); o.frequency.value = g.hz * caso(0.995, 1.005); p.pan.value = g.pan; for (let i = 0; i < 4; i++) { const k = g.t + i * 0.055; v.gain.setValueAtTime(0, k); v.gain.linearRampToValueAtTime(0.045, k + 0.012); v.gain.linearRampToValueAtTime(0, k + 0.042); } o.connect(v).connect(p).connect(esce); o.start(g.t); o.stop(g.t + 0.26); g.t += g.ogni * caso(0.8, 1.5); } } };
}
function fusa(c: BaseAudioContext, bruno: AudioBuffer): Strumento {
  const esce = vol(c, 1), am = vol(c, 0.5), fiato = vol(c, 0.6); giro(c, bruno, [filtro(c, 'lowpass', 340), filtro(c, 'highpass', 45), am, fiato], esce); const o = c.createOscillator(), g = vol(c, 0.5); o.type = 'triangle'; o.frequency.value = 25; o.connect(g).connect(am.gain); o.start(); onda(c, fiato.gain, 0.32, 0.38); return { esce };
}
/** Accordi larghi e lenti, qualche nota sopra, un basso che si sente appena. Non finisce e non si ripete mai uguale. */
function musica(c: BaseAudioContext, _b: AudioBuffer, rosa: AudioBuffer): Strumento {
  const esce = vol(c, 1), f = filtro(c, 'lowpass', 1500, 0.4), eco = c.createDelay(1.5), torna = vol(c, 0.34), bagnato = vol(c, 0.4); eco.delayTime.value = 0.64; f.connect(esce); f.connect(eco); eco.connect(torna).connect(eco); eco.connect(bagnato).connect(esce); giro(c, rosa, [filtro(c, 'highpass', 3000), vol(c, 0.012)], esce);
  const hz = (n: number) => 440 * 2 ** ((n - 69) / 12), ACCORDI = [[41, 60, 64, 67, 69], [40, 59, 62, 67, 71], [38, 57, 60, 65, 69], [43, 57, 59, 64, 65], [36, 55, 59, 62, 64], [45, 55, 60, 64, 67]], SCALA = [72, 74, 76, 79, 81, 84];
  const nota = (n: number, t: number, l: number, v: number, tipo: OscillatorType, pan = 0) => { const g = c.createGain(), p = c.createStereoPanner(); p.pan.value = pan; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.025); g.gain.exponentialRampToValueAtTime(v * 0.35, t + l * 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + l); for (const [m, k, d] of [[1, 1, 0], [2, 0.16, 3], [1, 0.5, -5]]) { const o = c.createOscillator(), q = vol(c, k); o.type = tipo; o.frequency.value = hz(n) * m; o.detune.value = d; o.connect(q).connect(g); o.start(t); o.stop(t + l + 0.05); } g.connect(p).connect(f); };
  let t = 0.4, i = 0; const B = 60 / 66; return { esce, fino: (a) => { while (t < a) {
    const [basso, ...acc] = ACCORDI[i % 4 === 3 && Math.random() < 0.4 ? 4 + Math.floor(Math.random() * 2) : i % 4]; nota(basso, t, B * 3.8, 0.16, 'sine'); if (Math.random() < 0.6) nota(basso + 7, t + B * 2.5, B * 1.4, 0.08, 'sine');
    for (const [k, n] of acc.entries()) { nota(n, t + k * 0.022 + caso(0, 0.012), B * 3.6, 0.05, 'triangle', (k - 1.5) * 0.25); if (Math.random() < 0.5) nota(n, t + B * 2.5 + k * 0.018, B * 1.3, 0.028, 'triangle', (k - 1.5) * 0.25); }
    for (let k = 0; k < 8; k++) if (Math.random() < 0.24) nota(SCALA[Math.floor(Math.random() * SCALA.length)], t + (k + (k % 2 ? 0.12 : 0)) * B / 2, caso(0.7, 1.8), caso(0.018, 0.045), 'sine', caso(-0.5, 0.5)); t += B * 4; i++; } } };
}
const FA: Record<Voce, (c: BaseAudioContext, bruno: AudioBuffer, rosa: AudioBuffer) => Strumento> = { fuoco, pioggia, mare, notte, fusa, musica };
/** Riporta tutti allo stesso volume percepito: a metà corsa nessuno copre gli altri. */
const PARI: Volumi = { fuoco: 1.5, pioggia: 1.2, mare: 1.7, notte: 5, fusa: 1.3, musica: 1.7 };

export type Suono = { volume: (v: Voce, x: number) => void; prepara: (fino: number) => void; esce: GainNode };
export function accendi(c: BaseAudioContext, v: Volumi, dopo: AudioNode = c.destination): Suono {
  const bruno = rumore(c, 'bruno'), rosa = rumore(c, 'rosa'), esce = vol(c, 0), tetto = c.createDynamicsCompressor(), su = {} as Record<Voce, { s: Strumento; g: GainNode }>; let pronto = 0; tetto.threshold.value = -20; tetto.ratio.value = 12; tetto.attack.value = 0.003; tetto.release.value = 0.3; esce.connect(tetto).connect(vol(c, 0.72)).connect(dopo);
  // Si entra piano: un suono che parte di colpo è l'opposto di ciò che serve qui.
  esce.gain.setValueAtTime(0, c.currentTime); esce.gain.linearRampToValueAtTime(0.9, c.currentTime + 2);
  const fai = (k: Voce) => su[k] ??= (() => { const s = FA[k](c, bruno, rosa), g = vol(c, 0); s.esce.connect(g).connect(esce); return { s, g }; })();
  const volume = (k: Voce, x: number) => { if (!x && !su[k]) return; const { g } = fai(k); g.gain.cancelScheduledValues(c.currentTime); g.gain.setTargetAtTime(x ** 1.6 * PARI[k], c.currentTime, 0.25); };
  for (const [k] of VOCI) volume(k, v[k]); return { esce, volume, prepara: (t) => { pronto = Math.max(pronto, t); for (const x of Object.values(su)) x.s.fino?.(pronto); } };
}
/** Tre note di campanella, morbide: è finito il tempo, o qualcuno ha bisogno di te. */
export function campanella(c: BaseAudioContext, t = c.currentTime, dopo: AudioNode = c.destination) { for (const [i, h] of [659.3, 830.6, 987.8].entries()) for (const [m, v] of [[1, 0.075], [2.76, 0.016]]) { const o = c.createOscillator(), g = c.createGain(), k = t + i * 0.24; o.frequency.value = h * m; g.gain.setValueAtTime(0.0001, k); g.gain.exponentialRampToValueAtTime(v, k + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, k + 2.2); o.connect(g).connect(dopo); o.start(k); o.stop(k + 2.3); } }

/** Il suono vero, acceso da un clic e spento con dolcezza. */
export function rifugioSonoro() {
  let c: AudioContext | null = null, s: Suono | null = null, timer = 0;
  return {
    parti(v: Volumi) { if (c) return; c = new AudioContext(); void c.resume().catch(() => {}); s = accendi(c, v); const giro = () => { if (c && s) s.prepara(c.currentTime + 2.5); }; giro(); timer = window.setInterval(giro, 700); },
    volume(k: Voce, x: number) { s?.volume(k, x); s?.prepara((c?.currentTime ?? 0) + 2.5); },
    avvisa() { if (c) campanella(c, c.currentTime + 0.05); },
    ferma() { const via = c; if (!via || !s) return; window.clearInterval(timer); s.esce.gain.cancelScheduledValues(via.currentTime); s.esce.gain.setTargetAtTime(0, via.currentTime, 0.35); c = null; s = null; window.setTimeout(() => void via.close().catch(() => {}), 1500); },
  };
}
