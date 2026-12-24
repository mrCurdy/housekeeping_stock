import type { DayCounts, DayRecord, RecordPatchInput } from '@app/shared';
import { api } from '@/lib/api';
import type { Deps } from './shared';

/** The daily figures: records, departures and room counts. */
export function dailyMutations({ edit, send }: Deps) {
  return {
    patchRecord: (itemId: string, date: string, patch: RecordPatchInput) => {
      edit('records', (d) => {
        const byDate = (d.records[itemId] ??= {});
        const next: DayRecord = { ...byDate[date] };
        for (const [k, v] of Object.entries(patch) as [keyof DayRecord, number | null][]) {
          if (v == null) delete next[k];
          else next[k] = v;
        }
        if (Object.keys(next).length) byDate[date] = next;
        else delete byDate[date];
      });
      void send(() => api.patch(`/records/${itemId}/${date}`, patch));
    },
    setDepartures: (groupId: string, date: string, dep: number | null) => {
      edit('groupRecords', (d) => {
        const byDate = (d.groupRecords[groupId] ??= {});
        if (dep) byDate[date] = { d: dep };
        else delete byDate[date];
      });
      void send(() => api.put(`/departures/${groupId}/${date}`, { d: dep }));
    },
    setCount: async (date: string, locationId: string, itemId: string, count: number | null) => {
      const day = await send(
        () => api.put<DayCounts>(`/counts/${date}/${locationId}/${itemId}`, { value: count }),
        { rethrow: true },
      );
      // The response includes what other people counted meanwhile
      edit('counts', (d) => {
        if (day && Object.keys(day).length) d.counts[date] = day;
        else delete d.counts[date];
      });
    },
  };
}
