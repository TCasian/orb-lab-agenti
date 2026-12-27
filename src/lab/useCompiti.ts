import { useState } from 'react';
import type { CoachTask } from './tipi';

/** I compiti che Orb dà all'Architetto quando gli fa da coach. */
export function useCompiti() {
  const [coachTasks, setCoachTasks] = useState<CoachTask[]>([]);
  const [coachGoal, setCoachGoal] = useState('');
  const [coachMode, setCoachMode] = useState(false);
  return { coachTasks, setCoachTasks, coachGoal, setCoachGoal, coachMode, setCoachMode };
}
