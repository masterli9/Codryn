import { calculatePrice } from './price';
export function PriceCard({ total = 100 }: { total?: number }) {
  return <article><h1>Ukázkový produkt</h1><output aria-label="Výsledná cena">{calculatePrice(total)} Kč</output></article>;
}
