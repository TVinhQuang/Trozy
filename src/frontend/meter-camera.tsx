import { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, LoaderCircle, X } from 'lucide-react';
import { analyzeMeterPixels, type MeterImageQuality } from '../shared/meter-image-quality.mjs';
import { cameraCounterRectangle, cameraReadiness, inspectMeterCapture, type MeterCaptureRectangle } from './meter-capture-quality';
import { Field } from './ui';

export type MeterGuideBox = { left: number; top: number; width: number; height: number };

export function MeterCamera({ onCapture, disabled = false, utility }: { onCapture: (file: File, rectangle: MeterCaptureRectangle, guideBox?: MeterGuideBox) => void; disabled?: boolean; utility?: 'electric' | 'water' }) {
  const [open, setOpen] = useState(false), [opening, setOpening] = useState(false), [capturing, setCapturing] = useState(false), [error, setError] = useState(''), [quality, setQuality] = useState<MeterImageQuality | null>(null), [ready, setReady] = useState(false), [rowCenter, setRowCenter] = useState(.5), [rowWidth, setRowWidth] = useState(.8), [guide, setGuide] = useState<MeterCaptureRectangle | null>(null), [size, setSize] = useState({ width: 0, height: 0 });
  const video = useRef<HTMLVideoElement>(null), stream = useRef<MediaStream | null>(null), generation = useRef(0), review = useRef<AbortController | null>(null), available = useRef(false), disabledRef = useRef(disabled);
  disabledRef.current = disabled;
  function resetReadiness() { available.current = false; setReady(false); setQuality(null); }
  function stop() {
    generation.current++; stream.current?.getTracks().forEach(track => track.stop()); stream.current = null;
    if (video.current) video.current.srcObject = null;
    available.current = false; review.current?.abort(); review.current = null;
  }
  function close() { stop(); setError(''); setGuide(null); setOpen(false); setOpening(false); setCapturing(false); setReady(false); setQuality(null); }
  useEffect(() => () => stop(), []);
  useEffect(() => { if (disabled) close(); }, [disabled]);
  useEffect(() => { resetReadiness(); }, [rowCenter, rowWidth]);
  useEffect(() => {
    if (!open || opening) return;
    const canvas = document.createElement('canvas');
    const check = () => {
      if (review.current) return;
      const current = video.current;
      if (!current || current.readyState < 2 || current.videoWidth < 1 || current.videoHeight < 1 || !stream.current?.active || document.visibilityState === 'hidden') { resetReadiness(); return; }
      const scale = Math.min(1, 960 / current.videoWidth, 960 / current.videoHeight);
      canvas.width = Math.max(1, Math.round(current.videoWidth * scale)); canvas.height = Math.max(1, Math.round(current.videoHeight * scale));
      const context = canvas.getContext('2d', { willReadFrequently: true }); if (!context) { resetReadiness(); return; }
      try {
        context.drawImage(current, 0, 0, canvas.width, canvas.height);
        const rect = cameraCounterRectangle(canvas.width, canvas.height, rowCenter, rowWidth), pixels = context.getImageData(rect.left, rect.top, rect.width, rect.height);
        const measured = analyzeMeterPixels({ data: pixels.data, width: rect.width, height: rect.height, channels: 4 }, { scope: 'counter' });
        available.current = cameraReadiness(measured);
        setQuality(measured); setReady(available.current); setGuide(rect); setSize({ width: canvas.width, height: canvas.height });
      } catch { resetReadiness(); setError('Chưa đo được chất lượng khung hình. Hãy thử mở lại camera hoặc chọn ảnh có sẵn.'); }
    };
    check();
    const interval = window.setInterval(check, 200);
    const hidden = () => { if (document.visibilityState === 'hidden') { close(); setError('Camera đã tắt khi bạn rời màn hình. Mở lại để chụp tiếp.'); } };
    document.addEventListener('visibilitychange', hidden);
    return () => { window.clearInterval(interval); document.removeEventListener('visibilitychange', hidden); };
  }, [open, opening, rowCenter, rowWidth]);

  async function start() {
    setError(''); resetReadiness();
    if (window.isSecureContext === false || !navigator.mediaDevices?.getUserMedia) { setError('Camera trong web cần HTTPS hoặc localhost và quyền truy cập camera. Bạn vẫn có thể chọn ảnh có sẵn bên dưới.'); return; }
    stop(); const request = generation.current; setOpen(true); setOpening(true);
    try {
      const next = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
      if (request !== generation.current || disabledRef.current) { next.getTracks().forEach(track => track.stop()); return; }
      stream.current = next;
      next.getVideoTracks().forEach(track => track.addEventListener('ended', () => { if (stream.current === next) { close(); setError('Camera đã ngắt kết nối. Bạn có thể mở lại hoặc chọn ảnh có sẵn.'); } }, { once: true }));
      if (video.current) { video.current.srcObject = next; await video.current.play().catch(() => {}); }
    } catch (reason) {
      if (request === generation.current) { stop(); setOpen(false); setOpening(false); setError((reason as Error).name === 'NotAllowedError' ? 'Chưa được cấp quyền camera. Hãy cấp quyền trong trình duyệt hoặc chọn ảnh có sẵn.' : 'Không mở được camera. Kiểm tra thiết bị hoặc chọn ảnh có sẵn.'); }
    } finally { if (request === generation.current) setOpening(false); }
  }

  async function capture() {
    const current = video.current;
    if (!available.current || disabledRef.current || review.current || !current || !stream.current?.active) return;
    const request = generation.current, controller = new AbortController();
    review.current = controller;
    setError(''); setCapturing(true); available.current = false; setReady(false);
    try {
      const scale = Math.min(1, 1920 / current.videoWidth, 1920 / current.videoHeight), canvas = document.createElement('canvas');
      canvas.width = Math.round(current.videoWidth * scale); canvas.height = Math.round(current.videoHeight * scale);
      const context = canvas.getContext('2d', { willReadFrequently: true }); if (!context) throw Error('Thiết bị chưa hỗ trợ chụp ảnh.');
      context.drawImage(current, 0, 0, canvas.width, canvas.height);
      const rectangle = cameraCounterRectangle(canvas.width, canvas.height, rowCenter, rowWidth);
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(Error('Không tạo được ảnh chụp.')), 'image/jpeg', .94));
      if (request !== generation.current || disabledRef.current) return;
      if (blob.size > 5 * 1024 * 1024) throw Error('Ảnh chụp vượt quá 5 MB. Hãy giảm độ phân giải camera.');
      await inspectMeterCapture(blob, rectangle, controller.signal);
      if (controller.signal.aborted || disabledRef.current || request !== generation.current) return;
      const guideBox: MeterGuideBox = {
        left: Number((rectangle.left / canvas.width).toFixed(4)),
        top: Number((rectangle.top / canvas.height).toFixed(4)),
        width: Number((rectangle.width / canvas.width).toFixed(4)),
        height: Number((rectangle.height / canvas.height).toFixed(4)),
      };
      onCapture(new File([blob], `cong-to-${Date.now()}.jpg`, { type: 'image/jpeg' }), rectangle, guideBox); setError('');
    } catch (reason) { if (request === generation.current) setError('Cần chụp lại. ' + (reason as Error).message); }
    finally { if (request === generation.current) { review.current = null; setCapturing(false); resetReadiness(); } }
  }

  const tip = utility === 'electric'
    ? 'Mẹo: Giữ máy ngang tầm công tơ điện, cách 15–30 cm để thấy rõ chữ kWh, toàn bộ dãy số và khung đỏ phần lẻ. Tránh đèn flash chiếu thẳng mặt kính.'
    : utility === 'water'
      ? 'Mẹo: Lau nhẹ mặt kính đồng hồ nước nếu đọng hơi, chụp thẳng góc cách 15–25 cm để thấy đủ các bánh số đen và bánh đỏ (m³).'
      : 'Mẹo: Chụp ngang tầm đồng hồ, đủ sáng để thấy rõ từng chữ số. Chủ nhà sẽ đối chiếu ảnh để xác minh chỉ số.';

  return <section className="meter-camera" aria-label="Chụp ảnh công tơ có kiểm tra độ nét">
    {!open ? <button type="button" className="btn" disabled={disabled} onClick={start}><Camera size={17} />Mở camera để chụp</button> : <>
      <div className="toolbar"><b>Đặt trọn dãy số vào khung. Chụp khi khung xanh.</b><button type="button" className="icon-button" aria-label="Tắt camera" onClick={close}><X size={18} /></button></div>
      <div className="meter-camera-stage"><video ref={video} autoPlay muted playsInline aria-label="Camera công tơ trực tiếp" />{guide && size.width > 0 && <svg viewBox={`0 0 ${size.width} ${size.height}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true"><rect x={guide.left} y={guide.top} width={guide.width} height={guide.height} className={ready ? 'ready' : ''} /></svg>}</div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div role="status" className={`meter-camera-status ${ready ? 'ready' : ''}`}>
        {opening || capturing ? <><LoaderCircle size={16} className="spin" />{opening ? 'Đang mở camera…' : 'Đang đọc lại dãy số trên ảnh…'}</>
          : ready ? <><CheckCircle2 size={16} />{error ? 'Khung hiện tại đủ nét để chụp lại.' : 'Ảnh đủ nét. Bạn có thể chụp ngay.'}</>
          : quality?.status === 'retake' ? quality.reasons[0] : 'Đang kiểm tra độ nét…'}
      </div>
      <button type="button" className="btn btn-primary" disabled={disabled || opening || capturing || !ready} onClick={capture}>
        <Camera size={17} />{capturing ? 'Đang kiểm tra ảnh…' : error ? 'Chụp lại' : 'Chụp ảnh đủ nét'}
      </button>
      <div className="form-grid"><Field label="Vị trí hàng số (lên/xuống)" type="range" disabled={capturing} min={.15} max={.85} step={.01} value={rowCenter} onChange={event => setRowCenter(Number(event.target.value))} /><Field label="Chiều rộng khung số" type="range" disabled={capturing} min={.45} max={.95} step={.01} value={rowWidth} onChange={event => setRowWidth(Number(event.target.value))} /></div>
      <p className="form-note">{tip}</p>
    </>}
    {!open && error && <p className="form-error" role="alert">{error}</p>}
  </section>;
}
