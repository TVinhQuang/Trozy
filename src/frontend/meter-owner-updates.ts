import { useEffect, useRef } from 'react';
import { api, ApiError } from './api';

type OwnerIdentity = { id: string; role: 'landlord' | 'tenant' } | null;
type Refresh = (signal?: AbortSignal) => Promise<void>;

/** Poll only a revision token; full scoped data is fetched when it changes. */
export function watchMeterOwnerUpdates(user: OwnerIdentity, refresh: Refresh, watchContracts = false, initial?:string, onOffline?:()=>void) {
  if (!user || user.role !== 'landlord') return () => {};
  const path = watchContracts ? '/meter/updates?scope=contracts' : '/meter/updates';
  const interval = watchContracts ? 3000 : 5000;
  let stopped = false, busy = false, revision = initial;
  let timer: number | undefined, controller: AbortController | undefined;
  const visible = () => document.visibilityState !== 'hidden';
  function stop() {
    stopped = true;
    if (timer !== undefined) window.clearInterval(timer);
    timer = undefined; controller?.abort();
    document.removeEventListener('visibilitychange', visibilityChanged);
    window.removeEventListener('focus', poll);
    window.removeEventListener('online', poll);
  }
  async function poll() {
    if (stopped || busy || !visible()) return;
    busy = true; const request = new AbortController(); controller = request;
    try {
      const next = await api<{ revision: string }>(path, { signal: request.signal });
      if (stopped || request.signal.aborted || !visible() || typeof next.revision !== 'string' || !/^[a-f0-9]{64}$/.test(next.revision)) return;
      // Refresh once on the first response, including jobs finished before this tab opened.
      if (revision === undefined || revision !== next.revision) {
        await refresh(request.signal);
        if (!stopped && !request.signal.aborted) revision = next.revision;
      }
    } catch (reason) {
      if(stopped || request.signal.aborted)return;
      revision=undefined;
      onOffline?.();
      if (reason instanceof ApiError && reason.status === 401){stop();await refresh(new AbortController().signal).catch(()=>{});}
      // A transient network error is retried by the next visible poll.
    } finally { busy = false; if (controller === request) controller = undefined; }
  }
  function visibilityChanged() {
    if (timer !== undefined) window.clearInterval(timer);
    timer = undefined;
    if (stopped) return;
    if (!visible()) { controller?.abort(); return; }
    void poll(); timer = window.setInterval(() => { void poll(); }, interval);
  }
  document.addEventListener('visibilitychange', visibilityChanged);
  window.addEventListener('focus', poll);
  window.addEventListener('online', poll);
  visibilityChanged();
  return stop;
}

export function useMeterOwnerUpdates(user: OwnerIdentity, refresh: Refresh, watchContracts = false, initial?:string, onOffline?:()=>void) {
  const latest = useRef(refresh); latest.current = refresh;
  useEffect(() => watchMeterOwnerUpdates(user, signal => latest.current(signal), watchContracts, initial, onOffline), [user?.id, user?.role, watchContracts, initial, onOffline]);
}
