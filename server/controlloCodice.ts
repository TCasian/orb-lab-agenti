import fs from 'fs';
import { execFile } from 'child_process';

/**
 * Controlla la sintassi di un file appena scritto, senza eseguirlo.
 * Un modello debole non rilegge il proprio codice: se l'errore torna subito, con
 * la riga, lo corregge; se lo scopre tre passi dopo, ricomincia da capo.
 */
function esegui(programma: string, args: string[]): Promise<string> {
  return new Promise((ok) => {
    execFile(programma, args, { timeout: 10_000, windowsHide: true, maxBuffer: 1_000_000 }, (errore, _out, err) => {
      // Se manca il programma o scade il tempo non è colpa del file: si tace.
      ok(errore && typeof errore.code === 'number' ? String(err) : '');
    });
  });
}

/** Righe con più o meno colonne dell'intestazione: quasi sempre una virgola in un testo senza virgolette. */
export function difettoCsv(testo: string): string {
  const pulito = testo.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const intestazione = pulito.split('\n')[0] ?? '';
  const sep = [',', ';', '\t'].sort((a, b) => intestazione.split(b).length - intestazione.split(a).length)[0];
  const righe: number[] = [];
  let campi = 1, dentro = false, vuota = true;
  for (const c of `${pulito}\n`) {
    if (!dentro && c === '\n') { if (!vuota) righe.push(campi); campi = 1; vuota = true; continue; }
    vuota = false;
    if (c === '"') dentro = !dentro;
    else if (!dentro && c === sep) campi++;
  }
  if (dentro) return 'CSV non valido: una virgoletta aperta non si chiude';
  const i = righe.findIndex((n) => n !== righe[0]);
  return i < 0 ? '' : `CSV non valido: la riga ${i + 1} ha ${righe[i]} colonne invece di ${righe[0]}. I testi che contengono "${sep}" vanno fra virgolette doppie`;
}

export async function erroreSintassi(file: string): Promise<string> {
  if (/\.json$/i.test(file)) {
    try { JSON.parse(fs.readFileSync(file, 'utf8')); return ''; } catch (e) { return `JSON non valido: ${e instanceof Error ? e.message : e}`; }
  }
  if (/\.csv$/i.test(file)) return difettoCsv(fs.readFileSync(file, 'utf8'));
  if (/\.py$/i.test(file)) {
    const err = await esegui(process.platform === 'win32' ? 'python' : 'python3', ['-I', '-c', 'import ast,sys\ntry: ast.parse(open(sys.argv[1],encoding="utf-8-sig").read())\nexcept SyntaxError as e: sys.stderr.write(f"riga {e.lineno}: {e.msg}\\n{(e.text or str()).rstrip()}"); sys.exit(3)', file]);
    return err ? `errore di sintassi, ${err.trim().slice(0, 400)}` : '';
  }
  if (/\.(mjs|cjs|js)$/i.test(file)) {
    const err = await esegui(process.execPath, ['--check', file]);
    return err ? `errore di sintassi JavaScript:\n${err.replace(/^.*[\\/]([^\\/]+:\d+)$/m, '$1').split('\n').filter((l) => l.trim() && !/^\s+at |^Node\.js/.test(l)).slice(0, 5).join('\n')}` : '';
  }
  return '';
}
