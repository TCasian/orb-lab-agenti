import { useRef } from 'react';
import type { BuildDraftPayload } from '../components/BuildStudioPanel';
import { type RoomScriptApi, executeBuiltObjectCode, playSynthChime, sanitizeBuiltParts } from '../components/builtObjects3D';
import { type RoomFurnitureKind, findOpenFloorSpot } from '../components/roomCatalog';
import { type BuiltObject3D, getDefaultCodeForFunction } from '../components/worldTypes';
import { MOOD_OPTIONS } from './costanti';
import type { PezzoArchivio, PezzoCompiti, PezzoCorpo, PezzoDiario, PezzoGesti, PezzoImpostazioni, PezzoMondo, PezzoStanza, PezzoVoce } from './gruppi';

const ORE = { night: 'notte', day: 'giorno', sunset: 'tramonto' } as const;

/** Gli oggetti 3D costruiti: metterli, usarli, toglierli. */
export function useOggetti({ stanza, corpo, voce, gesti, diario, impostazioni, archivio, compiti, mondo }: { mondo: PezzoMondo; stanza: PezzoStanza; corpo: PezzoCorpo; voce: PezzoVoce; gesti: PezzoGesti; diario: PezzoDiario; impostazioni: PezzoImpostazioni; archivio: PezzoArchivio; compiti: PezzoCompiti }) {
  const { activeCharacter, activeRoom, builtObjects, editingBuiltObj, roomFurniture, roomLampOn, roomTimeOfDay, rooms, setBoardNotice, setRooms, setBuildFullscreen, setBuiltObjects, setEditingBuiltObj, setLastInteraction } = stanza;
  const { mood, setMood } = corpo;
  const { setSpeech, speak } = voce;
  const { dispatchPhysicalAction, handleToggleLampButton } = gesti;
  const { logEvent } = diario;
  const { caps } = impostazioni;
  const { loadDisk } = archivio;
  const { setCoachTasks } = compiti;
  // Le azioni di Orb partono con un ritardo: devono vedere gli oggetti di adesso, non quelli di quando ha risposto.
  const oggettiOra = useRef(builtObjects);
  oggettiOra.current = builtObjects;
  const placeBuiltObjectInActiveRoom = (draft: BuildDraftPayload, dove?: { x: number; z: number }) => {
    const occupied = [
      ...roomFurniture,
      ...oggettiOra.current.map((o) => ({
        instanceId: o.id,
        kind: 'plant' as RoomFurnitureKind,
        x: o.x,
        z: o.z,
        rotDeg: o.rotDeg,
        active: true,
      })),
    ];
    const spot = dove ?? findOpenFloorSpot(occupied, 38);
    const created: BuiltObject3D = {
      id: `built-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: draft.name,
      description: draft.description,
      author: draft.author,
      x: spot.x,
      z: spot.z,
      rotDeg: 0,
      active: true,
      parts: sanitizeBuiltParts(draft.parts),
      fnType: draft.fnType,
      executionMode: draft.executionMode ?? 'model_decide',
      code:
        draft.code ||
        getDefaultCodeForFunction(draft.fnType, draft.name, draft.fnConfig),
      fnConfig: draft.fnConfig,
      // Mancava: gli oggetti con uno script arrivavano nella stanza senza sapere quale eseguire.
      scriptPath: draft.scriptPath,
      createdAt: new Date().toISOString(),
    };
    oggettiOra.current = [...oggettiOra.current, created];
    setBuiltObjects((prev) => [...prev, created]);
    setLastInteraction(`Costruito e posizionato "${created.name}" nella stanza "${activeRoom.name}".`);
    setBoardNotice(`BUILD: ${created.name}`.slice(0, 26));
    dispatchPhysicalAction('systask', {
      targetKind: 'built',
      targetBuiltId: created.id,
      durationMs: 3200,
      label: `costruito ${created.name}`,
      notice: `NUOVO 3D: ${created.name}`.slice(0, 26),
      mood: 'happy',
      handPose: 'point',
    });
    return created;
  };
  const handleUpdateBuiltObject = (id: string, patch: Partial<BuiltObject3D>) => {
    setBuiltObjects((prev) =>
      prev.map((o) =>
        o.id === id
          ? {
              ...o,
              ...patch,
              parts: patch.parts ? sanitizeBuiltParts(patch.parts) : o.parts,
            }
          : o
      )
    );
    setLastInteraction(`Oggetto 3D "${patch.name ?? 'aggiornato'}" salvato.`);
  };
  const handleRotateBuiltObject = (id: string) => {
    setBuiltObjects((prev) =>
      prev.map((o) => (o.id === id ? { ...o, rotDeg: (o.rotDeg + 90) % 360 } : o))
    );
  };
  const handleRemoveBuiltObject = (id: string) => {
    setRooms((prev) => prev.map((r) => (r.builtObjects.some((o) => o.id === id) ? { ...r, builtObjects: r.builtObjects.filter((o) => o.id !== id) } : r)));
    if (editingBuiltObj?.id === id) setEditingBuiltObj(null);
  };
  const handleEditBuiltObject = (obj: BuiltObject3D) => {
    setEditingBuiltObj(obj);
    setBuildFullscreen(true);
  };
  const createRoomScriptApi = (objName: string): RoomScriptApi => ({
    playTone: async (hz = 432) => {
      playSynthChime(hz);
    },
    speak: (text: string) => {
      const clean = String(text || '').trim();
      if (!clean) return;
      setSpeech(clean);
      speak(clean);
      setBoardNotice(clean.slice(0, 26));
    },
    setMood: (nextMood) => {
      if (MOOD_OPTIONS.some((o) => o.id === nextMood)) setMood(nextMood);
    },
    setTimeOfDay: (tod) => {
      void mondo.regolaIsola({ ora: ORE[tod] });
    },
    toggleLamp: () => {
      handleToggleLampButton();
    },
    writeFile: async (relPath: string, content: string) => {
      try {
        await fetch('/api/stanza/write', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Orb-Architetto': '1' },
          body: JSON.stringify({ path: relPath, content }),
        });
        await loadDisk().catch(() => {});
      } catch {
        // ignore network errors during script execution
      }
    },
    addTask: (text: string) => {
      const clean = String(text || '').trim() || `Controlla ${objName}`;
      setCoachTasks((prev) => [
        ...prev,
        {
          id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          text: clean,
          priority: 'media',
          category: 'build-3d',
          done: false,
          t: new Date().toISOString(),
        },
      ]);
    },
    notify: (message: string) => {
      const clean = String(message || '').trim();
      if (!clean) return;
      setBoardNotice(clean.slice(0, 26));
      setLastInteraction(clean);
    },
  });
  const handleInteractBuiltObject = async (obj: BuiltObject3D, userPrompt?: string) => {
    setBuiltObjects((prev) =>
      prev.map((o) => (o.id === obj.id ? { ...o, active: !o.active } : o))
    );
    /**
     * Se l'oggetto rappresenta uno script della stanza, è quello che va
     * eseguito: non un codice JS nel browser, ma il file vero, lato server,
     * con il suo output reale. È la differenza fra un oggetto decorativo e
     * un'estensione di Orb.
     */
    if (obj.scriptPath) {
      setLastInteraction(`Eseguo ${obj.scriptPath}…`);
      try {
        const r = await fetch('/api/build/esegui-script', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Orb-Architetto': '1' },
          body: JSON.stringify({ path: obj.scriptPath, capabilities: caps }),
        });
        const data = await r.json() as { ok?: boolean; output?: string; cambiati?: string[]; error?: string };
        const summary = data.ok
          ? `${obj.scriptPath} eseguito.${data.cambiati?.length ? ` File toccati: ${data.cambiati.slice(0, 4).join(', ')}.` : ''}\n${String(data.output ?? '').slice(0, 1200)}`
          : `Errore su ${obj.scriptPath}: ${data.error ?? 'sconosciuto'}`;
        setBuiltObjects((prev) => prev.map((o) => (o.id === obj.id ? { ...o, lastRunSummary: summary } : o)));
        setLastInteraction(summary.slice(0, 300));
        logEvent({ kind: 'orb', text: `🧩 ${obj.name} → ${obj.scriptPath}` });
      } catch (error) {
        const summary = `Errore di rete su ${obj.scriptPath}: ${error instanceof Error ? error.message : String(error)}`;
        setBuiltObjects((prev) => prev.map((o) => (o.id === obj.id ? { ...o, lastRunSummary: summary } : o)));
        setLastInteraction(summary.slice(0, 300));
      }
      return;
    }

    const roomApi = createRoomScriptApi(obj.name);
    const objectCode =
      obj.code || getDefaultCodeForFunction(obj.fnType, obj.name, obj.fnConfig);

    // Mode 1: Direct interactive JS code execution
    if (obj.executionMode === 'run_code') {
      const execRes = await executeBuiltObjectCode(objectCode, roomApi);
      const summary = execRes.ok
        ? `Codice eseguito per "${obj.name}".`
        : `Errore script: ${execRes.error}`;
      setBuiltObjects((prev) =>
        prev.map((o) => (o.id === obj.id ? { ...o, lastRunSummary: summary } : o))
      );
      setLastInteraction(summary);
      dispatchPhysicalAction('systask', {
        targetKind: 'built',
        targetBuiltId: obj.id,
        durationMs: 2800,
        label: obj.fnConfig.label,
        notice: `JS: ${obj.name}`.slice(0, 26),
        mood: obj.fnConfig.mood ?? 'energetic',
        handPose: 'point',
      });
      return;
    }

    // Mode 2: Model inspects object code + house state and decides what to execute
    setBoardNotice(`AI: ${obj.name}`.slice(0, 26));
    setLastInteraction(`${obj.name}: il modello sta decidendo come agire sul codice…`);
    dispatchPhysicalAction('systask', {
      targetKind: 'built',
      targetBuiltId: obj.id,
      durationMs: 3200,
      label: `modello analizza ${obj.name}`,
      notice: `AI: ${obj.name}`.slice(0, 26),
      mood: 'curious',
      handPose: 'point',
    });

    try {
      const res = await fetch('/api/build/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Orb-Architetto': '1' },
        body: JSON.stringify({
          object: {
            id: obj.id,
            name: obj.name,
            description: obj.description,
            fnType: obj.fnType,
            code: objectCode,
            fnConfig: obj.fnConfig,
          },
          houseContext: {
            activeRoomName: activeRoom.name,
            roomCount: rooms.length,
            characterName: activeCharacter.name,
            timeOfDay: roomTimeOfDay,
            lampOn: roomLampOn,
            mood,
            builtCount: builtObjects.length,
          },
          userPrompt,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const errMsg = String(data.error || 'Impossibile interrogare il modello.');
        setLastInteraction(`${obj.name}: ${errMsg}`);
        setBoardNotice('AI non configurata');
        return;
      }

      const d = data.decision ?? {};
      const nextCode =
        typeof d.updatedCode === 'string' && d.updatedCode.trim()
          ? d.updatedCode.trim()
          : objectCode;

      if (d.mood && MOOD_OPTIONS.some((o) => o.id === d.mood)) setMood(d.mood);
      if (d.setTimeOfDay === 'night' || d.setTimeOfDay === 'day' || d.setTimeOfDay === 'sunset') {
        void mondo.regolaIsola({ ora: ORE[d.setTimeOfDay as keyof typeof ORE] });
      }
      if (d.toggleLamp) handleToggleLampButton();
      if (d.playHz) playSynthChime(Number(d.playHz));
      if (d.addTaskText) roomApi.addTask(String(d.addTaskText));
      if (d.writeFilePath && d.writeFileContent) {
        await roomApi.writeFile(String(d.writeFilePath), String(d.writeFileContent));
      }
      if (d.runObjectCode) {
        await executeBuiltObjectCode(nextCode, roomApi);
      }
      if (d.say) {
        setSpeech(String(d.say));
        speak(String(d.say));
        setBoardNotice(String(d.say).slice(0, 26));
      }

      const summary = String(d.decisionSummary || d.say || `${obj.name} eseguito dal modello.`);
      setBuiltObjects((prev) =>
        prev.map((o) =>
          o.id === obj.id
            ? {
                ...o,
                code: nextCode,
                lastRunSummary: summary,
              }
            : o
        )
      );
      if (editingBuiltObj?.id === obj.id) {
        setEditingBuiltObj((cur) =>
          cur ? { ...cur, code: nextCode, lastRunSummary: summary } : cur
        );
      }
      setLastInteraction(`${obj.name} (Modello): ${summary}`);
    } catch (e) {
      setLastInteraction(`${obj.name}: errore decisione AI — ${String(e instanceof Error ? e.message : e)}`);
    }
  };
  return { oggettiOra, placeBuiltObjectInActiveRoom, handleUpdateBuiltObject, handleRotateBuiltObject, handleRemoveBuiltObject, handleEditBuiltObject, createRoomScriptApi, handleInteractBuiltObject };
}
