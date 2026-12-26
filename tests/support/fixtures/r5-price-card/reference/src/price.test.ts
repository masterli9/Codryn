import { expect, test } from 'vitest';
import { calculatePrice } from './price';
test.each([[100, true, 90], [100, false, 100], [0, true, 0], [0, false, 0], [105, true, 95]] as const)('cena %s, sleva %s → %s', (total, enabled, expected) => { expect(calculatePrice(total, enabled)).toBe(expected); });
