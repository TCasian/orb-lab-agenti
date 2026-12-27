import { useContext, createContext } from 'react';
import { useLaboratorio } from './useLaboratorio';

export type Lab = ReturnType<typeof useLaboratorio>;
export const LabContext = createContext<Lab | null>(null);
/** Tutto il laboratorio, per i pannelli. */
export function useLab(): Lab {
  const lab = useContext(LabContext);
  if (!lab) throw new Error('useLab va usato dentro LabContext');
  return lab;
}
