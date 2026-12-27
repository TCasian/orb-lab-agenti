import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { creaRouter, ErroreHttp, get, post } from '../server/router.ts';

const router = creaRouter([
  get('/api/memory', () => ({ chi: 'generica' })),
  post('/api/memory', async ({ corpo }) => ({ chi: 'generica', ...(await corpo()) })),
  post('/api/memory/edit', () => ({ chi: 'edit' }), 'solo architetto'),
  get('/api/memory/projects', () => ({ chi: 'elenco' })),
  get('/api/memory/projects/:id/versions', ({ params }) => ({ id: params.id })),
  get('/api/file', ({ query }) => ({ path: query.get('path') }), 'solo architetto'),
  get('/api/rotta', () => { throw new ErroreHttp(418, 'teiera'); }),
  get('/api/guasto', () => { throw new Error('rotto'); }),
]);
const srv = http.createServer((q, r) => router(q, r, () => { r.statusCode = 299; r.end('altrove'); }));
await new Promise((k) => srv.listen(0, '127.0.0.1', k));
const porta = srv.address().port, B = `http://127.0.0.1:${porta}`;
test.after(() => { srv.close(); srv.closeAllConnections(); });
// http.request e non fetch: Sec-Fetch-Site lo riscrive fetch, qui deve poterlo mettere il test come fa un browser.
const chiama = (method, path, headers = {}, body) => new Promise((ok, no) => {
  const q = http.request({ host: '127.0.0.1', port: porta, method, path, headers }, (r) => { let d = ''; r.on('data', (c) => { d += c; }); r.on('end', () => { let j; try { j = JSON.parse(d); } catch { j = d; } ok({ stato: r.statusCode, j }); }); });
  q.on('error', no); q.end(body);
});
const io = { 'x-orb-architetto': '1', origin: B };

test('una rotta generica non mangia quelle più precise', async () => {
  assert.deepEqual((await chiama('POST', '/api/memory/edit', io, '{}')).j, { chi: 'edit' });
  assert.deepEqual((await chiama('GET', '/api/memory?name=x')).j, { chi: 'generica' });
  assert.equal((await chiama('GET', '/api/memory/inventata')).stato, 404);
  assert.equal((await chiama('GET', '/api/memoryx')).stato, 404);
});

test('il pezzo variabile è l\'id, non "projects"', async () => {
  assert.deepEqual((await chiama('GET', '/api/memory/projects/mio%20progetto/versions')).j, { id: 'mio progetto' });
  assert.deepEqual((await chiama('GET', '/api/memory/projects')).j, { chi: 'elenco' });
});

test("solo la pagina dell'Architetto: GET senza Origin ma dallo stesso sito passa", async () => {
  const h = { 'x-orb-architetto': '1' };
  assert.equal((await chiama('GET', '/api/file?path=a', { ...h, 'sec-fetch-site': 'same-origin' })).stato, 200);
  assert.equal((await chiama('GET', '/api/file?path=a', { ...h, 'sec-fetch-site': 'cross-site' })).stato, 403);
  assert.equal((await chiama('GET', '/api/file?path=a', h)).stato, 403);
  assert.equal((await chiama('GET', '/api/file?path=a', { 'sec-fetch-site': 'same-origin' })).stato, 403);
  assert.equal((await chiama('POST', '/api/memory/edit', { ...h, 'sec-fetch-site': 'same-origin' }, '{}')).stato, 403);
  assert.equal((await chiama('POST', '/api/memory', { origin: 'https://altro.example' }, '{}')).stato, 403);
});

test('errori: JSON rotto 400, errore voluto col suo codice, guasto 500, fuori da /api passa oltre', async () => {
  assert.equal((await chiama('POST', '/api/memory', {}, '{rotto')).stato, 400);
  assert.deepEqual(await chiama('GET', '/api/rotta'), { stato: 418, j: { error: 'teiera' } });
  assert.deepEqual(await chiama('GET', '/api/guasto'), { stato: 500, j: { error: 'rotto' } });
  assert.equal((await chiama('GET', '/index.html')).stato, 299);
});

test('registrare due volte la stessa rotta è un errore', () => {
  assert.throws(() => creaRouter([get('/api/x/:a', () => 1), get('/api/x/:b', () => 2)]), /due volte/);
});

test('anteprima: CSS e script accanto finiscono dentro la pagina, il resto no', async () => {
  const { paginaIntera } = await import('../server/rotte/file.ts');
  const fs = await import('node:fs'); const path = await import('node:path');
  const dir = path.resolve('stanza/progetti/_ante'); fs.mkdirSync(dir, { recursive: true });
  try {
    fs.writeFileSync(`${dir}/s.css`, 'h1{color:red}'); fs.writeFileSync(`${dir}/a.js`, "console.log('$&')");
    fs.writeFileSync(`${dir}/i.html`, '<link rel="stylesheet" href="s.css"><link rel=stylesheet href="https://x.it/f.css"><script type="module" src="a.js?v=1"></script><script src="../../../package.json"></script>');
    const h = paginaIntera(`${dir}/i.html`);
    assert.match(h, /<style>h1\{color:red\}<\/style>/); assert.match(h, /https:\/\/x\.it\/f\.css/);
    assert.match(h, /type="module" src="data:text\/javascript;base64,/); assert.match(h, /src="\.\.\/\.\.\/\.\.\/package\.json"/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
