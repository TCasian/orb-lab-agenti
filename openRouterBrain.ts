/** OpenRouter: stato, credito ed elenco dei modelli. A parlarci pensa Mastra (server/mastra/models.ts). */
const getUrl = () => process.env.ORB_OPENROUTER_URL || 'https://openrouter.ai/api/v1';
const getKey = () => process.env.OPENROUTER_API_KEY || '';

export function openRouterStatus() {
  return { available: Boolean(getKey()), configured: Boolean(getKey()), url: getUrl() };
}

export async function listOpenRouterModels() {
  const key = getKey();
  if (!key) return [] as string[];
  const response = await fetch(`${getUrl()}/models`, { headers: { Authorization: `Bearer ${key}` } });
  if (!response.ok) return [] as string[];
  const data = await response.json() as { data?: Array<{ id?: string; supported_parameters?: string[] }> };
  // Senza strumenti Orb può solo parlare: quei modelli non si propongono.
  return (data.data ?? []).filter((model) => !model.supported_parameters || model.supported_parameters.includes('tools')).map((model) => model.id).filter((id): id is string => Boolean(id)).sort();
}

/** Credito e richieste gratuite di oggi, per dire all'Architetto perché OpenRouter non risponde. */
export async function openRouterConto() {
  const key = getKey();
  if (!key) return null;
  const leggi = async (via: string) => {
    try {
      const r = await fetch(`${getUrl()}/${via}`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(8000) });
      return r.ok ? ((await r.json()) as { data?: any }).data : null;
    } catch { return null; }
  };
  const [chiave, crediti] = await Promise.all([leggi('key'), leggi('credits')]);
  const oggi = chiave?.free_model_daily_requests;
  return {
    credito: crediti ? Math.max(0, Number(crediti.total_credits ?? 0) - Number(crediti.total_usage ?? 0)) : null,
    gratisUsate: typeof oggi?.used === 'number' ? oggi.used : null,
    gratisLimite: typeof oggi?.limit === 'number' ? oggi.limit : null,
  };
}
