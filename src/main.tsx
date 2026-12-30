import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

const root = document.getElementById('root')!;
// Guide lines over both base bodies; loaded only when asked for
const debug = new URLSearchParams(location.search).get('debug');
if (debug === 'proporsi') void import('./debug/ProportionView').then((m) => m.mountProportionView(root));
else if (debug === 'rakyat') void import('./debug/PopulationView').then((m) => m.mountPopulationView(root));
else if (debug === 'pameran') void import('./debug/ShowcaseView').then((m) => m.mountShowcase(root));
else createRoot(root).render(<App />);
