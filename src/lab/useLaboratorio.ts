import { useState } from 'react';
import { useProgetti } from './useProgetti';
import { useRoomState } from '../hooks/useRoomState';
import type { SezioneImpostazioni, Vista } from './tipi';
import { useTema } from './useTema';
import { useAccessi } from './useAccessi';
import { useAgenti } from './useAgenti';
import { useArchivio } from './useArchivio';
import { useBrowserVivo } from './useBrowserVivo';
import { useCompiti } from './useCompiti';
import { useCorpo } from './useCorpo';
import { useDiario } from './useDiario';
import { useGesti } from './useGesti';
import { useImpostazioni } from './useImpostazioni';
import { useOrb } from './useOrb';
import { useMondo } from './useMondo';
import { useOggetti } from './useOggetti';
import { useVoce } from './useVoce';

/** Mette insieme i pezzi del laboratorio. Ogni pezzo sta nel suo file; i pannelli leggono tutto da useLab(). */
export function useLaboratorio() {
  const [vista, setVista] = useState<Vista>('chat');
  const [sezione, setSezione] = useState<SezioneImpostazioni>('aspetto');
  const vai = (v: Vista, s?: SezioneImpostazioni) => { setVista(v); if (s) setSezione(s); };
  const { tema, setTema } = useTema();
  const progetti = useProgetti();

  const stanza = useRoomState();
  const corpo = useCorpo();
  const voce = useVoce(corpo);
  const diario = useDiario();
  const impostazioni = useImpostazioni(diario);
  const mondo = useMondo(stanza, impostazioni);
  const archivio = useArchivio(stanza);
  const compiti = useCompiti();
  const gesti = useGesti(stanza, corpo);
  const agenti = useAgenti(vista === 'agenti' || vista === 'obiettivo' || vista === 'workflow');
  const oggetti = useOggetti({ stanza, corpo, voce, gesti, diario, impostazioni, archivio, compiti, mondo });
  const orb = useOrb({ stanza, corpo, voce, gesti, diario, impostazioni, archivio, compiti, oggetti, agenti, mondo });
  const browser = useBrowserVivo();
  const chiavi = useAccessi(browser);

  const daDecidere = orb.requests.filter((r) => r.status === 'attesa').length + chiavi.accessi.filter((a) => a.stato === 'chiesto').length;
  return { ...stanza, ...corpo, ...voce, ...diario, ...impostazioni, ...archivio, ...compiti, ...gesti, ...agenti, ...mondo, ...oggetti, ...orb, ...browser, ...chiavi, progetti, vista, sezione, vai, tema, setTema, daDecidere };
}
