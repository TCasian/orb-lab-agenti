const OLLAMA = process.env.ORB_OLLAMA_URL || 'http://127.0.0.1:11434';
/** Il modello del cervello "sul tuo PC". Definito solo qui: prima lo stato controllava un modello e Mastra ne usava un altro. */
export const LOCAL_MODEL = process.env.ORB_LOCAL_MODEL || 'qwen3:8b';

export async function localStatus() {
  try {
    const tags = await (await fetch(`${OLLAMA}/api/tags`)).json();
    const ok = (tags.models ?? []).some((m: any) => m.name === LOCAL_MODEL || m.name === `${LOCAL_MODEL}:latest`);
    return { ollama: true, modello: LOCAL_MODEL, scaricato: ok };
  } catch { return { ollama: false, modello: LOCAL_MODEL, scaricato: false }; }
}
