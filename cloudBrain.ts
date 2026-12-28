/** FreeLLMAPI: chiave, stato ed elenco dei modelli. A parlarci pensa Mastra (server/mastra/models.ts). */
import { centralino, dentro } from './server/centralino.ts';

const FREELLM_URL = process.env.ORB_FREELLM_URL || 'http://127.0.0.1:3001';
const FREELLM_KEY = process.env.ORB_FREELLM_KEY || '';

/** C'è un FreeLLMAPI a parte già collegato: chi lo usava continua, finché non cambia lui. */
export const haFuori = (): boolean => Boolean(process.env.ORB_FREELLM_KEY);
/** Dove si chiedono i modelli gratuiti: il centralino di Orb, o il FreeLLMAPI a parte. */
export const servizio = async (): Promise<{ url: string; key: string }> => (dentro() ? centralino() : { url: FREELLM_URL, key: await getApiKey() });

export async function getApiKey(): Promise<string> {
  if (FREELLM_KEY) return FREELLM_KEY;
  throw new Error('Nessuna chiave: imposta ORB_FREELLM_KEY nel file .env (vedi .env.example).');
}

/** Verifica che FreeLLMAPI sia raggiungibile */
export async function cloudStatus(): Promise<{ available: boolean; models: number; url: string }> {
  try {
    const { url, key } = await servizio();
    const r = await fetch(`${url}/v1/models`, {
      headers: { 'Authorization': `Bearer ${key}` },
    });
    if (!r.ok) return { available: false, models: 0, url: FREELLM_URL };
    const data = await r.json() as { data: any[] };
    return { available: true, models: data.data?.length ?? 0, url: FREELLM_URL };
  } catch {
    return { available: false, models: 0, url: FREELLM_URL };
  }
}

/**
 * Lista i modelli disponibili su FreeLLMAPI (filtrati per chat).
 */
export async function listCloudModels(): Promise<string[]> {
  try {
    const { url, key } = await servizio();
    const r = await fetch(`${url}/v1/models`, {
      headers: { 'Authorization': `Bearer ${key}` },
    });
    if (!r.ok) return [];
    const data = await r.json() as { data: Array<{ id: string }> };
    return data.data?.map((m) => m.id) ?? [];
  } catch {
    return [];
  }
}
