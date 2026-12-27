import { useEffect, useState } from 'react';
import type { SwarmAgent, SwarmMessage } from '../types';

/** Gli agenti creati da Orb o dall'Architetto, e i loro messaggi. */
export function useAgenti(pannelloAperto: boolean) {
  const [swarmAgents, setSwarmAgents] = useState<SwarmAgent[]>([]);
  const [swarmMessages, setSwarmMessages] = useState<SwarmMessage[]>([]);
  const [swarmBusy, setSwarmBusy] = useState(false);
  const [swarmBrains, setSwarmBrains] = useState<Array<{ label: string; value: string }>>([]);
  const [spawnForm, setSpawnForm] = useState({ name: '', role: '', brain: 'cloud', personality: '', open: false });
  // Carica agenti swarm di Orb, ovunque siano sull'isola
  useEffect(() => {
    let cancelled = false;
    // Li crea Orb mentre lavora: l'elenco va riletto, altrimenti comparivano solo ricaricando la pagina.
    const leggi = async () => {
      try {
        const ar = await fetch('/api/swarm').then(r => r.json());
        if (!cancelled) setSwarmAgents((prima) => (JSON.stringify(prima) === JSON.stringify(ar.agents ?? []) ? prima : ar.agents ?? []));
      } catch {}
    };
    leggi();
    const timer = window.setInterval(leggi, 4000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, []);
  // Carica messaggi e cervelli swarm quando si apre il pannello swarm
  useEffect(() => {
    if (!pannelloAperto) return;
    let cancelled = false;
    (async () => {
      try {
        const [mr, br] = await Promise.all([
          fetch('/api/swarm/messages').then(r => r.json()),
          fetch('/api/swarm/brains').then(r => r.json()),
        ]);
        if (cancelled) return;
        setSwarmMessages(mr.messages || []);
        if (br.brains) setSwarmBrains(br.brains.map((b: any) => ({ label: `${b.label}${b.hint ? ` — ${b.hint}` : ''}`, value: b.id })));
      } catch {}
    })();
    const timer = window.setInterval(() => { fetch('/api/swarm/messages').then(r => r.json()).then((d) => { if (!cancelled) setSwarmMessages(d.messages || []); }).catch(() => {}); }, 4000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [pannelloAperto]);
  return { swarmAgents, setSwarmAgents, swarmMessages, setSwarmMessages, swarmBusy, setSwarmBusy, swarmBrains, setSwarmBrains, spawnForm, setSpawnForm };
}
