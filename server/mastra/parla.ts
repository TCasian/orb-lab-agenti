import { Agent } from '@mastra/core/agent';
import { conRimedio, conTetto, providerDi, registraCooldown, resolveModel, riservaPer, tettoPer } from './models.ts';

/** Una battuta di chat di un agente: nessuno strumento, solo parole. Stesse riserve di modello di Orb. */
export async function parla(o: { system: string; brain: string; storia: Array<{ role: string; content: string }>; prompt: string; maxToken?: number }): Promise<string> {
  let con = await resolveModel(o.brain);
  for (let tentativo = 0; ; tentativo++) {
    try {
      const agente = new Agent({ id: 'agente-chat', name: 'Agente', instructions: o.system, model: con.model });
      const messaggi = [...o.storia.filter((m) => m.role !== 'system'), { role: 'user', content: o.prompt }] as any;
      const r = await conTetto((abortSignal) => agente.generate(messaggi, { abortSignal, modelSettings: { temperature: 0.8, maxOutputTokens: o.maxToken ?? 1024, maxRetries: 0 } }), tettoPer(con.model), "L'agente non ha risposto");
      // Via i blocchi di ragionamento, anche quando il tag di apertura manca.
      const testo = String(r.text ?? '').replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/^[\s\S]*?<\/think>/i, '').trim();
      if (!testo) throw new Error('503: il modello ha risposto vuoto');
      return testo;
    } catch (error) {
      const altro = tentativo < 5 ? await riservaPer(con, error) : null;
      if (!altro) { registraCooldown(providerDi(con.model), error); throw conRimedio(error, con.model); }
      con = altro;
    }
  }
}
