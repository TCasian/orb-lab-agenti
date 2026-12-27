import type { Connect } from 'vite';

/**
 * La richiesta arriva da un'altra pagina web? Un sito qualsiasi aperto nel
 * browser può mandare POST a localhost: senza questo controllo potrebbe
 * comandare Orb. Le chiamate senza Origin (test, script locali) passano.
 */
export function origineEstranea(req: Connect.IncomingMessage): boolean {
  const origin = req.headers.origin;
  if (!origin) return false;
  try { return new URL(origin).host !== req.headers.host; } catch { return true; }
}

/**
 * Più severo: deve venire proprio dalla pagina dell'Architetto.
 * Sulle GET verso lo stesso sito il browser non manda Origin: lì vale
 * Sec-Fetch-Site, che una pagina non può falsificare.
 */
export function daPaginaArchitetto(req: Connect.IncomingMessage): boolean {
  if (req.headers['x-orb-architetto'] !== '1') return false;
  if (req.headers.origin) return !origineEstranea(req);
  return req.method === 'GET' && req.headers['sec-fetch-site'] === 'same-origin';
}

/** Legge il body JSON delle richieste API senza duplicare la logica nei router. */
export function readBody(req: Connect.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

/** Estrae il primo oggetto JSON dalla risposta di un modello, anche se contiene testo extra. */
export function extractJson(text: string): any {
  const cleaned = text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const source = cleaned || text;
  const start = source.indexOf('{');
  const end = source.lastIndexOf('}');
  if (start < 0 || end <= start) {
    return { say: source.replace(/<\/?think>/gi, '').trim() || '…', action: { type: 'none' } };
  }
  try {
    // Alcuni modelli free aggiungono backslash davanti a caratteri che JSON
    // non richiede, soprattutto negli SVG: `\<svg` e `\:`. Li normalizziamo
    // solo quando il backslash non introduce un escape JSON valido.
    const candidate = source.slice(start, end + 1).replace(/\\(?!["\\/bfnrtu])/g, '');
    const parsed = JSON.parse(candidate);
    if (!parsed.say || parsed.say === '…' || parsed.say === '...' || parsed.say.length < 3) {
      parsed.say = parsed.thought && parsed.thought.length > 5 ? parsed.thought : '…';
    }
    if (parsed.thought) {
      parsed.thought = parsed.thought
        .replace(/<think>[\s\S]*?<\/think>/gi, '')
        .replace(/<\/?think>/gi, '')
        .trim() || undefined;
    }
    return parsed;
  } catch {
    const sayMatch = source.match(/"say"\s*:\s*"((?:\\.|[^"\\])*)"/s);
    if (sayMatch) {
      let say = sayMatch[1];
      try { say = JSON.parse(`"${say}"`); } catch { say = say.replace(/\\n/g, '\n').replace(/\\"/g, '"'); }
      return { say, action: { type: 'none' } };
    }
    return { say: source.replace(/<\/?think>/gi, '').trim() || '…', action: { type: 'none' } };
  }
}
