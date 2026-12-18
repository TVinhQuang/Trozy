import { readCounterRow } from './meter-photo-review';
import { analyzeMeterPixels, type MeterImageQuality } from '../shared/meter-image-quality.mjs';

export type MeterCaptureRectangle = { left: number; top: number; width: number; height: number };
/** Keep the complete row and its printed scale in the guide. Geometry never infers a digit. */
export function cameraCounterRectangle(width: number, height: number, rowCenter = .5, rowWidth = .8): MeterCaptureRectangle {
  const w = Math.max(1, Math.round(width * Math.max(.45, Math.min(.95, rowWidth))));
  const h = Math.max(1, Math.min(height, Math.round(w / 3.2)));
  return { left: Math.max(0, Math.round((width - w) / 2)), top: Math.max(0, Math.min(height - h, Math.round(height * rowCenter - h / 2))), width: w, height: h };
}

/** Camera motion is irrelevant once the current guide is sharp and readable. */
export function cameraReadiness(quality: MeterImageQuality): boolean {
  return quality.scope === 'counter' && quality.status === 'pass' && quality.canSubmit;
}

/** Reopen the actual JPEG. Only the guide crop is used for the on-device check. */
export async function inspectMeterCapture(blob: Blob, rect: MeterCaptureRectangle, signal: AbortSignal) {
  const bitmap = await createImageBitmap(blob).catch(() => { throw Error('Không đọc được ảnh vừa chụp.'); });
  const canvas = document.createElement('canvas');
  try {
    signal.throwIfAborted();
    const scale = Math.min(1, 960 / Math.max(bitmap.width, bitmap.height));
    const width = canvas.width = Math.round(rect.width * scale);
    const height = canvas.height = Math.round(rect.height * scale);
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw Error('Không mở được ảnh để kiểm tra.');
    context.drawImage(bitmap, rect.left, rect.top, rect.width, rect.height, 0, 0, width, height);
    const pixels = context.getImageData(0, 0, width, height);
    const quality = analyzeMeterPixels({ data: pixels.data, width, height }, { scope: 'counter' });
    if (!cameraReadiness(quality)) throw Error(quality.reasons[0]);
  } finally { bitmap.close(); }

  const readable = await readCounterRow(canvas, signal);
  if (!readable) throw Error('Chưa đọc rõ dãy số. Đặt trọn hàng số vào khung, tránh lóa và đừng cắt hai đầu.');
}
