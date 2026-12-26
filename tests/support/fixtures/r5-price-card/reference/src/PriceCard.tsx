import { useState } from 'react';
import { calculatePrice } from './price';
export function PriceCard({ total = 100 }: { total?: number }) {
  const [discountEnabled, setDiscountEnabled] = useState(false);
  return <article><h1>Ukázkový produkt</h1><output aria-label="Výsledná cena">{calculatePrice(total, discountEnabled)} Kč</output><label><input type="checkbox" checked={discountEnabled} onChange={(event) => setDiscountEnabled(event.target.checked)} />Sleva 10 %</label></article>;
}
