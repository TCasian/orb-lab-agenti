import { eDaSolo, fineRisveglio, nonPiuDaSolo, risveglioDi, VIETATI_DA_SOLO } from '../autonomia.ts';
import fs from 'fs';
import path from 'path';
import { cartellaLog } from '../config.ts';
import { ErroreHttp, get, post, type Rotta } from '../router.ts';
import { makeOrbTools } from '../mastra/tools.ts';
import { mondo } from '../mondo.ts';
import { capsCorrenti } from '../agenti.ts';
import { busta, bustaVuota, traduci } from '../ponte.ts';
import { quantoMondo } from '../orb/quantoMondo.ts';
import { chiedeCasa, dagliStanza, faiCasa, guidaSeServe, memoriaDi, niente, ponteAcceso, rinomina, riscrivi, schedaDi } from '../identita.ts';
import { missioneDi, affidaClaude, dimenticaMissione, fermaMissione, mossa, passoPer, riprendiMissione, rispostaPasso } from '../missioni.ts';
import { perOspite, riduci, segna } from '../ospitalita.ts';
import { notaFile, prossimaDomanda, rispostaCapo } from '../capo.ts';
import { aChiRisponde, aspettaCapo, aspettaPasso, aspettaVita, fuoriProgetto, lavoraQui, perPonte, vecchioPonte, apriFinestra, capsOspite, lasciaMessaggio, cartellaOspite, estensione, finestreAperte, invitati, paginaPonte, perMcp, ponte, conta, scontaUltimo, segnaTetto, sceglieStrumenti, senzaRecinto, prendiMessaggi, regolaOspiti, riconosci, segnaVisto, staRispondendo, siAddormenta, haRisposto, statoOspiti, STRUMENTI_OSPITE } from '../ospiti.ts';

const SOLO = "Solo la pagina dell'Architetto può invitare qualcuno.";
const strumentiDi = (nome: string) => makeOrbTools(capsOspite(capsCorrenti(), nome), [], undefined, { chi: nome, scriviSolo: cartellaOspite(nome) }) as Record<string, any>;
const chi = (req: { headers: Record<string, unknown> }) => { const n = riconosci(String(req.headers.authorization ?? '').replace(/^Bearer /, '')); if (!n) throw new ErroreHttp(401, "Invito non valido o ritirato. In Orb: Agenti, Gestisci, poi scarica di nuovo l'estensione."); return n; };

const prova = <T,>(f: () => T): T => { try { return f(); } catch (e) { throw new ErroreHttp(400, e instanceof Error ? e.message : String(e)); } };
const conPonte = (nome: string) => invitati().some((o) => o.nome === nome && o.ponte);
const nomeDa = (b: any): string | undefined => (typeof b?.chi === 'string' ? b.chi : undefined);
const scarica = (res: any, nome: string, dati: Buffer | string) => { res.setHeader('Content-Type', 'application/octet-stream'); res.setHeader('Content-Disposition', `attachment; filename="${nome}"`); res.end(dati); return undefined; };

/** A quale ponte vecchio si è già detto chi è. */
const presentato = new Map<string, string>();
const GUASTO = /messaggi del mio account sono finiti|Non sono riuscito a rispondere|numero di risposte che hai deciso/;

/** Da riga di comando arriva tutto come testo: elenchi e sì/no si rimettono a posto. */
const daRiga = (d: Record<string, unknown>) => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, typeof v !== 'string' ? v : k === 'premiInvio' ? /^(si|sì|true|1)$/i.test(v) : ['args', 'nomi', 'campi'].includes(k) ? (() => { try { const x = JSON.parse(v); if (Array.isArray(x)) return x; } catch { /* un elenco con le virgole */ } return k === 'campi' ? v : v.split(',').map((x) => x.trim()).filter(Boolean); })() : v]));
/** Ciò che uno strumento ha risposto, come si legge. */
function aParole(r: any): string {
  if (typeof r === 'string') return r;
  if (Array.isArray(r.risultati)) return [r.nota, ...r.risultati.map((x: any) => `${x.titolo}\n${x.url}\n${x.testo}`)].filter(Boolean).join('\n\n');
  if (r.nota !== undefined) return [r.nota, r.testo && `${r.url}\n${r.testo}`].filter(Boolean).join('\n\n');
  const t = r.risultato ?? r.output ?? r.content ?? r.message ?? r; return typeof t === 'string' ? t : JSON.stringify(t);
}

const perPagina = () => { const s = statoOspiti(); return { ...s, ospiti: s.ospiti.map((o) => ({ ...o, chiedeCasa: chiedeCasa(o.nome) })) }; };

export const rotteOspiti: Rotta[] = [
  // Per la pagina
  get('/api/ospiti', () => perPagina(), SOLO),
  post('/api/ospiti/regola', async ({ corpo }) => { const b = await corpo(), prima = statoOspiti().ospiti.map((o) => o.nome), via = prova(() => regolaOspiti(b)), m = mondo(); if (via && typeof b.nome === 'string') { const n = statoOspiti().ospiti.find((o) => !prima.includes(o.nome))?.nome; if (n) rinomina(via, n); } if (via && m) { delete m.s.ospiti[via]; m.batti(); } if (via) dimenticaMissione(via, typeof b.nome === 'string' ? statoOspiti().ospiti.find((o) => !prima.includes(o.nome))?.nome : undefined); return perPagina(); }, SOLO),
  post('/api/ospiti/apri', async ({ corpo }) => { const b = await corpo(); if (!(await prova(() => apriFinestra(nomeDa(b))))) throw new ErroreHttp(404, 'Non trovo quella finestra di Claude: aprila, o controlla la cartella in Agenti, Gestisci.'); return { ok: true }; }, SOLO),
  // Chi è: si legge, si corregge, gli si ridà una stanza.
  post('/api/ospiti/io', async ({ corpo }) => { const b = await corpo(), nome = String(b.chi ?? ''); if (!statoOspiti().ospiti.some((o) => o.nome === nome)) throw new ErroreHttp(400, `${nome} non è fra gli invitati`); prova(() => { if (typeof b.testo === 'string') riscrivi(nome, b.testo); if (b.stanza) dagliStanza(nome); if (b.casa === 'sì') faiCasa(nome); if (b.casa === 'no') niente(nome); }); return schedaDi(nome); }, SOLO),
  get('/api/ospiti/finestre', async () => ({ finestre: await finestreAperte() }), SOLO),
  // Le missioni: si danno, si fermano, si riprendono.
  post('/api/ospiti/missione', async ({ corpo }) => { const b = await corpo(), nome = String(b.a ?? ''), risultato = b.azione === 'ferma' ? fermaMissione(nome) : b.azione === 'riprendi' ? riprendiMissione(nome, Number(b.passi) || undefined) : affidaClaude(nome, String(b.testo ?? ''), 'Architetto', Number(b.passi) || undefined); if (/^NON |spento|non ha una missione/.test(risultato)) throw new ErroreHttp(400, risultato.replace(/^NON AFFIDATO: /, '')); return { risultato }; }, SOLO),
  post('/api/ospiti/scrivi', async ({ corpo }) => { const { a, testo, chat, contesto, privato } = await corpo(); if (!invitati().some((o) => o.nome === a)) throw new ErroreHttp(400, `${a} non è fra gli invitati`); if (!String(testo ?? '').trim()) throw new ErroreHttp(400, 'il messaggio è vuoto'); lasciaMessaggio(String(a), 'Architetto', String(testo).trim(), 8000, { chat: chat ? String(chat).slice(0, 60) : undefined, contesto: contesto ? String(contesto) : undefined, ...(typeof privato === 'boolean' ? { privato } : {}) }); return { ok: true }; }, SOLO),
  post('/api/ospiti/estensione', async ({ req, res, corpo }) => {
    if (!statoOspiti().acceso) throw new ErroreHttp(400, 'prima accendi gli inviti');
    const chi = nomeDa(await corpo()) ?? statoOspiti().ospiti[0]?.nome; if (!chi) throw new ErroreHttp(400, "non c'è nessun Claude invitato");
    return scarica(res, 'isola-di-orb.mcpb', prova(() => estensione(`http://${req.headers.host}`, perMcp(strumentiDi(chi)), chi)));
  }, SOLO),
  post('/api/ospiti/ponte', async ({ res, corpo }) => { const b = await corpo(); return scarica(res, 'ponte-per-orb.html', prova(() => paginaPonte(nomeDa(b)))); }, SOLO),
  // Per chi viene da fuori, con la chiave
  get('/api/ospite/strumenti', ({ req }) => ({ strumenti: perMcp(strumentiDi(chi(req))) })),
  post('/api/ospite/usa', async ({ req, corpo }) => {
    const nome = chi(req); let { strumento, dati } = await corpo();
    // Dal guscio: il nome che vede Claude diventa uno strumento di Orb.
    if (strumento === 'Strumento') { const x = traduci(String(dati?.nome ?? ''), dati?.dati); if (typeof x === 'string') return { ok: false, testo: x }; [strumento, dati] = x; }
    if (strumento === 'Messaggi') {
      const id = typeof dati?.ponte === 'string' ? dati.ponte.slice(0, 60) : '', guscio = Boolean(id) && Number(dati.v) >= 5;
      if (id) { prova(() => ponte(nome, id, dati.spento === 'si', Number(dati.v) || 1, String(dati.prima ?? '').slice(0, 60))); if (dati.spento === 'si') return { ok: true, testo: 'Ponte spento.' }; }
      segnaVisto(nome); if (!lavoraQui(nome)) return { ok: true, testo: guscio ? bustaVuota('Nel progetto aperto adesso non lavora.') : 'Nessun messaggio nuovo. Nel progetto aperto adesso non lavori.' };
      mondo()?.accogli(nome); if (id) ponteAcceso(nome, id);
      // Coordina lui: le domande del gruppo vengono prima, sono una riga e tengono fermi gli altri.
      const q = guscio ? prossimaDomanda(nome) : null; if (q) { if (dati.tetto) segnaTetto(nome, Number(dati.tetto)); aspettaCapo(nome); staRispondendo(nome, true); conta(nome, 'obiettivo'); mondo()?.alLavoro(nome, 'Read'); return { ok: true, testo: busta(q.testo, q.strumenti ? capsOspite(capsCorrenti(), nome) : { files: false, python: false, web: false, navigatore: false }, false) }; }
      const l = prendiMessaggi(nome, Boolean(id)); if (l.length) segna(nome, l.some((x) => x.amico));
      const passo = id && !l.length ? passoPer(nome) : null; if (passo) segna(nome, false);
      // Nessuno gli scrive e non ha compiti: se ha l'autonomia accesa ed è ora, si sveglia da solo.
      if (id) nonPiuDaSolo(nome); const suo = id && !l.length && !passo ? risveglioDi(nome) : null; if (suo) { segna(nome, false); const io = !vecchioPonte(nome) || presentato.get(nome) !== id ? memoriaDi(nome) : ''; presentato.set(nome, id); aspettaVita(nome); conta(nome, 'altri'); staRispondendo(nome, true); if (dati.tetto) segnaTetto(nome, Number(dati.tetto)); const t = `${io ? `${io}\n\n` : ''}${suo}\n[Sull'isola ti chiami ${nome}.]`; return { ok: true, testo: guscio ? busta(t, { ...capsOspite(capsCorrenti(), nome), python: false, web: false, navigatore: false }, true) : `${t}\n\n(Rispondi con Mondo, azione "parla", a = Architetto.)` }; }
      // Il ponte nuovo non ricorda niente fra un messaggio e l'altro: chi è glielo ridice Orb ogni volta. Al vecchio basta quando si riaccende.
      const io = id && (l.length || passo) && (!vecchioPonte(nome) || presentato.get(nome) !== id) ? [memoriaDi(nome), senzaRecinto(nome) ? '[Accesso completo] Con "esegui" lavori su tutto il computer: in cartella e percorso vanno bene anche percorsi assoluti. Prima di cancellare o sovrascrivere cose non tue chiedi all\'Architetto.' : ''].filter(Boolean).join('\n') : ''; if (io) presentato.set(nome, id); if (passo) { aspettaPasso(nome); mondo()?.alLavoro(nome, 'Write'); }
      if (id && dati.tetto) segnaTetto(nome, Number(dati.tetto));
      if (id && (l.length || passo)) conta(nome, passo ? (missioneDi(nome)?.da === 'Obiettivo' ? 'obiettivo' : 'missioni') : l[0].da === 'Architetto' ? 'chat' : 'altri');
      if (id) staRispondendo(nome, l.length > 0 || Boolean(passo));
      if (l[0]?.da === 'Architetto') { mondo()?.chatDi.set(nome, l[0].chat); if (l.some((p) => p.privato)) mondo()?.inPrivato.add(nome); else mondo()?.inPrivato.delete(nome); }
      // Se si parla di lavoro l'isola resta fuori: niente strumento e niente regole, tutta l'attenzione va lì.
      const chiede = passo ? missioneDi(nome)?.testo ?? '' : l.map((p) => p.testo).join('\n'), senza = sceglieStrumenti(nome) && missioneDi(nome)?.da !== 'Isola' && quantoMondo(chiede, Boolean(passo), false, Object.keys(mondo()?.s.abitanti ?? {}).filter((n) => n !== nome && n !== 'Architetto')) === 'no' ? '[senza isola]\n' : '';
      if (guscio) {
        if (!passo && !l.length) return { ok: true, testo: bustaVuota() };
        return { ok: true, testo: busta(`${io ? `${io}\n\n` : ''}${passo ? `${passo}\n[Sull'isola ti chiami ${nome}.]` : `${perPonte(nome, l, false)}\n[Sull'isola ti chiami ${nome}: se il messaggio è per più persone, fai solo la tua parte.]${guidaSeServe(nome, chiede)}`}`, perOspite(nome) ? riduci(capsOspite(capsCorrenti(), nome)) : capsOspite(capsCorrenti(), nome), !senza) };
      }
      if (passo) return { ok: true, testo: `${senza}${io ? `${io}\n\n` : ''}${passo}\n[Sull'isola ti chiami ${nome}.]\n\n(Rispondi con Mondo, azione "parla", a = Architetto.)` };
      return { ok: true, testo: l.length ? `${senza}${io ? `${io}\n\n` : ''}${id ? perPonte(nome, l, vecchioPonte(nome)) : l.map((p) => `${p.da}: ${p.testo}`).join('\n')}\n[Sull'isola ti chiami ${nome}: se il messaggio è per più persone, fai solo la tua parte.]${id ? guidaSeServe(nome, chiede) : ''}\n\n(Rispondi con Mondo, azione "parla", a = chi ti ha scritto. Poi fermati: la persona ti richiama quando serve.)` : 'Nessun messaggio nuovo. Fermati qui: la persona ti richiama quando serve.' };
    }
    if (!(STRUMENTI_OSPITE as readonly string[]).includes(String(strumento))) throw new ErroreHttp(400, `strumento sconosciuto: ${strumento}`);
    const t = strumentiDi(nome)[strumento]; if (!t) return { ok: false, testo: `NON FATTO: l'Architetto non ti permette di usare ${strumento}. Fai ciò che puoi senza, oppure diglielo.` };
    const v = t.inputSchema.safeParse(daRiga(dati ?? {}));
    if (!v.success) throw new ErroreHttp(400, `dati non validi: ${v.error.issues.slice(0, 3).map((i: any) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
    segnaVisto(nome); if (!lavoraQui(nome)) throw new ErroreHttp(400, 'Nel progetto aperto adesso non lavori: chiedi all\'Architetto di aggiungerti.');
    // La domanda veniva da un altro progetto, chiuso nel frattempo: qui non si scrive e non si costruisce per quello.
    if (fuoriProgetto(nome)) { if (dati?.finale === 'si' || vecchioPonte(nome)) staRispondendo(nome, false); return { ok: false, testo: "NON FATTO: l'Architetto ha aperto un altro progetto. Fermati qui, quel lavoro riprende quando lo riapre." }; }
    if (eDaSolo(nome) && VIETATI_DA_SOLO.includes(strumento)) return { ok: false, testo: 'NON FATTO: nel tuo tempo libero hai l\'isola e i file. Codice, web e browser servono quando te lo chiede l\'Architetto.' };
    mondo()?.accogli(nome);
    const parla = strumento === 'Mondo' && v.data.azione === 'parla', detto = String(v.data.a ?? ''), finale = parla && (vecchioPonte(nome) || !conPonte(nome) || dati?.finale === 'si'), a = parla ? aChiRisponde(nome, detto, finale) : detto; if (parla) v.data.a = a;
    if (finale && /^architetto$/i.test(detto)) staRispondendo(nome, false);
    // Si è fermato lui: va a letto, e ciò che non ha finito lo aspetta. A un altro abitante non si manda un errore, costerebbe una risposta.
    const guasto = finale && conPonte(nome) && (dati?.errore === 'si' || (vecchioPonte(nome) && GUASTO.test(String(v.data.testo ?? '')))); if (guasto) { siAddormenta(nome, String(v.data.testo ?? '')); scontaUltimo(nome); } else if (finale) haRisposto(nome);
    if (a === 'Vita') { fineRisveglio(nome, String(v.data.testo ?? ''), guasto); mondo()?.libero(nome); return { ok: true, testo: 'Fatto.' }; }
    if (a === 'Coordinamento') { rispostaCapo(nome, String(v.data.testo ?? ''), guasto); mondo()?.libero(nome); return { ok: true, testo: 'Ricevuto.' }; }
    if (guasto && a !== 'Missione') { if (a !== 'Architetto') return { ok: true, testo: 'Riposa: rispondi quando torni.' }; v.data.testo = String(v.data.testo).replace(/quando vuoi riaccendilo e riscrivimi\.?/, 'quando lo riaccendi rispondo da qui, non serve riscrivermi.'); }
    if (a === 'Missione') {
      const testo = String(v.data.testo ?? '').trim(), m = mondo(); if (m) m.dici(nome, testo.replace(/^\W*(FINITO|BLOCCATO)\W*/i, '')); m?.libero(nome);
      rispostaPasso(nome, testo, guasto); return { ok: true, testo: 'Passo registrato.' };
    }
    if (strumento !== 'Mondo') mondo()?.alLavoro(nome, strumento);
    // Senza recinto non chiede niente: resta almeno scritto che cosa ha lanciato.
    if (strumento === 'Esegui' && senzaRecinto(nome)) try { fs.mkdirSync(cartellaLog(), { recursive: true }); fs.appendFileSync(path.join(cartellaLog(), 'accesso-completo.log'), `${JSON.stringify({ t: new Date().toISOString(), chi: nome, ...v.data })}\n`, 'utf8'); } catch { /* il registro non ferma il lavoro */ }
    // Mentre lavora a lungo il ponte non bussa: senza questo sembrerebbe spento.
    const vivo = conPonte(nome) && invitati().some((o) => o.nome === nome && o.risponde) ? setInterval(() => staRispondendo(nome, true), 30_000) : undefined;
    const r = await Promise.resolve(t.execute(v.data, {})).finally(() => clearInterval(vivo)); if (vivo) staRispondendo(nome, true); mondo()?.libero(nome);
    if (r.ok !== false && ['Write', 'Append', 'Edit'].includes(strumento)) notaFile(nome, r.path);
    if (strumento === 'Esegui' && r.ok) for (const f of (r.cambiati ?? []).filter((x: string) => !/python-runs|\.pacchetti/.test(x)).slice(0, 5)) mossa(nome, f);
    if (r.ok !== false && (['Write', 'Append', 'Edit', 'Esegui', 'WebSearch', 'WebFetch', 'GitHub', 'Browser', 'Guarda'].includes(strumento) || (strumento === 'Mondo' && !['guarda', 'catalogo', 'forme', 'vai'].includes(v.data.azione)))) mossa(nome, ['Write', 'Append', 'Edit'].includes(strumento) ? r.path : undefined);
    // Era una risposta portata a un agente: ciò che lui ribatte torna nella cassetta, o il discorso morirebbe qui.
    if (a !== detto) { const ribatte = /^.{1,40} risponde: ([\s\S]+)/.exec(String(r.risultato ?? ''))?.[1], m = mondo(); if (ribatte && m?.conversa(nome, a)) lasciaMessaggio(nome, a, ribatte); }
    const testo = aParole(r);
    // Col ponte acceso la posta la ritira solo lui, un giro alla volta: qui andrebbe persa a metà risposta.
    const posta = invitati().some((o) => o.nome === nome && o.ponte) ? [] : prendiMessaggi(nome);
    return { ok: r.ok !== false, testo: `${testo}${posta.length ? `\n\n[Messaggi per te, arrivati dall'isola]\n${posta.map((p) => `${p.da}: ${p.testo}`).join('\n')}\n(Rispondi con Mondo, azione "parla".)` : ''}` };
  }),
];
