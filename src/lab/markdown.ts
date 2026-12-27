/** Markdown minimale e sicuro (testo escapato prima), con [[wikilink]] in stile Obsidian */
export function renderMarkdown(src: string): string {
  const esc = (x: string) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const inline = (x: string) =>
    esc(x)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>')
      .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_m, a, b) => `<span class="wiki" data-wiki="${a.trim()}">${b ?? a}</span>`)
      .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>');
  const out: string[] = [];
  let list: string | null = null;
  let code = false;
  const righe = src.split(/\r?\n/);
  const celle = (r: string) => r.trim().replace(/^\||\|$/g, '').split('|').map((c) => inline(c.trim()));
  for (let n = 0; n < righe.length; n++) {
    const raw = righe[n];
    // Una tabella comincia da due righe: le intestazioni e i trattini.
    if (!code && raw.includes('|') && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(righe[n + 1] ?? '')) {
      if (list) { out.push(`</${list}>`); list = null; }
      out.push(`<div class="tabella"><table><thead><tr>${celle(raw).map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>`);
      for (n += 2; n < righe.length && righe[n].includes('|'); n++) out.push(`<tr>${celle(righe[n]).map((c) => `<td>${c}</td>`).join('')}</tr>`);
      out.push('</tbody></table></div>');
      n--;
      continue;
    }
    if (raw.trim().startsWith('```')) { if (list) { out.push(`</${list}>`); list = null; } out.push(code ? '</pre>' : '<pre>'); code = !code; continue; }
    if (code) { out.push(esc(raw)); continue; }
    const h = raw.match(/^(#{1,4})\s+(.*)/);
    const li = raw.match(/^\s*[-*]\s+(?:\[( |x)\]\s+)?(.*)/);
    const ol = raw.match(/^\s*\d+\.\s+(.*)/);
    if (!li && !ol && list) { out.push(`</${list}>`); list = null; }
    if (h) out.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`);
    else if (li) { if (list !== 'ul') { if (list) out.push(`</${list}>`); out.push('<ul>'); list = 'ul'; } out.push(`<li>${li[1] ? (li[1] === 'x' ? '☑ ' : '☐ ') : ''}${inline(li[2])}</li>`); }
    else if (ol) { if (list !== 'ol') { if (list) out.push(`</${list}>`); out.push('<ol>'); list = 'ol'; } out.push(`<li>${inline(ol[1])}</li>`); }
    else if (/^>\s?/.test(raw)) out.push(`<blockquote>${inline(raw.replace(/^>\s?/, ''))}</blockquote>`);
    else if (/^---+$/.test(raw.trim())) out.push('<hr/>');
    else if (raw.trim()) out.push(`<p>${inline(raw)}</p>`);
  }
  if (list) out.push(`</${list}>`);
  if (code) out.push('</pre>');
  return out.join('\n');
}

export const firstLine = (t?: string) => (t ?? '').replace(/^#+\s*/gm, '').split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 2).join(' · ').slice(0, 140) || '(vuota)';
