import type { OrbHandPose, OrbMood, OrbMouthMode } from './OrbMascot';
import type { RoomFolderItem, RoomTargetId } from './roomCatalog';

/** I tipi della stanza, condivisi fra la scena 3D e i pannelli. */
export type {
  PlacedFurnitureItem,
  RoomActivityType,
  RoomFolderItem,
  RoomFurnitureKind,
  RoomLiveActivity,
  RoomTargetId,
} from './roomCatalog';
export type RoomTimeOfDay = 'night' | 'day' | 'sunset';
export type RoomInteractionMode = 'interact' | 'arrange';

export interface RoomEnvironmentState {
  timeOfDay: RoomTimeOfDay;
  lampOn: boolean;
  monitorActive: boolean;
  activeTarget: RoomTargetId | null;
}

export interface RoomInteractionResult {
  target: RoomTargetId;
  instanceId?: string;
  folder?: RoomFolderItem;
  state: RoomEnvironmentState;
  suggestedMood?: OrbMood;
  suggestedHandPose?: OrbHandPose;
  suggestedMouth?: OrbMouthMode;
}

