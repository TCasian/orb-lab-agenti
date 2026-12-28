import { visibiliA } from '../mondo/regole';
import { coloreOspite } from '../mondo/catalogo';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { BuildDraftPayload } from '../components/BuildStudioPanel';
import type { OrbHandPose, OrbMouthMode } from '../components/OrbMascot';
import { validaPartiConErrori } from '../components/builtObjects3D';
import { normalizzaFunzione } from '../components/formeSchema';
import { INITIAL_FOLDERS, LAYOUT_VERSION, type RoomActivityType, type RoomFolderItem, type RoomFurnitureKind, findOpenFloorSpot } from '../components/roomCatalog';
import { type BuiltObject3D, type BuiltObjectFunctionType, getDefaultCodeForFunction } from '../components/worldTypes';
import { FOLDER_COLORS, MOOD_OPTIONS } from './costanti';
import type { PezzoAgenti, PezzoArchivio, PezzoCompiti, PezzoCorpo, PezzoDiario, PezzoGesti, PezzoImpostazioni, PezzoMondo, PezzoOggetti, PezzoStanza, PezzoVoce } from './gruppi';
import { leggi, manda, messaggio } from './rete';
import type { AzioneOrb, CapRequest, Chat, CoachTask, Consegna, CustomObj, StatoVita, Step } from './tipi';
import { useVita } from './useVita';
import type { ChatMessage } from '../types';

/** I messaggi di una volta tenevano i registri degli strumenti dentro il testo: si mostra solo ciò che ha detto. */
function pulito(m: ChatMessage): ChatMessage {
  if (m.role !== 'assistant' || !m.content.startsWith('{')) return m;
  try {
    const v = JSON.parse(m.content) as { say?: string; tools?: string[] };
    if (typeof v.say !== 'string') return m;
    return { ...m, content: v.say, shown: v.say, passi: m.passi };
  } catch { return m; }
}

const MAX_CHAT = 40;
/** La chat dove il gruppo lavora all'obiettivo. */
export const GRUPPO = 'gruppo';
/** Ognuno ha la sua chat: `con:Pisellone`. */
const CON = 'con:';
/** Ciò che due abitanti si scrivono fra loro: `fra:Pisellino|Pisellone`. L'Architetto lo legge e basta. */
export const FRA = 'fra:';
/** Chi legge un messaggio: tutti, uno, o i nomi taggati separati da virgola. Senza niente è per Orb. */
export const perLui = (m: ChatMessage, nome: string) => m.a === 'tutti' || (m.a ?? 'Orb').split(', ').includes(nome);
/** I nomi con la @ davanti, com'è scritto davvero il nome. Prima i più lunghi: "@Claude 2" non è "@Claude". */
export function taggati(testo: string, nomi: string[]): string[] {
  const out: string[] = []; let t = testo;
  for (const n of [...nomi].sort((a, b) => b.length - a.length)) { const r = new RegExp(`(^|[^\\p{L}\\p{N}])@${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'giu'); if (r.test(t)) { out.push(n); t = t.replace(r, '$1'); } }
  return nomi.filter((n) => out.includes(n));
}
const chatVuota = (id: string, conChi = 'Orb'): Chat => ({ id, titolo: '', conChi, messaggi: [], t: new Date().toISOString(), nuovi: 0 });
const titoloDa = (t: string) => { const r = t.replace(/\s+/g, ' ').trim(); return r.length > 42 ? `${r.slice(0, 40).replace(/\s\S*$/, '')}…` : r; };

/**
 * La conversazione con Orb e ciò che lei fa nella stanza.
 * Il quando lo decide il server: qui si mostra il risultato e si applica.
 */
export function useOrb({ stanza, corpo, voce, gesti, diario, impostazioni, archivio, compiti, oggetti, agenti, mondo }: { mondo: PezzoMondo; stanza: PezzoStanza; corpo: PezzoCorpo; voce: PezzoVoce; gesti: PezzoGesti; diario: PezzoDiario; impostazioni: PezzoImpostazioni; archivio: PezzoArchivio; compiti: PezzoCompiti; oggetti: PezzoOggetti; agenti: PezzoAgenti }) {
  const { activeCharacter, activeRoom, bedState, builtObjects, characters, creatorOnline, folders, liveActivity, roomFurniture, setBedState, setBoardNotice, setCharacters, setFolders, setLastInteraction, setVaultBooks, vaultBooks } = stanza;
  const { setHandPose, setMood, setMouth } = corpo;
  const { setSpeech, setVoicePitch, setVoiceRate, setVoiceURI, speak, voicePitch, voiceRate, voiceURI } = voce;
  const { dispatchPhysicalAction, handleReadFilePieceByPiece, handleShellAction, handleToggleLampButton } = gesti;
  const { activeCondition, conditionId, customCondition, events, logEvent, news, preset, runId, runMinutes, runStart, setConditionId, setCustomCondition, setEvents, setNews, setRunId, setRunMinutes, setRunStart } = diario;
  const { caps, cloudModel, model, openRouterModel, setCaps, setCloudModel, setModel, setOpenRouterModel } = impostazioni;
  const { loadDisk, setFileContents, setViewer } = archivio;
  const { coachGoal, coachMode, coachTasks, setCoachGoal, setCoachMode, setCoachTasks } = compiti;
  const { placeBuiltObjectInActiveRoom } = oggetti;
  const { swarmAgents } = agenti;
  const [chats, setChats] = useState<Chat[]>(() => [chatVuota('prima')]);
  /** Quale si guarda lo decide ogni pagina per sé: il telefono può stare su un'altra. */
  const [chatAperta, setChatAperta] = useState(() => { try { return localStorage.getItem('orb-chat-aperta') || 'prima'; } catch { return 'prima'; } });
  /** L'ultima chat da cui si è scritto a ognuno: la sua risposta torna lì. */
  const [ultimaCon, setUltimaCon] = useState<Record<string, string>>({});
  const attuale = chats.find((c) => c.id === chatAperta) ?? chats[0], chat = attuale.messaggi;
  const apertaOra = useRef(attuale.id); apertaOra.current = attuale.id;
  /** Aggiunge a una chat, anche se non è quella aperta. Se nel frattempo è stata cancellata va nella prima. */
  const metti = (id: string, fai: (m: ChatMessage[]) => ChatMessage[]) => setChats((prima) => {
    // La chat del gruppo e quelle con una persona sola nascono da sole, al primo messaggio.
    const chi = id === GRUPPO ? GRUPPO : id.startsWith(CON) ? id.slice(CON.length) : id.startsWith(FRA) ? FRA : '', prev = chi && !prima.some((c) => c.id === id) ? [...prima, { ...chatVuota(id, chi), titolo: chi === GRUPPO ? 'Gruppo' : chi === 'tutti' ? 'Tutti' : chi === FRA ? id.slice(FRA.length).split('|').join(' e ') : chi }] : prima;
    const qui = prev.some((c) => c.id === id) ? id : prev[0].id;
    return prev.map((c) => { if (c.id !== qui) return c; const m = fai(c.messaggi); if (m === c.messaggi) return c; const mio = m.find((x) => x.role === 'user')?.shown; return { ...c, messaggi: m, t: new Date().toISOString(), titolo: c.titolo || (mio ? titoloDa(mio) : ''), nuovi: qui === apertaOra.current ? 0 : c.nuovi + m.slice(c.messaggi.length).filter((x) => x.role === 'assistant').length }; });
  });
  const cambiaChat = (id: string, x: Partial<Chat>) => setChats((prev) => prev.map((c) => (c.id === id ? { ...c, ...x } : c)));
  const apriChat = (id: string) => { setChatAperta(id); cambiaChat(id, { nuovi: 0 }); try { localStorage.setItem(`orb-chat-aperta-${progetto}`, id); } catch { /* vale per questa volta */ } };
  const nuovaChat = () => {
    // Se ce n'è già una vuota si usa quella: niente file di chat senza nome.
    const libera = chats.find((c) => !c.messaggi.length && c.id !== GRUPPO && !c.id.startsWith(CON) && !c.id.startsWith(FRA)); if (libera) { apriChat(libera.id); return; }
    if (chats.length >= MAX_CHAT) { mondo.avvisa(`Ci sono già ${MAX_CHAT} chat: eliminane una.`, 'male'); return; }
    const c = chatVuota(`c-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`); setChats((prev) => [...prev, c]); setChatAperta(c.id); try { localStorage.setItem(`orb-chat-aperta-${progetto}`, c.id); } catch { /* vale per questa volta */ }
  };
  const eliminaChat = (id: string) => { const resto = chats.filter((c) => c.id !== id), restano = resto.length ? resto : [chatVuota(`c-${Date.now().toString(36)}`)]; setChats(restano); if (id === attuale.id) apriChat([...restano].sort((a, b) => b.t.localeCompare(a.t))[0].id); };
  // Ciò che si stava scrivendo resta nella sua chat.
  const [bozze, setBozze] = useState<Record<string, string>>({});
  const chatInput = bozze[attuale.id] ?? '', setChatInput = (t: string, id = attuale.id) => setBozze((b) => ({ ...b, [id]: t }));
  const [errore, setErrore] = useState<{ chat: string; testo: string } | null>(null);
  const orbError = errore?.chat === attuale.id ? errore.testo : null, setOrbError = (testo: string | null, id = attuale.id) => setErrore(testo ? { chat: id, testo } : null);
  const [requests, setRequests] = useState<CapRequest[]>([]);
  const [customObjects, setCustomObjects] = useState<CustomObj[]>([]);
  const [sessionInfo, setSessionInfo] = useState<{ id: string; turns: number; createdAt?: string } | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [progetto, setProgetto] = useState('');
  /** Con chi si parla in questa chat: Orb, il nome di un agente o di un ospite, o tutti. */
  const destinatario = attuale.conChi, setDestinatario = (conChi: string) => {
    // Si cambia solo a chi si parla: la chat resta questa, con tutto ciò che c'è già scritto.
    if (conChi !== attuale.conChi) cambiaChat(attuale.id, { conChi });
  };
  const [rispondono, setRispondono] = useState<Array<{ nome: string; colore: string; chat: string }>>([]);
  const [stepQueue, setStepQueue] = useState<Step[]>([]);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const applyOrbAction = (action: AzioneOrb | undefined) => {
    const t = action?.type ?? 'none';
    const requiredCapability: Record<string, keyof typeof caps | undefined> = { build: 'build', remove: 'build', move: 'build', request: 'build', write: 'files', write_file: 'files', vault_write: 'files' };
    const capability = requiredCapability[t];
    if (capability && caps[capability] === false) { setBoardNotice('BLOCCATA: ' + t); setLastInteraction('Azione ' + t + ' bloccata dai permessi dell’Architetto.'); logEvent({ kind: 'architetto', text: 'Permesso negato: ' + t }); return; }
    const target = folders[folders.length - 1] ?? INITIAL_FOLDERS[0];
    const safe = (n: string | undefined, fb: string) => (n ?? fb).replace(/[^\w.\-]/g, '_').slice(0, 40) || fb;
    if (t === 'build') {
      const a: AzioneOrb = action ?? {};
      /**
       * fnType e scriptPath erano due campi che si sovrapponevano: 'run_script'
       * prometteva un'esecuzione che nessuno faceva. La regola ora sta in un
       * posto solo (normalizzaFunzione) e gli avvisi arrivano all'Architetto.
       */
      const funzione = normalizzaFunzione({ fnType: a?.fnType, scriptPath: a?.scriptPath });
      const fnType = funzione.fnType as BuiltObjectFunctionType;
      const name = String(a?.name || 'Modulo AI 3D').slice(0, 48);
      const fnConfig: BuiltObject3D['fnConfig'] = {
        label: String(a?.fnLabel || 'Attiva modulo 3D').slice(0, 48),
        payload: a?.fnPayload ? String(a.fnPayload) : undefined,
        mood: a?.fnMood,
        timeOfDay: a?.fnTimeOfDay,
        freqHz: a?.freqHz ? Number(a.freqHz) : undefined,
      };
      // Gli errori di forma non vengono più nascosti: finiscono nella richiesta che approvi tu.
      const esitoParti = validaPartiConErrori(a?.parts);
      const buildDraft: BuildDraftPayload = {
        name,
        description: String(a?.description || a?.content || 'Oggetto 3D costruito da Orb.').slice(0, 180),
        author: 'ai',
        scriptPath: funzione.scriptPath,
        parts: esitoParti.parti,
        fnType,
        executionMode: a?.executionMode === 'run_code' ? 'run_code' : 'model_decide',
        code:
          typeof a?.code === 'string' && a.code.trim()
            ? a.code.trim()
            : getDefaultCodeForFunction(fnType, name, fnConfig),
        fnConfig,
      };
      const req: CapRequest = {
        id: `req-build-${Date.now()}`,
        name,
        reason: `Orb propone di costruire questo oggetto 3D: ${buildDraft.description}${esitoParti.errori.length ? `\n\n⚠ Parti rifiutate:\n- ${esitoParti.errori.join('\n- ')}` : ''}${funzione.avvisi.length ? `\n\n⚠ Funzione:\n- ${funzione.avvisi.join('\n- ')}` : ''}${funzione.scriptPath ? `\n\n🧩 Esegue: ${funzione.scriptPath}` : ''}`,
        svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect x="20" y="15" width="60" height="70" rx="8" fill="#38bdf8"/><circle cx="50" cy="50" r="16" fill="#0f172a"/></svg>',
        status: 'attesa',
        t: new Date().toISOString(),
        buildDraft,
      };
      /**
       * Niente doppioni.
       *
       * Caso reale: cinque proposte identiche di "Terminale dei prezzi" in coda.
       * Orb sa che una richiesta è in attesa o è stata rifiutata — glielo dice
       * roomState — ma riproporre è il suo riflesso naturale quando non succede
       * nulla. La coda è il posto giusto per fermare la ripetizione: qui si
       * conosce l'identità dell'oggetto (nome + script), nel prompt no.
       */
      const impronta = `${name.toLowerCase()}|${funzione.scriptPath ?? ''}`;
      const gemella = requests.find(
        (r) => r.buildDraft && `${r.name.toLowerCase()}|${r.buildDraft.scriptPath ?? ''}` === impronta && (r.status === 'attesa' || r.status === 'rifiutata'),
      );
      if (gemella) {
        const motivo = gemella.status === 'attesa'
          ? `"${name}" è già in attesa di approvazione: non la ripropongo.`
          : `"${name}" era già stata rifiutata: non la ripropongo uguale.`;
        logEvent({ kind: 'architetto', text: motivo });
        setLastInteraction(motivo);
        return;
      }
      // Stesso nome ancora in attesa: è una nuova versione della stessa idea, non un'altra richiesta.
      // Si guarda la lista vera (prev), perché due azioni possono arrivare ravvicinate.
      setRequests((prev) => {
        const i = prev.findIndex((r) => r.buildDraft && r.status === 'attesa' && r.name.toLowerCase() === name.toLowerCase());
        return i < 0 ? [...prev, req] : prev.map((r, k) => (k === i ? { ...req, id: r.id } : r));
      });
      setBoardNotice(`RICHIESTA 3D: ${name}`.slice(0, 26));
      return;
    }
    if (t === 'create_folder') {
      const name = safe(action?.name, `dir_${folders.length + 1}`);
      const newId = `folder-${Date.now()}`;
      setFolders((prev) => [...prev.slice(0, 8), { id: newId, name, files: [], color: FOLDER_COLORS[prev.length % 4], state: 'creating' } as RoomFolderItem]);
      dispatchPhysicalAction('create_folder', { targetKind: 'folder', folderId: newId, durationMs: 3200, label: `mkdir /${name}`, notice: `MKDIR /${name}` });
    } else if (t === 'write_file' || t === 'write_python') {
      const isPy = t === 'write_python';
      const fileName = safe(action?.name, isPy ? `script_${target.files.length + 1}.py` : `giorno_${target.files.length + 1}.md`);
      setFileContents((prev) => ({ ...prev, [fileName]: action?.content ?? '' }));
      setFolders((prev) => prev.map((f) => (f.id === target.id ? { ...f, files: [...f.files, fileName], state: 'writing' } : { ...f, state: 'idle' })));
      dispatchPhysicalAction(isPy ? 'python' : 'write', {
        targetKind: 'folder', folderId: target.id, fileName, bookColor: isPy ? 'cyan' : 'amber', durationMs: 5400,
        chunks: [`Prende "${fileName}"`, `Scrive "${fileName}"`, `Ripone "${fileName}" in "${target.name}"`],
        label: `write -> ${target.name}/${fileName}`, notice: `SCRIVE ${fileName}`, handPose: 'grip',
      });
    } else if (t === 'read_file') {
      handleReadFilePieceByPiece();
    } else if (t === 'vault_write') {
      const vaultFile = safe(action?.name, `vault_nota_${vaultBooks.length + 1}.md`);
      setFileContents((prev) => ({ ...prev, [vaultFile]: action?.content ?? '' }));
      setVaultBooks((prev) => [...prev.slice(0, 14), vaultFile]);
      dispatchPhysicalAction('obsidian_write', {
        targetKind: roomFurniture.some((it) => it.kind === 'obsidian') ? 'obsidian' : 'folder', folderId: target.id,
        fileName: vaultFile, bookColor: 'violet', durationMs: 5400, label: `vault -> ${vaultFile}`, notice: 'VAULT: SCRITTURA', handPose: 'grip',
      });
    } else if (t === 'shell') {
      handleShellAction();
    } else if (t === 'internet') {
      const q = (action?.name || 'il mondo fuori').slice(0, 60);
      dispatchPhysicalAction('internet', { targetKind: 'netbridge', durationMs: 4200, label: `cerca: ${q}`, notice: `NET: ${q}`.slice(0, 26), mood: 'curious', chunks: [`Apre il Ponte Internet`, `Cerca: "${q}"`, `Legge i risultati`] });
    } else if (t === 'systask') {
      dispatchPhysicalAction('systask', { targetKind: roomFurniture.some((it) => it.kind === 'systasks') ? 'systasks' : 'desk', durationMs: 3400, label: 'task [OK]', notice: 'TASK: completato', mood: 'calm', handPose: 'grip' });
    } else if (t === 'request') {
      const a: AzioneOrb = action ?? {};
      const svg = String(a.svg ?? '').replace(/<script[\s\S]*?<\/script>/gi, '').replace(/\son\w+="[^"]*"/gi, '');
      const req: CapRequest = { id: `req-${Date.now()}`, name: (a.name || 'funzione senza nome').slice(0, 40), reason: a.content || [a.description, a.purpose].filter(Boolean).join(' ') || '', svg: svg.includes('<svg') ? svg : '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="55" r="30" fill="#7dd3fc"/></svg>', status: 'attesa', t: new Date().toISOString() };
      setRequests((prev) => [...prev, req]);
      setBoardNotice(`RICHIESTA: ${req.name}`.slice(0, 26));
      dispatchPhysicalAction('systask', { targetKind: 'board', durationMs: 3000, label: `richiede: ${req.name}`, notice: `RICHIESTA: ${req.name}`.slice(0, 26), mood: 'question', handPose: 'point' });
    } else if (t === 'task') {
      const a: AzioneOrb = action ?? {};
      const op = a.op ?? 'add';
      // Orb di rado conosce l'id: il testo identifica il compito, così non nascono doppioni.
      const stesso = (t: CoachTask) => (a.id ? t.id === a.id : t.text.trim().toLowerCase() === String(a.text ?? a.content ?? '').trim().toLowerCase());
      if (op === 'add') {
        const task: CoachTask = { id: a.id ?? `task_${Date.now()}`, text: a.text ?? a.content ?? '?', priority: a.priority ?? 'media', category: a.category ?? 'altro', done: false, t: new Date().toISOString() };
        // Mai più di 3 compiti aperti: una lista lunga non la segue nessuno.
        setCoachTasks((prev) => { const altri = prev.filter((t) => t.id !== task.id && !stesso(t)); return altri.filter((t) => !t.done).length >= 3 ? prev : [...altri, task]; });
        dispatchPhysicalAction('systask', { targetKind: 'board', durationMs: 2400, label: `task: ${task.text.slice(0, 30)}`, notice: `📋 ${task.text}`.slice(0, 26), mood: 'energetic', handPose: 'point' });
      } else if (op === 'done') {
        setCoachTasks((prev) => prev.map((t) => stesso(t) ? { ...t, done: true } : t));
        dispatchPhysicalAction('systask', { targetKind: 'board', durationMs: 2000, label: `task completato`, notice: '✅ Task fatto!', mood: 'happy', handPose: 'open' });
      } else if (op === 'remove') {
        setCoachTasks((prev) => prev.filter((t) => !stesso(t)));
      } else if (op === 'update') {
        setCoachTasks((prev) => prev.map((t) => stesso(t) ? { ...t, text: a.text ?? t.text, priority: a.priority ?? t.priority } : t));
      }
    } else if (t === 'lamp') {
      handleToggleLampButton();
    }
  };

  // Riproduce nella stanza, uno per volta, gli strumenti veri usati da Orb.
  useEffect(() => {
    if (liveActivity || stepQueue.length === 0) return;
    const [st, ...rest] = stepQueue;
    setStepQueue(rest);
    const p = st.path ?? '';
    const prima = (p || st.input.split('\n')[0]).slice(0, 70);
    const top = p.includes('/') ? p.split('/')[0] : '_root';
    const nome = p.split('/').at(-1) || prima;
    const vault = top === 'vault';
    const scaffale = { targetKind: 'folder' as const, folderId: `disk-${top}` };
    const g: Record<string, [RoomActivityType, Parameters<typeof dispatchPhysicalAction>[1], string]> = {
      Esegui: ['python', { targetKind: 'python', bookColor: 'cyan', durationMs: 3600, mood: 'energetic', handPose: 'point' }, 'Esegue'],
      Pacchetti: ['python', { targetKind: 'python', bookColor: 'cyan', durationMs: 3000, mood: 'energetic', handPose: 'point' }, 'Installa'],
      Browser: ['internet', { targetKind: 'netbridge', durationMs: 2400, mood: 'curious', handPose: 'point' }, 'Naviga'],
      WebSearch: ['internet', { targetKind: 'netbridge', durationMs: 3000, mood: 'curious' }, 'Cerca sul web'],
      WebFetch: ['internet', { targetKind: 'netbridge', durationMs: 3000, mood: 'curious' }, 'Legge la pagina'],
      GitHub: ['internet', { targetKind: 'netbridge', durationMs: 3000, mood: 'curious' }, 'GitHub'],
      Guarda: ['read', { targetKind: 'desk', durationMs: 3000, mood: 'curious', handPose: 'open' }, 'Guarda'],
      Agenti: ['systask', { targetKind: 'desk', durationMs: 3000, mood: 'energetic', handPose: 'point' }, 'Affida il lavoro'],
      Accessi: ['systask', { targetKind: 'board', durationMs: 3000, mood: 'question', handPose: 'open' }, 'Chiede un accesso'],
      Memoria: ['obsidian_write', { targetKind: 'obsidian', bookColor: 'violet', durationMs: 3000, handPose: 'grip' }, 'Ricorda'],
      CercaMemoria: ['obsidian_read', { targetKind: 'obsidian', bookColor: 'violet', durationMs: 2600, mood: 'curious', handPose: 'open' }, 'Cerca nei ricordi'],
      Write: [vault ? 'obsidian_write' : 'write', vault ? { targetKind: 'obsidian', fileName: nome, bookColor: 'violet', durationMs: 3200, handPose: 'grip' } : { ...scaffale, fileName: nome, bookColor: 'amber', durationMs: 3200, handPose: 'grip' }, 'Scrive'],
      Read: [vault ? 'obsidian_read' : 'read_file', vault ? { targetKind: 'obsidian', fileName: nome, bookColor: 'violet', durationMs: 2600, mood: 'curious', handPose: 'open' } : { ...scaffale, fileName: nome, durationMs: 2600, mood: 'curious', handPose: 'open' }, 'Legge'],
    };
    const scelto = g[st.tool] ?? (st.tool === 'Glob' || st.tool === 'Grep' ? g.Read : null);
    if (!scelto) return; // Lavoro ed elenchi: non c'è niente da mimare
    const [tipo, come, verbo] = scelto;
    dispatchPhysicalAction(tipo, { ...come, label: `${verbo}: ${prima}`.slice(0, 60), notice: `${verbo.toUpperCase()}: ${nome}`.slice(0, 26) });
    setLastInteraction(`${verbo}: ${prima}`);
  }, [liveActivity, stepQueue]);

  const approveRequest = (r: CapRequest) => {
    if (r.buildDraft) placeBuiltObjectInActiveRoom(r.buildDraft);
    const occupied = [...roomFurniture, ...customObjects.map((o) => ({ instanceId: o.id, kind: 'plant' as RoomFurnitureKind, x: o.x, z: o.z, rotDeg: 0, active: true }))];
    const spot = findOpenFloorSpot(occupied, 40);
    setCustomObjects((prev) => [...prev, { id: r.id, name: r.name, svg: r.svg, x: spot.x, z: spot.z }]);
    setRequests((prev) => prev.map((x) => (x.id === r.id ? { ...x, status: 'concessa' } : x)));
    setNews((prev) => [...prev, `L'Architetto ha APPROVATO la tua richiesta "${r.name}": il tuo oggetto è ora nella stanza.`]);
    logEvent({ kind: 'architetto', text: `✔ Concessa funzione: ${r.name}` });
    if (vita.stato.autonoma) void vita.regola({ sveglia: true });
  };
  const rejectRequest = (r: CapRequest) => {
    setRequests((prev) => prev.map((x) => (x.id === r.id ? { ...x, status: 'rifiutata' } : x)));
    setNews((prev) => [...prev, `L'Architetto ha RIFIUTATO la tua richiesta "${r.name}".`]);
    logEvent({ kind: 'architetto', text: `✘ Rifiutata funzione: ${r.name}` });
  };

  /** Un turno finito, consegnato dal server. `vecchia`: è successo mentre nessuna pagina guardava. */
  const ricevi = (c: Consegna, vecchia: boolean) => {
    const dove = c.chat ?? 'prima';
    if (c.novitaLette.length) setNews((n) => { const resto = [...n]; for (const x of c.novitaLette) { const i = resto.indexOf(x); if (i >= 0) resto.splice(i, 1); } return resto; });
    // Il messaggio può essere partito da un'altra pagina: qui non c'è ancora.
    if (c.utente && !c.amico) metti(dove, (prev) => (prev.slice(-12).some((m) => m.role === 'user' && m.content === c.utente) ? prev : [...prev, { role: 'user', content: c.utente!, shown: c.utente! }]));
    if (c.annullata) { logEvent({ kind: 'errore', text: "⛔ Turno fermato dall'Architetto." }); return; }
    if (c.errore || !c.risposta) {
      logEvent({ kind: 'errore', text: (c.errore ?? 'nessuna risposta').slice(0, 300) });
      if (c.utente) setOrbError(c.errore ?? 'nessuna risposta', dove);
      return;
    }
    setOrbError(null);
    const data = c.risposta, rep = data.reply ?? {};
    const say = String(rep.say ?? '');
    if (data.session) setSessionInfo((prev) => ({ ...(prev ?? { id: '', turns: 0 }), ...data.session }));
    const umore = MOOD_OPTIONS.find((o) => o.id === rep.mood)?.id; if (umore) setMood(umore);
    if (rep.mouth) setMouth(rep.mouth as OrbMouthMode);
    if (rep.handPose) setHandPose(rep.handPose as OrbHandPose);
    if (say && !c.ripete) { setBoardNotice(say.slice(0, 26)); setLastInteraction(`Orb: ${say}`); if (!vecchia) { setSpeech(say); speak(say); } }
    // Azioni bloccate dal server: le vede l'Architetto e Orb le trova fra le novità del prossimo turno.
    const avvisi = data.avvisi ?? [];
    avvisi.forEach((testo) => logEvent({ kind: 'errore', text: `⚠ ${testo}` }));
    if (avvisi.length) setNews((n) => [...n, ...avvisi]);
    const steps = (data.steps ?? []) as Step[];
    if (steps.length) void loadDisk().catch(() => {});
    // Si mimano gli ultimi: venti strumenti di fila terrebbero la stanza occupata per un minuto.
    if (steps.length && !vecchia) setStepQueue(steps.slice(-6));
    // A un ospite risponde e basta: la pagina la muovi solo tu.
    const azioni = (c.amico ? [] : (Array.isArray(rep.actions) ? rep.actions : rep.action ? [rep.action] : []) as AzioneOrb[]).filter((g) => g?.type && g.type !== 'none');
    azioni.forEach((g, i) => window.setTimeout(() => applyRef.current(g), 300 + i * 900));
    if (azioni.some((g) => g.type === 'sleep')) {
      const at = new Date(Date.now() + c.pausa * 1000);
      setBedState({ sleeping: true, alarmTime: `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`, alarmReason: String(rep.wake_reason ?? 'scelta sua'), alarmRinging: false, remainingSec: c.pausa });
    }
    logEvent({ kind: 'orb', say, thought: rep.thought, mood: rep.mood, action: azioni.map((g) => `${g.type}${g.name ? ` ${String(g.name).slice(0, 30)}` : ''}`).join(', ') || 'none', steps, wake: c.pausa, wakeReason: c.ripete ? 'si ripeteva' : rep.wake_reason });
    const vuoto = !say.trim() || /^[.…\s]+$/.test(say);
    const visto = vuoto ? (steps.length ? `Fatto: ${steps.length} azioni, le trovi nel Diario.` : 'Il modello non ha risposto a parole.') : say;
    // Un risveglio che si ripete resta nel Diario: in chat sarebbe rumore.
    if (!c.ripete) metti(dove, (prev) => [...prev, { role: 'assistant', content: say, shown: visto, thought: rep.thought, modello: data.modello?.replace(/^(cloud|openrouter):/, ''), ...(steps.length ? { passi: steps.slice(-40).map((x) => ({ tool: x.tool, cosa: x.input.split('\n')[0].slice(0, 120), ...(x.path ? { path: x.path } : {}) })) } : {}) }]);
  };
  // Le azioni partono con un piccolo ritardo: devono usare la stanza di adesso, non quella di quando ha risposto.
  const applyRef = useRef(applyOrbAction);
  applyRef.current = applyOrbAction;

  // ───── Ciò che si conserva sul server e che ogni pagina ritrova uguale ─────
  const istantanea = useMemo(() => ({
    progetto, layoutVersion: LAYOUT_VERSION, sessionId: sessionInfo?.id, chats: chats.map((c) => ({ ...c, messaggi: c.messaggi.slice(-60) })), ultimaCon, events, news, requests, customObjects, runId, runStart, runMinutes, conditionId, customCondition,
    characters, caps, model, cloudModel, openRouterModel, voiceURI, voiceRate, voicePitch, voce: 2, coachTasks, coachGoal, coachMode,
  }), [progetto, sessionInfo?.id, chats, ultimaCon, events, news, requests, customObjects, runId, runStart, runMinutes, conditionId, customCondition, characters, caps, model, cloudModel, openRouterModel, voiceURI, voiceRate, voicePitch, coachTasks, coachGoal, coachMode]);

  /** Ciò che Orb deve sapere della stanza. File e note li legge il server dal disco. */
  const richiesta = useMemo(() => {
    const stato = (v: boolean) => (v ? 'attiva' : "BLOCCATA dall'Architetto");
    const proposta = (r: CapRequest) => `${r.name}${r.buildDraft?.scriptPath ? ` (esegue ${r.buildDraft.scriptPath})` : ''}`;
    return {
      experiment: activeCondition, capabilities: caps, model, cloudModel: model === 'cloud' ? cloudModel : undefined, openRouterModel: model === 'openrouter' ? openRouterModel : undefined,
      roomState: {
        stanzaAttiva: { id: 'isola' },
        personaggioAttivo: { nome: activeCharacter.name, ruolo: activeCharacter.role },
        architettoOnline: creatorOnline, dorme: bedState.sleeping,
        oggetti3D: builtObjects.map((o) => ({ nome: o.name, funzione: o.fnType, tuo: o.author === 'ai' })),
        funzioni: {
          pythonERete: stato(caps.python), fileEStanza: stato(caps.files), internet: stato(caps.web),
          concesse: requests.filter((r) => r.status === 'concessa').map((r) => `${r.name}: ${r.reason}`), inAttesa: requests.filter((r) => r.status === 'attesa').map(proposta), rifiutate: requests.filter((r) => r.status === 'rifiutata').map(proposta),
          regolaRichieste: 'Una proposta in attesa o rifiutata NON va riproposta uguale: aspetta la risposta, oppure cambiala davvero (altro oggetto, altro scopo) e spiega cosa hai cambiato.',
        },
        novita: news,
        ...(coachMode ? { coachMode: true, coachObiettivo: coachGoal.trim().slice(0, 500), taskBoard: coachTasks.filter((t) => !t.done).map(({ id, text, priority, category }) => ({ id, text, priority, category })), taskCompletati: coachTasks.filter((t) => t.done).length } : {}),
      },
    };
  }, [activeCondition, caps, model, cloudModel, openRouterModel, activeRoom, activeCharacter, creatorOnline, bedState.sleeping, builtObjects, requests, news, coachMode, coachGoal, coachTasks]);

  function idrata(snap: any) {
    if (!snap || typeof snap !== 'object') return;
    // Prima la chat era una sola: resta la prima, con la sua memoria.
    const lette: Chat[] = (Array.isArray(snap.chats) ? snap.chats : Array.isArray(snap.chat) ? [{ id: 'prima', messaggi: snap.chat }] : []).filter((c: any) => c?.id && Array.isArray(c.messaggi)).map((c: any) => { const m = c.messaggi.map(pulito); return { ...chatVuota(String(c.id)), ...c, titolo: c.titolo || titoloDa(m.find((x: ChatMessage) => x.role === 'user')?.shown ?? ''), messaggi: m }; });
    if (lette.length) setChats(lette);
    if (snap.ultimaCon && typeof snap.ultimaCon === 'object') setUltimaCon(snap.ultimaCon);
    if (Array.isArray(snap.events)) setEvents(snap.events.slice(-300));
    setRunId(snap.runId ?? null); setRunStart(snap.runStart ?? null);
    if (snap.conditionId) setConditionId(snap.conditionId);
    if (typeof snap.customCondition === 'string') setCustomCondition(snap.customCondition);
    if (snap.runMinutes) setRunMinutes(snap.runMinutes);
    if (Array.isArray(snap.characters) && snap.characters.length) setCharacters(snap.characters);
    // Solo i permessi che esistono ancora: quelli vecchi (reddit, post, due menti) si scartano.
    if (snap.caps) setCaps((c) => ({ ...c, ...Object.fromEntries((['files', 'web', 'python', 'build', 'approvaPython', 'oggettiLiberi', 'navigatore', 'agenti'] as const).filter((k) => typeof snap.caps[k] === 'boolean').map((k) => [k, snap.caps[k]])) }));
    if (snap.model) setModel(snap.model === 'auto' ? 'cloud' : snap.model);
    if (snap.cloudModel) setCloudModel(snap.cloudModel);
    if (snap.openRouterModel) setOpenRouterModel(snap.openRouterModel);
    for (const [v, metti] of [[snap.requests, setRequests], [snap.customObjects, setCustomObjects], [snap.news, setNews], [snap.coachTasks, setCoachTasks]] as Array<[unknown, (x: any) => void]>) if (Array.isArray(v)) metti(v);
    if (typeof snap.coachGoal === 'string') setCoachGoal(snap.coachGoal);
    if (typeof snap.coachMode === 'boolean') setCoachMode(snap.coachMode);
    if (typeof snap.voiceURI === 'string') setVoiceURI(snap.voiceURI);
    // I valori di prima erano della voce vecchia: contano solo quelli scelti con la nuova.
    if (snap.voce === 2 && snap.voiceRate) setVoiceRate(snap.voiceRate);
    if (snap.voce === 2 && snap.voicePitch) setVoicePitch(snap.voicePitch);
  }

  function wipePage() {
    setChats([chatVuota('prima')]); setUltimaCon({}); setEvents([]); setRequests([]); setCustomObjects([]); setNews([]); setStepQueue([]); setCoachTasks([]);
    setRunId(null); setRunStart(null); setSpeech(null); setViewer(null); setOrbError(null);
  }

  const vita = useVita({ pronta: hydrated, progetto, idrata, ricevi, istantanea, richiesta });
  const { autonoma: autonomous, occupata } = vita.stato;
  const orbBusy = occupata !== null;

  // Prima apertura: si riparte dal server; la prima volta in assoluto, da ciò che questa pagina teneva nel browser.
  useEffect(() => {
    (async () => {
      const dal = (k: string) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
      let snap: any = null, qui = 'casa';
      try { const v = await leggi<StatoVita>('/api/vita?pagina=apertura&versione=0'); snap = v.istantanea ?? null; vita.conosce(v.versione); qui = v.progetto ?? 'casa'; } catch { /* server in riavvio */ }
      // Se la prima ad aprirsi è stata una pagina vuota (il telefono), la stanza vera è ancora qui.
      const vuota = (x: any) => !x?.chat?.length && !x?.chats?.some((c: any) => c?.messaggi?.length) && !x?.events?.length;
      if (!snap || (vuota(snap) && !localStorage.getItem('orb-lab-passata'))) if (qui === 'casa') {
        const vecchia = dal('orb-lab-snapshot');
        if (vecchia && (!snap || !vuota(vecchia))) {
          snap = { ...vecchia, events: dal('orb-lab-events') ?? [], coachTasks: dal('orb-lab-coach') ?? [], coachGoal: localStorage.getItem('orb-lab-coach-goal') ?? '', coachMode: localStorage.getItem('orb-lab-coach-on') === '1' };
          localStorage.setItem('orb-lab-passata', '1');
          await manda('/api/vita/regola', { pausaMassima: vecchia.maxWake, maxRisvegli: vecchia.maxRisvegli }).catch(() => {});
        }
      }
      setProgetto(qui); try { setChatAperta(localStorage.getItem(`orb-chat-aperta-${qui}`) ?? (qui === 'casa' ? localStorage.getItem('orb-chat-aperta') : null) ?? 'prima'); } catch { /* la prima va bene */ }
      idrata(snap);
      try {
        const info = await leggi('/api/sessione');
        setSessionInfo(info);
        // La mente sul server è cambiata (Nuova vita o Reset): la pagina riparte pulita.
        if (snap?.sessionId && snap.sessionId !== info.id) wipePage();
      } catch { /* la sessione arriva col prossimo turno */ }
      await loadDisk().catch(() => {});
      setHydrated(true);
    })();
  }, []);

  // I permessi valgono da subito, anche per un turno già partito e per gli agenti al lavoro.
  useEffect(() => { if (hydrated) manda('/api/permessi', { capabilities: caps }).catch(() => {}); }, [caps, hydrated]);

  /** Stop d'emergenza: annulla la chiamata in corso e spegne i risvegli automatici. */
  const fermaChiamate = () => { vita.ferma().catch((e) => setOrbError(messaggio(e))); logEvent({ kind: 'architetto', text: '⛔ Stop: turno annullato, vita autonoma spenta.' }); };

  const agentiVivi = swarmAgents.filter((a) => a.active);
  const invitati = mondo.isola.invitati ?? [];
  // Chi non c'è più non può essere il destinatario.
  const conChi = destinatario === GRUPPO || destinatario === 'Orb' || destinatario === 'tutti' || agentiVivi.some((a) => a.name === destinatario) || invitati.some((o) => o.nome === destinatario) ? destinatario : 'Orb';
  const aAgente = async (agent: (typeof swarmAgents)[number], text: string, qui: string, privato?: boolean) => {
    setUltimaCon((u) => ({ ...u, [agent.name]: qui }));
    setRispondono((r) => [...r, { nome: agent.name, colore: agent.color, chat: qui }]);
    try {
      const d = await manda('/api/swarm', { action: 'chat', agentId: agent.id, text, chat: qui, privato, capabilities: caps });
      metti(qui, (prev) => [...prev, { role: 'assistant', content: d.message.content, shown: d.message.content, agentName: agent.name, agentColor: agent.color }]);
    } catch (e) { metti(qui, (prev) => [...prev, { role: 'assistant', content: '', shown: /ECONNREFUSED|Cannot connect/i.test(messaggio(e)) ? 'Non posso rispondere: il servizio dei modelli non risponde. Guarda in Impostazioni, Cervello.' : `Non sono riuscito a rispondere: ${messaggio(e)}`, agentName: agent.name, agentColor: agent.color }]); }
    finally { setRispondono((r) => { const i = r.findIndex((x) => x.nome === agent.name && x.chat === qui); return r.filter((_, k) => k !== i); }); }
  };
  const aOspite = async (nome: string, testo: string, qui: string, privato?: boolean) => {
    try {
      // Il filo di questa chat viaggia con il messaggio: Claude ricorda solo questa, e la ricorda anche se il ponte è stato riaperto.
      const c = chats.find((x) => x.id === qui), contesto = visibiliA(c?.messaggi ?? [], nome).filter((m) => (m.shown || m.content) && !m.amico).slice(-14).map((m, i, l) => { const t = m.shown ?? m.content, suo = m.agentName === nome; return `${m.role === 'user' ? (perLui(m, nome) ? 'Architetto' : `Architetto a ${m.a ?? 'Orb'}`) : suo ? 'Tu' : m.agentName ?? 'Orb'}: ${t.slice(0, m.role !== 'user' && !suo ? 500 : /^(Passo \d+ di \d+\.|Missione (finita|in pausa)|Sono bloccato \()/.test(t) ? 220 : i >= l.length - 4 ? 1500 : 500)}`; }).join('\n'); // gli ultimi quattro interi, il resto in breve: il filo non deve crescere all'infinito
      setUltimaCon((u) => ({ ...u, [nome]: qui }));
      await manda('/api/ospiti/scrivi', { a: nome, testo, chat: qui, contesto, privato });
      // Col ponte acceso risponde da solo: in chat si vede che ci pensa.
      if (!invitati.find((o) => o.nome === nome)?.ponte) mondo.avvisa(`È nella cassetta di ${nome}. Quando vuoi che legga, premi «Chiama ${nome}».`);
    } catch (e) { setOrbError(messaggio(e), qui); }
  };
  /** Manda a chi è scelto in chat. A tutti vuol dire Orb, ogni agente acceso e gli ospiti presenti. */
  /** Al gruppo: lo leggono tutti, e chi aspettava una risposta riparte. */
  const alGruppo = async (testo: string) => {
    setOrbError(null, GRUPPO); metti(GRUPPO, (prev) => [...prev, { role: 'user', content: testo, shown: testo, a: GRUPPO }]);
    try { await manda('/api/obiettivo', { azione: 'dici', testo }); return true; } catch (e) { metti(GRUPPO, (prev) => prev.filter((m, i) => !(i === prev.length - 1 && m.role === 'user' && m.content === testo))); setOrbError(messaggio(e), GRUPPO); return false; }
  };
  /** Ciò che ha scritto un amico in diretta arriva agli agenti solo da qui: è l'Architetto che lo chiede, con parole che ha letto. */
  const passaAmico = (m: ChatMessage) => { metti(attuale.id, (prev) => prev.map((x) => (x === m ? { ...x, passato: true } : x))); void scriviIn(`${m.agentName} chiede: ${m.shown ?? ''}`.replace(/@/g, '')); };
  const scriviIn = async (testo: string, scelto = conChi) => {
    const qui = attuale.id; let a = scelto;
    // "@Marco ciao" a un amico in diretta resta fra persone.
    const amici = [...new Set([...attuale.messaggi.filter((m) => m.amico).map((m) => m.agentName!), ...mondo.isola.abitanti.filter((x) => x.amico).map((x) => x.id)])], perAmici = amici.includes(scelto) ? [scelto] : taggati(testo, amici);
    if (perAmici.length && !taggati(testo, ['tutti', 'Orb', ...agentiVivi.map((x) => x.name), ...invitati.map((o) => o.nome)]).length) { metti(qui, (prev) => [...prev, { role: 'user', content: testo, shown: testo, a: perAmici.join(', ') }]); return; }
    if (a === GRUPPO) { if (!(await alGruppo(testo))) setChatInput(testo, GRUPPO); return; }
    // Chi è taggato risponde, e solo lui: vale per questo messaggio, chi è scelto in basso non cambia.
    const tag = taggati(testo, ['tutti', 'Orb', ...agentiVivi.map((x) => x.name), ...invitati.map((o) => o.nome)]);
    if (tag.includes('tutti')) a = 'tutti';
    // Più persone insieme sono un gruppo: se c'è da fare qualcosa Orb divide, e nessuno rifà il lavoro di un altro.
    const soli = a !== 'tutti' && tag.length > 1 ? tag.filter((n) => n !== 'Orb') : [], insieme = a === 'tutti' || soli.length > 1;
    if (insieme && [...agentiVivi, ...invitati.filter((o) => o.ponte)].length) {
      const detto: ChatMessage = { role: 'user', content: testo, shown: testo, a: a === 'tutti' ? 'tutti' : tag.join(', ') }, storia = visibiliA(chats.find((c) => c.id === qui)?.messaggi ?? [], '').filter((m) => m.shown && m.tipo !== 'passo' && !m.amico).slice(-14).map((m) => `${m.role === 'user' ? 'Persona' : m.agentName ?? 'Orb'}: ${(m.shown ?? '').slice(0, 700)}`).join('\n');
      setOrbError(null); logEvent({ kind: 'architetto', text: testo }); metti(qui, (prev) => [...prev, detto]); const capo = mondo.isola.capo ?? 'Orb'; setRispondono((r) => [...r, { nome: capo, colore: capo === 'Orb' ? activeCharacter.colorTheme.primary : coloreOspite(capo), chat: qui }]);
      let fatto = false; try { fatto = (await manda<{ insieme: boolean }>('/api/obiettivo/insieme', { testo, chat: qui, storia, soli })).insieme; } catch (e) { setOrbError(messaggio(e), qui); setChatInput(testo, qui); fatto = true; }
      finally { setRispondono((r) => { const i = r.findIndex((x) => x.nome === capo && x.chat === qui); return r.filter((_, k) => k !== i); }); }
      if (fatto) return;
      // Solo parole: ognuno risponde la sua.
      const c = (n: string) => a === 'tutti' || tag.includes(n);
      // Dove coordina un Claude, Orb parla solo se la si chiama.
      if (tag.includes('Orb') || (c('Orb') && capo === 'Orb')) void vita.scrivi(testo, qui).catch((e) => setOrbError(messaggio(e), qui)); for (const y of agentiVivi) if (c(y.name)) void aAgente(y, testo, qui, false); for (const y of invitati) if (c(y.nome) && (y.ponte || mondo.isola.ospiti.includes(y.nome))) void aOspite(y.nome, testo, qui, false); return;
    }
    if (a === 'tutti') { /* sotto */ } else if (tag.length === 1) a = tag[0];
    else if (tag.length) {
      setOrbError(null); const x = agentiVivi.filter((y) => tag.includes(y.name)), o = invitati.filter((y) => tag.includes(y.nome));
      if (tag.includes('Orb')) void askOrb(testo, tag.join(', ')); else { logEvent({ kind: 'architetto', text: testo }); metti(qui, (prev) => [...prev, { role: 'user', content: testo, shown: testo, a: tag.join(', ') }]); }
      for (const y of x) void aAgente(y, testo, qui, false); for (const y of o) void aOspite(y.nome, testo, qui, false); return;
    }
    if (a === 'Orb' && tag.length) return askOrb(testo, 'Orb');
    if (a === 'Orb') return askOrb(testo);
    setOrbError(null);
    if (a === 'tutti') { for (const o of invitati) if (o.ponte || mondo.isola.ospiti.includes(o.nome)) void aOspite(o.nome, testo, qui, false); void askOrb(testo, 'tutti'); for (const x of agentiVivi) void aAgente(x, testo, qui, false); return; }
    logEvent({ kind: 'architetto', text: `A ${a}: ${testo}` });
    metti(qui, (prev) => [...prev, { role: 'user', content: testo, shown: testo, a }]);
    const x = agentiVivi.find((y) => y.name === a);
    if (x) await aAgente(x, testo, qui, true); else await aOspite(a, testo, qui, true);
  };
  // Ciò che agenti e ospiti scrivono all'Architetto entra in chat. Lo ritira solo la pagina che guida, una volta.
  const ritirato = useRef(0);
  useEffect(() => {
    if (vita.stato.capo !== 'io' || !hydrated) return;
    const nuovi = mondo.isola.perTe.filter((p) => p.id > ritirato.current);
    if (!nuovi.length) return;
    ritirato.current = nuovi[nuovi.length - 1].id;
    // Chi scrive di sua iniziativa, o in una chat che non c'è più, arriva nella chat con lui: mai in mezzo a un altro discorso.
    const viva = (id?: string) => (id && (id === GRUPPO || id.startsWith(CON) || id.startsWith(FRA) || chats.some((c) => c.id === id)) ? id : undefined);
    for (const p of nuovi) metti(viva(p.chat) ?? (p.da === 'Orb' ? apertaOra.current : CON + p.da), (prev) => [...prev, { role: 'assistant' as const, content: p.testo, shown: p.testo, agentName: p.da, agentColor: p.colore, ...(p.tipo ? { tipo: p.tipo } : {}), ...(p.verso ? { verso: p.verso } : {}), ...(p.file ? { file: p.file } : {}), ...(p.amico ? { amico: true, ...(p.passato ? { passato: true } : {}) } : {}) }]); if (nuovi.some((p) => p.file)) void loadDisk().catch(() => {});
    const chiede = nuovi.filter((p) => p.chiede).at(-1); if (chiede && apertaOra.current !== (chiede.chat ?? GRUPPO)) mondo.avvisa(`${chiede.da}, ${chiede.chat && chiede.chat !== GRUPPO ? 'nella chat di tutti' : 'nella chat Gruppo'}: ${chiede.chiede!.replace(/[*#`]/g, '').replace(/\s+/g, ' ').slice(0, 160)}`);
    manda('/api/mondo/consegnati', { fino: ritirato.current }).catch(() => {});
  }, [mondo.isola.perTe, vita.stato.capo, hydrated]);

  const askOrb = async (userText: string, a = '') => {
    const qui = attuale.id;
    setOrbError(null);
    logEvent({ kind: 'architetto', text: userText });
    metti(qui, (prev) => [...prev, { role: 'user', content: userText, shown: userText, ...(a && a !== 'Orb' ? { a } : {}) }]);
    // Un agente nominato mentre si parla con Orb risponde anche lui.
    const nominato = (nome: string) => new RegExp(`(^|[^\\p{L}\\p{N}])${nome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^\\p{L}\\p{N}]|$)`, 'iu').test(userText);
    if (!a) for (const x of agentiVivi.filter((y) => nominato(y.name))) void aAgente(x, userText, qui);
    try { await vita.scrivi(userText, qui); } catch (e) { setOrbError(messaggio(e), qui); setChatInput(userText, qui); }
  };

  // ───── Sessione registrata ─────
  const startRun = () => {
    const id = `run-${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')}-${conditionId}`;
    setRunId(id); setRunStart(Date.now()); void vita.regola({ autonoma: true });
    logEvent({ kind: 'architetto', text: `▶ INIZIO ${preset.label}${activeCondition ? `: ${activeCondition}` : ''}` });
  };
  function stopRun() {
    if (!runId) return;
    logEvent({ kind: 'architetto', text: '■ FINE' });
    setRunId(null); setRunStart(null); void vita.regola({ autonoma: false });
  }
  useEffect(() => {
    if (!runStart || !hydrated) return;
    const t = window.setTimeout(() => stopRun(), Math.max(0, runStart + runMinutes * 60_000 - Date.now()));
    return () => window.clearTimeout(t);
  }, [runStart, runMinutes, hydrated]);

  // Dal momento in cui il messaggio è nella cassetta a quando arriva la risposta: chi guarda deve vedere subito che qualcosa succede.
  const cePosta = (o: (typeof invitati)[number]) => (o.risponde && !o.missione?.pensa) || (o.ponte && o.posta > 0);
  const pensano = [...(orbBusy ? ['Orb'] : []), ...rispondono.map((r) => r.nome), ...invitati.filter((o) => o.risponde || cePosta(o)).map((o) => o.nome)];
  /** Ciò che ci si è detti con uno nella chat aperta: in una chat nuova si riparte da zero anche dal mondo. */
  const conversazioneCon = (chi: string): ChatMessage[] => chat.filter((m) => m.shown && (m.role === 'user' ? perLui(m, chi) : (m.agentName ?? 'Orb') === chi)).slice(-80);
  return { progetto, pensano, conversazioneCon, conChi, setDestinatario, rispondono: [...rispondono.filter((r) => r.chat === attuale.id), ...invitati.filter((o) => cePosta(o) && (ultimaCon[o.nome] ?? attuale.id) === attuale.id).map((o) => ({ nome: o.nome, colore: coloreOspite(o.nome) }))], scriviIn, passaAmico, alGruppo, agentiVivi, chat, chats, chatAperta: attuale.id, apriChat, nuovaChat, eliminaChat, rinominaChat: (id: string, titolo: string) => cambiaChat(id, { titolo: titolo.trim().slice(0, 60) }), chatInput, setChatInput, orbError, setOrbError, requests, setRequests, customObjects, setCustomObjects, sessionInfo, setSessionInfo, hydrated, setHydrated, stepQueue, setStepQueue, chatEndRef, applyOrbAction, approveRequest, rejectRequest, ricevi, istantanea, richiesta, idrata, wipePage, vita, autonomous, occupata, orbBusy, fermaChiamate, askOrb, startRun, stopRun };
}
