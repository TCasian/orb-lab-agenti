import { useEffect, useState } from 'react';
import type { PezzoDiario } from './gruppi';
import type { Caps, Modello } from './tipi';

/** Cervello, permessi e prompt. */
export function useImpostazioni(diario: PezzoDiario) {
  const { setNews } = diario;
  const [model, setModel] = useState<Modello>('cloud');
  const conClaude = model === 'haiku' || model === 'sonnet' || model === 'opus';
  const [claudeInfo, setClaudeInfo] = useState<{ configurato: boolean } | null>(null);
  useEffect(() => { fetch('/api/claude').then((r) => r.json()).then(setClaudeInfo).catch(() => {}); }, []);
  const [cloudModel, setCloudModel] = useState<string>('auto');
  const [openRouterModel, setOpenRouterModel] = useState('openrouter/free');
  const [cloudInfo, setCloudInfo] = useState<{ available: boolean; models: string[]; /** Risponde un FreeLLMAPI a parte, non il centralino di Orb. */ fuori?: boolean } | null>(null);
  const [freellmNote, setFreellmNote] = useState('');
  const avviaFreeLlm = async () => {
    setFreellmNote('Avvio in corso…');
    try {
      const r = await fetch('/api/cloud/avvia', { method: 'POST', headers: { 'x-orb': '1' } });
      const d = await r.json();
      setFreellmNote(d.message);
      if (!d.ok) return;
      for (let i = 0; i < 30; i++) {
        await new Promise((resolve) => setTimeout(resolve, 3000));
        const stato = await (await fetch('/api/cloud')).json();
        if (stato.available) { setCloudInfo({ available: true, models: stato.models || [], fuori: stato.fuori }); setFreellmNote(''); return; }
      }
      setFreellmNote('Non risponde ancora. Controlla logs/freellmapi.log');
    } catch { setFreellmNote('Avvio fallito. Controlla logs/freellmapi.log'); }
  };
  const [openRouterInfo, setOpenRouterInfo] = useState<{ available: boolean; configured: boolean; models: string[]; conto?: { credito: number | null; gratisUsate: number | null; gratisLimite: number | null } | null } | null>(null);
  const [localInfo, setLocalInfo] = useState<{ ollama: boolean; modello: string; scaricato: boolean } | null>(null);
  const [masterPrompt, setMasterPrompt] = useState('');
  const [promptSec, setPromptSec] = useState('');
  const [promptSecOn, setPromptSecOn] = useState(false);
  const [promptSecSaving, setPromptSecSaving] = useState(false);
  const [promptSecNotice, setPromptSecNotice] = useState('');
  const [reminderPrompt, setReminderPrompt] = useState('');
  const [reminderSaving, setReminderSaving] = useState(false);
  const [reminderNotice, setReminderNotice] = useState('');
  const [promptSaving, setPromptSaving] = useState(false);
  const [promptNotice, setPromptNotice] = useState('');
  const [caps, setCaps] = useState<Caps>({ files: true, web: true, python: true, build: true });
  const [sic, setSic] = useState<Record<string, boolean>>({});
  useEffect(() => { fetch('/api/sicurezza').then((r) => r.json()).then(setSic).catch(() => {}); }, []);
  const cambiaSic = (k: string, titolo: string, v: boolean) => {
    setSic((s) => ({ ...s, [k]: v }));
    fetch('/api/sicurezza', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Orb-Architetto': '1' }, body: JSON.stringify({ [k]: v }) }).then((r) => r.json()).then(setSic).catch(() => {});
    setNews((n) => [...n, `L'Architetto ha ${v ? 'SBLOCCATO' : 'BLOCCATO'}: ${titolo}.`]);
  };
  // Quali cervelli ci sono e quali prompt usano: si chiede una volta sola, all'apertura.
  useEffect(() => {
    fetch('/api/locale').then((r) => r.json()).then(setLocalInfo).catch(() => {});
    fetch('/api/cloud').then((r) => r.json()).then((d: any) => setCloudInfo({ available: d.available, models: d.models || [], fuori: d.fuori })).catch(() => {});
    fetch('/api/openrouter').then((r) => r.json()).then(setOpenRouterInfo).catch(() => {});
    fetch('/api/master-prompt').then((r) => r.json()).then((d) => setMasterPrompt(d.prompt || '')).catch(() => {});
    fetch('/api/prompt-secondario').then((r) => r.json()).then((d) => { setPromptSec(d.testo || ''); setPromptSecOn(!!d.attivo); }).catch(() => {});
    fetch('/api/turn-reminder').then((r) => r.json()).then((d) => setReminderPrompt(d.prompt || '')).catch(() => {});
  }, []);
  const orGratis = (openRouterInfo?.models ?? []).filter((m) => m.endsWith(':free') && !m.startsWith('~'));
  const orCredito = openRouterInfo?.conto?.credito ?? 0;
  return { model, setModel, conClaude, claudeInfo, setClaudeInfo, cloudModel, setCloudModel, openRouterModel, setOpenRouterModel, cloudInfo, setCloudInfo, freellmNote, setFreellmNote, avviaFreeLlm, openRouterInfo, setOpenRouterInfo, localInfo, setLocalInfo, masterPrompt, setMasterPrompt, promptSec, setPromptSec, promptSecOn, setPromptSecOn, promptSecSaving, setPromptSecSaving, promptSecNotice, setPromptSecNotice, reminderPrompt, setReminderPrompt, reminderSaving, setReminderSaving, reminderNotice, setReminderNotice, promptSaving, setPromptSaving, promptNotice, setPromptNotice, caps, setCaps, sic, setSic, cambiaSic, orGratis, orCredito };
}
