import { expect, it, vi } from 'vitest';
import { createGeminiClient } from '../../src/ai/gemini.mjs';

const meter = { utility: 'water', mime: 'image/png', bytes: Buffer.from('fixture'), width: 300, height: 100 };
const clear = { readable: true, uncertain: false, reading: 123, unit: 'm3', reason: 'Đủ phần nguyên' };

function visionFixture(data) {
  const fetchImpl = vi.fn(async () => Response.json({
    candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(data) }] } }],
  }));
  return { client: createGeminiClient({ env: () => ({ GEMINI_API_KEY: 'fixture', GEMINI_MODELS: 'm1' }), fetchImpl }), fetchImpl };
}

it.each([
  ['water', 'm3', 0], ['electric', 'kWh', 999999999],
])('UC28 · giữ phần nguyên ở biên cho %s', async (utility, unit, reading) => {
  const { client } = visionFixture({ ...clear, unit, reading });
  const proposal = await client.geminiVisionMeter({ ...meter, utility });
  expect(proposal).toMatchObject({ status: 'ready', reading: { unit, integerValue: reading, fractionalDigits: '' } });
});

it.each([
  { readable: false }, { uncertain: true }, { uncertain: undefined }, { uncertain: 'false' },
  { unit: 'kWh' }, { reading: 123.5 }, { reading: -1 }, { reading: 1000000000 }, { reading: '123' },
])('UC28 · dữ liệu mô hình thiếu căn cứ phải chuyển chủ trọ xem lại (%j)', async override => {
  const { client } = visionFixture({ ...clear, ...override });
  const proposal = await client.geminiVisionMeter(meter);
  expect(proposal).toMatchObject({ status: 'needs_review', reading: null, confidence: 0 });
  expect(proposal.warnings.length).toBeGreaterThan(0);
});

it.each([
  [{ bytes: Buffer.alloc(0) }, 400], [{ mime: 'image/gif' }, 415], [{ utility: 'other' }, 400],
])('UC28 · đầu vào sai bị chặn trước khi gọi mô hình (%#)', async (override, status) => {
  const { client, fetchImpl } = visionFixture(clear);
  await expect(client.geminiVisionMeter({ ...meter, ...override })).rejects.toMatchObject({ code: 'request', status });
  expect(fetchImpl).not.toHaveBeenCalled();
});
