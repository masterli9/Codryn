import { expect, test } from 'vitest';
import { calculatePrice } from './price';
test('základní cena', () => { expect(calculatePrice(100)).toBe(100); expect(calculatePrice(0)).toBe(0); });
