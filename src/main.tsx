import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

const root = document.getElementById('root')!;
// Guide lines over both base bodies; loaded only when asked for
if (new URLSearchParams(location.search).get('debug') === 'proporsi') void import('./debug/ProportionView').then((m) => m.mountProportionView(root));
else createRoot(root).render(<App />);
