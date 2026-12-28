import { chiedeAzione } from './risveglio.ts';
import { perOspite } from './ospitalita.ts';
import fs from 'fs';
import path from 'path';
import { runAgent, listAgents } from '../agentSwarm.ts';
import { comeSiUsa, diSerie, eNotte, modelloDi, oraVista, voce } from '../src/mondo/catalogo.ts';
import { leggiModello } from '../src/mondo/modelli.ts';
import { faseLuna, type Stanza, type Cosa } from '../src/mondo/regole.ts';
import { scriviBoard } from './board.ts';
import { STANZA_DIR } from './config.ts';
import { eseguiPython } from './esecuzioni.ts';
import { lavoroDi } from './lavoro.ts';
import { ARCHITETTO, no, type Esito, type Mondo } from './mondo.ts';
import { invitati, lasciaMessaggio, eOspite } from './ospiti.ts';
import { canExecute, type CapabilitySet } from './permissions.ts';
import { elencoRicordi } from './sharedMemory.ts';
import { lavoroVista } from './vetrina.ts';

/**
 * Cosa succede usando un oggetto dell'isola. Dove si può, l'effetto è vero: la libreria apre un
 * appunto che esiste, il banco elenca gli script che ci sono, il telescopio mostra la luna di stanotte.
 */
const si = (testo: string): Esito => ({ ok: true, testo });
const pesca = <T>(l: readonly T[]): T => l[Math.floor(Math.random() * l.length)];
const semplice = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function file(cartella: string, buono: RegExp, fino = 400): Array<{ rel: string; quando: number }> {
  const out: Array<{ rel: string; quando: number }> = [];
  const gira = (d: string) => {
    if (out.length >= fino || !fs.existsSync(d)) return;
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      if (/^(node_modules|\.|scaricati|python-runs|prove$)/.test(f.name)) continue;
      const p = path.join(d, f.name);
      if (f.isDirectory()) gira(p); else if (buono.test(f.name)) out.push({ rel: path.relative(STANZA_DIR, p).replace(/\\/g, '/'), quando: fs.statSync(p).mtimeMs });
    }
  };
  gira(path.join(STANZA_DIR, cartella));
  return out.sort((a, b) => b.quando - a.quando);
}
/** Le costellazioni che si vedono la sera dall'Italia, per stagione. */
const CIELO = [
  ['Orione', 'Toro con le Pleiadi', 'Gemelli', 'Cane Maggiore con Sirio, la stella più luminosa del cielo'], ['Leone', 'Vergine con Spica', 'Boote con Arturo', 'Orsa Maggiore alta nel cielo'],
  ['Lira con Vega', 'Cigno con Deneb', 'Aquila con Altair', 'Scorpione con Antares, basso a sud'], ['Pegaso', 'Andromeda con la sua galassia', 'Cassiopea', 'Perseo'],
];
const POSTI = ['Isole Svalbard, Norvegia', 'Lago Baikal, Russia', 'Socotra, Yemen', 'Salar de Uyuni, Bolivia', 'Matera, Italia', 'Isola di Pasqua, Cile', 'Deserto del Namib, Namibia', 'Tristan da Cunha, Atlantico', 'Petra, Giordania', 'Kyoto, Giappone', 'Isole Fær Øer', 'Cappadocia, Turchia', 'Ushuaia, Argentina', 'Timbuctù, Mali', 'Bhutan', 'Isola di Socorro, Messico', 'Hallstatt, Austria', 'Zanzibar, Tanzania'];
const BIGLIETTI = ['«Chi legge pianti qualcosa.»', '«Il mare porta indietro solo ciò che galleggia.»', '«Cerco qualcuno che finisca ciò che ho iniziato.»', '«A nord c\'è un\'isola uguale a questa, ma vuota.»', '«Non fidarti di un piano senza il primo passo.»'];

/** Chi risponde al campanello di una stanza: il padrone; se non ne ha, chi ci lavora per mestiere, o chi c'è dentro. */
export function chiAbita(m: Mondo, s: Stanza, chiede: string): string | null {
  if (s.di) return s.di; const parole = (t: string) => semplice(t).split(' ').filter((w) => w.length > 3 && !/^(stanza|agente|della|dello|laboratorio)$/.test(w)), qui = parole(s.name), liberi = listAgents().filter((x) => x.active && !m.s.stanze.some((q) => q.di === x.name));
  const mestiere = liberi.find((x) => parole(`${x.name} ${x.role}`).some((w) => qui.includes(w))); if (mestiere) return mestiere.name;
  const dentro = Object.values(m.s.abitanti).find((b) => b.stanza === s.id && b.id !== chiede && b.id !== ARCHITETTO && !b.amico); return dentro?.id ?? liberi[0]?.name ?? null;
}
/** Chi abita lì viene da chi l'ha chiamato, e resta ad ascoltarlo. */
function vieni(m: Mondo, s: Stanza, c: Cosa, chi: string, arriva: (fa: string) => void): Esito {
      const chiamato = chiAbita(m, s, chi); if (!chiamato) return no(`in ${s.name} non abita nessuno da chiamare.`); if (chiamato === chi) return no('è la tua stanza: suonando chiameresti te.');
      const fuori = invitati().find((o) => o.nome === chiamato); if (fuori && !fuori.ponte) return no(`${chiamato} dorme: il suo ponte è spento. Riapri la sua app e risuona.`);
      const b = m.chi(chiamato), lavora = b.lavora, a2 = m.s.abitanti[chi], vicino = chi === ARCHITETTO && a2 && a2.stanza === s.id ? { x: a2.x + (a2.x > 40 ? -78 : 78), z: a2.z + 8 } : undefined; if (chi !== ARCHITETTO) arriva('suona il campanello');
      m.metti(b, s, vicino ? undefined : c, vicino); if (vicino) b.verso = { x: a2.x, z: a2.z }; b.fa = 'è venuto: l\'hai chiamato'; b.riposa = false; b.dorme = false; b.prossima = Date.now() + 4 * 60_000; if (chi === ARCHITETTO) b.chiamato = b.prossima;
      m.dici(chiamato, lavora ? 'Eccomi. Sto lavorando, ma ti ascolto.' : 'Eccomi, dimmi.'); return si(`Arriva ${chiamato}.`);
    }
export async function usa(m: Mondo, chi: string, detto: string, uso = '', testo = '', caps: CapabilitySet = {}, signal?: AbortSignal): Promise<Esito> {
  const a = m.chi(chi), qui = m.stanza(a.stanza), t = m.oggetto(detto, qui);
  if (!t) return no(`"${detto}" non c'è sull'isola. Qui vedi: ${m.cose(qui).map((c) => m.nomeDi(c)).join(', ') || 'niente'}.`);
  let { cosa: c, dove: s } = t;
  // Un uso che quell'oggetto non ha: si cerca chi ce l'ha, altrimenti si dice di no. Fare altro in silenzio le faceva credere di aver dipinto.
  const vuole = semplice(uso).trim(), ha = (k: string, q: string) => (voce(k)?.usi ?? []).find((x) => x.id === q || (q.length > 3 && (semplice(x.nome).includes(q) || q.startsWith(x.id.slice(0, 5)))));
  if (vuole && vuole !== 'usa' && c.kind && !ha(c.kind, vuole)) {
    const giusto = [s, ...m.s.stanze].flatMap((st) => st.furniture.map((x) => ({ x, st }))).find(({ x }) => ha(x.kind, vuole));
    if (!giusto) return no(`${m.nomeDi(c)} non serve a "${uso}". Si può: ${(voce(c.kind)?.usi ?? []).map((x) => x.id).join(', ') || 'niente'}.`);
    c = giusto.x; s = giusto.st;
  }
  const arriva = (fa: string, ms = 60_000) => { if (chi !== ARCHITETTO) { m.metti(a, s, c); a.prossima = Date.now() + ms; } a.fa = fa; a.oggetto = String(c.instanceId ?? c.id); m.cambia(); };

  // Un oggetto disegnato: se rappresenta uno script lo esegue davvero.
  if (!c.kind) {
    arriva(`usa ${c.name}`);
    if (!c.scriptPath) { c.active = !c.active; m.cambia(true); return si(`${c.name}: ${c.description || 'ora è acceso.'}`); }
    if (!canExecute('run_python', caps)) return no("l'Architetto non permette di eseguire codice.");
    const e = await eseguiPython({ file_path: c.scriptPath }, caps, signal);
    c.lastRunSummary = e.output.slice(0, 600); m.cambia(true);
    return { ok: e.ok, testo: `${c.name} ha eseguito ${c.scriptPath}:\n${e.output.slice(0, 3000)}` };
  }

  const v = voce(c.kind)!, u = (vuole && ha(c.kind, vuole)) || v.usi[0];
  if (!u) return no(`${v.nome} non si usa.`);
  const notte = eNotte(oraVista(m.s.ora));
  // Gli usi inventati da chi l'ha disegnato.
  const mio = modelloDi(c.kind)?.usi?.find((x) => x.id === u.id);
  if (mio) {
    if (mio.chiede && !testo.trim()) return no(`scrivi ${mio.chiede}.`);
    if (mio.script && !canExecute('run_python', caps)) return no("l'Architetto non permette di eseguire codice.");
    arriva(`usa ${v.nome}`); const dice: string[] = [];
    if (mio.accende) { c.active = mio.accende === 'cambia' ? c.active === false : mio.accende === 'si'; dice.push(c.active ? 'Acceso.' : 'Spento.'); }
    c.uso = { id: mio.id, t: Date.now() }; m.cambia(true);
    if (mio.dice?.length) { const l = mio.dice.length > 1 ? mio.dice.filter((x) => x !== c.detto) : mio.dice, x = l[Math.floor(Math.random() * l.length)]; c.detto = x; dice.splice(0, dice.length, x); }
    if (mio.chiama) { const e = vieni(m, s, c, chi, () => {}); if (!e.ok) return e; dice.push(e.testo); }
    if (mio.script) {
      const e = await eseguiPython({ file_path: mio.script, args: testo.trim() ? [testo.trim().slice(0, 400)] : [] }, caps, signal), su = /stdout:\n([\s\S]*?)\nstderr:/.exec(e.output)?.[1].trim();
      if (!e.ok) return no(`${mio.script} non è andato: ${(/stderr:\n([\s\S]*)/.exec(e.output)?.[1].trim().split('\n').at(-1) || e.output).slice(0, 500)}`); dice.push(su || 'Fatto.');
    }
    return si(dice.join('\n') || `${v.nome}: ${mio.nome.toLowerCase()}.`);
  }
  // Un oggetto disegnato si comporta come quello di serie a cui somiglia.
  switch (`${diSerie(c.kind) ? c.kind : (modelloDi(c.kind) && comeSiUsa(modelloDi(c.kind)!)) ?? c.kind}.${u.id}`) {
    case 'desk.lavora': { arriva('guarda i lavori'); const l = lavoroDi(chi === ARCHITETTO ? 'Orb' : chi); return si(l ? `Lavoro aperto: ${l.obiettivo}. Passi fatti ${l.passi.filter((p) => p.stato !== 'da fare').length} su ${l.passi.length}.` : 'Nessun lavoro aperto. È un buon posto per cominciarne uno.'); }
    case 'obsidian.leggi': {
      arriva('sfoglia gli appunti');
      const note = file('vault', /\.md$/), ricordi = elencoRicordi(60);
      if (!note.length && !ricordi.length) return si('Gli scaffali sono ancora vuoti: ciò che scrivi in vault/ finisce qui.');
      if (note.length && (Math.random() < 0.6 || !ricordi.length)) { const n = pesca(note), righe = fs.readFileSync(path.join(STANZA_DIR, n.rel), 'utf8').split('\n').filter((x) => x.trim()), da = Math.floor(Math.random() * Math.max(1, righe.length - 5)); return si(`Da ${n.rel}:\n${righe.slice(da, da + 6).join('\n').slice(0, 700)}`); }
      const r = pesca(ricordi); return si(`Un ricordo del ${r.creato.slice(0, 10)}: ${r.contenuto.slice(0, 500)}`);
    }
    case 'python.ispeziona': { arriva('guarda gli script'); const l = file('progetti', /\.(py|js|mjs|cjs|ts|sh|ps1|go|rs)$/).slice(0, 8); return si(l.length ? `Script nei progetti, dal più recente:\n${l.map((x) => `- ${x.rel} (${new Date(x.quando).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' })})`).join('\n')}` : 'Nessuno script nei progetti.'); }
    case 'netbridge.ascolta': arriva('ascolta il segnale'); return si(caps.web === false ? "L'antenna è spenta: l'Architetto ha tolto il permesso del web." : 'Segnale pulito. Le ricerche si fanno con WebSearch.');
    case 'lavagna.leggi': case 'razzo.guarda': case 'galleria.ammira': case 'maxischermo.guarda': { arriva('guarda il lavoro del gruppo'); const l = lavoroVista(); return si(l?.tutti ? `${l.traguardo}\n${l.compiti.map((x) => `- ${x.titolo}, ${x.chi}: ${x.stato}${x.file ? `, ${x.file}` : ''}`).join('\n')}` : 'Il gruppo non ha ancora un traguardo.'); }
    case 'systasks.leggi': arriva('legge la bacheca'); return si(m.s.cronaca.length ? `Ultime novità:\n${m.s.cronaca.filter((x) => !x.fra || x.fra.includes(chi)).slice(-8).map((x) => `- ${x.chi}: ${x.testo}`).join('\n')}` : 'Ancora nessuna novità.');
    case 'bed.dormi': if (chi !== ARCHITETTO) { m.metti(a, s, c, { x: c.x, z: c.z }); a.dorme = true; a.prossima = Date.now() + 12 * 60_000; } a.fa = 'dorme'; m.cambia(); return si('Ti sdrai e chiudi gli occhi. Usa wake_in_sec lungo.');
    case 'tavolino.bevi': arriva('beve un tè'); return si('Tè caldo. Senza fretta.');
    case 'espresso.bevi': arriva('prende un caffè'); return si('Caffè caldo, vista mare.');
    case 'lamp.accendi': case 'falo.accendi': case 'camino.accendi': arriva(c.active === false ? 'accende la luce' : 'spegne la luce', 20_000); c.active = c.active === false; m.cambia(true); return si(`${v.nome}: ${c.active ? 'acceso' : 'spento'}.`);
    case 'telescopio.osserva': {
      arriva('guarda il cielo', 120_000);
      if (!notte) return si('È giorno: si vede solo il mare. Torna dopo le 20.');
      if (/pioggia|temporale|neve|nebbia|nuvoloso/.test(m.s.meteo)) return si(`Cielo coperto (${m.s.meteo}). Riprova quando è sereno.`);
      const l = faseLuna(), stagione = Math.floor((((new Date().getMonth() + 1) % 12) / 3)) % 4;
      
      return si(`Stanotte: ${l.nome}, illuminata al ${Math.round((1 - Math.cos(l.fase * 2 * Math.PI)) * 50)}%. Si vedono ${CIELO[stagione].join(', ')}.${m.s.fenomeno?.tipo === 'stelle cadenti' ? ' E passa una stella cadente.' : ''}`);
    }
    case 'globo.gira': arriva('sogna un viaggio'); m.cambia(); return si(`Il dito si ferma su: ${pesca(POSTI)}. Se ti incuriosisce, cercalo sul web.`);
    case 'cavalletto.dipingi': {
      const titolo = testo.trim().slice(0, 80); if (!titolo) return no('di\' che cosa vuoi dipingere.');
      arriva('dipinge', 120_000); c.stato = { titolo, di: chi, t: Date.now() };
      m.racconta(chi, `Ha dipinto «${titolo}» in ${s.name}.`, 'costruito'); m.cambia(true);
      return si(`«${titolo}» è sul cavalletto in ${s.name}.`);
    }
    case 'campanello.chiama': return vieni(m, s, c, chi, arriva);
    case 'giradischi.suona': arriva('mette un disco'); m.s.musica = { stanza: s.id, fino: Date.now() + 3 * 60_000 }; m.cambia(); return si(`Parte la musica in ${s.name}.`);
    case 'falo.riuniti': {
      arriva('chiama tutti al falò', 150_000); if (c.active === false) { c.active = true; m.cambia(true); }
      const liberi = Object.values(m.s.abitanti).filter((b) => b.id !== chi && b.id !== ARCHITETTO && !b.lavora);
      liberi.forEach((b, i) => { const g = (i + 1) * 2.1; m.metti(b, s, c, { x: c.x + Math.sin(g) * 92, z: c.z + Math.cos(g) * 84 }); b.fa = 'sta al falò'; b.prossima = Date.now() + 150_000; });
      if (liberi.length) { m.racconta(chi, `Si sono riuniti al falò con ${liberi.map((b) => b.nome).join(', ')}.`); }
      return si(liberi.length ? `Arrivano ${liberi.map((b) => b.nome).join(', ')}.${chi === ARCHITETTO ? '' : ' Per parlare con qualcuno usa azione "parla".'}` : 'Non è venuto nessuno: gli altri stanno lavorando o non ci sono.');
    }
    case 'fontana.desidera': arriva('esprime un desiderio'); if (!testo.trim()) return no('di\' il desiderio.'); m.racconta(chi, `Un desiderio alla fontana: ${testo.trim().slice(0, 160)}`, 'parole'); return si("Il desiderio resta nella cronaca, dove l'Architetto lo legge.");
    case 'cassetta.leggi': { arriva('legge la posta'); const nuove = m.s.posta.filter((p) => p.da !== chi && !p.letta.includes(chi)); nuove.forEach((p) => p.letta.push(chi)); m.cambia(); return si(nuove.length ? nuove.map((p) => `${p.da}: ${p.testo}`).join('\n') : 'Nessun biglietto nuovo.'); }
    case 'cassetta.scrivi': if (!testo.trim()) return no('scrivi il testo del biglietto.'); arriva('lascia un biglietto'); m.s.posta = [...m.s.posta, { t: new Date().toISOString(), da: chi, testo: testo.trim().slice(0, 500), letta: [chi] }].slice(-40); m.racconta(chi, `Un biglietto: ${testo.trim().slice(0, 160)}`, 'parole'); return si('Biglietto nella cassetta.');
    case 'meteorite.esamina': case 'bottiglia.apri': {
      arriva(c.kind === 'meteorite' ? 'studia il meteorite' : 'apre la bottiglia'); s.furniture = s.furniture.filter((x) => x !== c); m.cambia(true);
      return si(c.kind === 'meteorite' ? 'Dentro ci sono cristalli azzurri che brillano ancora.' : `Un biglietto: ${pesca(BIGLIETTI)}`);
    }
    default: arriva({ rilassati: 'si scalda al fuoco', siedi: 'sta seduta', ammira: 'guarda la statua', guarda: 'guarda' }[u.id] ?? u.nome.toLowerCase(), 120_000); m.cambia(); return si(`${v.nome}: ${v.cosa}`);
  }
}

/** Se gli era stato chiesto un modello, la sua risposta con i pezzi dentro va nel catalogo e non in chat. */
export function arrivaModello(m: Mondo, chi: string, testo: string): Esito | null {
  const atteso = m.s.disegna[chi];
  if (!atteso || Date.now() - atteso.t > 6 * 3_600_000 || !/"?pezzi"?\s*:/.test(testo)) return null;
  const { bozza, avvisi } = leggiModello(testo);
  if (!bozza) { m.scriviGli(chi, `Il modello «${atteso.nome || 'nuovo'}» non è riuscito: ${avvisi.slice(0, 2).join(' ')}`); return no(`${avvisi.slice(0, 3).join(' ')} Rimanda solo il JSON corretto.`); }
  const { [chi]: _fatto, ...altri } = m.s.disegna; m.s.disegna = altri;
  const e = m.salvaModello(chi, bozza, atteso.tipo);
  m.scriviGli(chi, e.ok ? `${e.testo} ${atteso.tipo ? 'Lo vedi già sull\'isola.' : 'Lo trovi in Isola, Costruisci.'}${avvisi.length ? ` ${avvisi.slice(0, 2).join(' ')}` : ''}` : e.testo.replace(/^NON FATTO: /, ''));
  return e;
}

const BASTA = (nome: string) => `Tu e ${nome} avete già parlato parecchio: riprendete fra un quarto d'ora. Non riprovare adesso.`;
/** Ciò che due abitanti si dicono. Lo sanno loro due, e l'Architetto, che lo trova in una chat con i loro due nomi. */
function fraLoro(m: Mondo, da: string, a: string, testo: string) {
  m.racconta(da, `A ${a}: ${testo.slice(0, 200)}`, 'parole', [da, a]);
  if (da !== ARCHITETTO && a !== ARCHITETTO) m.scriviGli(da, testo.trim(), { chat: `fra:${[da, a].sort().join('|')}`, verso: a });
}
/** Parlare a qualcuno sull'isola. Un agente libero risponde davvero, ma non a raffica: ogni risposta è una chiamata a un modello. */
export async function parla(m: Mondo, chi: string, a: string, testo: string): Promise<Esito> {
  const detto = testo.trim().slice(0, 1200);
  if (!detto) return no('di\' qualcosa.');
  // Chi lavora per un ospite non passa parola: gli altri hanno tutti gli strumenti, e farebbero loro ciò che lui non può.
  if (perOspite(chi) && !/^(l ?)?(architetto|capo|umano|utente|persona)$/.test(semplice(a).replace(/[^a-z]+/g, ' ').trim())) return no('stai aiutando un ospite: rispondi a lui, senza passare il lavoro ad altri.');
  const altro = Object.values(m.s.abitanti).find((b) => b.id !== chi && semplice(b.nome) === semplice(a.trim()));
  m.dici(chi, testo.trim());
  // Era fermo su un compito del gruppo: le parole di chi coordina lo rimettono al lavoro, non restano parole.
  const fermo = listAgents().find((x) => x.active && semplice(x.name) === semplice(a.trim()));
  if (fermo && ((chi === 'Orb' && detto.length > 25) || (chi === ARCHITETTO && chiedeAzione(detto)))) { const { sblocca, dilloA } = await import('./obiettivo.ts'), ripartito = sblocca(fermo.name, detto, chi); if (!ripartito && chi === 'Orb' && dilloA(fermo.name, detto)) { fraLoro(m, chi, fermo.name, detto); return si(`${fermo.name} sta lavorando: lo legge al passo che comincia adesso e ti risponde. La sua risposta la leggi da sola, non serve aspettarla.`); } if (ripartito) { fraLoro(m, chi, fermo.name, detto); return si(`${fermo.name} era fermo: ha ricevuto le tue istruzioni e riparte adesso.`); } }
  // All'Architetto si può sempre scrivere: se non è sull'isola lo legge in chat.
  if (/^(l ?)?(architetto|capo|umano|utente|persona)$/.test(semplice(a).replace(/[^a-z]+/g, ' ').trim()) && chi !== ARCHITETTO) {
    const disegno = arrivaModello(m, chi, testo); if (disegno) return disegno;
    m.scriviGli(chi, testo.trim()); m.racconta(chi, `All'Architetto: ${detto.slice(0, 160)}`, 'parole', m.inPrivato.has(chi) ? [chi] : undefined); return si("L'Architetto lo legge nella chat di Orb."); }
  // Un Claude invitato riceve anche se in questo momento non è sull'isola.
  const assente = !altro && invitati().find((o) => o.nome !== chi && semplice(o.nome) === semplice(a.trim()));
  if (assente) { if (chi !== ARCHITETTO && !m.conversa(chi, assente.nome)) return si(BASTA(assente.nome)); lasciaMessaggio(assente.nome, chi, detto); fraLoro(m, chi, assente.nome, detto); return si(`${assente.nome} non è sull'isola: lo trova nella cassetta.`); }
  if (!altro) { if (a.trim() && !/^tutti$/i.test(a.trim())) return no(`${a} non c'è. Sull'isola: ${Object.values(m.s.abitanti).map((b) => b.nome).join(', ')}.`); scriviBoard(chi, detto); m.racconta(chi, detto, 'parole'); return si('Lo hanno sentito tutti: resta sulla bacheca.'); }
  if (chi !== ARCHITETTO && altro.id !== 'Orb' && !m.conversa(chi, altro.id)) return si(BASTA(altro.nome));
  if (chi !== ARCHITETTO) m.vai(chi, altro.nome);
  fraLoro(m, chi, altro.nome, detto);
  if (eOspite(m, altro.id)) { lasciaMessaggio(altro.id, chi, detto); return si(invitati().find((o) => o.nome === altro.id)?.ponte ? `${altro.nome} l'ha ricevuto: se ribatte ti arriva fra poco. Non aspettarlo.` : `${altro.nome} è un ospite: gli arriva appena usa di nuovo l'isola.`); }
  const agente = listAgents().find((x) => x.active && x.name === altro.id);
  if (!agente) { scriviBoard(chi, `@${altro.nome} ${detto}`); return si(`${altro.nome} lo troverà sulla bacheca.`); }
  if (altro.lavora) { scriviBoard(chi, `@${altro.nome} ${detto}`); return si(`${altro.nome} sta lavorando: lo trova sulla bacheca.`); }
  try {
    const luogo: Stanza = m.stanza(altro.stanza);
    const { reply } = await runAgent(agente.id, `${detto}\n(Siete sull'isola, in ${luogo.name}. Rispondi a voce, una o due frasi.)`, chi);
    m.dici(altro.id, reply); fraLoro(m, altro.id, chi, reply);
    return si(`${altro.nome} risponde: ${reply.slice(0, 700)}`);
  } catch (e) { return no(`${altro.nome} non ha risposto (${e instanceof Error ? e.message.slice(0, 120) : e}).`); }
}
