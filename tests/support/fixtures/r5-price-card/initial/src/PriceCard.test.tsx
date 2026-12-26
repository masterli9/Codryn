import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, test } from 'vitest';
import { PriceCard } from './PriceCard';
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
test('vykreslí základní cenu', async () => {
  const host = document.createElement('div'); const root = createRoot(host);
  try { await act(async () => root.render(<PriceCard />)); expect(host.querySelector('output')?.textContent).toBe('100 Kč'); }
  finally { await act(async () => root.unmount()); }
});
