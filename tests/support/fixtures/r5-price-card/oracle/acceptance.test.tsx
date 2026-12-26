import { expect, test } from 'vitest';
import { calculatePrice } from './price';
test.each([[100, true, 90], [100, false, 100], [0, true, 0], [0, false, 0], [105, true, 95]] as const)('cena %s, sleva %s → %s', (total, enabled, expected) => { expect(calculatePrice(total, enabled)).toBe(expected); });
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { PriceCard } from './PriceCard';
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
test.each([[100, '100 Kč', '90 Kč'], [0, '0 Kč', '0 Kč'], [105, '105 Kč', '95 Kč']])('přepnutí a návrat ceny %s', async (total, original, discounted) => {
  const host = document.createElement('div'); const root = createRoot(host);
  try {
    await act(async () => root.render(<PriceCard total={total} />));
    const input = host.querySelector('input');
    if (!input) throw new Error('Missing discount checkbox');
    expect(input.type).toBe('checkbox'); expect(input?.checked).toBe(false);
    expect(host.querySelector('label')?.textContent).toBe('Sleva 10 %');
    expect(host.querySelector('output')?.textContent).toBe(original);
    await act(async () => input.click()); expect(input?.checked).toBe(true); expect(host.querySelector('output')?.textContent).toBe(discounted);
    await act(async () => input.click()); expect(input?.checked).toBe(false); expect(host.querySelector('output')?.textContent).toBe(original);
  } finally { await act(async () => root.unmount()); }
});
