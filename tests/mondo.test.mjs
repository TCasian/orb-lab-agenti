import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-mondo-'));
process.env.ORB_STANZA_DIR = path.join(dir, 'stanza');
process.env.ORB_MONDO_FILE = path.join(dir, 'mondo.json');
process.env.ORB_VITA_FILE = path.join(dir, 'vita.json');
process.env.ORB_SWARM_FILE = path.join(dir, 'swarm.json');
process.env.ORB_LAVORO_FILE = path.join(dir, 'lavoro.json');
const ORA = 3_600_000;
// Prima dell'isola la stanza stava nella fotografia della pagina: va portata, non persa.
fs.writeFileSync(process.env.ORB_VITA_FILE, JSON.stringify({ istantanea: { rooms: [{ id: 'room-studio-1', name: 'Il mio studio', theme: 'classic', gridX: 0, gridZ: 0, furniture: [{ instanceId: 'd1', kind: 'desk', x: 86, z: -116, rotDeg: 0 }], builtObjects: [{ id: 'b1', name: 'Faro', author: 'user', x: 10, z: 10, parts: [] }] }] } }));
fs.writeFileSync(process.env.ORB_SWARM_FILE, JSON.stringify({ agents: [{ id: 'a1', name: 'Bruno', role: 'prova', brain: 'cloud', personality: 'x', roomId: 'r', color: '#f97316', active: true }], messages: [], conversations: {} }));
const { Mondo, ARCHITETTO } = await import('../server/mondo.ts');
const { usa } = await import('../server/mondoUsi.ts');
const { applica, differenze, percorso, strada, postoLibero } = await import('../src/mondo/regole.ts');
const { OGGETTI, LUOGHI, PRIMA_ISOLA } = await import('../src/mondo/catalogo.ts');
const nuovo = () => { fs.rmSync(process.env.ORB_MONDO_FILE, { force: true }); return new Mondo({ batti: false }); };

test('il primo giorno tiene lo studio di prima e ci costruisce intorno', () => {
  const m = nuovo();
  assert.equal(m.casa.name, 'Il mio studio');
  assert.equal(m.casa.builtObjects[0].name, 'Faro');
  assert.ok(m.casa.furniture.some((f) => f.instanceId === 'd1'), 'la scrivania resta la stessa');
  assert.equal(m.s.stanze.length, PRIMA_ISOLA.length + 1);
  for (const s of m.s.stanze) assert.ok(strada(m.s.stanze, m.casa.id, s.id).length, `${s.name} si raggiunge`);
});
test('si salva e si ritrova uguale', () => {
  const m = nuovo(); m.casa.name = 'Nome cambiato'; m.chiudi();
  assert.equal(new Mondo({ batti: false }).casa.name, 'Nome cambiato');
});
test('nel catalogo i mobili di ogni luogo esistono, stanno nel posto giusto e non si coprono', () => {
  for (const [t, l] of Object.entries(LUOGHI)) for (const [k, x, z] of l.mobili) {
    assert.ok(OGGETTI[k], `${t}: ${k}`);
    if (OGGETTI[k].dove !== 'ovunque') assert.equal(OGGETTI[k].dove === 'fuori', l.fuori, `${t}: ${k}`);
    assert.ok(Math.abs(x) <= 158 && Math.abs(z) <= 158, `${t}: ${k} è dentro i muri`);
    for (const [k2, x2, z2] of l.mobili) if (k !== 'tappeto' && k2 !== 'tappeto' && (k !== k2 || x !== x2 || z !== z2)) assert.ok(Math.hypot(x - x2, z - z2) > (OGGETTI[k].raggio + OGGETTI[k2].raggio) * 0.6, `${t}: ${k} e ${k2}`);
  }
});
test('costruire è libero, ma rispetta luogo e proprietà', () => {
  const m = nuovo();
  assert.match(m.costruisci('Orb', 'panchina', 'Studio').testo, /all'aperto/);
  assert.ok(m.costruisci('Orb', 'panchina', 'Giardino').ok); assert.ok(m.costruisci('Orb', 'fontana', 'Piazza').ok, 'niente livelli'); assert.ok(m.nuovaStanza('Orb', 'atelier').ok);
  assert.match(m.togli('Orb', 'Faro').testo, /non l'hai costruito tu/);
  assert.ok(m.togli(ARCHITETTO, 'Faro').ok);
  assert.match(m.costruisci('Orb', 'sottomarino').testo, /catalogo/); assert.match(m.costruisci('Orb', 'meteorite', 'Piazza').testo, /catalogo/);
});
test('si demolisce tutto, studio compreso, nessuno resta nel vuoto, e si può annullare', () => {
  const m = nuovo(), prima = structuredClone(m.s.stanze), studio = m.casa.id;
  assert.ok(m.demolisci('dentro', studio).ok); assert.equal(m.cose(m.stanza(studio)).length, 0); assert.ok(m.annullaDemolizione().ok); assert.deepEqual(m.s.stanze, prima);
  assert.ok(m.demolisci('stanza', studio).ok); assert.ok(!m.s.stanze.some((x) => x.id === studio)); m.annullaDemolizione();
  assert.ok(m.demolisci('tutto').ok); assert.equal(m.s.stanze.length, 1); assert.equal(m.s.stanze[0].luogo, 'prato'); assert.equal(m.cose(m.casa).length, 0);
  for (const a of Object.values(m.s.abitanti)) assert.equal(a.stanza, m.casa.id); m.batti(); m.alLavoro('Orb', 'Write'); m.libero('Orb', true); assert.match(m.descrivi('Orb'), /Prato/);
  m.chiudi(); const dopo = new Mondo({ batti: false }); assert.ok(dopo.annullaDemolizione().ok, 'anche dopo un riavvio'); assert.equal(dopo.s.stanze.length, prima.length); assert.ok(!dopo.annullaDemolizione().ok);
  dopo.modifica(dopo.s.stanze.map((x) => ({ id: x.id, via: true }))); assert.equal(dopo.s.stanze[0].luogo, 'prato', 'nemmeno togliendole una a una');
});
test('anche i singoli oggetti tolti tornano, uno alla volta', () => {
  const m = nuovo(), prima = structuredClone(m.s.stanze); m.togli(ARCHITETTO, 'Scrivania'); m.togli(ARCHITETTO, 'Falò'); m.annullaDemolizione(); assert.ok(m.oggetto('Falò', m.casa)); m.annullaDemolizione(); assert.deepEqual(m.s.stanze, prima);
});
test('all\'Architetto si scrive anche se non è sull\'isola, e ogni messaggio si ritira una volta', async () => {
  const { parla } = await import('../server/mondoUsi.ts'); const m = nuovo();
  for (const nome of ['Architetto', "l'architetto"]) assert.ok((await parla(m, 'Bruno', nome, 'ho finito')).ok); const l = m.stato(0).perTe; assert.equal(l.length, 2); assert.equal(l[0].da, 'Bruno'); m.consegnati(l[0].id); assert.equal(m.stato(0).perTe.length, 1);
});
test('un salvataggio di prima, con missioni, bisogni e scintille, si apre pulito', () => {
  const m = nuovo(); m.chiudi(); const v = JSON.parse(fs.readFileSync(process.env.ORB_MONDO_FILE)); delete v.perTe; delete v.ultimoPerTe; delete v.ospiti; Object.assign(v, { missioni: [{ id: 'x' }], dispensa: { raccolto: {} }, conti: {}, scintille: 45, esp: 90, cronaca: [{ t: '2026-01-01', chi: 'Orb', testo: '+30 scintille: un lavoro', tipo: 'premio' }, { t: '2026-01-02', chi: 'Orb', testo: 'Ha dipinto.' }] }); fs.writeFileSync(process.env.ORB_MONDO_FILE, JSON.stringify(v));
  const d = new Mondo({ batti: false }); assert.deepEqual(d.stato(0).perTe, []); assert.equal('scintille' in d.s, false); assert.deepEqual(d.s.cronaca.filter((f) => f.t < '2026-02').map((f) => f.testo), ['Ha dipinto.']); d.scriviGli('Orb', 'ciao'); assert.equal(d.stato(0).perTe[0].id, 1);
});
test('un luogo nuovo si attacca e si raggiunge', () => {
  const m = nuovo();
  const r = m.nuovaStanza('Orb', 'giardino', 'Orto Segreto'); assert.ok(r.ok, r.testo);
  const s = m.s.stanze.at(-1); assert.equal(s.name, 'Orto Segreto'); assert.ok(strada(m.s.stanze, m.casa.id, s.id).length > 1);
  assert.equal(new Set(m.s.stanze.map((x) => `${x.gridX},${x.gridZ}`)).size, m.s.stanze.length, 'nessuna sopra un\'altra');
});
test('un modello scritto da un\'AI: controllo, catalogo, aspetto nuovo e ritorno indietro', async () => {
  const { leggiModello, promptModello, ingombro } = await import('../src/mondo/modelli.ts'), { voce } = await import('../src/mondo/catalogo.ts'), { arrivaModello, parla } = await import('../server/mondoUsi.ts');
  const pz = (x = {}) => ({ f: 'cubo', d: [1, 0.5, 1], p: [0, 0, 0], c: '#a9744a', m: 'legno', ...x }), json = JSON.stringify({ nome: 'Giostra', cosa: 'Gira col vento', come: 'lamp', pezzi: [pz(), pz({ f: 'cylinder', d: [0, 0.4, 2], c: '#fff' }), pz({ f: 'piramide' }), pz({ d: [900, 1, 1] }), pz({ f: 'sfera', d: 0.3, p: [0, '1,2', 0], s: 'luce' })] });
  const a = leggiModello(`Ecco qui!\n\`\`\`json\n${json.replace(/\]\}$/, ',]}')}\n\`\`\`\nFammi sapere.`); assert.equal(a.bozza.pezzi.length, 3); assert.equal(a.avvisi.length, 2); assert.equal(a.bozza.come, 'lamp'); assert.equal(a.bozza.pezzi[1].c, '#ffffff'); assert.equal(a.bozza.pezzi[2].p[1], 1.2);
  const tagliata = leggiModello(json.slice(0, json.indexOf('piramide'))); assert.equal(tagliata.bozza.pezzi.length, 2); assert.equal(tagliata.bozza.nome, 'Giostra'); assert.match(tagliata.avvisi[0], /tagliata/);
  for (const x of ['', 'ciao', '{}', '{"pezzi":[]}', '{"pezzi":"no"}']) assert.equal(leggiModello(x).bozza, undefined, x);
  assert.ok(ingombro(a.bozza.pezzi) >= 14); assert.match(promptModello({ nome: 'Giostra', richiesta: 'di pietra' }), /"Giostra"[\s\S]*di pietra[\s\S]*SOLO con un JSON/); assert.match(promptModello({ nome: '', richiesta: '', diSerie: true, attuale: { nome: 'Letto', cosa: 'x', pezzi: a.bozza.pezzi } }), /Ridisegna[\s\S]*Com'è fatto adesso/);
  const m = nuovo(), r = m.salvaModello(ARCHITETTO, a.bozza); assert.ok(r.ok); assert.equal(r.id, 'mio:giostra'); assert.match(m.catalogo(), /Giostra/);
  assert.ok(m.costruisci('Orb', 'giostra', 'Studio').ok); const c = m.casa.furniture.at(-1); assert.equal(c.kind, 'mio:giostra'); assert.ok((await usa(m, 'Orb', 'Giostra', 'accendi')).ok); assert.equal(m.oggetto('Giostra', m.casa).cosa.active, false, 'si comporta come una lampada');
  assert.ok(m.stato(0).modelli['mio:giostra']); assert.equal(m.stato(m.s.vStanze).modelli, undefined, 'viaggiano solo quando cambiano');
  // Un Claude invitato risponde da solo, e in chat non arriva il JSON.
  m.s.disegna = { Bea: { tipo: 'bed', nome: 'Letto', t: Date.now() } }; assert.equal(arrivaModello(m, 'Bea', 'ciao'), null); assert.ok((await parla(m, 'Bea', 'Architetto', json)).ok); assert.ok(m.s.modelli.bed); assert.equal(voce('bed').nome, 'Letto'); assert.equal(voce('bed').usi[0].id, 'dormi'); assert.doesNotMatch(m.stato(0).perTe.at(-1).testo, /pezzi/); assert.equal(m.s.disegna.Bea, undefined);
  m.chiudi(); const d = new Mondo({ batti: false }); assert.equal(voce('mio:giostra').nome, 'Giostra', 'si ritrova dopo un riavvio');
  assert.ok(d.togliModello('bed').ok); assert.equal(voce('bed').raggio, OGGETTI.bed.raggio); assert.ok(d.togliModello('mio:giostra').ok); assert.ok(!d.s.stanze.some((s) => s.furniture.some((f) => f.kind === 'mio:giostra'))); assert.equal(voce('mio:giostra'), undefined);
});
test("l'Architetto mette ogni oggetto dove vuole, nel punto scelto, e può annullare", () => {
  const m = nuovo(), n = m.casa.furniture.length; for (const k of ['stagno', 'meteorite', 'palma']) assert.ok(m.costruisci(ARCHITETTO, k, m.casa.id, { x: 120, z: 900, rotDeg: 90 }).ok, k);
  const c = m.casa.furniture.at(-1); assert.deepEqual([c.kind, c.x, c.z, c.rotDeg], ['palma', 120, 158, 90]); m.annullaDemolizione(); m.annullaDemolizione(); m.annullaDemolizione(); assert.equal(m.casa.furniture.length, n);
});
test('ciò che mostra il lavoro del gruppo è unico: due lavagne direbbero la stessa cosa', () => {
  const m = nuovo(), quante = (k) => m.s.stanze.flatMap((s) => s.furniture).filter((f) => f.kind === k).length; m.demolisci('tutto'); assert.ok(m.nuovaStanza('Orb', 'rampa').ok); assert.ok(m.nuovaStanza('Orb', 'rampa').ok); assert.ok(m.nuovaStanza('Orb', 'sala').ok); assert.equal(quante('lavagna'), 1); assert.equal(quante('razzo'), 1);
  assert.match(m.costruisci('Bruno', 'lavagna del traguardo', 'Prato').testo, /c'è già/); assert.ok(m.costruisci('Bruno', 'maxischermo', 'Prato').ok); assert.ok(!m.costruisci('Orb', 'maxischermo', 'Prato').ok); m.preparaLavoro(); assert.equal(quante('maxischermo'), 1);
});
test('le case si fanno a stanze: una frase sola, e i disegni restano per gli oggetti', async () => {
  const { makeOrbTools } = await import('../server/mastra/tools.ts'), { finitura, muriDi, progetto } = await import('../src/mondo/modelli.ts'); const m = nuovo(); m.demolisci('tutto');
  const e = m.fabbrica('Bruno', 'casetta', 'cucina e camera da letto, muri di mattoni rossi, pavimento in legno scuro, due finestre', 'Prato'); assert.ok(e.ok, e.testo); assert.equal(m.s.stanze.length, 3);
  const [prato, cu, ca] = m.s.stanze; assert.deepEqual([cu.luogo, ca.luogo], ['cucina', 'camera']); assert.deepEqual([cu.gridX, cu.gridZ], [prato.gridX, prato.gridZ - 1], 'la facciata guarda il prato'); assert.equal(Math.abs(ca.gridX - cu.gridX) + Math.abs(ca.gridZ - cu.gridZ), 1);
  assert.equal(cu.muri.m, 'mattoni'); assert.equal(ca.pavimento.m, 'legno'); assert.equal(cu.finestre, 2); assert.ok(strada(m.s.stanze, prato.id, ca.id).length); assert.ok(m.annullaDemolizione().ok); assert.equal(m.s.stanze.length, 1, 'si annulla in un colpo');
  assert.ok(m.fabbrica('Bruno', 'casa').ok); assert.equal(m.s.stanze.length, 2, 'senza nominare stanze: una, la sua'); assert.ok(m.fabbrica('Orb', 'casa').ok); assert.equal(m.s.stanze.length, 5, 'Orb, su richiesta, la fa intera');
  // Disegnarla a pezzi no, nemmeno con un altro nome; e la risposta dice come si fa.
  const muro = (x, z, w, d) => ({ f: 'cubo', d: [w, 2.2, d], p: [x, 0.1, z], c: '#f3e6cc' }), json = JSON.stringify({ pezzi: [muro(-1.9, 0, 0.1, 4), muro(1.9, 0, 0.1, 4), muro(0, -1.9, 4, 0.1)] });
  for (const nome of ['casa bella', 'rifugio']) assert.match(m.fabbrica('Bruno', nome, json, 'Prato').testo, /a stanze[\s\S]*Oggetto "casa"/); assert.equal(Object.keys(m.s.modelli).length, 0);
  const r = m.fabbrica('Bruno', 'sottomarino'); assert.match(r.testo, /disegnare tu[\s\S]*"pezzi"/); assert.ok(r.testo.length < 2900, String(r.testo.length)); assert.doesNotMatch(makeOrbTools().Mondo.description, /"pezzi"|raggio/, 'non sta nel contesto'); assert.ok(makeOrbTools().Mondo.description.length < 640);
  const pz = JSON.stringify({ pezzi: [{ f: 'cubo', d: [1, 1, 1], p: [0, 0, 0], c: '#a9744a' }] }); assert.ok(m.fabbrica('Bruno', 'pozzo', pz, 'Prato').ok); assert.match(m.fabbrica('Orb', 'pozzo', pz).testo, /disegnato Bruno/); assert.ok(m.fabbrica('Bruno', 'pozzo', pz).ok); assert.equal(m.s.stanze[0].furniture.length, 1);
  // Rifiniture
  const c = m.s.stanze.find((s) => s.luogo === 'cucina'); c.name = 'La mia cucina'; m.nuovaStanza(ARCHITETTO, 'cucina', 'Cucina'); const in_ = 'La mia cucina';
  assert.ok(m.fabbrica('Bruno', 'pavimento', 'piastrelle blu', in_).ok); assert.deepEqual(c.pavimento, { c: '#4668a8', m: 'ceramica' }); assert.ok(m.fabbrica('Bruno', 'muri', 'carta da parati rosa', in_).ok); assert.deepEqual(c.muri, { c: '#e2a0b0', m: 'carta' }); assert.ok(m.fabbrica('Bruno', 'muri', 'verde', in_).ok); assert.equal(c.muri.m, 'carta', 'cambiare colore non cambia materiale');
  assert.ok(m.fabbrica('Bruno', 'finestre', '3', in_).ok); assert.equal(c.finestre, 3); assert.ok(m.fabbrica('Bruno', 'finestre', 'nessuna', in_).ok); assert.equal(c.finestre, 0);
  assert.ok(!m.fabbrica('Bruno', 'muri', 'blu', 'Prato').ok); assert.ok(!m.fabbrica('Bruno', 'pavimento', 'boh', 'Prato').ok); assert.match(m.fabbrica('Bruno', 'panchina', '', 'Atlantide').testo, /Atlantide.* non esiste/);
  assert.ok(m.fabbrica('Bruno', 'porta', 'chiudi nord', in_).ok); assert.deepEqual(c.closedDoors, ['north']);
  assert.deepEqual(muriDi({ muri: '#aabbcc' }), { c: '#aabbcc' }, 'i salvataggi di prima valgono'); assert.equal(finitura('erba', ['legno']).m, undefined); assert.notEqual(finitura('legno scuro').c, finitura('legno chiaro').c); assert.deepEqual(progetto('mah', ['cucina']).stanze, []);
});
test('una stanza completa in una sola azione, con un nome pulito e senza allungare l\'isola in fila', () => {
  const m = nuovo(); m.demolisci('tutto'); const e = m.fabbrica('Bruno', 'stanza cucina', '"Cucina di mare"; muri di piastrelle azzurre; pavimento legno chiaro; 2 finestre; oggetti lampada, pianta e sgabello', 'Prato'); assert.ok(e.ok, e.testo); const c = m.s.stanze.at(-1);
  assert.equal(c.name, 'Cucina di mare'); assert.equal(c.muri.m, 'ceramica'); assert.equal(c.pavimento.m, 'legno'); assert.equal(c.finestre, 2); assert.match(e.testo, /Lampada.*Pianta.*sgabello non è nel catalogo/); assert.ok(c.furniture.some((f) => f.kind === 'lamp'));
  assert.ok(m.annullaDemolizione().ok); assert.equal(m.s.stanze.length, 1, 'si annulla in un colpo');
  for (const t of ['salotto', 'cucina', 'camera', 'studio', 'giardino', 'piazza']) m.nuovaStanza('Orb', t); const x = m.s.stanze.map((s) => s.gridX), z = m.s.stanze.map((s) => s.gridZ); assert.ok(Math.max(...x) - Math.min(...x) <= 3 && Math.max(...z) - Math.min(...z) <= 3, JSON.stringify([x, z]));
  m.dici('Orb', 'parola '.repeat(200)); assert.ok(m.s.abitanti.Orb.dice.testo.length > 1000); assert.ok(m.s.abitanti.Orb.dice.fino - Date.now() > 60_000, 'resta il tempo di leggerla');
});
test("mentre si lavora l'isola resta fuori dal contesto", async () => {
  const { quantoMondo } = await import('../server/orb/quantoMondo.ts'), { contestoTurno } = await import('../server/mastra/contesto.ts'), { loadReminder, comeSiDisegna } = await import('../server/orb/prompt.ts'), { makeOrbTools } = await import('../server/mastra/tools.ts');
  for (const x of ['Cerca le notizie dal mondo e scrivi un riassunto', 'Scrivi lo script che scarica i prezzi', 'Crea un sito per lo studio', 'Costruisci una pagina html', 'installa la libreria python requests e prova il codice']) assert.equal(quantoMondo(x), 'no', x);
  assert.equal(quantoMondo('Confronta le tre fonti', true), 'no'); assert.equal(quantoMondo('Vai in piazza a salutare Bruno', true), 'poco');
  for (const x of ['', 'ciao, come stai?', 'vai allo stagno', 'accendi il falò', 'vai da Bruno']) assert.equal(quantoMondo(x), 'poco', x);
  for (const x of ['costruisci una torre', 'fammi un oggetto 3D a forma di razzo', 'arreda la piazza']) { assert.equal(quantoMondo(x), 'poco', x); assert.equal(quantoMondo(x, false, true), 'tutto', x); }
  assert.equal(quantoMondo('crea un pulsante che lancia lo script dei prezzi'), 'tutto');
  const m = nuovo(), c = (mondo) => contestoTurno({ oggetti3D: [{ nome: 'Faro' }] }, '', [], true, { isola: m.inBreve('Orb'), mondo });
  assert.doesNotMatch(c('no'), /isola|Faro|"build"/i); assert.match(c('poco'), /\[L'isola\] Sei in/); assert.doesNotMatch(c('poco'), /"build"|%/); assert.match(c('tutto'), /"build"/);
  assert.ok(c('poco').length - c('no').length < 260); assert.doesNotMatch(loadReminder(false), /cylinder|FORMATO DELLE PARTI/); assert.match(loadReminder(false), /FORMATO DELLA RISPOSTA[\s\S]*TASK/); assert.match(loadReminder(), /cylinder/); assert.match(comeSiDisegna(), /^OGGETTI 3D[\s\S]*cylinder/); assert.doesNotMatch(comeSiDisegna(), /TASK/);
  assert.ok(!makeOrbTools({}, [], undefined, { senzaMondo: true }).Mondo); assert.ok(makeOrbTools().Mondo);
  assert.ok(m.descrivi('Orb').length < 420);
});
test('gli abitanti si muovono da soli, di notte qualcuno dorme, e gli agenti spenti spariscono', () => {
  const m = nuovo(); assert.ok(m.s.abitanti.Bruno, "l'agente vive sull'isola");
  const posti = new Set(); const t = Date.now(); for (let i = 1; i <= 120; i++) { m.batti(t + i * 90_000); posti.add(m.s.abitanti.Orb.stanza); }
  assert.ok(posti.size >= 3, `ha visto ${posti.size} luoghi`);
  for (const a of Object.values(m.s.abitanti)) { assert.ok(m.s.stanze.some((s) => s.id === a.stanza)); assert.ok(Math.abs(a.x) <= 180 && Math.abs(a.z) <= 180); }
  m.s.ora = 'notte'; let dorme = 0; for (let i = 121; i <= 260; i++) { m.batti(t + i * 90_000); if (m.s.abitanti.Orb.dorme) { dorme++; assert.equal(m.stanza(m.s.abitanti.Orb.stanza).luogo, 'camera'); } } assert.ok(dorme > 0, 'di notte ogni tanto dorme');
  const sw = JSON.parse(fs.readFileSync(process.env.ORB_SWARM_FILE)); fs.writeFileSync(process.env.ORB_SWARM_FILE, JSON.stringify({ ...sw, agents: [] })); m.batti(t + 261 * 90_000); assert.ok(!m.s.abitanti.Bruno); fs.writeFileSync(process.env.ORB_SWARM_FILE, JSON.stringify(sw));
});
test('chi lavora va al posto giusto, poi torna libero', () => {
  const m = nuovo(); m.alLavoro('Orb', 'Esegui'); assert.equal(m.stanza(m.s.abitanti.Orb.stanza).luogo, 'laboratorio'); assert.ok(m.s.abitanti.Orb.lavora);
  m.alLavoro('Orb', 'Write', 'vault/diario.md'); assert.ok(m.cose(m.stanza(m.s.abitanti.Orb.stanza)).some((c) => c.kind === 'obsidian')); m.libero('Orb'); assert.ok(!m.s.abitanti.Orb.lavora);
});
test("le modifiche della pagina non cancellano ciò che intanto ha fatto Orb", () => {
  const m = nuovo(), prima = structuredClone(m.s.stanze), dopo = structuredClone(prima);
  dopo[0].furniture[0].x = 12; dopo[0].name = 'Nuovo nome'; m.costruisci('Orb', 'pianta', 'Studio');
  m.modifica(differenze(prima, dopo));
  assert.equal(m.casa.furniture[0].x, 12); assert.equal(m.casa.name, 'Nuovo nome'); assert.ok(m.casa.furniture.some((f) => f.kind === 'plant'), 'la pianta di Orb c\'è ancora');
  assert.deepEqual(differenze(prima, prima), []);
  assert.equal(applica([prima[0]], [{ id: prima[0].id, via: true }]).length, 0);
});
test('il percorso passa dalle porte; un posto libero non tocca niente', () => {
  const m = nuovo(), st = m.s.stanze, da = m.luogo('Osservatorio'), a = m.luogo('Piazza'), p = percorso(st, da.id, a.id, { x: 5, z: 6 });
  assert.deepEqual(p.at(-1), { x: a.gridX * 360 + 5, z: a.gridZ * 360 + 6 }); assert.equal(p.length, (strada(st, da.id, a.id).length - 1) * 2 + 1);
  for (const s of st) { const q = postoLibero(s, 24, (c) => OGGETTI[c.kind]?.raggio ?? 36); if (q) for (const c of s.furniture) assert.ok(Math.hypot(c.x - q.x, c.z - q.z) > 24, s.name); }
});
test('un uso che l\'oggetto non ha va a chi ce l\'ha, o è un no: mai un falso "fatto"', async () => {
  const m = nuovo(), r = await usa(m, 'Orb', 'scrivania', 'dipingi', 'una sfera'); assert.ok(r.ok); assert.match(r.testo, /una sfera/);
  assert.ok(m.s.stanze.some((s) => s.furniture.some((c) => c.kind === 'cavalletto' && c.stato?.titolo === 'una sfera')));
  const n = await usa(m, 'Orb', 'letto', 'vola'); assert.ok(!n.ok); assert.match(n.testo, /non serve/);
});
test('un passo sull\'isola si chiude con ciò che è successo lì, senza inventare un file', async () => {
  const { inizia, segnaProva, chiudiPasso, strumentiPer, svuotaLavori } = await import('../server/lavoro.ts'); svuotaLavori();
  inizia('Orb', 'giro', [{ testo: 'Guarda i fiori in giardino' }, { testo: 'Scrivi un file con il riassunto' }]);
  assert.ok(strumentiPer('Orb', ['Mondo', 'Write']).includes('Mondo')); assert.match(chiudiPasso('Orb', 'fatto'), /NON ANCORA/);
  segnaProva('Orb', 'isola usa'); assert.match(chiudiPasso('Orb', 'fatto'), /con prova/);
  segnaProva('Orb', 'isola usa'); assert.match(chiudiPasso('Orb', 'fatto'), /NON ANCORA/); svuotaLavori();
});
test('gli oggetti che eseguono codice rispettano i permessi', async () => {
  const m = nuovo(); assert.ok(m.disegnato('Orb', { name: 'Bottone', parts: [{ shape: 'box' }], scriptPath: 'progetti/non-c-e.py' }, 'Studio').ok);
  assert.match((await usa(m, 'Orb', 'Bottone', '', '', { python: false })).testo, /non permette/);
});
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

test('i mobili danno la schiena al muro e guardano la stanza', async () => {
  const { versoDentro, raddrizza } = await import('../src/mondo/regole.ts'), { LUOGHI } = await import('../src/mondo/catalogo.ts');
  assert.deepEqual([versoDentro(0, -140), versoDentro(-140, 0), versoDentro(140, 0), versoDentro(0, 140), versoDentro(0, 0)], [0, 270, 90, 180, 0]);
  // La libreria di Orb e le poltrone di prima guardavano il muro; chi è già a posto o l'ha girato l'Architetto non si tocca.
  assert.equal(raddrizza({ kind: 'obsidian', x: -140, z: 70, rotDeg: 90 }).rotDeg, 270); assert.equal(raddrizza({ kind: 'poltrona', x: 122, z: 110, rotDeg: 320 }).rotDeg, 40);
  assert.equal(raddrizza({ kind: 'obsidian', x: -140, z: 70, rotDeg: 270 }).rotDeg, 270); assert.equal(raddrizza({ kind: 'obsidian', x: 140, z: 0, rotDeg: 0, di: 'Nora' }).rotDeg, 90); assert.equal(raddrizza({ kind: 'lamp', x: 142, z: -40, rotDeg: 0 }).rotDeg, 0);
  for (const [k, l] of Object.entries(LUOGHI)) if (!l.fuori) for (const [kind, x, z, r = 0] of l.mobili) assert.equal(raddrizza({ kind, x, z, rotDeg: r }).rotDeg, r, `${k}: ${kind}`);
});

test('chi costruisce sceglie dove, la regola trova il posto che ha senso', async () => {
  const { postoSensato, malmesso } = await import('../src/mondo/regole.ts'), corpo = (c) => ({ kind: c.kind, raggio: OGGETTI[c.kind]?.raggio ?? 36, ...(c.mezzi ? { mezzi: c.mezzi, muro: c.muro } : {}) }), vuota = () => ({ id: 'a', name: 'A', gridX: 0, gridZ: 0, furniture: [], builtObjects: [] });
  const metti = (s, kind, x, z, porte = ['south']) => { const p = postoSensato(s, { kind, raggio: OGGETTI[kind].raggio }, porte, corpo, x === undefined ? undefined : { x, z }); if (p) s.furniture.push({ instanceId: `${kind}${s.furniture.length}`, kind, di: 'Nora', ...p }); return p; };
  // Un armadio voluto in mezzo alla stanza finisce contro un muro, con la schiena al muro.
  let s = vuota(), p = metti(s, 'obsidian', 20, 10); assert.ok(Math.max(Math.abs(p.x), Math.abs(p.z)) > 140, JSON.stringify(p)); assert.equal(malmesso(s, s.furniture[0], ['south'], corpo), false);
  assert.equal(metti(vuota(), 'obsidian', 150, 0, []).rotDeg, 90); assert.equal(metti(vuota(), 'obsidian', -150, 0, []).rotDeg, 270);
  // Mai davanti a una porta, e mai uno dentro l'altro, nemmeno chiedendo sempre lo stesso punto.
  s = vuota(); for (const k of ['desk', 'bed', 'obsidian', 'tavolo', 'poltrona', 'lamp', 'plant']) assert.ok(metti(s, k, 0, 150), k); for (const c of s.furniture) assert.equal(malmesso(s, c, ['south'], corpo), false, `${c.kind} ${c.x},${c.z},${c.rotDeg}`);
  // La poltrona guarda il tavolo.
  s = vuota(); metti(s, 'tavolo'); p = metti(s, 'poltrona'); const t = s.furniture[0], g = (p.rotDeg * Math.PI) / 180, d = [t.x - p.x, t.z - p.z], n = Math.hypot(...d); assert.ok((-Math.sin(g) * d[0] + Math.cos(g) * d[1]) / n > 0.95);
  // Le stanze di serie sono già a posto da sole.
  for (const [nome, l] of Object.entries(LUOGHI)) if (!l.fuori) { const st = { ...vuota(), furniture: l.mobili.map(([kind, x, z, rotDeg = 0]) => ({ kind, x, z, rotDeg })) }; for (const c of st.furniture) assert.equal(malmesso(st, c, ['north', 'south', 'east', 'west'], corpo), false, `${nome}: ${c.kind} ${c.x},${c.z}`); }
  // Dal gioco: Orb chiede un punto assurdo, l'Architetto invece mette dove vuole.
  const m = nuovo(); m.costruisci('Orb', 'obsidian', m.casa.id, { x: 5, z: 5 }); const c = m.casa.furniture.at(-1); assert.ok(Math.max(Math.abs(c.x), Math.abs(c.z)) > 140); m.costruisci(ARCHITETTO, 'obsidian', m.casa.id, { x: 5, z: 5, rotDeg: 45 }); assert.deepEqual([m.casa.furniture.at(-1).x, m.casa.furniture.at(-1).rotDeg], [5, 45]);
});

test('colori vivaci per regola, una voce a testa', async () => {
  const { vivace } = await import('../src/mondo/modelli.ts'), { tonoDi, TONO_ORB, daLeggere } = await import('../src/mondo/toni.ts'), sat = (h) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255), a = Math.max(r, g, b), i = Math.min(r, g, b); return a === i ? 0 : (a - i) / (1 - Math.abs(a + i - 1)); };
  for (const c of ['#7a6a5a', '#5b5048', '#6f7f78', '#808080', '#3a3530']) assert.ok(sat(vivace(c, undefined, true)) > 0.24, `${c} ${vivace(c, undefined, true)}`); assert.ok(sat(vivace('#8a7a5a')) > sat('#8a7a5a') + 0.1);
  for (const [c, m] of [['#ffffff'], ['#f4efe4'], ['#23262e'], ['#8c99a6', 'metallo']]) assert.ok(Math.abs(sat(vivace(c, m)) - sat(c)) < 0.35); assert.equal(vivace('#ffffff'), '#ffffff'); assert.equal(vivace('#2b2b2b'), '#2b2b2b'); assert.equal(vivace('rosso'), 'rosso');
  const nomi = ['Pisellone', 'Pisellino', 'claudiolino', 'Nora', 'Bruno']; const toni = nomi.map((n) => tonoDi(n, nomi)); assert.equal(new Set(toni).size, 5); assert.ok(!toni.includes(TONO_ORB)); assert.equal(tonoDi('Orb', nomi), TONO_ORB); assert.equal(tonoDi('Nora', [...nomi].reverse()), toni[3]);
  assert.deepEqual(daLeggere('Passo 1 di 8. **Fatto**: vedi `agenti/nora/prezzi.md` e https://x.it/a\n\n```js\nvar a\n```'), ['Fatto : vedi prezzi.md e un link']); assert.ok(daLeggere('parola '.repeat(200)).every((x) => x.length <= 220));
});

test('la terra: si allarga, non si spezza, e la natura resta la stessa', async () => {
  const { siPuo, natura, costa, emerse, uscite, riempita, CELLA, unite, ciSta } = await import('../src/mondo/terreno.ts'), c = (gridX, gridZ) => ({ gridX, gridZ }), casa = [{ id: 'a', ...c(0, 0), dentro: true }];
  assert.equal(siPuo('terreno', c(1, 0), casa, []), null); assert.equal(siPuo('terreno', c(3, 0), casa, []), null); assert.match(siPuo('terreno', c(9, 0), casa, []), /lontano/); assert.match(siPuo('terreno', c(0, 0), casa, []), /già/); assert.equal(siPuo('togli', c(1, 0), casa, ['1,0', '2,0']), null, 'si può spezzare'); assert.match(siPuo('togli', c(1, 0), [], ['1,0']), /ultimo/); assert.equal(siPuo('togli', c(2, 0), casa, ['1,0', '2,0']), null); assert.equal(siPuo('stanza', c(2, 0), casa, ['1,0', '2,0']), null); assert.match(siPuo('stanza', c(0, 0), casa, []), /già una stanza/);
  assert.deepEqual(riempita([c(0, 0), c(1, 1)]).sort(), ['0,1', '1,0']); assert.ok(unite(emerse(casa, ['1,0']))); const riva = costa([c(0, 0)]); assert.ok(riva(0, 0) < -4 && riva(CELLA * 3, 0) > 3);
  // Un pezzo nuovo porta la sua natura e non rimescola quella che c'era.
  const T = ['1,0', '2,0', '1,1', '2,1', '3,0', '3,1'], prima = natura(casa, T), dopo = natura(casa, [...T, '4,0']); assert.ok(prima.length > 8, String(prima.length)); assert.ok(dopo.length > prima.length); assert.ok(prima.some((p) => p.riva > -1.6 && ['sasso', 'palma'].includes(p.tipo)), 'pietre sulla spiaggia');
  const lontane = prima.filter((p) => p.x < CELLA * 2.4 && p.riva < -2.5); assert.ok(lontane.length && lontane.every((p) => dopo.some((q) => q.id === p.id && q.tipo === p.tipo && q.x === p.x)));
  // Attorno a una casa il perimetro è pulito, con un margine: e una casa nuova lo pulisce.
  const muro = (p, s) => Math.max(Math.abs(p.x - s.gridX * CELLA), Math.abs(p.z - s.gridZ * CELLA)) - CELLA / 2, due = [...casa, { id: 'b', ...c(2, 0), dentro: true }]; for (const p of natura(due, T)) for (const s of due) assert.ok(muro(p, s) > (['albero', 'pino', 'palma'].includes(p.tipo) ? 2.1 : 1), `${p.tipo} a ${muro(p, s).toFixed(2)} m`);
  // Spostata resta dove l'ho messa, tolta non torna.
  const p = prima.find((q) => q.riva < -2.5), m = natura(casa, T, { [p.id]: { x: 3 * CELLA, z: 0.5, tipo: p.tipo, scala: 1 } }).find((q) => q.id === p.id); assert.equal(m.x, 3 * CELLA); assert.ok(!natura(casa, T, { [p.id]: null }).some((q) => q.id === p.id)); assert.match(ciSta('pino', 0.5, 0, casa, riva), /casa/); assert.match(ciSta('pino', 40, 0, casa, riva), /acqua/);
  assert.deepEqual([...uscite(casa, () => false)], ['a'], 'da una casa sola si esce'); assert.equal(uscite([{ id: 'a', ...c(0, 0) }, { id: 'g', ...c(0, 1), f: 1 }], (s) => Boolean(s.f)).size, 0);
});

test('il cantiere: terreno, stanze con nome e padrone, e si torna indietro', () => {
  const m = nuovo(), n = m.s.stanze.length, xs = m.s.stanze.map((s) => s.gridX), X = Math.max(...xs) + 1, Z = m.s.stanze.find((s) => s.gridX === X - 1).gridZ;
  assert.ok(m.metteTerreno(X, Z).ok); assert.ok(!m.metteTerreno(X, Z).ok); assert.ok(!m.metteTerreno(X + 25, Z).ok); assert.ok(m.metteTerreno(X + 1, Z).ok); assert.equal(m.s.stanze.length, n, 'il terreno non è una stanza: non pesa nei contesti');
  assert.ok(m.nuovaStanza(ARCHITETTO, 'vuota', 'Archivio clienti', { gridX: X + 1, gridZ: Z }).ok); const s = m.s.stanze.at(-1); assert.deepEqual([s.name, s.gridX, s.furniture.length], ['Archivio clienti', X + 1, 0], 'vuota davvero, senza tappeto');
  assert.ok(m.assegna(s.id, 'Orb').ok); assert.equal(s.di, 'Orb'); assert.equal(s.name, 'Archivio clienti', 'il nome scelto resta'); assert.ok(s.furniture.some((f) => f.kind === 'bed')); assert.equal(m.s.stanze.filter((x) => x.di === 'Orb').length, 1); m.assegna(s.id, ''); assert.equal(s.di, undefined); assert.ok(!m.assegna(m.s.stanze.find((x) => LUOGHI[x.luogo].fuori).id, 'Orb').ok);
  // Tolta la stanza resta la terra; tolta la terra torna il mare. E tutto si annulla.
  assert.ok(m.togliDa(X + 1, Z).ok); assert.ok(m.s.terreno.includes(`${X + 1},${Z}`)); assert.ok(m.togliDa(X + 1, Z).ok); assert.ok(!m.s.terreno.includes(`${X + 1},${Z}`)); m.annullaDemolizione(); assert.ok(m.s.terreno.includes(`${X + 1},${Z}`)); m.annullaDemolizione(); assert.equal(m.s.stanze.at(-1).name, 'Archivio clienti');
  assert.ok(m.ritocca('1,0:3', { x: 5, z: 2, tipo: 'pino', scala: 9 }).ok); assert.equal(m.s.natura['1,0:3'].scala, 1.6); assert.ok(m.ritocca('1,0:4', null).ok); assert.ok(!m.ritocca('../x', null).ok); assert.ok(!m.ritocca('1,0:3', { x: NaN, z: 2, tipo: 'pino', scala: 1 }).ok); m.annullaDemolizione(); assert.ok(!('1,0:4' in m.s.natura));
  // Una casa accanto a un giardino sposta gli alberi che avrebbe contro il muro.
  const g = m.s.stanze.find((x) => x.luogo === 'giardino'), lato = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([x, z]) => !m.s.stanze.some((q) => q.gridX === g.gridX + x && q.gridZ === g.gridZ + z)); g.furniture = [{ instanceId: 'al', kind: 'albero', x: lato[0] * 150, z: lato[1] * 150, rotDeg: 0 }]; assert.ok(m.nuovaStanza(ARCHITETTO, 'vuota', 'Capanno', { gridX: g.gridX + lato[0], gridZ: g.gridZ + lato[1] }).ok); const al = g.furniture.find((f) => f.instanceId === 'al'); assert.ok(!al || al.x * lato[0] + al.z * lato[1] <= 62);
});

test('spezzata in due, l\'isola si ricuce con un ponte su cui si cammina', async () => {
  const { ponti, sulPonte, costa, CELLA, asciutte, natura, uscite } = await import('../src/mondo/terreno.ts'), { conTerreno, percorso: via } = await import('../src/mondo/regole.ts'), casa = [{ id: 'a', gridX: 0, gridZ: 0, dentro: true, furniture: [], builtObjects: [], name: 'A' }];
  assert.deepEqual(ponti(casa, ['1,0', '2,0']), [], 'unita: nessun ponte'); assert.deepEqual(ponti(casa, ['2,0']), [], 'una cella sola la copre già la spiaggia');
  for (const [terreno, quanti] of [[['4,0'], 1], [['6,0', '7,0'], 1], [['4,3'], 1], [['5,0', '0,6'], 2]]) {
    const l = ponti(casa, terreno); assert.equal(l.length, quanti, terreno.join()); const riva = costa([casa[0], ...terreno.map((k) => { const [gridX, gridZ] = k.split(',').map(Number); return { gridX, gridZ }; })]);
    for (const p of l) { assert.ok(riva(p.x0, p.z0) < -0.8 && riva(p.x1, p.z1) < -0.8, 'poggia all\'asciutto'); assert.ok(riva((p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2) > -0.6, 'sopra l\'acqua'); assert.ok(sulPonte(l, (p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2) > 0.2); assert.equal(sulPonte(l, p.x0 + 90, p.z0), null); for (const q of natura(casa, terreno)) assert.ok(Math.hypot(q.x - p.x0, q.z - p.z0) > 1.8, 'imbocco libero'); }
  }
  assert.ok(ponti(casa, ['7,0'])[0].lungo > ponti(casa, ['5,0'])[0].lungo + 9, 'si allunga quanto serve');
  // Chi va dall'altra parte ci passa sopra, senza bagnarsi mai.
  const T = ['5,0', '6,0'], l = ponti(casa, T), grafo = conTerreno(casa, asciutte(casa, T), uscite(casa, () => false), () => false, l), M = 0.015, punti = [{ x: 0, z: 0 }, ...via(grafo, 'a', 'terra:6,0', { x: 0, z: 0 })].map((p) => ({ x: p.x * M, z: p.z * M })), riva = costa([{ gridX: 0, gridZ: 0 }, { gridX: 5, gridZ: 0 }, { gridX: 6, gridZ: 0 }]); assert.ok(punti.length > 4);
  for (let i = 1; i < punti.length; i++) for (let k = 0; k <= 20; k++) { const x = punti[i - 1].x + (punti[i].x - punti[i - 1].x) * k / 20, z = punti[i - 1].z + (punti[i].z - punti[i - 1].z) * k / 20; assert.ok(riva(x, z) < -0.3 || sulPonte(l, x, z) !== null, `in acqua a ${x.toFixed(1)},${z.toFixed(1)}`); }
});

test('il Rifugio è in ordine con tutte le porte aperte, e il gatto dorme vicino al fuoco', async () => {
  const { malmesso } = await import('../src/mondo/regole.ts'), { stanzaDa } = await import('../server/mondo.ts'), { OGGETTI } = await import('../src/mondo/catalogo.ts');
  const s = stanzaDa('rifugio', 0, 0), corpo = (c) => ({ kind: c.kind, raggio: OGGETTI[c.kind]?.raggio ?? 36 }), male = s.furniture.filter((c) => malmesso(s, c, ['north', 'south', 'east', 'west'], corpo)).map((c) => `${c.kind} ${c.x},${c.z}`); assert.deepEqual(male, []);
  const m = nuovo(); m.nuovaStanza('Architetto', 'rifugio'); const r = m.s.stanze.at(-1); m.compagnia(r.id); assert.equal(m.s.gatto.stanza, r.id); assert.equal(m.s.gatto.fa, 'dorme al caldo'); const f = r.furniture.find((c) => c.kind === 'camino'); assert.ok(Math.hypot(m.s.gatto.x - f.x, m.s.gatto.z - f.z) < 110); assert.ok(m.s.gatto.prossima > Date.now());
  m.compagnia(''); assert.equal(m.s.gatto.prossima, 0, 'poi torna alla sua vita');
});

test('le uscite restano libere, chiunque ci metta qualcosa', async () => {
  const { ostruisce, porteAperte } = await import('../src/mondo/regole.ts'), { uscite } = await import('../src/mondo/terreno.ts'), { LUOGHI, OGGETTI } = await import('../src/mondo/catalogo.ts'), corpo = (c) => ({ kind: c.kind, raggio: OGGETTI[c.kind]?.raggio ?? 36 });
  const m = nuovo(); for (const t of ['studio', 'cucina', 'giardino', 'rifugio']) m.nuovaStanza('Architetto', t); const fuori = (x) => Boolean(LUOGHI[x.luogo]?.fuori), chiusa = () => m.s.stanze.flatMap((s) => { const p = porteAperte(m.s.stanze, s, uscite(m.s.stanze, fuori).has(s.id)); return s.furniture.filter((c) => ostruisce(c, p, corpo)).map((c) => `${s.name}: ${c.kind} ${c.x},${c.z}`); });
  assert.deepEqual(chiusa(), []); let provati = 0;
  for (const s of m.s.stanze) for (const [x, z] of [[0, -140], [0, 140], [-140, 0], [140, 0]]) { const p = porteAperte(m.s.stanze, s, uscite(m.s.stanze, fuori).has(s.id)); if (!ostruisce({ kind: 'plant', x, z }, p, corpo)) continue; provati++; m.costruisci('Architetto', fuori(s) ? 'lanterna' : 'plant', s.id, { x, z, rotDeg: 0 }); assert.deepEqual(chiusa(), [], `${s.name} ${x},${z}`); }
  assert.ok(provati > 3);
});
test('la libreria parte vuota: chi salva stampa, porta il libro allo scaffale, poi torna al lavoro', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.now() }); const m = nuovo(); m.nuovaStanza('Architetto', 'studio'); assert.deepEqual(m.s.libri ?? [], []); const a = m.chi('Ada');
  m.salvato('Ada', 'agenti/ada/video.py'); assert.equal(a.porta.fase, 'stampa'); assert.match(a.fa, /stampa «video\.py»/); const tavolo = m.s.stanze.flatMap((s) => s.furniture).find((f) => f.instanceId === a.oggetto); assert.equal(tavolo.kind, 'desk', 'al computer');
  m.alLavoro('Ada', 'WebSearch'); m.salvato('Ada', 'agenti/ada/note.md'); assert.equal(a.porta.f, 'agenti/ada/video.py', 'non si interrompe'); t.mock.timers.tick(4700); assert.equal(a.porta.fase, 'porta'); assert.equal(m.s.stanze.flatMap((s) => s.furniture).find((f) => f.instanceId === a.oggetto).kind, 'obsidian'); assert.equal((m.s.libri ?? []).length, 0, 'non c\'è finché non lo posa');
  t.mock.timers.tick(25_000); assert.equal(a.porta, undefined); assert.deepEqual(m.s.libri.map((l) => l.f), ['agenti/ada/video.py', 'agenti/ada/note.md']); m.salvato('Ada', 'agenti/ada/video.py'); assert.equal(a.porta, undefined, 'una versione nuova non rifà il giro'); assert.equal(m.s.libri.length, 2); m.salvato('Ada', 'agenti/ada/diario.md'); assert.equal(m.s.libri.length, 2);
  m.libero('Ada'); for (let i = 0; i < 150; i++) m.riponi({ f: `f${i}`, chi: 'Ada', c: '#fff', t: i, m: m.s.libri[0].m }); assert.ok(m.s.libri.filter((l) => l.m === m.s.libri[0].m).length <= 52, 'uno scaffale non trabocca');
});

test('le altre isole si vedono, si raggiungono e ci si costruisce', async () => {
  const m = nuovo(); m.s.stanze = m.s.stanze.slice(0, 1); m.s.stanze[0].gridX = 0; m.s.stanze[0].gridZ = 0; assert.equal(m.isoleInBreve(), '', 'una sola: niente da dire');
  m.s.terreno = ['-1,-5', '3,-4', '1,-7']; const l = m.isole(); assert.deepEqual(l.map((i) => i.nome), ['Isola principale', 'Isola 2', 'Isola 3', 'Isola 4']); assert.match(l[1].dove, /nord/); assert.match(l[2].dove, /nord-est/);
  assert.match(m.descrivi('Ada'), /Isola 2 \(a nord[^)]*, vuota\)/); assert.match(m.inBreve('Orb'), /Isola 3/);
  assert.ok(m.vai('Ada', "un'altra isola").ok); assert.equal(m.chi('Ada').stanza, 'terra:-1,-5'); m.vai('Bea', 'altre isole'); assert.notEqual(m.chi('Bea').stanza, m.chi('Ada').stanza, 'non tutti sulla stessa');
  // Costruendo dove si sta, la terra nuda diventa un prato vero e nessuno resta sospeso.
  const e = m.fabbrica('Ada', 'panchina'); assert.ok(e.ok, e.testo); const p = m.s.stanze.at(-1); assert.deepEqual([p.gridX, p.gridZ, p.luogo], [-1, -5, 'prato']); assert.equal(m.chi('Ada').stanza, p.id); assert.ok(p.furniture.some((f) => f.kind === 'panchina'));
  const s = m.fabbrica('Bea', 'stanza studio', 'Faro; muri di legno', 'isola 3'); assert.ok(s.ok, s.testo); assert.deepEqual([m.s.stanze.at(-1).gridX, m.s.stanze.at(-1).gridZ, m.s.stanze.at(-1).name], [3, -4, 'Faro']);
  const c = m.fabbrica('Bea', 'casa', 'muri di mattoni', "l'isola 4"); assert.ok(c.ok, c.testo); assert.ok(m.isole().find((i) => i.nome === 'Isola 4').stanze.length >= 2, 'la casa sta lì');
  assert.equal(m.isole().length, 4, 'nessuna isola si è attaccata a un\'altra'); assert.match(m.fabbrica('Ada', 'letto', '', 'isola 9').testo, /non esiste.*Isola 2/); assert.ok(m.vai('Ada', 'Faro').ok);
  // Senza dire dove si resta sulla principale; tolta la terra, chi c'era torna a casa.
  m.vai('Ada', 'isola principale'); m.nuovaStanza('Ada', 'cucina'); assert.equal(Math.abs(m.s.stanze.at(-1).gridX) + Math.abs(m.s.stanze.at(-1).gridZ), 1);
  m.s.terreno.push('-5,0'); m.vai('Ada', 'isola 5'); assert.equal(m.chi('Ada').stanza, 'terra:-5,0'); m.togliDa(-5, 0); assert.ok(m.s.stanze.some((q) => q.id === m.chi('Ada').stanza));
});

test('il campanello chiama davvero chi abita la stanza, anche se l\'ha disegnato un agente', async () => {
  const m = nuovo(), { voce } = await import('../src/mondo/catalogo.ts'); m.nuovaStanza('Bruno', 'studio', 'Stanza di Bruno'); const s = m.s.stanze.at(-1); s.di = 'Bruno'; const suona = (o, chi = ARCHITETTO) => usa(m, chi, o); m.passo({ stanza: s.id, x: 10, z: 20 }); m.vai('Bruno', m.casa.id);
  assert.ok(m.costruisci(ARCHITETTO, 'Campanello', s.id).ok); const id = s.furniture.at(-1).instanceId, e = await suona(id); assert.ok(e.ok, e.testo); assert.match(e.testo, /Arriva Bruno/); const b = m.s.abitanti.Bruno; assert.equal(b.stanza, s.id); assert.ok(Math.hypot(b.x - 10, b.z - 20) < 130, 'accanto a chi ha suonato'); assert.match(b.dice.testo, /Eccomi/); assert.ok(b.chiamato > Date.now()); m.batti(); assert.equal(m.s.abitanti.Bruno.stanza, s.id, 'resta ad ascoltare');
  // Disegnato come aveva fatto Pisellino: solo aspetto, nessun "come".
  const J = '{"cosa":"un campanello da tavolo con bottone rosso per chiamare Bruno","pezzi":[{"f":"cubo","d":[0.3,0.1,0.3],"p":[0,0,0],"c":"#fff"}]}', d = m.fabbrica('Bruno', 'Campana mia', J, s.id); assert.match(d.testo, /Funziona come/); assert.equal(voce('mio:campana-mia').usi[0].id, 'chiama'); assert.ok((await suona(s.furniture.at(-1).instanceId)).ok);
  assert.match(m.fabbrica('Bruno', 'Ventaglio', J.replace('campanello da tavolo con bottone rosso per chiamare Bruno', 'ventaglio'), s.id).testo, /non fa niente/); assert.equal((await suona(id, 'Bruno')).ok, false, 'non chiama se stesso');
});

test('un agente disegna oggetti che si muovono e servono a qualcosa, e sa che cosa ha fatto davvero', async () => {
  const { leggiModello, formatoBreve, cosaFa, inTesto } = await import('../src/mondo/modelli.ts'), { voce } = await import('../src/mondo/catalogo.ts'), C = await import('../server/config.ts'), P = '"pezzi":[{"f":"cubo","d":[0.6,0.5,0.6],"p":[0,0,0],"c":"#a9744a"},{"f":"cubo","d":[0.1,0.9,0.03],"p":[0,0.6,0.35],"c":"#e0733d","n":"Pala"}]';
  const esempio = /^\{.*\}$/m.exec(formatoBreve())[0], l = leggiModello(esempio); assert.deepEqual(l.avvisi, [], 'l\'esempio che ricevono è giusto'); assert.equal(l.bozza.anima[0].n, 'pala'); assert.equal(l.bozza.usi[0].id, 'accendi'); assert.deepEqual(leggiModello(inTesto(l.bozza)).bozza, l.bozza, 'si rilegge uguale');
  const x = leggiModello(`{"usi":[{"nome":"Lancia","script":"../fuori.py"},{"nome":"Male","script":"rm -rf"},{"nome":""}],"anima":[{"n":"boh","fa":"gira"},{"n":"pala","fa":"vola"},{"n":"pala","fa":"apre","quanto":9999,"ogni":0,"quando":"lancia"}],${P}}`); assert.equal(x.bozza.usi[0].script, undefined, 'fuori dalla stanza no'); assert.equal(x.bozza.anima.length, 1); assert.deepEqual([x.bozza.anima[0].quanto, x.bozza.anima[0].ogni, x.bozza.anima[0].quando], [180, 0.15, 'lancia']); assert.ok(x.avvisi.length >= 5); assert.match(cosaFa(x.bozza), /«Male»: NON FA NIENTE/);
  const m = nuovo(), s = m.casa, J = `{"cosa":"un ventilatore","usi":[{"nome":"Accendi","accende":"cambia","dice":["Che aria!","Fresco!"]},{"nome":"Esercizio","chiede":"l'argomento","script":"agenti/bruno/es.py"}],"anima":[{"n":"pala","fa":"gira","quando":"acceso"}],${P}}`, e = m.fabbrica('Bruno', 'Ventilatore', J, s.id); assert.ok(e.ok, e.testo); assert.match(e.testo, /pala gira[\s\S]*es\.py non esiste ancora[\s\S]*provalo/);
  const c = s.furniture.at(-1); assert.equal(c.active, false, 'nasce spento'); assert.deepEqual(voce(c.kind).usi.map((q) => [q.id, q.chiede]), [['accendi', undefined], ['esercizio', "l'argomento"]]);
  const a = await usa(m, ARCHITETTO, c.instanceId, 'accendi'); assert.ok(a.ok); assert.match(a.testo, /aria|Fresco/); const d = s.furniture.find((f) => f.instanceId === c.instanceId); assert.equal(d.active, true); assert.equal(d.uso.id, 'accendi'); assert.match((await usa(m, ARCHITETTO, c.instanceId, 'esercizio')).testo, /scrivi l'argomento/);
  assert.match((await usa(m, ARCHITETTO, c.instanceId, 'esercizio', 'cicli', { python: false })).testo, /non permette/); fs.mkdirSync(path.join(C.STANZA_DIR, 'agenti/bruno'), { recursive: true }); fs.writeFileSync(path.join(C.STANZA_DIR, 'agenti/bruno/es.py'), 'import sys\nprint("Esercizio su", sys.argv[1])'); const r = await usa(m, ARCHITETTO, c.instanceId, 'esercizio', 'cicli', { python: true, approvaPython: false }); assert.equal(r.testo, 'Esercizio su cicli', 'lo script parte davvero e si legge solo ciò che stampa');
  fs.writeFileSync(path.join(C.STANZA_DIR, 'agenti/bruno/es.py'), 'raise ValueError("argomento strano")'); assert.match((await usa(m, ARCHITETTO, c.instanceId, 'esercizio', 'x', { python: true, approvaPython: false })).testo, /non è andato.*argomento strano/); assert.match(m.fabbrica('Bruno', 'Vaso', `{"cosa":"un vaso",${P}}`, s.id).testo, /non si muove e non fa niente/);
});

test('le regole per inventare un oggetto arrivano con la richiesta, e solo allora', async () => {
  const { guidaOggetti } = await import('../src/mondo/modelli.ts'); for (const t of ['vorrei che in ogni stanza ci sia un bottone per chiamare il proprietario', 'costruite sull\'isola un distributore di esercizi', 'fammi un oggetto animato nel laboratorio']) assert.match(guidaOggetti(t), /sys\.argv[\s\S]*PROVALO/, t);
  for (const t of ['cerca notizie su oggetti antichi', 'crea una pagina web con un bottone', 'com\'è la stanza di Orb?', 'scrivi uno script che pulisce i dati']) assert.equal(guidaOggetti(t), '', t);
});
