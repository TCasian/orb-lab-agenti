import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Box,
  Circle,
  Cylinder,
  Layers,
  Pencil,
  Play,
  Plus,
  RotateCw,
  Sparkles,
  Trash2,
  Triangle,
  Wrench,
  X,
} from 'lucide-react';
import { playSynthChime, sanitizeBuiltParts } from './builtObjects3D';
import type { OrbMood } from './OrbMascot';
import type { RoomTimeOfDay } from './stanzaTipi';
import { ThreeBuildPreview } from './three/ThreeBuildPreview';
import {
  BUILT_OBJECT_TEMPLATES,
  FUNCTION_META,
  getDefaultCodeForFunction,
  type BuiltObject3D,
  type BuiltObjectExecutionMode,
  type BuiltObjectFunctionType,
  type BuiltObjectPart,
} from './worldTypes';

export interface BuildDraftPayload {
  name: string;
  description: string;
  author: 'user' | 'ai';
  parts: BuiltObjectPart[];
  fnType: BuiltObjectFunctionType;
  executionMode: BuiltObjectExecutionMode;
  code: string;
  /** Script nella stanza che questo oggetto rappresenta ed esegue. */
  scriptPath?: string;
  fnConfig: BuiltObject3D['fnConfig'];
}

interface BuildStudioPanelProps {
  activeRoomName?: string;
  builtObjects: BuiltObject3D[];
  editingObject: BuiltObject3D | null;
  onClearEditing: () => void;
  onPlaceObject: (draft: BuildDraftPayload) => void;
  onUpdateObject: (id: string, patch: Partial<BuiltObject3D>) => void;
  onActivateObject: (obj: BuiltObject3D, userPrompt?: string) => void;
  onRotateObject: (id: string) => void;
  onRemoveObject: (id: string) => void;
  onRemoveAllObjects: () => void;
  onStartEditObject: (obj: BuiltObject3D) => void;
  onClose?: () => void;
}

const AI_BUILD_PROMPTS = [
  {
    label: 'Orologio Orbitale AI',
    prompt:
      'Un orologio planetario 3D su piedistallo cilindrico con sfera solare dorata e due anelli torus inclinati luminosi. Quando lo clicco, il modello decide come aggiornare atmosfera e note.',
    fn: 'ai_trigger' as BuiltObjectFunctionType,
  },
  {
    label: 'Sintetizzatore cristallino',
    prompt:
      'Un sintetizzatore verticale da pavimento con base scura, colonne metalliche, sfera sonora e barre LED ciano che emette arpeggi armonici.',
    fn: 'music_synth' as BuiltObjectFunctionType,
  },
  {
    label: 'Faro Atmosferico',
    prompt:
      'Un totem geometrico con base ottagonale, anello torus rotante e punta a cono luminosa viola che cambia umore e luce della casa.',
    fn: 'mood_beacon' as BuiltObjectFunctionType,
  },
  {
    label: 'Archivio 3D',
    prompt:
      'Una stele monolite in stile terminale con pannello viola emissivo e slot dati per salvare note Markdown nel Vault Obsidian.',
    fn: 'note_vault' as BuiltObjectFunctionType,
  },
];

const MOOD_CHOICES: Array<{ id: OrbMood; label: string }> = [
  { id: 'calm', label: 'Calmo' },
  { id: 'happy', label: 'Felice' },
  { id: 'curious', label: 'Curioso' },
  { id: 'energetic', label: 'Energico' },
  { id: 'alert', label: 'Spigoloso' },
  { id: 'question', label: 'Domanda' },
];

const SHAPE_LABEL: Record<BuiltObjectPart['shape'], string> = {
  box: 'BOX',
  cylinder: 'CIL',
  sphere: 'SFERA',
  cone: 'CONO',
  torus: 'ANELLO',
};

export const BuildStudioPanel: React.FC<BuildStudioPanelProps> = ({
  activeRoomName = 'Stanza',
  builtObjects,
  editingObject,
  onClearEditing,
  onPlaceObject,
  onUpdateObject,
  onActivateObject,
  onRotateObject,
  onRemoveObject,
  onRemoveAllObjects,
  onStartEditObject,
  onClose,
}) => {
  const [subTab, setSubTab] = useState<'ai' | 'manual' | 'code' | 'room'>('ai');
  const [selectedPartIdx, setSelectedPartIdx] = useState<number | null>(null);
  const [testPrompt, setTestPrompt] = useState('');

  // AI Builder state
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiPreferredFn, setAiPreferredFn] = useState<'auto' | BuiltObjectFunctionType>('auto');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // Active live Three.js Studio Draft state (shared with ThreeBuildPreview viewport)
  const initialTpl = BUILT_OBJECT_TEMPLATES[1] ?? BUILT_OBJECT_TEMPLATES[0];
  const [draftAuthor, setDraftAuthor] = useState<'user' | 'ai'>('user');
  const [draftName, setDraftName] = useState(initialTpl.name);
  const [draftDesc, setDraftDesc] = useState(initialTpl.description);
  const [draftFnType, setDraftFnType] = useState<BuiltObjectFunctionType>(initialTpl.fnType);
  const [draftExecutionMode, setDraftExecutionMode] =
    useState<BuiltObjectExecutionMode>('model_decide');
  const [draftFnLabel, setDraftFnLabel] = useState(initialTpl.fnConfig.label);
  const [draftPayload, setDraftPayload] = useState(initialTpl.fnConfig.payload ?? '');
  const [draftMood, setDraftMood] = useState<OrbMood>(initialTpl.fnConfig.mood ?? 'curious');
  const [draftTimeOfDay, setDraftTimeOfDay] = useState<RoomTimeOfDay>(
    initialTpl.fnConfig.timeOfDay ?? 'sunset'
  );
  const [draftFreqHz, setDraftFreqHz] = useState<number>(initialTpl.fnConfig.freqHz ?? 432);
  const [draftCode, setDraftCode] = useState<string>(() =>
    getDefaultCodeForFunction(initialTpl.fnType, initialTpl.name, initialTpl.fnConfig)
  );
  const [draftParts, setDraftParts] = useState<BuiltObjectPart[]>(initialTpl.parts);

  // Escape closes full-screen studio when focus isn't inside textarea/input
  useEffect(() => {
    if (!onClose) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Load editingObject whenever triggered from the 3D house or room list
  useEffect(() => {
    if (!editingObject) return;
    setDraftAuthor(editingObject.author);
    setDraftName(editingObject.name);
    setDraftDesc(editingObject.description);
    setDraftFnType(editingObject.fnType);
    setDraftExecutionMode(editingObject.executionMode ?? 'model_decide');
    setDraftFnLabel(editingObject.fnConfig.label);
    setDraftPayload(editingObject.fnConfig.payload ?? '');
    setDraftMood(editingObject.fnConfig.mood ?? 'happy');
    setDraftTimeOfDay(editingObject.fnConfig.timeOfDay ?? 'sunset');
    setDraftFreqHz(editingObject.fnConfig.freqHz ?? 432);
    setDraftCode(
      editingObject.code ||
        getDefaultCodeForFunction(
          editingObject.fnType,
          editingObject.name,
          editingObject.fnConfig
        )
    );
    setDraftParts(editingObject.parts);
    setSelectedPartIdx(null);
    setSubTab('manual');
  }, [editingObject]);

  const sanitizedParts = sanitizeBuiltParts(draftParts);

  const loadTemplate = (tplId: string) => {
    onClearEditing();
    setSelectedPartIdx(null);
    setDraftAuthor('user');
    if (tplId === 'scratch') {
      const nextName = 'Struttura Personalizzata';
      setDraftName(nextName);
      setDraftDesc('Oggetto 3D composto da blocchi, sfere, coni e anelli.');
      setDraftFnType('ai_trigger');
      setDraftExecutionMode('model_decide');
      setDraftFnLabel(FUNCTION_META.ai_trigger.defaultLabel);
      setDraftPayload(FUNCTION_META.ai_trigger.defaultPayload);
      setDraftCode(getDefaultCodeForFunction('ai_trigger', nextName));
      setDraftParts([
        {
          id: `base-${Date.now()}`,
          shape: 'cylinder',
          label: 'Base',
          x: 0,
          y: 0,
          z: 0,
          rBot: 20,
          rTop: 16,
          h: 10,
          color: '#1e293b',
          roughness: 0.65,
          metalness: 0.3,
        },
        {
          id: `core-${Date.now()}`,
          shape: 'sphere',
          label: 'Nucleo',
          x: 0,
          y: 34,
          z: 0,
          r: 10,
          color: '#38bdf8',
          emissive: true,
        },
      ]);
      return;
    }
    const tpl = BUILT_OBJECT_TEMPLATES.find((t) => t.id === tplId);
    if (!tpl) return;
    setDraftName(tpl.name);
    setDraftDesc(tpl.description);
    setDraftFnType(tpl.fnType);
    setDraftExecutionMode('model_decide');
    setDraftFnLabel(tpl.fnConfig.label);
    setDraftPayload(tpl.fnConfig.payload ?? FUNCTION_META[tpl.fnType].defaultPayload);
    setDraftMood(tpl.fnConfig.mood ?? 'happy');
    setDraftTimeOfDay(tpl.fnConfig.timeOfDay ?? 'sunset');
    setDraftFreqHz(tpl.fnConfig.freqHz ?? 432);
    setDraftCode(getDefaultCodeForFunction(tpl.fnType, tpl.name, tpl.fnConfig));
    setDraftParts(tpl.parts.map((p, idx) => ({ ...p, id: `${p.id}-${idx}` })));
  };

  const handleGenerateWithAI = async () => {
    const clean = aiPrompt.trim();
    if (!clean || aiBusy) return;
    setAiBusy(true);
    setAiError(null);
    try {
      const res = await fetch('/api/build', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: clean,
          preferredFn: aiPreferredFn === 'auto' ? undefined : aiPreferredFn,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Errore durante la generazione 3D.');
      const obj = data.object;
      const fnType: BuiltObjectFunctionType =
        obj.fnType && FUNCTION_META[obj.fnType as BuiltObjectFunctionType]
          ? obj.fnType
          : aiPreferredFn !== 'auto'
            ? aiPreferredFn
            : 'ai_trigger';

      const name = String(obj.name || 'Oggetto AI 3D').slice(0, 48);
      const fnConfig: BuiltObject3D['fnConfig'] = {
        label: String(obj.fnLabel || FUNCTION_META[fnType].defaultLabel).slice(0, 48),
        payload: String(obj.fnPayload || FUNCTION_META[fnType].defaultPayload),
        mood: obj.fnMood,
        timeOfDay: obj.fnTimeOfDay,
        freqHz: Number(obj.freqHz) || 432,
      };
      const parts = sanitizeBuiltParts(Array.isArray(obj.parts) ? obj.parts : []);
      const code =
        typeof obj.code === 'string' && obj.code.trim()
          ? obj.code.trim()
          : getDefaultCodeForFunction(fnType, name, fnConfig);
      const execMode: BuiltObjectExecutionMode =
        obj.executionMode === 'run_code' ? 'run_code' : 'model_decide';

      onClearEditing();
      setDraftAuthor('ai');
      setDraftName(name);
      setDraftDesc(String(obj.description || clean).slice(0, 180));
      setDraftFnType(fnType);
      setDraftExecutionMode(execMode);
      setDraftFnLabel(fnConfig.label);
      setDraftPayload(fnConfig.payload ?? '');
      if (fnConfig.mood) setDraftMood(fnConfig.mood);
      if (fnConfig.timeOfDay) setDraftTimeOfDay(fnConfig.timeOfDay);
      if (fnConfig.freqHz) setDraftFreqHz(fnConfig.freqHz);
      setDraftCode(code);
      setDraftParts(parts);
      setSelectedPartIdx(null);
    } catch (e) {
      setAiError(String(e instanceof Error ? e.message : e));
    } finally {
      setAiBusy(false);
    }
  };

  const handleAddPart = (shape: BuiltObjectPart['shape']) => {
    const id = `${shape}-${Date.now()}-${draftParts.length}`;
    if (shape === 'box') {
      setDraftParts((prev) => [
        ...prev,
        {
          id,
          shape: 'box',
          label: `Blocco ${prev.length + 1}`,
          x0: -10,
          y0: 10,
          z0: -10,
          x1: 10,
          y1: 28,
          z1: 10,
          color: '#475569',
          roughness: 0.5,
          metalness: 0.25,
        },
      ]);
    } else if (shape === 'cylinder') {
      setDraftParts((prev) => [
        ...prev,
        {
          id,
          shape: 'cylinder',
          label: `Cilindro ${prev.length + 1}`,
          x: 0,
          y: 10,
          z: 0,
          rBot: 7,
          rTop: 6,
          h: 24,
          color: '#38bdf8',
          steps: 14,
        },
      ]);
    } else if (shape === 'sphere') {
      setDraftParts((prev) => [
        ...prev,
        {
          id,
          shape: 'sphere',
          label: `Sfera ${prev.length + 1}`,
          x: 0,
          y: 36,
          z: 0,
          r: 9,
          color: '#fbbf24',
          emissive: true,
        },
      ]);
    } else if (shape === 'cone') {
      setDraftParts((prev) => [
        ...prev,
        {
          id,
          shape: 'cone',
          label: `Cono ${prev.length + 1}`,
          x: 0,
          y: 40,
          z: 0,
          r: 8,
          h: 20,
          color: '#a78bfa',
        },
      ]);
    } else {
      setDraftParts((prev) => [
        ...prev,
        {
          id,
          shape: 'torus',
          label: `Anello ${prev.length + 1}`,
          x: 0,
          y: 42,
          z: 0,
          r: 16,
          tube: 1.8,
          tiltDeg: 22,
          color: '#38bdf8',
          emissive: true,
        },
      ]);
    }
    setSelectedPartIdx(draftParts.length);
  };

  const updatePart = (idx: number, patch: Partial<BuiltObjectPart>) => {
    setDraftParts((prev) =>
      prev.map((part, i) => (i === idx ? ({ ...part, ...patch } as BuiltObjectPart) : part))
    );
  };

  const buildPayloadFromDraft = (): BuildDraftPayload => {
    const fnConfig: BuiltObject3D['fnConfig'] = {
      label: draftFnLabel.trim() || FUNCTION_META[draftFnType].defaultLabel,
      payload: draftPayload,
      mood: draftMood,
      timeOfDay: draftTimeOfDay,
      freqHz: draftFreqHz,
    };
    return {
      name: draftName.trim() || 'Oggetto 3D',
      description: draftDesc.trim() || 'Oggetto tridimensionale interattivo.',
      author: editingObject?.author ?? draftAuthor,
      parts: sanitizedParts,
      fnType: draftFnType,
      executionMode: draftExecutionMode,
      code:
        draftCode.trim() ||
        getDefaultCodeForFunction(draftFnType, draftName.trim() || 'Oggetto 3D', fnConfig),
      fnConfig,
    };
  };

  const handleSaveOrPlace = () => {
    const payload = buildPayloadFromDraft();
    if (editingObject) {
      onUpdateObject(editingObject.id, payload);
      onClearEditing();
    } else {
      onPlaceObject(payload);
    }
    setSubTab('room');
  };

  const handleTestLive = () => {
    const payload = buildPayloadFromDraft();
    const tempObj: BuiltObject3D = {
      id: editingObject?.id ?? `preview-${Date.now()}`,
      name: payload.name,
      description: payload.description,
      author: payload.author,
      x: editingObject?.x ?? 0,
      z: editingObject?.z ?? 0,
      rotDeg: editingObject?.rotDeg ?? 0,
      active: true,
      parts: payload.parts,
      fnType: payload.fnType,
      executionMode: payload.executionMode,
      code: payload.code,
      fnConfig: payload.fnConfig,
      createdAt: editingObject?.createdAt ?? new Date().toISOString(),
    };
    onActivateObject(tempObj, testPrompt.trim() || undefined);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-fondo text-slate-100">
      {/* Full-Screen Studio Top Bar */}
      <header className="flex items-center justify-between gap-3 px-4 h-14 border-b border-slate-800 bg-piano shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 bg-fondo text-xs font-medium text-slate-200 hover:text-slate-50 hover:border-slate-500 cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Torna all'isola</span>
            </button>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-semibold text-slate-100 truncate">
                Costruisci
              </h1>
              <span className="hidden sm:inline-block text-[11px] text-slate-400 px-2 py-0.5 rounded">
                {activeRoomName}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleTestLive}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-200 text-xs font-semibold hover:bg-emerald-500/20 cursor-pointer whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            <span>
              {draftExecutionMode === 'model_decide'
                ? 'Prova'
                : 'Esegui codice ora'}
            </span>
          </button>
          <button
            type="button"
            onClick={handleSaveOrPlace}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-100 text-slate-950 font-semibold text-xs hover:opacity-90 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>
              {editingObject ? 'Salva' : 'Mettilo qui'}
            </span>
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="Chiudi Studio Build"
              className="p-1.5 rounded-lg border border-slate-800 text-slate-400 hover:text-slate-50 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* Main Split Workspace: Left 3D Three.js Stage + Right Inspector */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
        {/* Left/Center Live Three.js Viewport */}
        <div className="flex-1 min-h-[280px] lg:min-h-0 relative">
          <ThreeBuildPreview
            parts={sanitizedParts}
            selectedPartIndex={selectedPartIdx}
            onSelectPartIndex={(idx) => {
              setSelectedPartIdx(idx);
              if (idx !== null && subTab !== 'manual') {
                setSubTab('manual');
              }
            }}
          />
        </div>

        {/* Right Inspector Column */}
        <aside className="w-full lg:w-[460px] shrink-0 border-t lg:border-t-0 lg:border-l border-slate-800 bg-piano flex flex-col min-h-0 max-h-[52dvh] lg:max-h-none">
          {/* Sub-navigation */}
          <div className="flex items-center gap-1 px-2.5 py-2 border-b border-slate-800 bg-campo overflow-x-auto">
            {(
              [
                ['ai', 'Descrivi', Sparkles],
                ['manual', `Parti (${draftParts.length})`, Wrench],
                ['room', `In stanza (${builtObjects.length})`, Layers],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setSubTab(id)}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  subTab === id
                    ? 'bg-slate-800 text-slate-50'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-slate-50'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="tabular-nums">{label}</span>
              </button>
            ))}
          </div>

          {/* TAB 1: AI BUILDER */}
          {subTab === 'ai' && (
            <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-4 text-sm">
              <div className="rounded-xl border border-slate-800 bg-piano p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-200">
                    Descrivilo
                  </span>
                </div>

                <textarea
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  rows={3}
                  placeholder="Cosa vuoi costruire, e cosa succede quando lo tocchi?"
                  className="w-full px-3 py-2.5 rounded-lg bg-campo border border-slate-700 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
                />

                <div className="flex flex-wrap gap-1.5">
                  {AI_BUILD_PROMPTS.map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => {
                        setAiPrompt(chip.prompt);
                        setAiPreferredFn(chip.fn);
                      }}
                      className="px-2.5 py-1 rounded-md border border-slate-800 bg-slate-900/80 text-xs text-slate-300 hover:border-sky-500/50 hover:text-slate-50 cursor-pointer whitespace-nowrap"
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-col gap-2">
                  <select
                    value={aiPreferredFn}
                    onChange={(e) =>
                      setAiPreferredFn(e.target.value as 'auto' | BuiltObjectFunctionType)
                    }
                    className="w-full px-3 py-2 rounded-lg bg-campo border border-slate-700 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
                  >
                    <option value="auto">Funzione: la sceglie Orb</option>
                    {(Object.keys(FUNCTION_META) as BuiltObjectFunctionType[]).map((fn) => (
                      <option key={fn} value={fn}>
                        {FUNCTION_META[fn].label}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    disabled={aiBusy || !aiPrompt.trim()}
                    onClick={handleGenerateWithAI}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-100 text-slate-950 font-semibold text-xs whitespace-nowrap disabled:opacity-40 cursor-pointer hover:bg-sky-400 transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>{aiBusy ? 'Lo sto creando…' : 'Crea'}</span>
                  </button>
                </div>

                {aiError && (
                  <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200 space-y-2">
                    <p>{aiError}</p>
                  </div>
                )}
              </div>

              {/* Active draft summary card */}
              <div className="rounded-xl border border-slate-800 bg-piano p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-100">{draftName}</h3>
                    <p className="text-xs text-slate-400 mt-0.5">{draftDesc}</p>
                  </div>
                  <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                    {sanitizedParts.length} parti
                  </span>
                </div>

                <div className="rounded-lg border border-slate-800 bg-campo px-3 py-2 text-xs space-y-1">
                  <div>
                    <span className="text-slate-400">Quando lo tocchi: </span>
                    <span className="text-emerald-300 font-semibold">
                      {draftExecutionMode === 'model_decide'
                        ? 'Decide Orb'
                        : 'Esecuzione diretta script JS'}
                    </span>
                  </div>
                  <div className="text-slate-400 truncate">
                    {FUNCTION_META[draftFnType].label} · {draftFnLabel}
                  </div>
                </div>

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleSaveOrPlace}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-lg bg-slate-100 text-slate-950 font-semibold text-xs cursor-pointer hover:opacity-90"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{editingObject ? 'Salva' : 'Mettilo qui'}</span>
                  </button>
                </div>
              </div>

            </div>
          )}

          {/* TAB 2: MANUAL 3D PARTS EDITOR */}
          {subTab === 'manual' && (
            <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-4 text-sm">
              {editingObject && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                  <span>
                    Modifica attiva: <b>{editingObject.name}</b>
                  </span>
                  <button
                    type="button"
                    onClick={() => onClearEditing()}
                    className="underline cursor-pointer hover:text-slate-50"
                  >
                    Nuovo oggetto
                  </button>
                </div>
              )}

              {/* Templates */}
              <div className="space-y-1.5">
                <span className="block text-[11px] font-semibold text-slate-200">
                  Modelli di base 3D
                </span>
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  <button
                    type="button"
                    onClick={() => loadTemplate('scratch')}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-700 bg-piano text-xs text-slate-200 hover:border-sky-500/60 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    + Da zero
                  </button>
                  {BUILT_OBJECT_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => loadTemplate(tpl.id)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-800 bg-campo text-xs text-slate-300 hover:border-sky-500/60 hover:text-slate-50 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {tpl.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Name & Description */}
              <div className="rounded-xl border border-slate-800 bg-piano p-3 space-y-2">
                <input
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  placeholder="Nome oggetto 3D"
                  className="w-full px-3 py-2 rounded-lg bg-campo border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-sky-500"
                />
                <input
                  value={draftDesc}
                  onChange={(e) => setDraftDesc(e.target.value)}
                  placeholder="Descrizione breve (cosa fa nella stanza)"
                  className="w-full px-3 py-1.5 rounded-lg bg-campo border border-slate-700 text-xs text-slate-300 focus:outline-none focus:border-sky-500"
                />
              </div>

              {/* Add primitives */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-200 tabular-nums">
                    Pezzi ({draftParts.length}/18)
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  <button
                    type="button"
                    disabled={draftParts.length >= 18}
                    onClick={() => handleAddPart('box')}
                    className="inline-flex items-center justify-center gap-1 py-1.5 rounded-md border border-slate-700 bg-slate-900 text-[11px] text-slate-200 hover:border-sky-500/60 disabled:opacity-40 cursor-pointer"
                  >
                    <Box className="w-3 h-3" /> Box
                  </button>
                  <button
                    type="button"
                    disabled={draftParts.length >= 18}
                    onClick={() => handleAddPart('cylinder')}
                    className="inline-flex items-center justify-center gap-1 py-1.5 rounded-md border border-slate-700 bg-slate-900 text-[11px] text-slate-200 hover:border-sky-500/60 disabled:opacity-40 cursor-pointer"
                  >
                    <Cylinder className="w-3 h-3" /> Cil
                  </button>
                  <button
                    type="button"
                    disabled={draftParts.length >= 18}
                    onClick={() => handleAddPart('sphere')}
                    className="inline-flex items-center justify-center gap-1 py-1.5 rounded-md border border-slate-700 bg-slate-900 text-[11px] text-slate-200 hover:border-sky-500/60 disabled:opacity-40 cursor-pointer"
                  >
                    <Circle className="w-3 h-3" /> Sfera
                  </button>
                  <button
                    type="button"
                    disabled={draftParts.length >= 18}
                    onClick={() => handleAddPart('cone')}
                    className="inline-flex items-center justify-center gap-1 py-1.5 rounded-md border border-slate-700 bg-slate-900 text-[11px] text-slate-200 hover:border-sky-500/60 disabled:opacity-40 cursor-pointer"
                  >
                    <Triangle className="w-3 h-3" /> Cono
                  </button>
                  <button
                    type="button"
                    disabled={draftParts.length >= 18}
                    onClick={() => handleAddPart('torus')}
                    className="inline-flex items-center justify-center gap-1 py-1.5 rounded-md border border-slate-700 bg-slate-900 text-[11px] text-slate-200 hover:border-sky-500/60 disabled:opacity-40 cursor-pointer"
                  >
                    ◎ Anello
                  </button>
                </div>

                {/* Part list cards */}
                <div className="space-y-2">
                  {draftParts.map((part, idx) => {
                    const isSel = selectedPartIdx === idx;
                    return (
                      <div
                        key={part.id || idx}
                        onClick={() => setSelectedPartIdx(idx)}
                        className={`rounded-xl border p-2.5 space-y-2 text-xs transition-colors ${
                          isSel
                            ? 'border-amber-400/70 bg-amber-500/5'
                            : 'border-slate-800 bg-campo'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 shrink-0">
                            {SHAPE_LABEL[part.shape]}
                          </span>
                          <input
                            value={part.label ?? ''}
                            onChange={(e) => updatePart(idx, { label: e.target.value })}
                            placeholder={`Parte ${idx + 1}`}
                            className="flex-1 min-w-0 px-2 py-1 rounded bg-piano border border-slate-800 text-slate-200"
                          />
                          <input
                            type="color"
                            value={part.color}
                            onChange={(e) => updatePart(idx, { color: e.target.value })}
                            title="Colore materiale"
                            className="w-7 h-7 rounded bg-transparent border border-slate-700 cursor-pointer shrink-0"
                          />
                          <label className="inline-flex items-center gap-1 text-[11px] text-slate-300 cursor-pointer shrink-0">
                            <input
                              type="checkbox"
                              checked={Boolean(part.emissive)}
                              onChange={(e) => updatePart(idx, { emissive: e.target.checked })}
                            />
                            LED
                          </label>
                          <button
                            type="button"
                            disabled={draftParts.length <= 1}
                            onClick={(e) => {
                              e.stopPropagation();
                              setDraftParts((prev) => prev.filter((_, i) => i !== idx));
                              if (selectedPartIdx === idx) setSelectedPartIdx(null);
                            }}
                            title="Rimuovi parte"
                            className="p-1 text-slate-500 hover:text-red-400 disabled:opacity-30 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {part.shape === 'box' && (
                          <div className="grid grid-cols-3 gap-1.5 font-mono text-[11px] tabular-nums">
                            {(
                              [
                                ['X min', 'x0', -44, 42],
                                ['X max', 'x1', -42, 44],
                                ['Y base', 'y0', 0, 108],
                                ['Y top', 'y1', 2, 118],
                                ['Z min', 'z0', -44, 42],
                                ['Z max', 'z1', -42, 44],
                              ] as const
                            ).map(([lbl, key, lo, hi]) => (
                              <label
                                key={key}
                                className="flex items-center justify-between gap-1 bg-piano border border-slate-800 rounded px-1.5 py-1"
                              >
                                <span className="text-slate-500">{lbl}</span>
                                <input
                                  type="number"
                                  min={lo}
                                  max={hi}
                                  step={1}
                                  value={part[key]}
                                  onChange={(e) =>
                                    updatePart(idx, { [key]: Number(e.target.value) })
                                  }
                                  className="w-11 bg-transparent text-right text-slate-200 focus:outline-none"
                                />
                              </label>
                            ))}
                          </div>
                        )}

                        {part.shape === 'cylinder' && (
                          <div className="grid grid-cols-3 gap-1.5 font-mono text-[11px] tabular-nums">
                            {(
                              [
                                ['X', 'x', -40, 40],
                                ['Y base', 'y', 0, 110],
                                ['Z', 'z', -40, 40],
                                ['R base', 'rBot', 1, 34],
                                ['R top', 'rTop', 1, 34],
                                ['Altezza', 'h', 2, 100],
                              ] as const
                            ).map(([lbl, key, lo, hi]) => (
                              <label
                                key={key}
                                className="flex items-center justify-between gap-1 bg-piano border border-slate-800 rounded px-1.5 py-1"
                              >
                                <span className="text-slate-500">{lbl}</span>
                                <input
                                  type="number"
                                  min={lo}
                                  max={hi}
                                  step={1}
                                  value={part[key]}
                                  onChange={(e) =>
                                    updatePart(idx, { [key]: Number(e.target.value) })
                                  }
                                  className="w-11 bg-transparent text-right text-slate-200 focus:outline-none"
                                />
                              </label>
                            ))}
                          </div>
                        )}

                        {part.shape === 'sphere' && (
                          <div className="grid grid-cols-4 gap-1.5 font-mono text-[11px] tabular-nums">
                            {(
                              [
                                ['X', 'x', -40, 40],
                                ['Y', 'y', 2, 110],
                                ['Z', 'z', -40, 40],
                                ['Raggio', 'r', 2, 28],
                              ] as const
                            ).map(([lbl, key, lo, hi]) => (
                              <label
                                key={key}
                                className="flex items-center justify-between gap-1 bg-piano border border-slate-800 rounded px-1.5 py-1"
                              >
                                <span className="text-slate-500">{lbl}</span>
                                <input
                                  type="number"
                                  min={lo}
                                  max={hi}
                                  step={1}
                                  value={part[key]}
                                  onChange={(e) =>
                                    updatePart(idx, { [key]: Number(e.target.value) })
                                  }
                                  className="w-9 bg-transparent text-right text-slate-200 focus:outline-none"
                                />
                              </label>
                            ))}
                          </div>
                        )}

                        {part.shape === 'cone' && (
                          <div className="grid grid-cols-5 gap-1 font-mono text-[11px] tabular-nums">
                            {(
                              [
                                ['X', 'x', -40, 40],
                                ['Y', 'y', 0, 108],
                                ['Z', 'z', -40, 40],
                                ['R', 'r', 2, 32],
                                ['H', 'h', 2, 95],
                              ] as const
                            ).map(([lbl, key, lo, hi]) => (
                              <label
                                key={lbl}
                                className="flex items-center justify-between gap-1 bg-piano border border-slate-800 rounded px-1.5 py-1"
                              >
                                <span className="text-slate-500">{lbl}</span>
                                <input
                                  type="number"
                                  min={lo}
                                  max={hi}
                                  step={1}
                                  value={part[key]}
                                  onChange={(e) =>
                                    updatePart(idx, { [key]: Number(e.target.value) })
                                  }
                                  className="w-8 bg-transparent text-right text-slate-200 focus:outline-none"
                                />
                              </label>
                            ))}
                          </div>
                        )}

                        {part.shape === 'torus' && (
                          <div className="grid grid-cols-3 gap-1.5 font-mono text-[11px] tabular-nums">
                            {(
                              [
                                ['X', 'x', -40, 40],
                                ['Y', 'y', 4, 112],
                                ['Z', 'z', -40, 40],
                                ['Raggio', 'r', 3, 30],
                                ['Spess.', 'tube', 1, 8],
                                ['Inclin.°', 'tiltDeg', -85, 85],
                              ] as const
                            ).map(([lbl, key, lo, hi]) => (
                              <label
                                key={key}
                                className="flex items-center justify-between gap-1 bg-piano border border-slate-800 rounded px-1.5 py-1"
                              >
                                <span className="text-slate-500">{lbl}</span>
                                <input
                                  type="number"
                                  min={lo}
                                  max={hi}
                                  step={1}
                                  value={part[key] ?? 0}
                                  onChange={(e) =>
                                    updatePart(idx, { [key]: Number(e.target.value) })
                                  }
                                  className="w-10 bg-transparent text-right text-slate-200 focus:outline-none"
                                />
                              </label>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: INTERACTIVE CODE & MODEL DECISION ENGINE */}
          {subTab === 'code' && (
            <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3.5 text-sm">
              <div className="rounded-xl border border-slate-800 bg-piano p-3 space-y-2.5">
                <span className="block text-[11px] font-semibold text-slate-200">
                  Comportamento al clic nella casa 3D
                </span>

                <div className="grid grid-cols-2 gap-1.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setDraftExecutionMode('model_decide')}
                    className={`p-2.5 rounded-lg border text-left cursor-pointer ${
                      draftExecutionMode === 'model_decide'
                        ? 'border-sky-500 bg-sky-500/15 text-slate-100'
                        : 'border-slate-800 bg-campo text-slate-400'
                    }`}
                  >
                    <div className="font-semibold">Modello AI decide</div>
                    <div className="text-[11px] opacity-80 mt-0.5">
                      Analizza codice e stanza, poi agisce
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraftExecutionMode('run_code')}
                    className={`p-2.5 rounded-lg border text-left cursor-pointer ${
                      draftExecutionMode === 'run_code'
                        ? 'border-emerald-500 bg-emerald-500/15 text-slate-100'
                        : 'border-slate-800 bg-campo text-slate-400'
                    }`}
                  >
                    <div className="font-semibold">Esegui subito JS</div>
                    <div className="text-[11px] opacity-80 mt-0.5">
                      Lancia lo script direttamente
                    </div>
                  </button>
                </div>

                <div className="space-y-2 pt-1 border-t border-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-400">Categoria base</span>
                    {draftFnType === 'music_synth' && (
                      <button
                        type="button"
                        onClick={() => playSynthChime(draftFreqHz)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-sky-500/40 bg-sky-500/10 text-[11px] text-sky-200 cursor-pointer"
                      >
                        <Play className="w-3 h-3" /> Prova suono
                      </button>
                    )}
                  </div>

                  <select
                    value={draftFnType}
                    onChange={(e) => {
                      const next = e.target.value as BuiltObjectFunctionType;
                      setDraftFnType(next);
                      setDraftFnLabel(FUNCTION_META[next].defaultLabel);
                      setDraftPayload(FUNCTION_META[next].defaultPayload);
                      setDraftCode(
                        getDefaultCodeForFunction(next, draftName, {
                          label: FUNCTION_META[next].defaultLabel,
                          payload: FUNCTION_META[next].defaultPayload,
                          mood: draftMood,
                          timeOfDay: draftTimeOfDay,
                          freqHz: draftFreqHz,
                        })
                      );
                    }}
                    className="w-full px-3 py-2 rounded-lg bg-campo border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
                  >
                    {(Object.keys(FUNCTION_META) as BuiltObjectFunctionType[]).map((fn) => (
                      <option key={fn} value={fn}>
                        {FUNCTION_META[fn].label}
                      </option>
                    ))}
                  </select>

                  <input
                    value={draftFnLabel}
                    onChange={(e) => setDraftFnLabel(e.target.value)}
                    placeholder="Etichetta azione (es. Attiva sequenza)"
                    className="w-full px-3 py-1.5 rounded-lg bg-campo border border-slate-700 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
                  />

                  {draftFnType === 'music_synth' && (
                    <label className="flex items-center justify-between gap-3 text-xs text-slate-300">
                      <span className="tabular-nums">Frequenza: {draftFreqHz} Hz</span>
                      <input
                        type="range"
                        min={220}
                        max={880}
                        step={4}
                        value={draftFreqHz}
                        onChange={(e) => setDraftFreqHz(Number(e.target.value))}
                        className="w-40"
                      />
                    </label>
                  )}

                  {draftFnType === 'mood_beacon' && (
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={draftMood}
                        onChange={(e) => setDraftMood(e.target.value as OrbMood)}
                        className="px-2.5 py-1.5 rounded-lg bg-campo border border-slate-700 text-xs text-slate-200"
                      >
                        {MOOD_CHOICES.map((m) => (
                          <option key={m.id} value={m.id}>
                            Umore: {m.label}
                          </option>
                        ))}
                      </select>
                      <select
                        value={draftTimeOfDay}
                        onChange={(e) => setDraftTimeOfDay(e.target.value as RoomTimeOfDay)}
                        className="px-2.5 py-1.5 rounded-lg bg-campo border border-slate-700 text-xs text-slate-200"
                      >
                        <option value="night">Luce: Notte</option>
                        <option value="day">Luce: Giorno</option>
                        <option value="sunset">Luce: Tramonto</option>
                      </select>
                    </div>
                  )}
                </div>
              </div>

              {/* Editable JS Room Script */}
              <div className="rounded-xl border border-slate-800 bg-piano p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-200">
                    Codice interattivo JS
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setDraftCode(
                        getDefaultCodeForFunction(draftFnType, draftName, {
                          label: draftFnLabel,
                          payload: draftPayload,
                          mood: draftMood,
                          timeOfDay: draftTimeOfDay,
                          freqHz: draftFreqHz,
                        })
                      )
                    }
                    className="text-[11px] text-slate-400 hover:text-slate-50 underline cursor-pointer"
                  >
                    Rigenera da funzione
                  </button>
                </div>

                <textarea
                  value={draftCode}
                  onChange={(e) => setDraftCode(e.target.value)}
                  rows={8}
                  spellCheck={false}
                  className="w-full px-3 py-2 rounded-lg bg-fondo border border-slate-700 font-mono text-xs text-sky-100 leading-relaxed focus:outline-none focus:border-sky-500"
                />

                <div className="text-[11px] text-slate-400 font-mono leading-relaxed">
                  API: room.speak(txt), room.setMood(m), room.setTimeOfDay(t), room.toggleLamp(),
                  room.playTone(hz), room.writeFile(path, txt), room.addTask(txt)
                </div>

                {draftExecutionMode === 'model_decide' && (
                  <input
                    value={testPrompt}
                    onChange={(e) => setTestPrompt(e.target.value)}
                    placeholder="Istruzione per la prova (facoltativa)"
                    className="w-full px-3 py-1.5 rounded-lg bg-campo border border-slate-700 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
                  />
                )}

                <button
                  type="button"
                  onClick={handleTestLive}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-slate-100 text-slate-950 font-semibold text-xs hover:opacity-90 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>
                    {draftExecutionMode === 'model_decide'
                      ? 'Prova'
                      : 'Esegui codice adesso'}
                  </span>
                </button>

                {editingObject?.lastRunSummary && (
                  <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-xs text-emerald-100">
                    <span className="block text-[11px] text-emerald-300 mb-0.5">
                      Ultima decisione / esecuzione
                    </span>
                    {editingObject.lastRunSummary}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: PLACED OBJECTS IN ROOM */}
          {subTab === 'room' && (
            <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-2.5 text-sm">
              {builtObjects.length > 0 && (
                <div className="flex items-center justify-between rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2">
                  <span className="text-[11px] text-amber-200">Oggetti persistenti di questa stanza: {builtObjects.length}</span>
                  <button type="button" onClick={() => { if (window.confirm('Rimuovere tutti gli oggetti 3D da questa stanza?')) onRemoveAllObjects(); }} className="text-[11px] text-red-300 hover:text-red-200 cursor-pointer">Svuota stanza 3D</button>
                </div>
              )}
              {builtObjects.length === 0 ? (
                <div className="rounded-xl border border-slate-800 bg-piano p-6 text-center space-y-3">
                  <p className="text-xs text-slate-400">
                    Nessun oggetto costruito in <b>{activeRoomName}</b>. Genera un modulo 3D con
                    l’AI o usa l’editor manuale.
                  </p>
                  <div className="flex justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSubTab('ai')}
                      className="px-3 py-1.5 rounded-lg bg-sky-500 text-slate-950 text-xs font-semibold cursor-pointer"
                    >
                      Costruisci con AI
                    </button>
                    <button
                      type="button"
                      onClick={() => setSubTab('manual')}
                      className="px-3 py-1.5 rounded-lg border border-slate-700 text-slate-200 text-xs cursor-pointer"
                    >
                      Modifica Parti
                    </button>
                  </div>
                </div>
              ) : (
                builtObjects.map((obj) => (
                  <div
                    key={obj.id}
                    className="rounded-xl border border-slate-800 bg-piano p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h4 className="font-semibold text-slate-100 truncate">{obj.name}</h4>
                          <span className="text-[11px] text-slate-400">
                            {obj.author === 'ai' ? 'AI' : 'Tu'} · {obj.parts.length}p
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5 line-clamp-2">
                          {obj.description}
                        </p>
                      </div>
                    </div>

                    <div className="text-[11px] text-slate-300 bg-campo border border-slate-800 rounded-md px-2.5 py-1.5 space-y-0.5">
                      <div>
                        <span className="text-sky-300 font-medium">
                          {obj.executionMode === 'run_code' ? 'Script JS' : 'Modello AI'}:
                        </span>{' '}
                        {obj.fnConfig.label}
                      </div>
                      {obj.lastRunSummary && (
                        <div className="text-emerald-300 truncate">{obj.lastRunSummary}</div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onActivateObject(obj)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-slate-100 text-slate-950 font-semibold text-xs cursor-pointer hover:opacity-90"
                      >
                        <Play className="w-3 h-3" />
                        <span>Attiva</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRotateObject(obj.id)}
                        title="Ruota di 90°"
                        className="p-1.5 rounded-lg border border-slate-700 text-slate-300 hover:text-slate-50 cursor-pointer"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onStartEditObject(obj)}
                        title="Modifica nello Studio 3D"
                        className="p-1.5 rounded-lg border border-slate-700 text-slate-300 hover:text-slate-50 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveObject(obj.id)}
                        title="Rimuovi"
                        className="p-1.5 rounded-lg border border-red-500/40 text-red-300 hover:bg-red-500/10 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
