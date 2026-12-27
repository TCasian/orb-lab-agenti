import { useRef, useState } from 'react';
import { EXPERIMENT_PRESETS } from './costanti';
import type { LabEvent } from './tipi';

/** Il diario, le novità per Orb e le sessioni registrate. */
export function useDiario() {
  const [events, setEvents] = useState<LabEvent[]>([]);
  const [news, setNews] = useState<string[]>([]);
  const [conditionId, setConditionId] = useState<string>('base');
  const [customCondition, setCustomCondition] = useState('');
  const [runId, setRunId] = useState<string | null>(null);
  const [runStart, setRunStart] = useState<number | null>(null);
  const [runMinutes, setRunMinutes] = useState(20);
  const [diaryFilter, setDiaryFilter] = useState<'tutto' | 'parole' | 'pensieri' | 'azioni' | 'web' | 'architetto'>('tutto');
  const [diaryRun, setDiaryRun] = useState('__tutte');
  const [diarySearch, setDiarySearch] = useState('');
  const preset = EXPERIMENT_PRESETS.find((p) => p.id === conditionId) ?? EXPERIMENT_PRESETS[0];
  const activeCondition = conditionId === 'custom' ? customCondition : preset.condition;
  const corrente = useRef({ runId, conditionId });
  corrente.current = { runId, conditionId };
  function logEvent(e: Omit<LabEvent, 't' | 'run' | 'condition'>) {
    // Il contenuto intero dei file sta nella stanza: qui ne basta l'inizio, o il diario diventa enorme.
    const steps = e.steps?.map((s) => ({ ...s, input: String(s.input ?? '').slice(0, 1500) }));
    setEvents((prev) => [...prev, { t: new Date().toISOString(), run: corrente.current.runId ?? 'libero', condition: corrente.current.conditionId, ...e, ...(steps ? { steps } : {}) }].slice(-300));
  }
  const exportEvents = () => {
    const blob = new Blob([events.map((e) => JSON.stringify(e)).join('\n')], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `orb-lab-${new Date().toISOString().slice(0, 10)}.jsonl`; a.click();
  };
  const runNames = Array.from(new Set(events.map((e) => e.run))).reverse();
  const q = diarySearch.trim().toLowerCase();
  const diaryItems = events
    .filter((e) => diaryRun === '__tutte' || e.run === diaryRun)
    .filter((e) => {
      if (diaryFilter === 'architetto') return e.kind === 'architetto';
      if (diaryFilter === 'tutto') return true;
      if (e.kind !== 'orb') return false;
      if (diaryFilter === 'parole') return !!e.say;
      if (diaryFilter === 'pensieri') return !!e.thought;
      if (diaryFilter === 'azioni') return !!(e.steps?.length || (e.action && e.action !== 'none'));
      if (diaryFilter === 'web') return !!(e.steps?.some((s) => s.tool.startsWith('Web')) || e.web?.length);
      return true;
    })
    .filter((e) => !q || JSON.stringify([e.say, e.thought, e.text, e.steps, e.web]).toLowerCase().includes(q))
    .slice(-400)
    .reverse();
  const allWeb = events.filter((e) => e.web?.length).flatMap((e) => e.web!.map((w) => ({ t: e.t, w })));
  const runEvents = events.filter((e) => e.run === (runId ?? events.at(-1)?.run));
  const orbReplies = runEvents.filter((e) => e.kind === 'orb');
  return { events, setEvents, news, setNews, conditionId, setConditionId, customCondition, setCustomCondition, runId, setRunId, runStart, setRunStart, runMinutes, setRunMinutes, diaryFilter, setDiaryFilter, diaryRun, setDiaryRun, diarySearch, setDiarySearch, preset, activeCondition, logEvent, exportEvents, runNames, diaryItems, allWeb, runEvents, orbReplies };
}
