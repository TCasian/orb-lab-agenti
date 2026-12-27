import fs from 'fs';
import path from 'path';
import { spawn, type ChildProcess } from 'child_process';

const URL_FREELLM = process.env.ORB_FREELLM_URL || 'http://127.0.0.1:3001';
let child: ChildProcess | null = null;

async function isUp() {
  try { await fetch(URL_FREELLM, { signal: AbortSignal.timeout(1500) }); return true; } catch { return false; }
}

/** Avvia FreeLLMAPI dalla cartella accanto a orb, se non sta già girando. */
export async function startFreeLlm(): Promise<{ ok: boolean; message: string }> {
  const dir = path.resolve(process.env.ORB_FREELLM_DIR || '../freellmapi');
  if (await isUp()) return { ok: true, message: 'FreeLLMAPI è già acceso.' };
  if (child && child.exitCode === null) return { ok: true, message: 'FreeLLMAPI è in avvio.' };
  if (!fs.existsSync(path.join(dir, 'package.json'))) return { ok: false, message: `Cartella FreeLLMAPI non trovata: ${dir}` };

  fs.mkdirSync(path.resolve('logs'), { recursive: true });
  const log = fs.openSync(path.resolve('logs', 'freellmapi.log'), 'w');
  const env = { ...process.env };
  delete env.PORT; // FreeLLMAPI deve usare la porta del suo .env
  const windows = process.platform === 'win32';
  child = spawn(windows ? 'cmd.exe' : 'npm', windows ? ['/c', 'npm run dev'] : ['run', 'dev'], { cwd: dir, env, windowsHide: true, stdio: ['ignore', log, log] });
  child.on('error', () => { child = null; });
  fs.closeSync(log);
  return { ok: true, message: 'Avvio di FreeLLMAPI in corso.' };
}
