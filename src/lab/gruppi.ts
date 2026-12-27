/** Il contenuto di ogni pezzo del laboratorio, per chi lo riceve da un altro. */
import type { useRoomState } from '../hooks/useRoomState';
import type { useCorpo } from './useCorpo';
import type { useVoce } from './useVoce';
import type { useGesti } from './useGesti';
import type { useDiario } from './useDiario';
import type { useImpostazioni } from './useImpostazioni';
import type { useArchivio } from './useArchivio';
import type { useCompiti } from './useCompiti';
import type { useOggetti } from './useOggetti';
import type { useAgenti } from './useAgenti';
import type { useMondo } from './useMondo';

export type PezzoStanza = ReturnType<typeof useRoomState>;
export type PezzoCorpo = ReturnType<typeof useCorpo>;
export type PezzoVoce = ReturnType<typeof useVoce>;
export type PezzoGesti = ReturnType<typeof useGesti>;
export type PezzoDiario = ReturnType<typeof useDiario>;
export type PezzoImpostazioni = ReturnType<typeof useImpostazioni>;
export type PezzoArchivio = ReturnType<typeof useArchivio>;
export type PezzoCompiti = ReturnType<typeof useCompiti>;
export type PezzoOggetti = ReturnType<typeof useOggetti>;
export type PezzoMondo = ReturnType<typeof useMondo>;
export type PezzoAgenti = ReturnType<typeof useAgenti>;
