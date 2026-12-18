import { useEffect } from 'react';
import { api, ApiError } from './api';

export function pollWhileVisible(check: (signal: AbortSignal) => Promise<void>, delay: number, timeoutMs?: number) {
  let timer: number | undefined;
  let request: AbortController | undefined;
  let stopped = false;
  async function poll() {
    if (stopped || document.visibilityState === 'hidden' || request) return;
    window.clearTimeout(timer);
    const controller = new AbortController();
    request = controller;
    const deadline = timeoutMs && window.setTimeout(() => controller.abort(), timeoutMs);
    try { await check(controller.signal); }
    catch { /* Retry transient failures the next time the app checks. */ }
    finally {
      window.clearTimeout(deadline);
      if (request === controller) {
        request = undefined;
        if (!stopped) timer = window.setTimeout(poll, delay);
      }
    }
  }
  function pause() {
    window.clearTimeout(timer);
    request?.abort();
    request = undefined;
  }
  function visibilityChanged() { if (document.visibilityState === 'hidden') pause(); else void poll(); }
  document.addEventListener('visibilitychange', visibilityChanged);
  window.addEventListener('focus', poll);
  window.addEventListener('online', poll);
  window.addEventListener('pageshow', poll);
  void poll();
  return () => {
    stopped = true;
    pause();
    document.removeEventListener('visibilitychange', visibilityChanged);
    window.removeEventListener('focus', poll);
    window.removeEventListener('online', poll);
    window.removeEventListener('pageshow', poll);
  };
}

export function useTenantUpdates(accountId: string | undefined, tenantId: string | undefined, refresh: (signal?: AbortSignal) => Promise<void>, initial?:string, onOffline?:()=>void) {
  useEffect(() => {
    if (!accountId || !tenantId) return;
    let revision = initial;
    return pollWhileVisible(async signal => {
      let next;
      try { next=await api<{revision:string}>('/tenant/updates',{signal}); }
      catch(error) {
        if(!signal.aborted){
          revision=undefined;
          onOffline?.();
          if(error instanceof ApiError && error.status===401)await refresh(signal);
        }
        return;
      }
      if (signal.aborted || !next.revision || next.revision === revision) return;
      await refresh(signal);
      if (!signal.aborted) revision = next.revision;
    }, 5000);
  }, [accountId, tenantId, refresh, initial, onOffline]);
}
