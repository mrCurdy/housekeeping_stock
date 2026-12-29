import {
  type Cleaning,
  formatDate,
  removeRoomIn,
  type Room,
  type RoomCreateInput,
  type RoomNote,
  type RoomPatchInput,
  type UnitStatus,
  type UnitStatusInput,
} from '@app/shared';
import { api } from '@/lib/api';
import { insertNewest, type Deps } from './shared';

/** Room cards: their number/type/note, unit statuses, general cleanings and their notes. */
export function roomMutations({ edit, send }: Deps) {
  const mutations = {
    addRoom: async (input: RoomCreateInput) => {
      const room = await send(() => api.post<Room>('/rooms', input));
      if (room) edit('rooms', (d) => void d.rooms.push(room));
      return room;
    },
    updateRoom: (id: string, patch: RoomPatchInput) => {
      edit('rooms', (d) => {
        const room = d.rooms.find((r) => r.id === id);
        if (!room) return;
        if (patch.number !== undefined) room.number = patch.number.trim();
        if (patch.type) room.type = patch.type;
        else if (patch.type !== undefined) delete room.type;
        const note = patch.note?.trim();
        if (note) room.note = note;
        else if (patch.note !== undefined) delete room.note;
      });
      void send(() => api.patch(`/rooms/${id}`, patch));
    },
    removeRoom: (id: string) => {
      edit(['rooms', 'unitStatus', 'cleanings', 'roomNotes'], (d) => removeRoomIn(d, id));
      void send(() => api.delete(`/rooms/${id}`));
    },
    clearCleanings: (roomId: string) => {
      edit('cleanings', (d) => void delete d.cleanings[roomId]);
      void send(() => api.delete(`/rooms/${roomId}/cleanings`));
    },
    setUnitStatus: (roomId: string, unitId: string, { status, by, note }: UnitStatusInput) => {
      const text = note?.trim();
      const entry = {
        status,
        by: by.trim(),
        at: new Date().toISOString(),
        ...(text && { note: text }),
      };
      edit('unitStatus', (d) => void ((d.unitStatus[roomId] ??= {})[unitId] = entry));
      void send(async () => {
        // The server's entry carries its own time
        const saved = await api.put<UnitStatus>(`/rooms/${roomId}/units/${unitId}`, {
          status,
          by,
          note,
        });
        edit('unitStatus', (d) => void ((d.unitStatus[roomId] ??= {})[unitId] = saved));
      });
    },
    markCleaned: (roomId: string, by: string, date = formatDate(new Date()), note = '') => {
      const cleaning = { date, by: by.trim() };
      const text = note.trim();
      edit(['cleanings', 'roomNotes'], (d) => {
        // Newest first, as the server keeps them (a same-day one goes first)
        insertNewest((d.cleanings[roomId] ??= []), cleaning);
        // A temporary id until the server's answer replaces the list
        if (text)
          insertNewest((d.roomNotes[roomId] ??= []), {
            id: `new-${Date.now()}`,
            ...cleaning,
            text,
          });
      });
      void send(async () => {
        // The server answers with the room's whole lists (others may have cleaned meanwhile)
        const saved = await api.post<{ cleanings: Cleaning[]; notes: RoomNote[] }>(
          `/rooms/${roomId}/cleanings`,
          { ...cleaning, ...(text && { note: text }) },
        );
        edit(['cleanings', 'roomNotes'], (d) => {
          d.cleanings[roomId] = saved.cleanings;
          if (saved.notes.length) d.roomNotes[roomId] = saved.notes;
          else delete d.roomNotes[roomId];
        });
      });
    },
    addRoomNote: (roomId: string, by: string, text: string) => {
      const note = { by: by.trim(), text: text.trim() };
      if (!note.text) return;
      // A temporary id until the server's answer replaces the list
      edit('roomNotes', (d) =>
        insertNewest((d.roomNotes[roomId] ??= []), {
          id: `new-${Date.now()}`,
          date: formatDate(new Date()),
          ...note,
        }),
      );
      void send(async () => {
        const notes = await api.post<RoomNote[]>(`/rooms/${roomId}/notes`, note);
        edit('roomNotes', (d) => void (d.roomNotes[roomId] = notes));
      });
    },
    editRoomNote: (roomId: string, id: string, text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return mutations.removeRoomNote(roomId, id);
      edit('roomNotes', (d) => {
        const note = d.roomNotes[roomId]?.find((n) => n.id === id);
        if (note) note.text = trimmed;
      });
      void send(() => api.patch(`/room-notes/${id}`, { text: trimmed }));
    },
    removeRoomNote: (roomId: string, id: string) => {
      edit('roomNotes', (d) => {
        const list = (d.roomNotes[roomId] ?? []).filter((n) => n.id !== id);
        if (list.length) d.roomNotes[roomId] = list;
        else delete d.roomNotes[roomId];
      });
      void send(() => api.delete(`/room-notes/${id}`));
    },
  };
  return mutations;
}
