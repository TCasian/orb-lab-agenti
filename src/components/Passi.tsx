import { AppWindow, BookMarked, Bot, Eye, FileText, FolderSearch, Globe, KeyRound, ListChecks, Package, PencilLine, Search, SquareTerminal, type LucideIcon } from 'lucide-react';

/** Le azioni di Orb, dette come le direbbe una persona. */
const VOCI: Record<string, [LucideIcon, string, string]> = {
  Esegui: [SquareTerminal, 'Eseguo il codice', 'Ha eseguito codice'], Pacchetti: [Package, 'Installo una libreria', 'Ha installato una libreria'],
  Browser: [AppWindow, 'Uso il browser', 'Ha usato il browser'], WebSearch: [Search, 'Cerco sul web', 'Ha cercato sul web'], WebFetch: [Globe, 'Leggo una pagina', 'Ha letto una pagina'], GitHub: [Globe, 'Guardo su GitHub', 'Ha guardato su GitHub'],
  Guarda: [Eye, "Guardo com'è venuto", "Ha guardato com'è venuto"], Memoria: [BookMarked, 'Me lo segno', 'Ha salvato un ricordo'], CercaMemoria: [BookMarked, 'Cerco fra i ricordi', 'Ha cercato fra i ricordi'],
  Lavoro: [ListChecks, 'Aggiorno il piano', 'Ha aggiornato il piano'], Agenti: [Bot, 'Passo il lavoro a un agente', 'Ha incaricato un agente'], AgentiElenco: [Bot, 'Controllo gli agenti', 'Ha controllato gli agenti'], Accessi: [KeyRound, 'Chiedo un accesso', 'Ha chiesto un accesso'], AccessiElenco: [KeyRound, 'Controllo gli accessi', 'Ha controllato gli accessi'],
  Write: [PencilLine, 'Scrivo', 'Ha scritto'], Read: [FileText, 'Leggo', 'Ha letto'], Glob: [FolderSearch, 'Guardo i file', 'Ha guardato i file'], Grep: [FolderSearch, 'Cerco nei file', 'Ha cercato nei file'],
};
export const iconaDi = (tool: string): LucideIcon => VOCI[tool]?.[0] ?? ListChecks;
export const staFacendo = (tool: string) => VOCI[tool]?.[1] ?? tool;
export const haFatto = (tool: string) => VOCI[tool]?.[2] ?? tool;

export type PassoBreve = { tool: string; cosa: string; path?: string };

/** Un passo su una riga: icona, cosa ha fatto, su che cosa. */
export function RigaPasso({ p, onApri }: { p: PassoBreve; onApri?: (path: string) => void }) {
  const I = iconaDi(p.tool);
  const dentro = <><I className="h-4 w-4 shrink-0 text-slate-500" aria-hidden /><span className="shrink-0 text-slate-300">{haFatto(p.tool)}</span><span className="min-w-0 truncate text-slate-500">{(p.path ?? p.cosa).replace(/^(script|cerca|comando|code \([^)]*\)):\s*/, '')}</span></>;
  return p.path && onApri
    ? <button type="button" onClick={() => onApri(p.path!)} className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1 text-left text-sm hover:bg-slate-800 cursor-pointer">{dentro}</button>
    : <div className="flex items-center gap-2.5 px-2 py-1 text-sm">{dentro}</div>;
}
