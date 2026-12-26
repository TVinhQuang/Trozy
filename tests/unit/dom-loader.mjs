import { vi } from 'vitest';

// Each standalone regression installs a fresh DOM before importing React.
// Use Vitest's module graph here so its V8 report can map TSX to source.
vi.mock('vite', () => {
  const modules = import.meta.glob('/src/frontend/**/*.{ts,tsx}');
  return { createServer: async () => ({
    ssrLoadModule: path => modules[path](),
    close: async () => {},
  }) };
});

// The standalone AI interaction test uses the same fixed text fixture.
vi.mock('../../src/frontend/contract-ocr.ts', () => ({ readContractPage: async () => 'Hợp đồng thuê phòng: 101' }));
