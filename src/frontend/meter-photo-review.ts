import type { Block, Symbol as OcrSymbol } from 'tesseract.js';

// This is a legibility check only. Discard the text, including any proposed reading.
function readableLine(symbols: OcrSymbol[], width: number, height: number) {
  const text = symbols.map(symbol => symbol.text).join('').replace(/\s/g, '');
  // A small superscript ³ may be omitted or read as °. Never count it as another wheel.
  const row = /^(\d+(?:[.,]\d+)?)(?:kW\.?h|m[³3°]?)?$/i.exec(text);
  if (!row) return false;
  const count = row[1].replace(/[.,]/g, '').length;
  if (count < 3 || count > 12) return false;

  const digits = symbols.filter(s => /^\d$/.test(s.text)).slice(0, count);
  if (digits.length !== count) return false;
  const span = digits[count-1].bbox.x1 - digits[0].bbox.x0;
  if (span < width * .18) return false;
  return digits.every(({bbox: b, confidence}, index) => {
    const h = b.y1 - b.y0;
    const gap = index ? b.x0 - digits[index-1].bbox.x1 : 0;
    return b.x0 > 0 && b.x1 < width && b.y0 > 0 && b.y1 < height &&
      h >= height * .12 && confidence >= 40 && gap <= h * 1.5;
  });
}

export function hasCounterRow(blocks: Block[] | null, width: number, height: number) {
  return !!blocks?.some(block => block.paragraphs.some(paragraph =>
    paragraph.lines.some(line => readableLine(line.words.flatMap(word => word.symbols), width, height))));
}

export async function readCounterRow(canvas: HTMLCanvasElement, signal: AbortSignal) {
  const unavailable = new Error('Chưa mở được bộ đọc ảnh. Kiểm tra kết nối hoặc chọn ảnh có sẵn.');
  const { createWorker, OEM, PSM } = await import('tesseract.js').catch(() => { throw unavailable; });
  signal.throwIfAborted();
  let cancel!: () => void;
  const interrupted = new Promise<never>((_, reject) => { cancel = () => reject(unavailable); });
  // Reuse Trozy's local assets. No captured data goes to an OCR service.
  const loading = createWorker('vie', OEM.LSTM_ONLY, {
    workerPath: '/contract-ocr/worker.min.js', corePath: '/contract-ocr/tesseract-core-lstm.js',
    langPath: '/contract-ocr', workerBlobURL: false, cacheMethod: 'none', errorHandler: cancel,
  });
  const timeout = globalThis.setTimeout(cancel, 20000);
  signal.addEventListener('abort', cancel, { once: true });
  try {
    const worker = await Promise.race([loading, interrupted]);
    // A secondary layout handles a unit or label printed above the wheels.
    for (const mode of [PSM.SINGLE_LINE, PSM.SPARSE_TEXT]) {
      await Promise.race([worker.setParameters({ tessedit_pageseg_mode: mode }), interrupted]);
      const { data } = await Promise.race([worker.recognize(canvas, {}, { blocks: true }), interrupted]);
      if (hasCounterRow(data.blocks, canvas.width, canvas.height)) return true;
    }
    return false;
  } catch {
    throw unavailable;
  } finally {
    signal.removeEventListener('abort', cancel);
    globalThis.clearTimeout(timeout);
    void loading.then(worker => worker.terminate()).catch(() => {});
  }
}
