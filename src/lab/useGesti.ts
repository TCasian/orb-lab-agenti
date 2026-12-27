import { useEffect } from 'react';
import type { OrbHandPose, OrbMood, OrbMouthMode } from '../components/OrbMascot';
import { INITIAL_FOLDERS, type RoomActivityType, type RoomFolderItem, type RoomFurnitureKind } from '../components/roomCatalog';
import type { RoomInteractionResult } from '../components/stanzaTipi';
import { AUTONOMOUS_ALARMS, FOLDER_COLORS, FOLDER_NAME_POOL, ROOM_TARGET_DESCRIPTIONS } from './costanti';
import type { PezzoCorpo, PezzoStanza } from './gruppi';

/** I gesti di Orb nella stanza 3D: solo animazioni, non toccano file veri. */
export function useGesti(stanza: PezzoStanza, corpo: PezzoCorpo) {
  const { bedState, creatorOnline, folders, liveActivity, roomFurniture, roomLampOn, setBedState, setBoardNotice, setCreatorOnline, setFolders, setLastInteraction, setLiveActivity, setRoomFurniture, setRoomLampOn, setRoomTimeOfDay, setVaultBooks, vaultBooks } = stanza;
  const { setHandPose, setMood, setMouth } = corpo;
  // Ripulisce lo stato transitorio rispettando la durata reale dell'animazione e aggiorna i pezzi letti/scritti
  useEffect(() => {
    if (!liveActivity || liveActivity.type === 'idle') return;
    const durationMs = liveActivity.durationMs ?? 3400;
    const chunks = liveActivity.chunks;

    const chunkTimers: number[] = [];
    if (chunks && chunks.length > 0) {
      chunks.forEach((txt, idx) => {
        const atMs = Math.round((idx / chunks.length) * durationMs);
        const t = window.setTimeout(() => {
          setLastInteraction(txt);
          setBoardNotice(txt.slice(0, 26));
        }, atMs);
        chunkTimers.push(t);
      });
    }

    const endTimer = window.setTimeout(() => {
      setLiveActivity(null);
      setFolders((prev) => prev.map((f) => ({ ...f, state: 'idle' })));
    }, durationMs);

    return () => {
      chunkTimers.forEach((t) => window.clearTimeout(t));
      window.clearTimeout(endTimer);
    };
  }, [liveActivity?.id]);
  // Timer conto alla rovescia della sveglia decisa autonomamente dall'entità
  useEffect(() => {
    if (!bedState.sleeping) return;
    if (bedState.remainingSec <= 0) {
      setBedState((prev) => ({
        ...prev,
        sleeping: false,
        alarmRinging: true,
        remainingSec: 0,
      }));
      setMood('energetic');
      setMouth('talk');
      setHandPose('open');
      setBoardNotice(`DRIIIN! SVEGLIA ${bedState.alarmTime}`);
      setLastInteraction(
        `DRIIIN! È suonata la sveglia delle ${bedState.alarmTime} decisa dall’entità (${bedState.alarmReason}).`
      );
      return;
    }

    const timer = window.setTimeout(() => {
      setBedState((prev) =>
        prev.sleeping ? { ...prev, remainingSec: Math.max(0, prev.remainingSec - 1) } : prev
      );
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [bedState.sleeping, bedState.remainingSec, bedState.alarmTime, bedState.alarmReason]);

  // Ferma il trillo della sveglia dopo pochi secondi
  useEffect(() => {
    if (!bedState.alarmRinging) return;
    const t = window.setTimeout(() => {
      setBedState((prev) => ({ ...prev, alarmRinging: false }));
    }, 3600);
    return () => window.clearTimeout(t);
  }, [bedState.alarmRinging]);

  const dispatchPhysicalAction = (
    type: RoomActivityType,
    opts?: {
      targetKind?: RoomFurnitureKind | 'board' | 'folder' | 'built';
      targetBuiltId?: string;
      folderId?: string;
      fileName?: string;
      bookColor?: 'amber' | 'cyan' | 'violet' | 'emerald';
      chunks?: string[];
      durationMs?: number;
      label?: string;
      notice?: string;
      mood?: OrbMood;
      handPose?: OrbHandPose;
      mouth?: OrbMouthMode;
    }
  ) => {
    setBedState((prev) =>
      prev.sleeping || prev.alarmRinging
        ? { ...prev, sleeping: false, alarmRinging: false, remainingSec: 0 }
        : prev
    );
    const id = Date.now();
    const nextMood = opts?.mood ?? 'energetic';
    const nextHand = opts?.handPose ?? 'point';
    const nextMouth = opts?.mouth ?? 'talk';
    setMood(nextMood);
    setHandPose(nextHand);
    setMouth(nextMouth);

    const label = opts?.label ?? type;
    if (opts?.notice) setBoardNotice(opts.notice);
    setLiveActivity({
      id,
      type,
      targetKind: opts?.targetKind,
      targetBuiltId: opts?.targetBuiltId,
      targetFolderId: opts?.folderId,
      fileName: opts?.fileName,
      bookColor: opts?.bookColor,
      chunks: opts?.chunks,
      durationMs: opts?.durationMs,
      label,
    });
  };
  const handleCreatePhysicalFolder = () => {
    const idx = folders.length;
    const name =
      idx < FOLDER_NAME_POOL.length
        ? FOLDER_NAME_POOL[idx]
        : `dir_${idx + 1}`;
    const newId = `folder-${Date.now()}`;
    const color = FOLDER_COLORS[idx % FOLDER_COLORS.length];
    const newFolder: RoomFolderItem = {
      id: newId,
      name,
      files: [],
      color,
      state: 'creating',
    };

    setFolders((prev) => [...prev.slice(0, 8), newFolder].map((f) => (f.id === newId ? f : { ...f, state: 'idle' })));
    dispatchPhysicalAction('create_folder', {
      targetKind: 'folder',
      folderId: newId,
      durationMs: 3200,
      label: `mkdir /${name}`,
      notice: `MKDIR /${name}`,
      mood: 'energetic',
      handPose: 'point',
      mouth: 'talk',
    });
    setLastInteraction(`Cartella 3D "${name}" creata sullo scaffale della libreria.`);
  };
  const handleWritePhysicalFile = (kind: 'day' | 'python' = 'day') => {
    const target = folders[folders.length - 1] ?? INITIAL_FOLDERS[0];
    const totalDayBooks = folders.reduce(
      (sum, f) => sum + f.files.filter((fn) => fn.startsWith('giorno_')).length,
      0
    );
    const fileName =
      kind === 'python'
        ? `script_${target.files.length + 1}.py`
        : `giorno_${totalDayBooks + 1}.md`;

    setFolders((prev) =>
      prev.map((f) =>
        f.id === target.id
          ? { ...f, files: [...f.files, fileName], state: 'writing' }
          : { ...f, state: 'idle' }
      )
    );

    const isPy = kind === 'python';
    dispatchPhysicalAction(isPy ? 'python' : 'write', {
      targetKind: 'folder',
      folderId: target.id,
      fileName,
      bookColor: isPy ? 'cyan' : 'amber',
      durationMs: 5400,
      chunks: isPy
        ? [
            `Prende "${fileName}" dallo scaffale`,
            `Scrive codice Python sul momento davanti alla libreria`,
            `Ripone "${fileName}" nella libreria 3D`,
          ]
        : [
            `Crea libro "${fileName}" sullo scaffale`,
            `Apre e scrive "${fileName}" sul momento`,
            `Ripone "${fileName}" sullo scaffale di "${target.name}"`,
          ],
      label: `write -> ${target.name}/${fileName}`,
      notice: `SCRIVE ${fileName}`,
      mood: 'energetic',
      handPose: 'grip',
      mouth: 'talk',
    });
  };
  const handleReadFilePieceByPiece = (folderArg?: RoomFolderItem) => {
    const target =
      folderArg ??
      [...folders].reverse().find((f) => f.files.length > 0) ??
      folders[folders.length - 1] ??
      INITIAL_FOLDERS[0];
    const fileName = target.files[target.files.length - 1] ?? 'benvenuto.txt';

    setFolders((prev) =>
      prev.map((f) => (f.id === target.id ? { ...f, state: 'reading' } : { ...f, state: 'idle' }))
    );

    dispatchPhysicalAction('read_file', {
      targetKind: 'folder',
      folderId: target.id,
      fileName,
      bookColor: target.color ?? 'cyan',
      durationMs: 5600,
      chunks: [
        `Estrae "${fileName}" dalla libreria e lo apre sul momento`,
        `Sfoglia "${fileName}" [1/3]: Stato stanza e strumenti pronti`,
        `Sfoglia "${fileName}" [2/3]: Appunti salvati per l’Architetto`,
        `Sfoglia "${fileName}" [3/3]: Fine lettura di "${fileName}"`,
      ],
      label: `read <- ${target.name}/${fileName}`,
      notice: `SFOGLIA ${fileName}`,
      mood: 'curious',
      handPose: 'open',
      mouth: 'talk',
    });
  };
  const handleShellAction = () => {
    const target = folders[folders.length - 1] ?? INITIAL_FOLDERS[0];
    const hasShell = roomFurniture.some((it) => it.kind === 'shell');
    const fileName = `sh_log_${target.files.length + 1}.txt`;
    setFolders((prev) =>
      prev.map((f) =>
        f.id === target.id
          ? { ...f, files: [...f.files, fileName], state: 'writing' }
          : { ...f, state: 'idle' }
      )
    );
    dispatchPhysicalAction('shell', {
      targetKind: hasShell ? 'shell' : 'desk',
      folderId: target.id,
      fileName,
      durationMs: 3600,
      label: `sh $ touch ${target.name}/${fileName}`,
      notice: `SHELL: ${fileName}`,
      mood: 'energetic',
      handPose: 'point',
      mouth: 'talk',
    });
    setLastInteraction(
      `Shell ha generato il file-libro "${fileName}" nello scaffale di "${target.name}".`
    );
  };
  const handleObsidianAction = (modeObs: 'read' | 'write') => {
    const hasObs = roomFurniture.some((it) => it.kind === 'obsidian');
    const target = folders[folders.length - 1] ?? INITIAL_FOLDERS[0];

    if (modeObs === 'write') {
      const vaultFile = `vault_nota_${vaultBooks.length + 1}.md`;
      setVaultBooks((prev) => [...prev.slice(0, 14), vaultFile]);
      dispatchPhysicalAction('obsidian_write', {
        targetKind: hasObs ? 'obsidian' : 'folder',
        folderId: target.id,
        fileName: vaultFile,
        bookColor: 'violet',
        durationMs: 5400,
        chunks: [
          `Crea tomo Obsidian "${vaultFile}" nello scaffale`,
          `Scrive "${vaultFile}" sul momento davanti al Vault`,
          `Ripone "${vaultFile}" nella Libreria Obsidian`,
        ],
        label: `vault -> ${vaultFile}`,
        notice: 'VAULT: SCRITTURA',
        mood: 'energetic',
        handPose: 'grip',
        mouth: 'talk',
      });
    } else {
      if (vaultBooks.length === 0) {
        setBoardNotice('OBSIDIAN: VUOTA');
        setLastInteraction(
          'Libreria Obsidian ancora vuota: clicca "Obsidian Scrivi" per scrivere il primo tomo.'
        );
        return;
      }
      const bookToRead = vaultBooks[vaultBooks.length - 1];
      dispatchPhysicalAction('obsidian_read', {
        targetKind: hasObs ? 'obsidian' : 'folder',
        folderId: target.id,
        fileName: bookToRead,
        bookColor: 'violet',
        durationMs: 5600,
        chunks: [
          `Estrae "${bookToRead}" dalla Libreria Obsidian`,
          `Sfoglia "${bookToRead}" [1/3]: Memorie e connessioni`,
          `Sfoglia "${bookToRead}" [2/3]: Appunti dell’Architetto`,
          `Sfoglia "${bookToRead}" [3/3]: Sintesi completata`,
        ],
        label: `vault <- ${bookToRead}`,
        notice: 'VAULT: SFOGLIA',
        mood: 'curious',
        handPose: 'open',
        mouth: 'smile',
      });
    }
  };
  const handleToggleCreatorPresence = () => {
    const next = !creatorOnline;
    setCreatorOnline(next);
    setMood(next ? 'happy' : 'perplexed');
    setHandPose(next ? 'open' : 'auto');
    setMouth(next ? 'happy' : 'smile');
    setBoardNotice(next ? 'Architetto: ONLINE' : 'Architetto: OFFLINE');
    setLastInteraction(
      next
        ? 'Presenza Architetto: ONLINE. Il Beacon e la lavagna segnalano che sei connesso.'
        : 'Presenza Architetto: OFFLINE. Il Beacon passa in standby e l’entità resta in attesa.'
    );
  };
  const handleToggleBedSleep = () => {
    setLiveActivity(null);
    if (bedState.sleeping) {
      setBedState((prev) => ({
        ...prev,
        sleeping: false,
        alarmRinging: false,
        remainingSec: 0,
      }));
      setMood('curious');
      setMouth('talk');
      setHandPose('open');
      setBoardNotice(`SVEGLIA: ${bedState.alarmTime} (STOP)`);
      setLastInteraction(
        `Svegliata dal letto prima della sveglia autonoma delle ${bedState.alarmTime}.`
      );
      return;
    }

    const candidates = AUTONOMOUS_ALARMS.filter((a) => a.time !== bedState.alarmTime);
    const chosen = candidates[Math.floor(Math.random() * candidates.length)] ?? AUTONOMOUS_ALARMS[0];
    setBedState({
      sleeping: true,
      alarmTime: chosen.time,
      alarmReason: chosen.reason,
      alarmRinging: false,
      remainingSec: chosen.durationSec,
    });
    setMood('calm');
    setMouth('smile');
    setHandPose('auto');
    setBoardNotice(`LETTO · SVEGLIA ${chosen.time}`);
    setLastInteraction(
      `Si è messa a letto e ha deciso autonomamente la sveglia alle ${chosen.time} (${chosen.reason}, -${chosen.durationSec}s).`
    );
  };
  const handleToggleLampButton = () => {
    const next = !roomLampOn;
    setRoomLampOn(next);
    setRoomFurniture((prev) =>
      prev.map((it) => (it.kind === 'lamp' ? { ...it, active: next } : it))
    );
  };
  const handleRoomInteract = (result: RoomInteractionResult) => {
    setRoomTimeOfDay(result.state.timeOfDay);
    setRoomLampOn(result.state.lampOn);
    if (result.suggestedMood) setMood(result.suggestedMood);
    if (result.suggestedHandPose) setHandPose(result.suggestedHandPose);
    if (result.suggestedMouth) setMouth(result.suggestedMouth);

    if (result.target === 'folder' && result.folder) {
      handleReadFilePieceByPiece(result.folder);
      return;
    }

    if (result.target === 'bed') {
      handleToggleBedSleep();
      return;
    }

    if (result.target === 'shell') {
      handleShellAction();
    } else if (result.target === 'python') {
      handleWritePhysicalFile('python');
    } else if (result.target === 'netbridge') {
      dispatchPhysicalAction('internet', {
        targetKind: 'netbridge',
        durationMs: 3400,
        label: 'GET https://docs.local',
        notice: 'NET: tunnel attivo',
        mood: 'curious',
        handPose: 'point',
      });
    } else if (result.target === 'obsidian') {
      handleObsidianAction('read');
    } else if (result.target === 'systasks') {
      dispatchPhysicalAction('systask', {
        targetKind: 'systasks',
        durationMs: 3400,
        label: 'task: indicizza_vault [OK]',
        notice: 'TASK: completato',
        mood: 'calm',
        handPose: 'grip',
      });
    } else if (result.target === 'beacon') {
      setBoardNotice(creatorOnline ? 'Beacon: Creatore ONLINE' : 'Beacon: Creatore OFFLINE');
    }

    if (result.target !== 'shell' && result.target !== 'python' && result.target !== 'obsidian') {
      setLastInteraction(ROOM_TARGET_DESCRIPTIONS[result.target] ?? result.target);
    }
  };
  return { dispatchPhysicalAction, handleCreatePhysicalFolder, handleWritePhysicalFile, handleReadFilePieceByPiece, handleShellAction, handleObsidianAction, handleToggleCreatorPresence, handleToggleBedSleep, handleToggleLampButton, handleRoomInteract };
}
