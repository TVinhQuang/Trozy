import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, BookOpen, Check, Copy, FileText, LoaderCircle, MessageSquare, Plus, Send, ShieldCheck, Sparkles, Trash2 } from 'lucide-react';
import { api, date, money } from '../api';
import { AIEngine, AIStatusPanel, AIWarnings, runAI, type CopilotResult, type AISource } from '../ai-ui';
import { useApp } from '../context';
import type { Collection, PageId } from '../types';
import { EmptyState, Field, Modal, PageHeader } from '../ui';

type Entry = { id: string; feature: string; createdAt: string; input: { question: string; propertyId?: string }; result: CopilotResult };
const sourcePages = new Set(['dashboard', 'properties', 'rooms', 'tenants', 'contracts', 'readings', 'services', 'invoices', 'payments', 'deposits', 'transactions', 'issues', 'assets', 'handovers', 'notifications', 'tickets', 'documents', 'vehicles', 'amenities', 'insights', 'reports', 'settings', 'profile']);
export function AssistantPage({returnQuestion}:{returnQuestion?:string}={}) {
  const questionRef=useRef<HTMLDivElement|null>(null);
  const returning=useRef(Boolean(returnQuestion));
  const { user, data, propertyId, navigate, mutate, action, notify } = useApp();
  const [preview,setPreview]=useState<AISource|null>(null);
  const sourceRecord=preview?data[preview.collection as Collection]?.find(row=>row.id===preview.id&&(!row.propertyId||row.propertyId===propertyId)):undefined;
  function viewSource(source:AISource,question:string){
    if(['rooms','contracts','invoices','issues','tickets','documents'].includes(source.collection)||(source.collection==='tenants'&&user.role==='landlord')){
      const row=data[source.collection as Collection]?.find(item=>item.id===source.id&&(!item.propertyId||item.propertyId===propertyId));
      if(!row){notify('Hồ sơ không còn trong cơ sở đang xem.','error');return;}
      navigate(source.page as PageId,source.id,question);
    }else setPreview(source);
  }
  const [entries, setEntries] = useState<Entry[]>([]), [question, setQuestion] = useState(''), [busy, setBusy] = useState(false), [loading, setLoading] = useState(true), [error, setError] = useState(''), [clear, setClear] = useState(false), [draft, setDraft] = useState<CopilotResult['draft'] | null>(null), [draftProperty, setDraftProperty] = useState(''), [draftRooms, setDraftRooms] = useState<string[]>([]), [sending, setSending] = useState(false), [copied, setCopied] = useState('');
  const end = useRef<HTMLDivElement>(null), request = useRef<AbortController | null>(null);
  const landlord = user.role === 'landlord';
  const examples = landlord ? ['Phòng nào đang còn nợ tiền?', 'Tổng tiền đã thu trong tháng này là bao nhiêu?', 'Hợp đồng nào sắp hết hạn?', 'Soạn thông báo nhắc thanh toán cho người thuê'] : ['Giải thích hóa đơn gần nhất của tôi', 'Tôi còn phải thanh toán bao nhiêu?', 'Nội quy nhà trọ quy định những gì?', 'Yêu cầu sửa chữa của tôi đang ở trạng thái nào?'];
  useEffect(() => { const controller = new AbortController(); api<{ entries: Entry[] }>('/ai/history?feature=B01', { signal: controller.signal }).then(response => setEntries(response.entries.slice())).catch(reason => { if (!controller.signal.aborted) setError(reason.message); }).finally(() => { if (!controller.signal.aborted) setLoading(false); }); return () => { controller.abort(); request.current?.abort(); }; }, []);
  useEffect(() => {
    if(returning.current){
      if(loading)return;
      returning.current=false;
      if(questionRef.current){
        questionRef.current.focus({preventScroll:true});
        questionRef.current.scrollIntoView({block:'center'});
        return;
      }
    }
    if(entries.length||busy)end.current?.scrollIntoView({behavior:'smooth',block:'nearest'});
  },[entries,busy,loading]);
  async function ask(event?: FormEvent, suggested?: string) {
    event?.preventDefault(); const value = (suggested || question).trim(); if (!value || busy) return;
    setBusy(true); setError(''); setQuestion(''); const controller = new AbortController(); request.current = controller;
    try {
      const history = entries.filter(entry => (entry.input.propertyId || '') === propertyId).slice(-4).flatMap(entry => [{ role: 'user', content: entry.input.question }, { role: 'assistant', content: entry.result.answer.slice(0,2000) }]);
      const result = await runAI<CopilotResult>('B01', { question: value, ...(propertyId ? { propertyId } : {}), history }, controller.signal);
      if (controller.signal.aborted) return;
      setEntries(previous => [...previous.slice(-39), { id: `reply-${Date.now()}`, feature: 'B01', createdAt: new Date().toISOString(), input: { question: value, propertyId: propertyId || undefined }, result }]);
    } catch (reason) { if (!controller.signal.aborted) { setQuestion(value); setError((reason as Error).message); } } finally { if (!controller.signal.aborted) setBusy(false); request.current = null; }
  }
  useEffect(()=>{setDraft(null);},[propertyId]);
  function openDraft(value:NonNullable<CopilotResult['draft']>,origin?:string){
    const targets=value.roomIds||[];
    const site=origin||data.rooms.find(r=>targets.includes(r.id))?.propertyId||propertyId||'';
    if(!site||propertyId&&site!==propertyId||targets.some(id=>!data.rooms.some(r=>r.id===id&&r.propertyId===site&&r.status!=='archived'))||
      value.kind==='invoice'&&(!targets.length||!value.debtItems?.length)){
      notify('Cơ sở hoặc người nhận không còn khớp. Hãy soạn lại thông báo tại cơ sở cần gửi.','error');
      return;
    }
    setDraft({...value});setDraftProperty(site);setDraftRooms(targets);
  }
  const targeted=Boolean(draft?.roomIds?.length||draft?.kind==='invoice');
  const canSend=Boolean(draftProperty&&(!propertyId||draftProperty===propertyId)&&(!targeted||draftRooms.length)&&
    draftRooms.every(id=>data.rooms.some(r=>r.id===id&&r.propertyId===draftProperty&&r.status!=='archived')));
  const roomChoices = data.rooms.filter(room => room.propertyId === draftProperty && room.status !== 'archived');
  const latest = entries.at(-1)?.result;
  return <div className="page-stack">
    {preview&&<Modal title={preview.label} onClose={()=>setPreview(null)}>
      <div className="stack">
        {!sourceRecord?<p>Hồ sơ không còn trong cơ sở đang xem.</p>:<>
          <p>Mã hồ sơ · {sourceRecord.id}</p>
          {sourceRecord.period&&<p>Kỳ {sourceRecord.period}</p>}
          {sourceRecord.date&&<p>Ngày {date(sourceRecord.date)}</p>}
          {sourceRecord.roomId&&<p>Phòng {data.rooms.find(r=>r.id===sourceRecord.roomId)?.code||'—'}</p>}
          {sourceRecord.amount!=null&&<b>{money(sourceRecord.amount)}</b>}
          {sourceRecord.balance!=null&&<b>Số dư {money(sourceRecord.balance)}</b>}
          <p>{sourceRecord.rules||sourceRecord.body||sourceRecord.name||preview.excerpt}</p>
        </>}
        <button className="btn" onClick={()=>setPreview(null)}>Quay lại câu hỏi</button>
      </div>
    </Modal>}
    <PageHeader title="Trợ lý Trozy" eyebrow="B01 · Operations Copilot" description="Hỏi về hoạt động nhà trọ và xem nguồn dữ liệu phía sau mỗi câu trả lời." actions={<button className="btn" disabled={!entries.length || busy} onClick={() => setClear(true)}><Trash2 size={16} />Xóa lịch sử của tôi</button>} /><div className="ai-chat-layout"><section className="card ai-chat-card"><div className="card-header"><div className="inline"><span className="stat-icon"><Sparkles size={19} /></span><div><h2>Một câu hỏi, một góc nhìn rõ ràng</h2><p>{propertyId ? `Trong phạm vi ${data.properties.find(property => property.id === propertyId)?.name || 'cơ sở đang chọn'}` : 'Trong phạm vi dữ liệu bạn được phép xem'}</p></div></div><span className="badge badge-neutral"><ShieldCheck size={12} />Chỉ đọc dữ liệu</span></div><div className="ai-conversation" aria-live="polite" aria-busy={busy}>{loading ? <div className="empty-state"><LoaderCircle className="spin" size={23} /><p>Đang tải lịch sử hỏi đáp…</p></div> : !entries.length ? <div className="ai-chat-welcome"><span className="empty-icon"><MessageSquare size={27} /></span><h2>Hôm nay bạn muốn biết điều gì?</h2><p>Tra cứu hóa đơn, công nợ, hợp đồng, phòng và yêu cầu sửa chữa. Kết quả đi kèm bản ghi để bạn đối chiếu.</p><div className="ai-suggestions">{examples.map(item => <button key={item} onClick={() => void ask(undefined, item)} disabled={busy}>{item}<ArrowRight size={15} /></button>)}</div></div> : entries.map(entry => <div className="ai-exchange" key={entry.id} tabIndex={-1} ref={entry.input.question===returnQuestion?questionRef:undefined}><div className="ai-message user"><span className="ai-message-avatar">{user.name.charAt(0)}</span><div><small>Bạn · {date(entry.createdAt)}</small><p>{entry.input.question}</p></div></div><div className="ai-message assistant"><span className="ai-message-avatar"><Sparkles size={18} /></span><div className="ai-answer"><div className="toolbar"><b>Trozy</b><AIEngine engine={entry.result.engine} model={entry.result.model} /></div><p className="ai-answer-text" style={{ whiteSpace: 'pre-wrap' }}>{entry.result.answer}</p><AIWarnings warnings={entry.result.warnings} />{entry.result.sources?.length > 0 && <div className="ai-sources"><small className="muted">Dữ liệu tham chiếu</small>{entry.result.sources.map((source, index) => <button className="ai-source" key={`${source.collection}-${source.id}-${index}`} disabled={!sourcePages.has(source.page)} onClick={() => viewSource(source,entry.input.question)} title={source.excerpt || source.id}><FileText size={14} /><span>{source.label}</span><ArrowRight size={13} /></button>)}</div>}{entry.result.draft && <div className="ai-draft-preview"><h3>{entry.result.draft.title}</h3><p style={{ whiteSpace: 'pre-wrap' }}>{entry.result.draft.body}</p><div className="inline"><button className="btn btn-sm" onClick={async () => { try { await navigator.clipboard.writeText(`${entry.result.draft!.title}\n\n${entry.result.draft!.body}`); setCopied(entry.id); notify('Đã sao chép bản nháp.'); } catch { notify('Không thể sao chép. Bạn có thể chọn và chép nội dung bản nháp.', 'error'); } }}><Copy size={14} />{copied === entry.id ? 'Đã sao chép' : 'Sao chép bản nháp'}</button>{landlord && (!entry.input.propertyId||!propertyId||entry.input.propertyId===propertyId) && <button className="btn btn-secondary btn-sm" onClick={() => openDraft(entry.result.draft!,entry.input.propertyId)}><Send size={14} />Xem trước thông báo</button>}</div><small className="muted">Bản nháp chưa được gửi tới người thuê.</small></div>}</div></div></div>)}{busy && <div className="ai-message assistant" role="status"><span className="ai-message-avatar"><LoaderCircle className="spin" size={18} /></span><p>Đang tra cứu dữ liệu và chuẩn bị câu trả lời…</p></div>}<div ref={end} /></div>{error && <p className="form-error" role="alert">{error}</p>}<form className="ai-composer" onSubmit={ask}><label className="sr-only" htmlFor="trozy-assistant-question">Câu hỏi cho trợ lý Trozy</label><textarea id="trozy-assistant-question" value={question} onChange={event => setQuestion(event.target.value)} placeholder={landlord ? 'Ví dụ: Phòng nào chưa thanh toán tháng này?' : 'Ví dụ: Vì sao hóa đơn tháng này của tôi tăng?'} rows={3} maxLength={2000} disabled={busy} onKeyDown={event => { if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); void ask(); } }} /><div className="toolbar"><span className="muted small">Ctrl + Enter để gửi · {question.length}/2000</span><button className="btn btn-assistant" disabled={busy || !question.trim()}>{busy ? <LoaderCircle size={16} className="spin" /> : <Send size={16} />}Gửi câu hỏi</button></div></form>{latest?.suggestions?.length ? <div className="ai-followups">{latest.suggestions.slice(0, 4).map(item => <button className="btn btn-sm" key={item} disabled={busy} onClick={() => void ask(undefined, item)}>{item}<ArrowRight size={13} /></button>)}</div> : null}</section><aside className="stack"><AIStatusPanel /><section className="card"><div className="card-header"><h2>Những việc trợ lý có thể giúp</h2></div><div className="card-body stack"><p className="inline"><BookOpen size={17} />Giải thích hóa đơn và nội quy</p><p className="inline"><FileText size={17} />Tổng hợp công nợ, phòng, hợp đồng</p><p className="inline"><MessageSquare size={17} />Theo dõi sửa chữa, soạn bản nháp</p><div className="callout"><ShieldCheck size={18} /><p>Trợ lý không tự ghi nhận tiền, sửa hợp đồng hoặc khấu trừ cọc. Bạn kiểm tra nguồn và xác nhận từng thao tác.</p></div></div></section></aside></div>{clear && <Modal title="Xóa lịch sử hỏi đáp của bạn?" onClose={() => { if (!sending) setClear(false); }}><p>Thao tác này xóa lịch sử trợ lý của tài khoản hiện tại. Dữ liệu hóa đơn, hợp đồng và giao dịch được giữ nguyên.</p><div className="form-actions"><button className="btn" disabled={sending} onClick={() => setClear(false)}>Giữ lại</button><button className="btn btn-danger" disabled={sending} onClick={async () => { setSending(true); try { await api('/ai/history/clear', { method: 'POST', body: '{}' }); setEntries([]); setClear(false); notify('Đã xóa lịch sử hỏi đáp của bạn.'); } catch (reason) { notify((reason as Error).message, 'error'); } finally { setSending(false); } }}>Xóa lịch sử</button></div></Modal>}{draft && <Modal title="Kiểm tra thông báo trước khi gửi" wide onClose={() => { if (!sending) setDraft(null); }}><form onSubmit={async event => { event.preventDefault(); setSending(true); try { if (!canSend) throw new Error('Hãy kiểm tra lại cơ sở và phòng nhận.'); const result = await action('notification-send', { propertyId: draftProperty, scope: draftRooms.length ? 'rooms' : 'all', roomIds: draftRooms, debtItems:draft.debtItems, kind: ['general', 'invoice', 'contract', 'maintenance'].includes(draft.kind) ? draft.kind : 'general', title: draft.title, body: draft.body }); setDraft(null); notify(`Đã gửi thông báo theo nội dung bạn xác nhận.${result?.emailQueued ? ` Đã xếp hàng ${result.emailQueued} email.` : ''}`); } catch (reason) { notify((reason as Error).message, 'error'); } finally { setSending(false); } }}><div className="form-grid"><Field label="Cơ sở nhận" type="select" required disabled={targeted||!!propertyId} value={draftProperty} onChange={event => { setDraftProperty(event.target.value); setDraftRooms([]); }}><option value="">Chọn cơ sở</option>{data.properties.filter(property => !property.archived).map(property => <option key={property.id} value={property.id}>{property.name}</option>)}</Field><Field label="Tiêu đề" full value={draft.title} required maxLength={200} onChange={event => setDraft({ ...draft, title: event.target.value })} /><Field label="Nội dung thông báo" type="textarea" full value={draft.body} required maxLength={5000} onChange={event => setDraft({ ...draft, body: event.target.value })} /><div className="field field-full"><label>Phòng nhận thông báo</label><p className="form-note">{targeted?'Chỉ gửi cho phòng có trong bản nháp. Để đổi người nhận, hãy soạn lại.':'Không chọn phòng nghĩa là gửi toàn bộ cơ sở đã chọn.'}</p><div className="ai-room-choices">{roomChoices.map(room => <label className="inline" key={room.id}><input type="checkbox" disabled={targeted} checked={draftRooms.includes(room.id)} onChange={event => setDraftRooms(previous => event.target.checked ? [...previous, room.id] : previous.filter(id => id !== room.id))} />Phòng {room.code}</label>)}</div></div></div><div className="callout"><ShieldCheck size={18} /><p>Kiểm tra nội dung và người nhận. Chỉ khi bạn nhấn xác nhận, thông báo mới được gửi.</p></div><div className="form-actions"><button className="btn" type="button" disabled={sending} onClick={() => setDraft(null)}>Hủy</button><button className="btn btn-success" disabled={sending || !canSend}>Xác nhận gửi thông báo</button></div></form></Modal>}</div>;
}
