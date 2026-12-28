import { useEffect, useState } from 'react';
import { api } from './api';
import { useApp } from './context';
import type { RecordData } from './types';

// The activity log grows with every action, so screens request the part they show.
// Pass null while the log is closed. A newer snapshot of the account reloads it.
export function useActivityLog(query: Record<string, string> | null) {
  const { data } = useApp();
  const search = query && new URLSearchParams(query).toString();
  const [log, setLog] = useState<{ search: string | null; rows: RecordData[]; error: string }>({ search: null, rows: [], error: '' });
  useEffect(() => {
    if (!search) return;
    let current = true;
    api<{ records: RecordData[] }>('/audits?' + search).then(
      result => { if (current) setLog({ search, rows: result.records, error: '' }); },
      reason => { if (current) setLog(previous => ({ search, rows: previous.search === search ? previous.rows : [], error: (reason as Error).message })); });
    return () => { current = false; };
  }, [search, data]);
  const ready = log.search === search;
  return { rows: ready ? log.rows : [], error: ready ? log.error : '', loading: !!search && !ready };
}
