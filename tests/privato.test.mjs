import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { privatoCon, visibiliA } from '../src/mondo/regole.ts';
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'orb-priv-'));
for (const n of ['PROGETTI', 'MONDO', 'VITA', 'SWARM', 'OBIETTIVO', 'OSPITI', 'LAVORO', 'MISSIONI']) process.env[`ORB_${n}_FILE`] = path.join(T, `${n.toLowerCase()}.json`);
Object.assign(process.env, { ORB_ISOLE_DIR: path.join(T, 'isole'), ORB_STANZA_DIR: path.join(T, 'stanza'), ORB_MEMORIA_DIR: path.join(T, 'memoria'), ORB_LOG_DIR: path.join(T, 'logs') });
const io = (shown, a) => ({ role: 'user', shown, ...(a ? { a } : {}) }), lui = (agentName, shown) => ({ role: 'assistant', agentName, shown }), testi = (l) => l.map((x) => x.shown);

test('scritto a uno solo resta fra voi due, scritto a più persone lo leggono tutti', () => {
  const l = [io('a tutti', 'tutti'), lui('Uno', 'eccomi'), io('segreto', 'Uno'), lui('Uno', 'risposta segreta'), lui('Due', 'ci sono'), io('in due', 'Uno, Due'), lui('Uno', 'pubblica'), io('per Orb'), { role: 'assistant', shown: 'da Orb' }];
  assert.deepEqual(testi(visibiliA(l, 'Uno')), ['a tutti', 'eccomi', 'segreto', 'risposta segreta', 'ci sono', 'in due', 'pubblica']); assert.deepEqual(testi(visibiliA(l, 'Due')), ['a tutti', 'eccomi', 'ci sono', 'in due', 'pubblica']); assert.deepEqual(testi(visibiliA(l, 'Orb')), ['a tutti', 'eccomi', 'ci sono', 'in due', 'pubblica', 'per Orb', 'da Orb']);
});
test('se una domanda privata e una pubblica si accavallano, nel dubbio la risposta resta privata', () => {
  const l = [io('segreto', 'Uno'), io('a tutti', 'tutti'), lui('Due', 'pronto'), lui('Uno', 'quale delle due?')]; assert.equal(privatoCon(l, 3), 'Uno'); assert.equal(privatoCon(l, 2), null); assert.equal(privatoCon([lui('Uno', 'di mia iniziativa')], 0), null);
});
test('ciò che due abitanti si dicono arriva a te in una chat loro, e la bacheca non lo racconta a un terzo', async () => {
  const C = await import('../server/config.ts'); fs.mkdirSync(C.STANZA_DIR, { recursive: true }); const { creaMondo, mondo } = await import('../server/mondo.ts'), U = await import('../server/mondoUsi.ts'), O = await import('../server/ospiti.ts');
  creaMondo({ batti: false }); O.regolaOspiti({ acceso: true }); for (const nome of ['Uno', 'Due', 'Tre']) { O.regolaOspiti({ aggiungi: true, nome }); }
  const m = mondo(); assert.equal((await U.parla(m, 'Uno', 'Due', 'ti propongo un patto')).ok, true); const p = m.s.perTe.at(-1); assert.deepEqual([p.da, p.verso, p.chat, p.testo], ['Uno', 'Due', 'fra:Due|Uno', 'ti propongo un patto']);
  m.inPrivato.add('Tre'); await U.parla(m, 'Tre', 'Architetto', 'te lo dico in privato'); assert.equal(m.s.perTe.at(-1).testo, 'te lo dico in privato'); const vede = (chi) => JSON.stringify(m.s.cronaca.filter((x) => !x.fra || x.fra.includes(chi)));
  assert.match(vede('Due'), /patto/); assert.doesNotMatch(vede('Tre'), /patto/); assert.doesNotMatch(vede('Uno'), /in privato/);
  O.lasciaMessaggio('Uno', 'Architetto', 'dimmi', 8000, { privato: true }); assert.match(O.perPonte('Uno', O.prendiMessaggi('Uno', true), false), /dimmi[\s\S]*In privato/); O.lasciaMessaggio('Uno', 'Architetto', 'dite', 8000, { privato: false }); assert.match(O.perPonte('Uno', O.prendiMessaggi('Uno', true), false), /Davanti a tutti/); O.lasciaMessaggio('Uno', 'Due', 'ehi'); assert.doesNotMatch(O.perPonte('Uno', O.prendiMessaggi('Uno', true), false), /privato|Davanti/);
  m.chiudi(); (await import('../server/sharedMemory.ts')).chiudiMemoria?.(); fs.rmSync(T, { recursive: true, force: true, maxRetries: 3 });
});
