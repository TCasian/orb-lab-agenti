/** Le chiamate dalla pagina dell'Architetto: un solo posto per intestazioni ed errori. */
export async function leggi<T = any>(url: string): Promise<T> {
  const r = await fetch(url, { headers: { 'X-Orb-Architetto': '1' } });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((d as { error?: string }).error ?? `errore ${r.status}`);
  return d as T;
}
export async function manda<T = any>(url: string, corpo: unknown = {}): Promise<T> {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Orb-Architetto': '1' }, body: JSON.stringify(corpo) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((d as { error?: string }).error ?? `errore ${r.status}`);
  return d as T;
}
export const messaggio = (e: unknown) => String(e instanceof Error ? e.message : e);
