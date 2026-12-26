import { createRoot } from 'react-dom/client';
import { PriceCard } from './PriceCard';
import './style.css';
const container = document.getElementById('root');
if (!container) throw new Error('Missing root container');
createRoot(container).render(<PriceCard />);
