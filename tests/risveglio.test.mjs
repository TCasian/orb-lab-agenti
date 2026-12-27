import test from 'node:test';
import assert from 'node:assert/strict';
import { passiInSospeso, turniAVuoto, messaggioRisveglio, risveglio, deveAgire, chiedeAzione, promette } from '../server/risveglio.ts';

const progetti = '# Progetti\n## Stato\n- Totem: in corso\n\n## Prossimi passi\n- Costruire il totem (fatto)\n- [x] Leggere la stanza\n- [ ] Definire una ricerca\n2. Mappare i limiti\n\n## Note\n- altro';
const dorme = { last: '[TICK] x', reply: { actions: [] }, web: [{ tool: 'Read' }] };

test('risveglio: prende solo i passi aperti scritti da Orb', () => {
  assert.deepEqual(passiInSospeso(progetti), ['Definire una ricerca', 'Mappare i limiti']);
  assert.deepEqual(passiInSospeso('# Progetti\nniente'), []);
});

test('risveglio: conta solo i turni a vuoto consecutivi', () => {
  const fa = { last: '[TICK] x', reply: { actions: [{ type: 'build' }] } };
  assert.equal(turniAVuoto([dorme, fa, dorme, dorme]), 2);
  assert.equal(turniAVuoto([dorme, { ...dorme, web: [{ tool: 'Write' }] }]), 0);
  assert.equal(turniAVuoto([dorme, { ...dorme, last: 'ciao' }, dorme]), 1);
  assert.equal(turniAVuoto([]), 0);
});

test('risveglio: spinge solo dopo due turni a vuoto e resta un [TICK]', () => {
  assert.equal(messaggioRisveglio('[TICK] a', [], 0), '[TICK] a');
  assert.match(messaggioRisveglio('[TICK] a', [], 1), /prima di rispondere/);
  assert.doesNotMatch(messaggioRisveglio('[TICK] a', ['uno'], 1), /concreto/);
  assert.match(messaggioRisveglio('[TICK] a', ['uno'], 2), /^\[TICK\] a\n.*1\) uno[\s\S]*Negli ultimi 2 turni/);
  assert.match(messaggioRisveglio('[TICK] a', [], 3), /scegli un progetto nuovo/);
  assert.deepEqual(risveglio('[TICK] a', 'non-esiste', 'non-esiste'), { testo: '[TICK] a', vuoti: 0 });
});

test('risveglio: dopo due turni a vuoto si insiste fino a qualcosa di concreto', () => {
  const letto = [{ tool: 'Read' }];
  assert.equal(deveAgire(0, 0, []), false);
  assert.equal(deveAgire(0, 1, []), true);
  assert.equal(deveAgire(1, 1, letto), false);
  assert.equal(deveAgire(2, 2, letto), true);
  assert.equal(deveAgire(2, 2, [...letto, { tool: 'Write' }]), false);
  assert.equal(deveAgire(6, 2, letto), false);
});

test('si distingue un incarico da una chiacchiera', () => {
  for (const t of ['Nella cartella x crea conto.py', 'Scarica da GitHub humanize', 'dammi il prezzo di Bitcoin', 'Con il browser apri example.com', 'puoi correggi? correggi il test']) assert.ok(chiedeAzione(t), t);
  for (const t of ['Ciao, da dove comincio?', 'Come si crea un file?', 'perché hai scritto quello?', 'non sono creativo', 'il sistema è lento', 'brava']) assert.equal(chiedeAzione(t), false, t);
});

test('si riconosce una promessa da un risultato', () => {
  for (const t of ['File pronti. Lancio i test e ti aggiorno subito.', 'Trovato. Ecco come funziona, in tre righe.', 'Sto scaricando il repo.', 'Apro il sito. Prima devo vedere la pagina.', 'Sto ancora attendendo il prezzo.']) assert.ok(promette(t), t);
  for (const t of ['Test passati: 5 su 5.', 'Bitcoin vale 81.200 euro (CoinGecko, 20:40).', 'Ecco i tre punti: legge, divide, arrotonda.', 'Ho salvato 11 libri in progetti/libri/travel.csv.']) assert.equal(promette(t), false, t);
});

test('"fai i 5 punti" è un incarico, "dimmi se vuoi" una promessa', async () => {
  const { chiedeAzione, promette } = await import('../server/risveglio.ts');
  for (const t of ['ok ora ti lasciero da sola fai i 5 punti', 'continua', 'compila il modulo']) assert.ok(chiedeAzione(t), t);
  for (const t of ['a che punto eri', 'cosa fai?', 'ciao']) assert.equal(chiedeAzione(t), false, t);
  assert.ok(promette('Il primo passo è in attesa. Dimmi se vuoi che lo esegua adesso.'));
});

test('«parla con loro» è un ordine, e una promessa al futuro non vale come fatto', async () => {
  const { chiedeAzione, promette } = await import('../server/risveglio.ts'); for (const t of ['orb parla con loro non con me', 'coordinati con gli altri', 'sbloccalo', 'chiedi a Sviluppatore perché è fermo', 'avvisa il Ricercatore', 'digli di riprovare']) assert.equal(chiedeAzione(t), true, t); for (const t of ['ok', 'ciao Orb', 'come parla Sviluppatore?', 'bella idea']) assert.equal(chiedeAzione(t), false, t);
  for (const t of ['Capisco. Parlerò con gli altri agenti del progetto.', 'Devo coordinarmi con Sviluppatore e Ricercatore.', 'Controllerò i file.', 'Lo farò subito']) assert.equal(promette(t), true, t); for (const t of ['Ho parlato con Sviluppatore: riparte.', 'Il faro è acceso.', 'La capitale è Roma.']) assert.equal(promette(t), false, t);
});

test('un compito detto a tutti, o come incarico, è un ordine', () => {
  for (const t of ['il vostro compito è cercare su internet metodi per creare video short form, le ai sono abbastanza scarse', 'andate sulle altre isole e costruite qualcosa', 'ciao fate conoscenza e costruitevi la casa', 'dovete provare tre stili', 'voglio che trovare idee', 'puoi prima controllare i file?']) assert.equal(chiedeAzione(t), true, t);
  for (const t of ['devi essere stanca', 'puoi dirmi come va?', 'dove andate?', 'siete bravi tutti', 'le immagini create ieri sono belle', 'potete spiegare meglio?']) assert.equal(chiedeAzione(t), false, t);
});
