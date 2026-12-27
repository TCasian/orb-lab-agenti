import { useCallback, useMemo, useState } from 'react';
import {
  INITIAL_FURNITURE_LAYOUT,
  type RoomFolderItem,
  type RoomLiveActivity,
} from '../components/roomCatalog';
import {
  DEFAULT_CHARACTER,
  type BuiltObject3D,
  type OrbCharacter,
  type RoomDefinition,
} from '../components/worldTypes';
import type { PlacedFurnitureItem, RoomTimeOfDay } from '../components/stanzaTipi';

const INITIAL_ROOM: RoomDefinition = {
  id: 'room-studio-1', name: 'Studio Principale', theme: 'classic', timeOfDay: 'night',
  lampOn: true, gridX: 0, gridZ: 0, furniture: INITIAL_FURNITURE_LAYOUT,
  builtObjects: [], characterId: DEFAULT_CHARACTER.id, createdAt: '2026-01-01T00:00:00.000Z',
};

export function useRoomState() {
  const [characters, setCharacters] = useState<OrbCharacter[]>([DEFAULT_CHARACTER]);
  const [rooms, setRooms] = useState<RoomDefinition[]>([INITIAL_ROOM]);
  const [activeRoomId, setActiveRoomId] = useState('room-studio-1');
  const [editingBuiltObj, setEditingBuiltObj] = useState<BuiltObject3D | null>(null);
  const [buildFullscreen, setBuildFullscreen] = useState(false);
  const [folders, setFolders] = useState<RoomFolderItem[]>([]);
  const [vaultBooks, setVaultBooks] = useState<string[]>([]);
  const [bedState, setBedState] = useState({ sleeping: false, alarmTime: '07:30', alarmReason: 'Sveglia autonoma pronta', alarmRinging: false, remainingSec: 0 });
  const [creatorOnline, setCreatorOnline] = useState(true);
  const [liveActivity, setLiveActivity] = useState<RoomLiveActivity | null>(null);
  const [boardNotice, setBoardNotice] = useState('Architetto Online · Pronta');
  const [resetCameraKey, setResetCameraKey] = useState(0);
  const [lastInteraction, setLastInteraction] = useState('Stanza pronta: PC, lavagna COMUNICAZIONI e libreria fisica 3D con cartelle sugli scaffali.');

  const activeRoom = useMemo(() => rooms.find((room) => room.id === activeRoomId) ?? rooms[0], [rooms, activeRoomId]);
  const activeCharacter = useMemo(() => characters.find((character) => character.id === activeRoom.characterId) ?? characters[0] ?? DEFAULT_CHARACTER, [characters, activeRoom]);

  const updateActiveRoom = useCallback((updater: (room: RoomDefinition) => RoomDefinition) => {
    setRooms((previous) => previous.map((room) => room.id === activeRoom.id ? updater(room) : room));
  }, [activeRoom.id]);
  const setRoomFurniture = useCallback((next: PlacedFurnitureItem[] | ((previous: PlacedFurnitureItem[]) => PlacedFurnitureItem[])) => updateActiveRoom((room) => ({ ...room, furniture: typeof next === 'function' ? next(room.furniture) : next })), [updateActiveRoom]);
  const setBuiltObjects = useCallback((next: BuiltObject3D[] | ((previous: BuiltObject3D[]) => BuiltObject3D[])) => updateActiveRoom((room) => ({ ...room, builtObjects: typeof next === 'function' ? next(room.builtObjects) : next })), [updateActiveRoom]);
  const setRoomTimeOfDay = useCallback((next: RoomTimeOfDay | ((previous: RoomTimeOfDay) => RoomTimeOfDay)) => updateActiveRoom((room) => ({ ...room, timeOfDay: typeof next === 'function' ? next(room.timeOfDay) : next })), [updateActiveRoom]);
  const setRoomLampOn = useCallback((next: boolean | ((previous: boolean) => boolean)) => updateActiveRoom((room) => ({ ...room, lampOn: typeof next === 'function' ? next(room.lampOn) : next })), [updateActiveRoom]);

  return {
    characters, setCharacters, rooms, setRooms,
    activeRoomId, setActiveRoomId, activeRoom, activeCharacter, editingBuiltObj, setEditingBuiltObj,
    buildFullscreen, setBuildFullscreen, folders, setFolders, vaultBooks, setVaultBooks, bedState, setBedState,
    creatorOnline, setCreatorOnline, liveActivity, setLiveActivity, boardNotice, setBoardNotice,
    resetCameraKey, setResetCameraKey, lastInteraction, setLastInteraction,
    roomFurniture: activeRoom.furniture, builtObjects: activeRoom.builtObjects,
    roomTimeOfDay: activeRoom.timeOfDay, roomLampOn: activeRoom.lampOn,
    setRoomFurniture, setBuiltObjects, setRoomTimeOfDay, setRoomLampOn,
  };
}
