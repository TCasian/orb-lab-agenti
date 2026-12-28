import { Bottone, Corpo, Pillole, Scelta, Sezione, campo } from '../pannello';
import { useLab } from '../../lab/contesto';
import { Fornitori } from './Fornitori';

/** Con quale modello pensa Orb. */
export function Cervello() {
  const { avviaFreeLlm, claudeInfo, cloudInfo, cloudModel, conClaude, freellmNote, localInfo, logEvent, model, openRouterInfo, openRouterModel, orCredito, orGratis, setCloudInfo, setCloudModel, setModel, setOpenRouterModel } = useLab();
  return (
    <Corpo>
                  <Sezione titolo="Con cosa pensa">
                    <Scelta etichetta="Cervello di Orb" valore={conClaude ? 'claude' : model}
                      onScegli={(id) => { const m = id === 'claude' ? 'sonnet' : id; setModel(m as typeof model); logEvent({ kind: 'architetto', text: `Cervello → ${m}` }); }}
                      opzioni={[
                        { id: 'cloud', nome: 'Modelli gratuiti', nota: cloudInfo?.fuori ? (cloudInfo.available ? 'Da FreeLLMAPI, che gira a parte. Parte dai modelli migliori.' : 'FreeLLMAPI è spento: avvialo qui sotto.') : cloudInfo?.available === false ? 'Collega un servizio qui sotto: basta una chiave gratuita.' : 'Orb sceglie il migliore libero, e se uno si ferma passa a un altro.' },
                        { id: 'openrouter', nome: 'OpenRouter', nota: !openRouterInfo?.configured ? 'Manca la chiave nel file .env.' : openRouterInfo.conto?.gratisLimite != null ? `Oggi hai usato ${openRouterInfo.conto.gratisUsate ?? 0} richieste gratuite su ${openRouterInfo.conto.gratisLimite}.` : 'Collegato.', spenta: openRouterInfo?.configured === false },
                        { id: 'locale', nome: 'Sul tuo PC', nota: localInfo?.scaricato ? 'Privato e senza limiti, ma lento: anche minuti per risposta.' : localInfo?.ollama ? 'Il modello non è ancora scaricato.' : 'Ollama è spento.', spenta: !localInfo?.scaricato },
                        { id: 'claude', nome: 'Claude', nota: claudeInfo?.configurato ? 'Usa la tua chiave API, a pagamento.' : 'Manca ANTHROPIC_API_KEY nel file .env.', spenta: claudeInfo?.configurato === false },
                      ] as Array<{ id: string; nome: string; nota?: string; spenta?: boolean }>} />
                  </Sezione>

                  {model === 'cloud' && (
                    <Sezione titolo="Quale modello" nota={cloudModel === 'auto' ? undefined : 'Un modello scelto a mano può bloccarsi quando finisce la quota. Automatico ne trova un altro.'}>
                      {cloudInfo?.fuori && !cloudInfo.available && <Bottone tono="primario" onClick={avviaFreeLlm} disabled={freellmNote === 'Avvio in corso…'}>Avvia FreeLLM</Bottone>}
                      {freellmNote && <p className="text-[13px] text-slate-400">{freellmNote}</p>}
                      <select aria-label="Modello gratuito" value={cloudModel} onChange={(e) => { setCloudModel(e.target.value); logEvent({ kind: 'architetto', text: `Modello gratuito → ${e.target.value}` }); }} className={campo}>
                        <option value="auto">Automatico: veloce per parlare, forte per lavorare</option>
                        {[...new Set([...(cloudModel === 'auto' ? [] : [cloudModel]), ...(cloudInfo?.models ?? [])])].filter((m) => m !== 'auto').map((m) => <option key={m} value={m}>{m}</option>)}
                      </select>
                    </Sezione>
                  )}

                  {model === 'cloud' && <Fornitori onCambia={() => { fetch('/api/cloud').then((r) => r.json()).then((d) => setCloudInfo({ available: d.available, models: d.models || [], fuori: d.fuori })).catch(() => {}); }} />}

                  {model === 'openrouter' && (
                    <Sezione titolo="Modello OpenRouter" nota={openRouterModel === 'openrouter/free' ? 'Prova prima i più forti (GLM-5.3, INTELLECT-4), che però sono quasi sempre pieni, poi Nemotron 3 Ultra e Super.' : 'Se è occupato o non disponibile, Orb passa da solo a un modello gratuito.'}>
                      <select aria-label="Modello OpenRouter" value={openRouterModel} onChange={(e) => setOpenRouterModel(e.target.value)} className={campo}>
                        <option value="openrouter/free">Gratis automatico (consigliato)</option>
                        <optgroup label="Gratuiti">{orGratis.map((m) => <option key={m} value={m}>{m.replace(/:free$/, '')}</option>)}</optgroup>
                        {orCredito > 0 && <optgroup label="A pagamento">{(openRouterInfo?.models ?? []).filter((m) => !m.endsWith(':free') && m !== 'openrouter/free').map((m) => <option key={m} value={m}>{m}</option>)}</optgroup>}
                      </select>
                      {orCredito <= 0 && openRouterInfo?.conto?.credito != null && <p className="text-[13px] text-slate-400">Non hai credito su OpenRouter, quindi i modelli a pagamento sono nascosti.</p>}
                    </Sezione>
                  )}

                  {conClaude && (
                    <Sezione titolo="Modello Claude">
                      <Pillole etichetta="Dal più veloce al più capace" valore={model} onScegli={(m) => setModel(m)} opzioni={[['haiku', 'Haiku'], ['sonnet', 'Sonnet'], ['opus', 'Opus']] as Array<[typeof model, string]>} />
                    </Sezione>
                  )}
                </Corpo>
  );
}
