import test from 'node:test';
import assert from 'node:assert/strict';
import { ipPrivato, leggiPagina, paginaInTesto } from '../server/web.ts';
import { makeOrbTools } from '../server/mastra/tools.ts';

test('gli indirizzi di casa sono riconosciuti in ogni forma', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.1.1', '172.20.0.1', '169.254.169.254', '0.0.0.0', '::1', '::', 'fe80::1', 'fd00::1', '::ffff:127.0.0.1', '::ffff:7f00:1']) assert.equal(ipPrivato(ip), true, ip);
  for (const ip of ['1.1.1.1', '172.32.0.1', '2606:4700::1111']) assert.equal(ipPrivato(ip), false, ip);
});
test('la lettura web non raggiunge Orb né altri protocolli', async () => {
  for (const u of ['http://localhost:3000/api/wallet', 'http://127.0.0.1/', 'http://2130706433/', 'http://[::1]/', 'file:///C:/x', 'https://a:b@example.com/', 'https://example.com:3000/']) await assert.rejects(leggiPagina(u), undefined, u);
});
test('la pagina diventa testo pulito', () => {
  assert.equal(paginaInTesto('<style>x{}</style><h1>Ciao &amp; bene</h1><script>alert(1)</script><p>due&#33;</p>'), 'Ciao & bene\ndue!');
});
test('senza permesso il web non esiste', () => {
  assert.equal(makeOrbTools({ web: false }).WebSearch, undefined);
  assert.ok(makeOrbTools({}).WebFetch);
});
