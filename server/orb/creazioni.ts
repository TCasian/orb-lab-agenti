import fs from 'fs';
import { STANZA_DIR } from '../config.ts';
import pathMod from 'path';
import { versionedWrite } from '../stanzaFs.ts';

/** I file che Orb crea dal JSON invece che con uno strumento, e l'elenco di ciò che c'è nella stanza. */
const safeName = (n: unknown, fb: string) => (String(n ?? '').replace(/[^\w.\-]/g, '_').replace(/^\.+/, '').slice(0, 60) || fb);

/** Fallback: se descrive un file nel JSON invece di usare Write, lo scrivo davvero (solo dentro ./stanza) */
export async function saveCreation(action: any): Promise<string | null> {
  if (!action?.type) return null;
  const root = STANZA_DIR;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);

  // Gestisci systask che contiene codice Python per scrivere file — estraiamo i path e il contenuto
  if (action.type === 'systask' && typeof action.content === 'string') {
    const code = action.content;
    // Pattern: open("path", "w") ... write("content") oppure Path("path").write_text("content")
    const writeMatch = code.match(/(?:open\s*\(\s*['"]([^'"]+)['"]\s*,\s*['"]w['"]\s*\)[\s\S]*?write\s*\(\s*(?:'''|"""|['"])([\s\S]*?)(?:'''|"""|['"])\s*\))|(?:Path\s*\(\s*['"]([^'"]+)['"]\s*\)\.write_text\s*\(\s*(?:'''|"""|['"])([\s\S]*?)(?:'''|"""|['"])\s*\))/);
    if (writeMatch) {
      const filePath = writeMatch[1] || writeMatch[3] || '';
      const content = writeMatch[2] || writeMatch[4] || '';
      if (filePath) {
        const clean = filePath.replace(/^\.?\/?/, '').replace(/\\/g, '/');
        const full = pathMod.resolve(root, clean);
        if (full.startsWith(root + pathMod.sep)) {
          fs.mkdirSync(pathMod.dirname(full), { recursive: true });
          versionedWrite(full, clean, content);
          return clean;
        }
      }
    }
    // Pattern alternativo: semplice stringa con percorso e contenuto nel name
    if (action.name && typeof action.name === 'string') {
      // Se il name contiene un percorso file riconoscibile
      const pathMatch = code.match(/['"]([^'"]*(?:vault|build|sito)\/[^'"]+)['"]/);
      if (pathMatch) {
        const clean = pathMatch[1].replace(/^\.?\/?/, '').replace(/\\/g, '/');
        const contentMatch = code.match(/(?:content|testo|text)\s*=\s*(?:'''|"""|f?['"])([\s\S]*?)(?:'''|"""|['"])/);
        if (contentMatch) {
          const full = pathMod.resolve(root, clean);
          if (full.startsWith(root + pathMod.sep)) {
            fs.mkdirSync(pathMod.dirname(full), { recursive: true });
            versionedWrite(full, clean, contentMatch[1]);
            return clean;
          }
        }
      }
    }
    return null;
  }

  // Tipo "write" diretto — Orb scrive file dal JSON
  if ((action.type === 'write' || action.type === 'append') && action.name && action.content) {
    const rel = String(action.name).replace(/^\.?\/?/, '').replace(/\\/g, '/');
    const full = pathMod.resolve(root, rel);
    if (!full.startsWith(root + pathMod.sep)) return null;
    fs.mkdirSync(pathMod.dirname(full), { recursive: true });
    versionedWrite(full, rel, String(action.content), action.type === 'append');
    return rel;
  }

  if (!['write_file', 'write_python', 'vault_write', 'create_folder'].includes(action.type)) return null;
  const segs = String(action.name ?? '').split(/[\\/]+/).map((x) => safeName(x, '')).filter((x) => x && x !== '..');
  if (action.type === 'vault_write' && segs[0] !== 'vault') segs.unshift('vault');
  if (!segs.length) segs.push(action.type === 'create_folder' ? `cartella_${stamp}` : `nota_${stamp}.md`);
  const rel = segs.join('/');
  const full = pathMod.resolve(root, rel);
  if (!full.startsWith(root + pathMod.sep)) return null;
  if (action.type === 'create_folder') { fs.mkdirSync(full, { recursive: true }); return rel; }
  fs.mkdirSync(pathMod.dirname(full), { recursive: true });
  versionedWrite(full, rel, String(action.content ?? ''));
  return rel;
}

/** Processa tutte le actions (array) e salva i file che trova */
export async function saveAllCreations(actions: any[]): Promise<string[]> {
  if (!Array.isArray(actions)) return [];
  const saved: string[] = [];
  for (const action of actions) {
    const result = await saveCreation(action);
    if (result) saved.push(result);
  }
  return saved;
}

/** Un'azione run_python può portare il codice, oppure il nome di uno script che esiste già. */
export const daAzione = (a: any) => {
  const testo = String(a?.content ?? a?.code ?? '').trim();
  if (/^[\w./\\-]+\.py$/.test(testo)) return { file_path: testo };
  return testo ? { code: testo } : { file_path: String(a?.file_path ?? a?.name ?? '') };
};

export async function listStanza() {
  const root = STANZA_DIR;
  const out: Array<{ path: string; dir: boolean; content: string; mtime: number; size?: number }> = [];
  const walk = (d: string, depth: number) => {
    if (depth > 5 || out.length > 1500) return;
    for (const name of fs.readdirSync(d)) {
      if (name.startsWith('.') || name === 'node_modules' || name === '__pycache__') continue;
      const full = pathMod.join(d, name);
      const st = fs.statSync(full, { throwIfNoEntry: false });
      if (!st) continue; // sparito mentre si elencava
      const rel = pathMod.relative(root, full).replace(/\\/g, '/');
      // Un progetto scaricato può avere migliaia di file: alla pagina basta sapere che c'è.
      if (st.isDirectory() && name === 'scaricati') { for (const p of fs.readdirSync(full).slice(0, 30)) out.push({ path: `${rel}/${p}`, dir: true, content: '', mtime: st.mtimeMs }); continue; }
      if (st.isDirectory()) { out.push({ path: rel, dir: true, content: '', mtime: st.mtimeMs }); walk(full, depth + 1); }
      else out.push({ path: rel, dir: false, /* un video letto come testo sono solo simboli */ content: /\.(mp4|m4v|webm|mov|mkv|ogv|mp3|wav|m4a|ogg|oga|opus|flac|aac|png|jpe?g|webp|gif|avif|bmp|ico|pdf|zip|ttf|otf|woff2?)$/i.test(name) ? '' : st.size < 60000 ? fs.readFileSync(full, 'utf8') : `(file grande: ${st.size} byte)`, mtime: st.mtimeMs, size: st.size });
    }
  };
  if (fs.existsSync(root)) walk(root, 0);
  return out.sort((a, b) => a.mtime - b.mtime);
}
