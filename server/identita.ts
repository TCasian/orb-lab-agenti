import { guidaOggetti } from '../src/mondo/modelli.ts';
import fs from 'fs';
import path from 'path';
import { cartellaDi, leggiProgetti, percorsoIn, progettoAttivo, STANZA_DIR, stanzaIn } from './config.ts';
import { affidaClaude, missioneDi, svegliaMissione } from './missioni.ts';
import { legami, mondo, type Mondo } from './mondo.ts';
import { cartellaOspite, invitati, ponteSpento, svegliaPonte, vecchioPonte } from './ospiti.ts';
import { vita } from './vita.ts';

/**
 * Chi è ognuno: una stanza sua con il suo letto, e due file (chi-sono.md, diario.md).
 *
 * Le mura, il letto e i file vuoti li mette il programma, senza chiamare modelli: così ci sono sempre. Il
 * resto (come arredarla, che cosa scrivere di sé) lo decide chi ci vive, una volta sola. Un Claude non ha
 * memoria fra una risposta e l'altra: ciò che ha scritto di sé glielo ridà Orb insieme al messaggio.
 * Chi è spento, o ha finito i messaggi, dorme nel suo letto; quando torna riprende da dov'era.
 */
const DA_SCRIVERE = '(ancora da scrivere)';
const FERMA_MS = 10 * 60_000;
export const cartellaDiChi = (nome: string) => (nome === 'Orb' ? 'vault' : cartellaOspite(nome));
const leggi = (f: string) => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };
const suo = (nome: string, file: string, stanza = STANZA_DIR) => path.join(stanza, cartellaDiChi(nome), file);

/** I file di una persona in questo progetto. Da un altro progetto non arriva niente, nemmeno il carattere. */
function fileDi(nome: string) {
  fs.mkdirSync(path.join(STANZA_DIR, cartellaDiChi(nome)), { recursive: true });
  const metti = (f: string, testo: string) => { try { fs.writeFileSync(suo(nome, f), testo, { encoding: 'utf8', flag: 'wx' }); } catch { /* ce l'ha già */ } };
  metti('chi-sono.md', `# Chi sono\n\nMi chiamo ${nome}. ${DA_SCRIVERE}\n`);
  metti('diario.md', `# Diario di ${nome}\n\n- ${new Date().toLocaleDateString('it-IT')}: arrivo sull'isola.\n`);
}
/** Alla prima volta su un'isola. Se poi l'Architetto demolisce la stanza, non ricompare da sola. */
function nasci(m: Mondo, nome: string) {
  const k = `nato:${nome}`, q = `qui:${nome}`; if (m.s.ultimi[k] && nome === 'Orb') return;
  if (!m.s.ultimi[q] || !fs.existsSync(suo(nome, 'chi-sono.md'))) { try { fileDi(nome); } catch { return; } m.s.ultimi[q] = Date.now(); }
  // La stanza di un Claude aspetta il sì dell'Architetto.
  if (nome !== 'Orb') return;
  if (m.camera(nome)) m.s.ultimi[k] = Date.now();
}
export const daScrivere = (nome: string) => leggi(suo(nome, 'chi-sono.md')).includes(DA_SCRIVERE);

/** Per la pagina: chi è, cosa gli è successo, dove sta. */
export function schedaDi(nome: string) { return { io: leggi(suo(nome, 'chi-sono.md')), diario: leggi(suo(nome, 'diario.md')).slice(-3000), cartella: cartellaDiChi(nome), stanza: mondo()?.s.stanze.find((s) => s.di === nome)?.name ?? '' }; }
export function riscrivi(nome: string, testo: string) { fileDi(nome); fs.writeFileSync(suo(nome, 'chi-sono.md'), testo.trim().slice(0, 6000) + '\n', 'utf8'); }
/** Una stanza a chi non ce l'ha più: la chiede l'Architetto. */
export function dagliStanza(nome: string) { const m = mondo(); if (!m) throw new Error("l'isola non c'è"); fileDi(nome); if (!m.camera(nome)) throw new Error("sull'isola non c'è più posto: demolisci qualcosa"); m.s.ultimi[`nato:${nome}`] = Date.now(); m.cambia(); }

/** Cosa ha deciso l'Architetto per la casa di un Claude in questo progetto: 1 sì, 2 no. */
const casaDi = (nome: string) => ({ 1: 'sì', 2: 'no' } as const)[mondo()?.s.ultimi[`casa:${nome}`] as 1 | 2];
const decidiCasa = (nome: string, casa: 'sì' | 'no') => { const m = mondo(); if (m) { m.s.ultimi[`casa:${nome}`] = casa === 'sì' ? 1 : 2; m.cambia(); } };
/** Da chiedere all'Architetto: è nuovo, non ha ancora detto chi è, e nessuno ha deciso. */
export const chiedeCasa = (nome: string) => !casaDi(nome) && Boolean(mondo()?.s.ultimi[`qui:${nome}`]) && daScrivere(nome);
export function niente(nome: string) { decidiCasa(nome, 'no'); }
/** Farsi casa: parte solo quando l'Architetto dice di sì, e usa fino a tre messaggi del suo account. */
export function faiCasa(nome: string): string {
  const m = mondo(); if (!m) throw new Error("l'isola non c'è");
  const prima = missioneDi(nome); if (prima?.stato === 'al lavoro') throw new Error(`${nome} sta lavorando a un'altra missione: riprova quando ha finito`);
  if (prima?.stato === 'in pausa' && prima.da !== 'Isola') throw new Error(`${nome} ha una missione in pausa: falla finire o dagliene un'altra, poi riprova`);
  if (!invitati().some((o) => o.nome === nome && o.ponte)) throw new Error(`il ponte di ${nome} è spento: accendilo, poi riprova`);
  decidiCasa(nome, 'sì'); dagliStanza(nome);
  const stanza = m.s.stanze.find((s) => s.di === nome), scrive = !vecchioPonte(nome) && daScrivere(nome);
  const r = affidaClaude(nome, [
    'Sei appena arrivato e qui resterai: questa è casa tua.',
    stanza ? `La tua stanza è "${stanza.name}", con il tuo letto. Esiste già: non costruirne un'altra. Lavoraci con costruisci, dove = il suo nome: oggetto "muri", oggetto "pavimento", poi due o tre oggetti. Non toccare le stanze degli altri.\n${guidaCasa(nome)}` : '',
    scrive ? 'Poi riscrivi per intero il tuo file chi-sono.md con parole tue: carattere, cosa ti piace, come lavori, cosa vuoi fare qui. Al massimo 8 righe: te lo rileggerò a ogni messaggio, perché tu non ricordi niente da solo.' : '',
  ].filter(Boolean).join('\n'), 'Isola', 3);
  if (!/ha ricevuto la missione/.test(r)) throw new Error(r.replace(/^NON AFFIDATO: /, '')); return r;
}

/** Punti di partenza diversi: senza, i modelli arredano tutti allo stesso modo. */
const SPUNTI = ['la cabina di una barca', 'una serra piena di piante', 'un osservatorio per guardare le stelle', 'la bottega di un falegname', 'una sala da musica', 'un rifugio di montagna in pietra', 'lo studio di un pittore', 'una biblioteca silenziosa', 'il laboratorio di un inventore', 'una casa da tè', 'una grotta calda e buia', 'la stanza di un esploratore', 'un faro sul mare', 'una cucina di campagna'];
/** Le istruzioni per farsi la stanza. Si danno una volta sola, quando serve: non stanno in nessun altro messaggio. */
export function guidaCasa(nome: string): string {
  const m = mondo(); if (!m) return ''; const presi = new Set(Object.entries(m.s.ultimi).filter(([k]) => k.startsWith('spunto:')).map(([, v]) => v)), k = `spunto:${nome}`;
  if (!m.s.ultimi[k]) { const liberi = SPUNTI.map((_, i) => i + 1).filter((i) => !presi.has(i)); m.s.ultimi[k] = liberi[Math.floor(Math.random() * liberi.length)] ?? 1 + Math.floor(Math.random() * SPUNTI.length); m.cambia(); }
  const altre = m.s.stanze.filter((s) => s.di && s.di !== nome).slice(-4).map((s) => m.inPoche(s));
  return [`Falla tua, non a schema. Pensa prima a chi sei, poi scegli. Uno spunto, da prendere o cambiare: ${SPUNTI[m.s.ultimi[k] - 1]}.`, altre.length ? `Quelle degli altri, da non rifare: ${altre.join('. ')}.` : '', `Oggetti pronti: ${m.catalogo()}. Uno puoi anche disegnarlo tu: costruisci con un nome che non c'è, e la risposta spiega come.`, 'Gli esempi negli strumenti sono solo esempi: non copiarli.'].filter(Boolean).join('\n');
}
/** In chat gli si chiede di farsi la stanza e non ce l'ha ancora: riceve la guida insieme al messaggio, una volta. */
export function guidaSeServe(nome: string, testo: string): string {
  // Se nomina le isole, deve sapere quali ci sono: prima rispondeva che non ne esistevano altre.
  const isole = /(?<!\p{L})(isol\p{L}*|pont[ei]|esplor\p{L}*)(?!\p{L})/iu.test(testo) ? mondo()?.isoleInBreve() : ''; const oggetti = guidaOggetti(testo); return `${isole ? `\n[${isole}]` : ''}${oggetti ? `\n${oggetti}` : ''}${guidaStanza(nome, testo)}`;
}
function guidaStanza(nome: string, testo: string): string {
  const m = mondo(); if (!m || m.s.ultimi[`spunto:${nome}`] || m.s.stanze.some((s) => s.di === nome) || !/(?<!\p{L})(stanz[ae]|cas[ae]|camer[ae])(?!\p{L})/iu.test(testo) || !/(?<!\p{L})(cre|costru|fa|arred|personaliz)\p{L}*/iu.test(testo)) return '';
  return `\n[Se è della tua stanza che si parla: oggetto "casa" ne fa una sola, la tua, con il letto. ${guidaCasa(nome)}]`;
}

/** Il ponte si è appena acceso: si alza dal letto e riprende ciò che aveva lasciato. */
export function ponteAcceso(nome: string, id: string) {
  if (svegliaPonte(nome, id)) svegliaMissione(nome);
  const m = mondo(); if (m) nasci(m, nome);
}

/** Ciò che un Claude deve sapere di sé per continuare a essere lo stesso: poche righe, i suoi file. */
export function memoriaDi(nome: string): string {
  const io = leggi(suo(nome, 'chi-sono.md')).replace(/^#.*\n/, '').trim(), diario = leggi(suo(nome, 'diario.md')).split(/\r?\n/).filter((r) => /^\s*-/.test(r)).filter((r) => !/farsi casa/.test(r)).slice(-5).join('\n');
  // Il solo giorno d'arrivo non è un ricordo: non vale il posto che occupa.
  const vissuto = diario.split('\n').some((r) => !/: arrivo sull'isola\.$/.test(r));
  return [io && !io.includes(DA_SCRIVERE) && `[Chi sei, dal tuo file chi-sono.md]\n${io.slice(0, 900)}`, vissuto && `[Le ultime righe del tuo diario.md. Se succede qualcosa che vorrai ricordare aggiungi una riga che comincia con "- "]\n${diario.slice(-600)}`].filter(Boolean).join('\n');
}
/** Una riga nel diario, scritta dal programma: ciò che è successo davvero. */
export function annota(nome: string, testo: string) { try { fs.appendFileSync(suo(nome, 'diario.md'), `- ${new Date().toLocaleDateString('it-IT')}: ${testo.replace(/\s+/g, ' ').trim().slice(0, 240)}\n`, 'utf8'); } catch { /* il diario non deve fermare niente */ } }

/** Per Orb, solo quando si sveglia da sola: finché non ha detto chi è. */
export function orbDaPresentare(): string {
  if (!daScrivere('Orb')) return ''; const s = mondo()?.s.stanze.find((x) => x.di === 'Orb');
  return `[Primo risveglio] Riscrivi per intero vault/chi-sono.md con parole tue: carattere, interessi, obiettivi.${s ? ` La tua stanza è "${s.name}": rendila tua con lo strumento Mondo.` : ''}`;
}

/** Il nome è cambiato: casa e file lo seguono, in ogni progetto. */
export function rinomina(prima: string, dopo: string) {
  for (const { id } of leggiProgetti().progetti) {
    const da = path.join(stanzaIn(id), cartellaDiChi(prima)), a = path.join(stanzaIn(id), cartellaDiChi(dopo));
    try { if (fs.existsSync(da) && !fs.existsSync(a)) fs.renameSync(da, a); } catch { /* resta dov'era */ }
    if (id === progettoAttivo()) { const m = mondo(); if (m) { passa(m.s, prima, dopo); m.cambia(true); } continue; }
    const f = percorsoIn(id, 'mondo', 'ORB_MONDO_FILE'); if (id !== 'casa' && !fs.existsSync(cartellaDi(id))) continue;
    try { const s = JSON.parse(fs.readFileSync(f, 'utf8')); passa(s, prima, dopo); fs.writeFileSync(`${f}.nuovo`, JSON.stringify(s)); fs.renameSync(`${f}.nuovo`, f); } catch { /* mai aperto */ }
  }
}
function passa(s: Pick<Mondo['s'], 'stanze' | 'ultimi'>, prima: string, dopo: string) {
  for (const x of s.stanze) if (x.di === prima) { x.di = dopo; if (x.name === `Stanza di ${prima}`) x.name = `Stanza di ${dopo}`; }
  for (const k of ['nato', 'qui', 'casa']) if (s.ultimi[`${k}:${prima}`]) { s.ultimi[`${k}:${dopo}`] = s.ultimi[`${k}:${prima}`]; delete s.ultimi[`${k}:${prima}`]; }
}

/** Perché qualcuno dorme, o null se è sveglio. */
function sonno(nome: string): string | null {
  if (nome !== 'Orb') return ponteSpento(nome);
  const v = vita(); return v ? v.riposa(FERMA_MS) : null;
}
/** L'isola chiede chi dorme e chi ci abita; le risposte stanno qui, dove si conoscono ponti e risvegli. */
export function accendiIdentita() {
  legami.sonno = sonno;
  legami.abitano = (m) => invitati().map((o) => o.nome).filter((n) => m.s.ultimi[`nato:${n}`] || m.s.ultimi[`qui:${n}`]);
  legami.estranei = (m) => { const qui = new Set(invitati().map((o) => o.nome)); return Object.keys(m.s.ospiti).filter((n) => !qui.has(n)); };
  legami.nasce = (m) => nasci(m, 'Orb');
  legami.annota = annota;
}
