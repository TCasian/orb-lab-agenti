/** Una cartella trascinata, letta nel browser. Di un repository intero si tengono solo le abilità che ci sono dentro. */
export type Voce = { p: string; f: () => Promise<File> };
const SALTA = /(^|\/)(\.git|node_modules|__pycache__|\.venv|dist|\.next|\.cache)(\/|$)/, GRANDE = 3 * 1024 * 1024;
const leggiDir = async (d: FileSystemDirectoryEntry): Promise<FileSystemEntry[]> => { const r = d.createReader(), out: FileSystemEntry[] = []; for (;;) { const l = await new Promise<FileSystemEntry[]>((si, no) => r.readEntries(si, no)); if (!l.length) return out; out.push(...l); } };
async function gira(e: FileSystemEntry, p: string, out: Voce[]): Promise<void> { if (SALTA.test(p) || out.length > 6000) return; if (e.isFile) { out.push({ p, f: () => new Promise((si, no) => (e as FileSystemFileEntry).file(si, no)) }); return; } for (const x of await leggiDir(e as FileSystemDirectoryEntry)) await gira(x, `${p}/${x.name}`, out); }
/** Va chiamata subito, dentro l'evento: dopo, il browser non fa più vedere che cosa è stato trascinato. */
export function trascinate(d: DataTransfer): Promise<Voce[]> { const l = [...d.items].map((i) => i.webkitGetAsEntry()).filter((x): x is FileSystemEntry => Boolean(x)); return (async () => { const out: Voce[] = []; for (const e of l) await gira(e, e.name, out); return out; })(); }
export const scelte = (l: FileList): Voce[] => [...l].map((f) => ({ p: f.webkitRelativePath || f.name, f: async () => f })).filter((x) => !SALTA.test(x.p));
/** Le cartelle che contengono un SKILL.md. Se non ce n'è nessuna, vale quella trascinata. */
export function dividi(voci: Voce[]): Array<{ nome: string; voci: Voce[] }> {
  const capi = voci.filter((v) => /(^|\/)SKILL\.md$/i.test(v.p)).map((v) => v.p.slice(0, -8).replace(/\/$/, '')), soli = capi.filter((c) => !capi.some((d) => d !== c && c.startsWith(d ? `${d}/` : '')));
  const radici = soli.length ? soli : [...new Set(voci.map((v) => v.p.split('/')[0]).filter((x) => voci.some((v) => v.p.startsWith(`${x}/`))))];
  return radici.map((c) => ({ nome: c.split('/').at(-1) || 'abilita', voci: voci.filter((v) => (c ? v.p.startsWith(`${c}/`) : true)).map((v) => ({ ...v, p: c ? v.p.slice(c.length + 1) : v.p })) })).filter((x) => x.voci.length);
}
const base64 = (f: File) => new Promise<string>((si, no) => { const r = new FileReader(); r.onload = () => si(String(r.result).split(',')[1] ?? ''); r.onerror = () => no(r.error); r.readAsDataURL(f); });
export async function pronta(voci: Voce[]): Promise<{ file: Array<{ p: string; d: string }>; saltati: number }> { const file: Array<{ p: string; d: string }> = []; let saltati = 0; for (const v of voci) { const f = await v.f(); if (f.size > GRANDE) { saltati++; continue; } file.push({ p: v.p, d: await base64(f) }); } return { file, saltati }; }
