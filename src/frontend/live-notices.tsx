import { useEffect, useRef, useState } from 'react';
import { Bell, X } from 'lucide-react';
import type { PageId, RecordData, User } from './types';

const visibleFor = 7000, maxShown = 3;
const latestTime = (rows: RecordData[]) => rows.reduce((latest, row) => String(row.createdAt || '') > latest ? String(row.createdAt) : latest, '');

/** Notices the other side has just caused. Scheduled reminders and the reader's own actions stay in the bell. */
export function freshNotices(rows: RecordData[], user: Pick<User, 'id' | 'role'>, since: string) {
  return rows.filter(row => {
    if (row.automatic || String(row.createdAt || '') <= since || row.readBy?.includes(user.id)) return false;
    if (user.id === (row.actorId ?? row.createdBy)) return false;
    // A landlord also sees the notices sent to tenants. Those name no recipient.
    return row.recipientUserId ? row.recipientUserId === user.id : user.role === 'tenant' || !!row.actorId;
  }).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

export function noticePage(row: RecordData): [PageId, string?] {
  if (row.ticketId) return ['tickets', row.ticketId];
  if (row.meterSubmissionId) return ['readings'];
  if (row.issueId || row.kind === 'maintenance') return ['issues', row.issueId];
  if (row.kind === 'invoice') return ['invoices'];
  return ['notifications'];
}

function LiveNotice({ row, onOpen, onClose }: { row: RecordData; onOpen: (row: RecordData) => void; onClose: (id: string) => void }) {
  useEffect(() => {
    const timer = window.setTimeout(() => onClose(row.id), visibleFor);
    return () => window.clearTimeout(timer);
  }, [row.id, onClose]);
  return <article className="live-notice">
    <span className="live-notice-icon"><Bell size={18}/></span>
    <div><strong>{row.title}</strong><p>{row.body}</p>
      <button type="button" className="btn btn-sm" onClick={() => { onClose(row.id); onOpen(row); }}>Xem</button></div>
    <button type="button" className="icon-button" aria-label={`Đóng thông báo ${row.title}`} onClick={() => onClose(row.id)}><X size={16}/></button>
  </article>;
}

/** Mount with a key per account and lease: notices that already existed then are not announced. */
export function LiveNotices({ user, notices, onOpen }: { user: Pick<User, 'id' | 'role'>; notices: RecordData[]; onOpen: (row: RecordData) => void }) {
  const since = useRef<string | null>(null);
  const [shown, setShown] = useState<RecordData[]>([]);
  const close = useRef((id: string) => setShown(old => old.filter(row => row.id !== id))).current;
  useEffect(() => {
    const known = since.current, latest = latestTime(notices);
    if (known === null || latest > known) since.current = latest;
    const fresh = known === null ? [] : freshNotices(notices, user, known);
    if (fresh.length) setShown(old => [...fresh, ...old].slice(0, maxShown));
  }, [notices, user]);
  return <div className="live-notices" role="status">{shown.map(row => <LiveNotice key={row.id} row={row} onOpen={onOpen} onClose={close}/>)}</div>;
}
