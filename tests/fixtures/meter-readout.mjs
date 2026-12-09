import { meterReaderModelDigests } from '../../src/ai/meter-reader.mjs';

export const corners = [[0.1, 0.2], [0.9, 0.2], [0.9, 0.8], [0.1, 0.8]];

// Synthetic observations at the inference boundary. Validation and persistence use production code.
export function ready(input) {
  const { digits, decimals } = input.profile || { digits: 6, decimals: 1 };
  const integerDigits = '13010'.padStart(digits - decimals, '0');
  const fractionalDigits = '4'.repeat(decimals);
  const text = integerDigits + fractionalDigits;
  const electric = input.utility === 'electric', guided = input.mode === 'read', confidence = 0.91;
  const result = {
    width: 240, height: 90, status: 'ready', confidence, warnings: [],
    model: electric ? 'paddleocr-ppocrv6' : 'wheels-v2', engine: electric ? 'paddleocr' : 'visionstate',
    modelDigest: meterReaderModelDigests(input.utility).modelDigest,
    config: { digits, decimals, corners }, profileSource: input.profile ? 'confirmed' : 'image', configNeedsConfirmation: false,
    quality: { canRead: true, checks: { resolution: true, exposure: true, contrast: true, sharpness: true },
      metrics: { width: 200, height: 60, cellWidth: 33, meanLuma: 120, contrast: 50, edgeEnergy: 150 } },
    reading: { digits: text, integerDigits, fractionalDigits, displayText: integerDigits + (decimals ? '.' + fractionalDigits : ''),
      integerValue: Number(integerDigits), unit: electric ? 'kWh' : 'm3' },
    cells: [],
  };
  if (electric) {
    result.ocrEvidence = { scope: guided ? 'owner-region' : 'automatic', selectedObservationIndices: [0, 1], agreement: true,
      observations: [guided ? 'region' : 'full', 'crop'].map(pass => ({ text, confidence, corners, pass })) };
  } else {
    result.cells = Array.from({ length: digits }, (_, index) => ({ index, position: 1, confidence, alternatives: [{ position: 1, confidence }] }));
  }
  if (!input.profile) {
    result.layoutEvidence = { version: 1, source: 'image', method: 'red-suffix', digits, decimals,
      cells: Array.from({ length: digits }, (_, index) => ({ index, redShare: index >= digits - decimals ? 0.25 : 0.001, neutralShare: 0.5 })),
      separatorTexts: [], countSource: electric ? 'ocr-line' : 'detected-wheel-grid', complete: true };
    if (!electric) result.waterEvidence = { agreement: true, observations: [0, 1].map(() => ({ digits: text, corners, confidence })) };
  }
  return result;
}
