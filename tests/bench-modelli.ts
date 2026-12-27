/**
 * Banco di prova dei modelli sul compito vero di Orb.
 *
 * Usa il system prompt REALE (prompt-orb.md): è quello che distingue un
 * modello che sa usare i tool da uno che si limita a parlarne. Un modello
 * promosso su un prompt di una riga può fallire su quello vero.
 *
 *   node --experimental-strip-types tests/bench-modelli.ts
 *   node --experimental-strip-types tests/bench-modelli.ts gemini-3.8-flash glm-4.7-flash
 */
import 'dotenv/config';
import fs from 'fs';
import pathMod from 'path';
import { runOrb } from '../server/mastra/runOrb.ts';

const DEFAULT = [
  'auto',
  'gemini-3.8-flash',
  'gemini-3.5-flash',
  'glm-4.7-flash',
  'qwen3.8-27b',
  'deepseek-v4-flash',
  'gpt-oss-120b',
  'nemotron-3-super-120b',
  'minimax-m3',
  'mistral-medium-3.5',
  'claude-haiku-4.5',
  'llama-3.3-70b',
];

const models = process.argv.slice(2).length ? process.argv.slice(2) : DEFAULT;
const ATTESO = 'harness mastra attivo';
const system = fs.readFileSync(pathMod.resolve('prompt-orb.md'), 'utf8');

type Riga = { modello: string; tool: number; file: string; ms: number; note: string };
const righe: Riga[] = [];

for (const modello of models) {
  const stamp = Date.now().toString().slice(-6);
  const rel = `vault/bench-${stamp}.md`;
  const full = pathMod.resolve('stanza', rel);
  const t0 = Date.now();
  let tool = 0;
  let note = '';
  try {
    const result = await runOrb({
      prompt: `Scrivi nel file ${rel} esattamente la riga "${ATTESO}", poi rileggi il file per confermare. Infine rispondi.`,
      system,
      model: `cloud:${modello}`,
      cloudModel: modello,
      capabilities: { files: true, python: true, web: false },
      lastMessage: 'bench',
      thread: `bench-${modello}-${stamp}`,
    });
    tool = result.web.length;
    const reply = JSON.parse(result.text) as { say?: string; actions?: unknown[] };
    if (reply.say?.startsWith('Il modello non ha prodotto')) note = 'schema non rispettato (fallback)';
    else if ((reply.actions?.length ?? 0) > 0) note = `${reply.actions!.length} actions residue`;
  } catch (error) {
    note = (error instanceof Error ? error.message : String(error)).slice(0, 90);
  }
  const ms = Date.now() - t0;
  let file = 'NO';
  if (fs.existsSync(full)) file = fs.readFileSync(full, 'utf8').trim() === ATTESO ? 'OK' : 'contenuto errato';
  righe.push({ modello, tool, file, ms, note });
  console.log(`${file === 'OK' ? '✅' : '❌'} ${modello.padEnd(26)} tool=${tool} file=${file.padEnd(16)} ${(ms / 1000).toFixed(1)}s ${note}`);
}

console.log('\n=== CLASSIFICA (solo chi ha scritto il file davvero) ===');
for (const r of righe.filter((x) => x.file === 'OK').sort((a, b) => a.ms - b.ms)) {
  console.log(`${(r.ms / 1000).toFixed(1).padStart(6)}s  ${r.modello}${r.note ? '  — ' + r.note : ''}`);
}
console.log('\n=== BOCCIATI ===');
for (const r of righe.filter((x) => x.file !== 'OK')) {
  console.log(`${r.modello.padEnd(26)} tool=${r.tool} ${r.note || r.file}`);
}
