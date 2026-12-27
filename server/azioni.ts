/**
 * Le azioni che Orb scrive nel JSON, ricondotte a una forma sola.
 *
 * Gli strumenti usano "file_path", il JSON storico "name": i modelli li
 * mescolano. Il server leggeva solo "name" e scartava in silenzio il resto,
 * così Orb credeva di aver aggiornato il diario e il diario restava vuoto.
 */
const SU_FILE = /^(write|append|read|write_file|write_python|vault_write|create_folder|edit)$/;

export function normalizzaAzione(azione: any): any {
  if (!azione || typeof azione !== 'object') return azione;
  const tipo = String(azione.type ?? '').trim();
  const a = { ...azione, type: ({ Write: 'write', Append: 'append', Read: 'read', Esegui: 'run_python', remove_object: 'remove', delete_object: 'remove', delete: 'remove', elimina: 'remove', move_object: 'move', sposta: 'move' } as Record<string, string>)[tipo] ?? tipo };
  if (SU_FILE.test(a.type)) {
    a.name = a.name || a.file_path || a.path || a.filename || a.file;
    if (a.content === undefined) a.content = a.text ?? a.testo ?? a.contenuto;
  }
  return a;
}

/** Perché una scrittura non può riuscire, oppure null se è a posto. */
export function difettoScrittura(a: any): string | null {
  if (!/^(write|append|write_file|write_python|vault_write)$/.test(String(a?.type))) return null;
  if (!a.name) return `una scrittura (${a.type}) non diceva in quale file`;
  if (!a.content) return `la scrittura di ${a.name} era vuota`;
  return null;
}
