import { useEffect, useRef, useState } from 'react';
import { api, number } from './api';
import { useApp } from './context';
import type { RecordData } from './types';
import './meter-reader.css';

export type MeterReaderProposal = {
  id: string; engine: 'gemini-vision'; status: 'ready'; requiresConfirmation: true;
  submissionId: string; fileId: string; submissionVersion: number; expiresAt: string;
  reading: { displayText: string; integerValue: number; unit: 'kWh' | 'm3' };
};
export type MeterAutomaticResult = {
  status: string; proposal: MeterReaderProposal | null; reason?: string;
  fileId: string; submissionVersion: number; usage?: MeterUsagePreview | null;
};
export type MeterUsagePreview = {
  status: 'available' | 'missing_baseline' | 'decreased'; previousValue: number | null;
  proposedValue: number | null; consumption: number | null; unit: 'kWh' | 'm3';
  baselineSource: 'previous-reading' | 'handover' | 'replacement' | null;
};
const pending = (status?: string) => status === 'queued' || status === 'processing';

/** Re-arm long-lived proposals instead of expiring at the browser timer limit. */
export function scheduleMeterProposalExpiry(expiresAt: string, onExpire: () => void) {
  const expires = Date.parse(expiresAt); let stopped = false, timer: ReturnType<typeof setTimeout>;
  function schedule() {
    if (stopped) return;
    const remaining = expires - Date.now();
    if (!Number.isFinite(remaining) || remaining <= 0) { onExpire(); return; }
    timer = setTimeout(schedule, Math.min(remaining, 2147483647));
  }
  schedule();
  return () => { stopped = true; clearTimeout(timer); };
}

export function meterProposalMatchesUtility(proposal: MeterReaderProposal, utility: string) {
  const reading = proposal.reading;
  return !!proposal.id && proposal.engine === 'gemini-vision' && proposal.status === 'ready' &&
    proposal.requiresConfirmation === true && Date.parse(proposal.expiresAt) > Date.now() &&
    (utility === 'electric' || utility === 'water') && reading?.unit === (utility === 'electric' ? 'kWh' : 'm3') &&
    Number.isSafeInteger(reading.integerValue) && reading.integerValue >= 0 && reading.integerValue <= 999999999 &&
    reading.displayText === String(reading.integerValue);
}

export function meterAutomaticResultMatches(result: MeterAutomaticResult, submission: RecordData, fileId: string) {
  const proposal = result.proposal;
  if (result.fileId !== fileId || result.submissionVersion !== submission.version || proposal && (proposal.fileId !== fileId || proposal.submissionVersion !== submission.version)) return false;
  if (result.status !== 'ready') return !proposal;
  return !!proposal && proposal.submissionId === submission.id && meterProposalMatchesUtility(proposal, submission.utility);
}

export function MeterUsageSummary({ usage, compact = false }: { usage: MeterUsagePreview | null | undefined; compact?: boolean }) {
  if (!usage) return null;
  const unit = usage.unit === 'kWh' ? 'kWh' : 'm³';
  if (usage.status === 'missing_baseline') return <p className="form-note">Chưa có chỉ số đầu kỳ đã xác minh để tính lượng dùng.</p>;
  if (usage.status === 'decreased') return <p className="form-error">Chỉ số đề xuất thấp hơn đầu kỳ {usage.previousValue == null ? '' : `${number(usage.previousValue)} ${unit}`}. Cần kiểm tra lại ảnh hoặc công tơ.</p>;
  if (usage.status !== 'available' || usage.previousValue == null || usage.proposedValue == null || usage.consumption == null || ![usage.previousValue, usage.proposedValue, usage.consumption].every(value => Number.isFinite(value) && value >= 0)) return null;
  if (compact) return <p className="meter-usage-compact"><b>Dự kiến dùng {number(usage.consumption)} {unit}</b><span>Đầu kỳ {number(usage.previousValue)} → đề xuất ghi {number(usage.proposedValue)}</span></p>;
  return <div className="meter-usage-preview"><dl><div><dt>Đầu kỳ đã xác minh</dt><dd>{number(usage.previousValue)} {unit}</dd></div><div><dt>Cuối kỳ đề xuất ghi</dt><dd>{number(usage.proposedValue)} {unit}</dd></div><div><dt>Lượng dùng dự kiến</dt><dd>{number(usage.consumption)} {unit}</dd></div></dl><small>Tính theo phần nguyên dùng để ghi sổ. Chờ bạn đối chiếu ảnh và xác minh.</small></div>;
}

/** Background recognition proposes a reading; applying and verifying it stay explicit. */
export function MeterAutomaticPanel({ submission, fileId, disabled = false, onApply, onInvalidate }: {
  submission: RecordData; fileId: string; disabled?: boolean;
  onApply: (proposal: MeterReaderProposal) => void; onInvalidate: () => void;
}) {
  const { user, propertyId } = useApp();
  const [result, setResult] = useState<MeterAutomaticResult | null>(null), [error, setError] = useState('');
  const [busy, setBusy] = useState(false), [refresh, setRefresh] = useState(0);
  const latestInvalidate = useRef(onInvalidate); latestInvalidate.current = onInvalidate;
  const scope = useRef(0), activeGet = useRef<AbortController | null>(null), activeWrite = useRef<AbortController | null>(null), saving = useRef(false);
  const previous = useRef('');
  const base = `/meter/submissions/${encodeURIComponent(submission.id)}/automatic`;

  useEffect(() => {
    const currentScope = ++scope.current;
    let stopped = false, timer: ReturnType<typeof setTimeout> | undefined;
    setResult(null); setError('');
    const visible = () => typeof document === 'undefined' || !document.hidden;
    function clearTimer() { if (timer) clearTimeout(timer); timer = undefined; }
    function later(delay = 2500) { clearTimer(); if (!stopped && visible()) timer = setTimeout(() => void load(), delay); }
    async function load() {
      if (stopped || !visible() || activeGet.current) return;
      if (saving.current) { later(); return; }
      const controller = new AbortController(); activeGet.current = controller;
      const valid = () => !stopped && !controller.signal.aborted && scope.current === currentScope && activeGet.current === controller;
      try {
        const next = await api<MeterAutomaticResult>(`${base}?fileId=${encodeURIComponent(fileId)}`, { signal: controller.signal });
        if (!valid()) return;
        if (!meterAutomaticResultMatches(next, submission, fileId)) throw new Error('Kết quả hoặc bằng chứng nhận dạng không còn khớp công tơ đang xem. Hãy đọc tự động lại.');
        const signature = `${next.status}:${next.proposal?.id || ''}`;
        if (previous.current !== signature) { latestInvalidate.current(); previous.current = signature; }
        setResult(next); setError('');
        later(pending(next.status) ? 2500 : 15000);
      } catch (reason) {
        if (valid()) { setResult(null); latestInvalidate.current(); setError((reason as Error).message); later(15000); }
      } finally { if (activeGet.current === controller) activeGet.current = null; }
    }
    function visibility() {
      clearTimer();
      if (!visible()) { activeGet.current?.abort(); activeGet.current = null; }
      else void load();
    }
    void load(); document.addEventListener('visibilitychange', visibility);
    return () => { stopped = true; clearTimer(); activeGet.current?.abort(); activeGet.current = null; activeWrite.current?.abort(); activeWrite.current = null; saving.current = false; document.removeEventListener('visibilitychange', visibility); };
  }, [submission.id, submission.version, submission.roomId, submission.utility, fileId, user.id, propertyId, refresh]);

  useEffect(() => {
    previous.current = ''; setBusy(false); latestInvalidate.current();
  }, [submission.id, submission.version, fileId, user.id, propertyId]);

  useEffect(() => {
    if (!result?.proposal) return;
    return scheduleMeterProposalExpiry(result.proposal.expiresAt, () => {
      setResult(current => current ? { ...current, status: 'expired', proposal: null, reason: undefined } : current);
      latestInvalidate.current();
    });
  }, [result?.proposal]);

  async function retry() {
    if (disabled || busy || saving.current) return;
    const currentScope = scope.current, controller = new AbortController();
    activeWrite.current?.abort(); activeWrite.current = controller; activeGet.current?.abort(); activeGet.current = null; saving.current = true;
    setBusy(true); setError(''); latestInvalidate.current(); setResult(current => current ? { ...current, proposal: null } : current);
    const valid = () => !controller.signal.aborted && scope.current === currentScope;
    try {
      await api(`${base}/retry`, { method: 'POST', signal: controller.signal, body: JSON.stringify({ fileId, version: submission.version }) });
      if (!valid()) return;
      setRefresh(value => value + 1);
    } catch (reason) { if (valid()) setError((reason as Error).message); }
    finally { if (valid()) { setBusy(false); saving.current = false; activeWrite.current = null; } }
  }
  const proposal = result?.proposal;
  const ready = result?.status === 'ready' && proposal?.status === 'ready' && !!proposal.reading && Date.parse(proposal.expiresAt) > Date.now();
  const messages: Record<string,string> = {
    queued: 'Ảnh đang chờ đọc tự động.',
    processing: 'Gemini Vision đang đọc ảnh công tơ…',
    retake: 'Ảnh chưa đủ rõ. Hãy kiểm tra hoặc yêu cầu chụp lại.',
    expired: 'Đề xuất đã hết hạn. Hãy đọc lại hoặc nhập tay.',
    needs_review: 'Chưa có đề xuất đủ rõ. Hãy kiểm tra ảnh và nhập tay.',
    unavailable: 'Chưa có đề xuất. Bạn có thể nhập tay hoặc thử lại.'
  };
  return <section className="meter-reader-panel" aria-label="Đề xuất từ Gemini Vision">
    <h3>Gemini Vision</h3>
    {error ? <p role="alert" className="form-error">{error} Bạn vẫn có thể đối chiếu ảnh và nhập tay.</p>
      : ready && proposal ? <div className="meter-reader-proposal">
        <span>Chỉ số đề xuất</span>
        <strong>{proposal.reading.displayText} {proposal.reading.unit === 'm3' ? 'm³' : 'kWh'}</strong>
        <MeterUsageSummary usage={result.usage} />
        <p>Kiểm tra phần nguyên và đơn vị trên ảnh gốc. Chỉ số chỉ được ghi sau khi bạn xác nhận.</p>
        <button type="button" className="btn btn-assistant" disabled={disabled || busy || result.usage?.status === 'decreased'}
          onClick={() => { if (Date.parse(proposal.expiresAt) > Date.now()) onApply(proposal); }}>Dùng chỉ số đề xuất</button>
      </div> : <p role="status" className="form-note">{!result ? 'Đang lấy kết quả…' : result.reason || messages[result.status]}</p>}
    {!pending(result?.status) && (result || error) && <button type="button" className="btn btn-sm"
      disabled={disabled || busy} onClick={() => void retry()}>{busy ? 'Đang gửi ảnh…' : 'Đọc lại bằng Gemini Vision'}</button>}
  </section>;
}
