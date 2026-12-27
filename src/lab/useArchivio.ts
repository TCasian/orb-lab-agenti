import { useEffect, useState } from 'react';
import type { RoomFolderItem } from '../components/roomCatalog';
import { FOLDER_COLORS } from './costanti';
import type { PezzoStanza } from './gruppi';
import { buildTree } from '../lib/fileTree';

/** I file della stanza su disco, e il visore che li apre. */
export function useArchivio(stanza: PezzoStanza) {
  const { setFolders, setVaultBooks } = stanza;
  const [fileContents, setFileContents] = useState<Record<string, string>>({});
  const [archSearch, setArchSearch] = useState('');
  const [openDirs, setOpenDirs] = useState<Record<string, boolean>>({});
  const [viewer, setViewer] = useState<string | null>(null);
  const [viewerMode, setViewerMode] = useState<'anteprima' | 'sorgente'>('anteprima');
  const [bozzaFile, setBozzaFile] = useState<string | null>(null);
  /** La pagina HTML aperta, già con CSS e script dentro: nel riquadro isolato i file accanto non si caricano. */
  const [paginaHtml, setPaginaHtml] = useState('');
  useEffect(() => {
    if (!viewer || !/\.html?$/i.test(viewer) || viewerMode !== 'anteprima') return;
    let vivo = true;
    setPaginaHtml('');
    const via = `/stanza/${viewer.split('/').map(encodeURIComponent).join('/')}`;
    const aggiunte = `<base href="${window.location.origin}${via.replace(/[^/]*$/, '')}"><script>addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[href^="#"]');if(!a)return;e.preventDefault();var d=document.getElementById(a.getAttribute('href').slice(1));if(d)d.scrollIntoView({behavior:'smooth'})})</script>`;
    fetch(via, { cache: 'no-store' }).then(async (r) => { if (!r.ok) throw new Error('pagina non trovata'); return r.text(); })
      .then((t) => { if (vivo) setPaginaHtml(/<head[^>]*>/i.test(t) ? t.replace(/<head[^>]*>/i, (h) => h + aggiunte) : aggiunte + t); })
      .catch((e) => { if (vivo) setPaginaHtml(`<p style="font-family:sans-serif;padding:1rem">Anteprima non riuscita: ${e instanceof Error ? e.message : 'errore'}</p>`); });
    return () => { vivo = false; };
  }, [viewer, viewerMode]);
  useEffect(() => { setBozzaFile(null); }, [viewer]);
  const [diskMeta, setDiskMeta] = useState<Array<{ path: string; dir: boolean; mtime: number; size?: number }>>([]);
  // ===== La stanza è la cartella stanza/ su disco: scaffali = cartelle, vault/ = Obsidian =====
  type DiscoFile = { path: string; dir: boolean; mtime: number; size?: number };
  async function loadDisk() {
    const { files } = (await fetch('/api/stanza').then((r) => r.json())) as { files: Array<{ path: string; dir: boolean; content: string; mtime: number; size?: number }> };
    const contents: Record<string, string> = {};
    const vault: string[] = [];
    const tops = new Map<string, string[]>();
    for (const f of files) {
      const parts = f.path.split('/');
      const top = parts.length > 1 || f.dir ? parts[0] : '_root';
      if (top === 'vault') { if (!f.dir) { contents[f.path] = f.content; vault.push(f.path); } continue; }
      if (!tops.has(top)) tops.set(top, []);
      if (!f.dir) { contents[f.path] = f.content; tops.get(top)!.push(parts.at(-1)!); }
    }
    setFileContents(contents);
    setVaultBooks(vault);
    setDiskMeta(files.map(({ path, dir, mtime, size }: DiscoFile) => ({ path, dir, mtime, size })));
    const list = [...tops.entries()].slice(0, 9).map(([name, fl], i) => ({
      id: `disk-${name}`, name: name === '_root' ? 'stanza' : name, files: fl, color: FOLDER_COLORS[i % 4], state: 'idle',
    } as RoomFolderItem));
    setFolders(list);
  }
  const aq = archSearch.trim().toLowerCase();
  const matchArch = (p: string) => !aq || p.toLowerCase().includes(aq) || (fileContents[p] ?? '').toLowerCase().includes(aq);
  const mtimeOf = Object.fromEntries(diskMeta.map((m) => [m.path, m.mtime]));
  const isRecent = (p: string) => (mtimeOf[p] ?? 0) > Date.now() - 10 * 60000;
  const fileTree = buildTree(diskMeta.filter((m) => !m.path.startsWith('vault')));
  return { fileContents, setFileContents, archSearch, setArchSearch, openDirs, setOpenDirs, viewer, setViewer, viewerMode, setViewerMode, bozzaFile, setBozzaFile, paginaHtml, setPaginaHtml, diskMeta, setDiskMeta, loadDisk, matchArch, mtimeOf, isRecent, fileTree };
}
