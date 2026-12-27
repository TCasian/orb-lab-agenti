import { spawn } from 'child_process';

/**
 * Cifratura con Windows (DPAPI): ciò che si salva si riapre solo da questo utente su questo PC.
 * Il testo passa dallo standard input, mai dalla riga di comando, che altri programmi possono leggere.
 */
function dpapi(verso: 'Protect' | 'Unprotect', base64: string): Promise<string> {
  if (process.platform !== 'win32') return Promise.reject(new Error('serve Windows per custodire i segreti'));
  const comando = `Add-Type -AssemblyName System.Security; $d=[Convert]::FromBase64String([Console]::In.ReadToEnd().Trim()); [Convert]::ToBase64String([Security.Cryptography.ProtectedData]::${verso}($d,$null,'CurrentUser'))`;
  return new Promise((ok, ko) => {
    const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', comando], { windowsHide: true });
    let out = '';
    const t = setTimeout(() => { p.kill(); ko(new Error('Windows non ha risposto')); }, 20_000);
    p.stdout.on('data', (c) => { out += c; });
    p.on('error', (e) => { clearTimeout(t); ko(e); });
    p.on('close', (c) => { clearTimeout(t); if (c === 0 && out.trim()) ok(out.trim()); else ko(new Error('Windows non è riuscito a custodire il segreto')); });
    p.stdin.end(base64);
  });
}
export const cifra = (testo: string) => dpapi('Protect', Buffer.from(testo, 'utf8').toString('base64'));
export const decifra = async (cifrato: string) => Buffer.from(await dpapi('Unprotect', cifrato), 'base64').toString('utf8');
