import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import { reloadOnUpdate } from './ui/autoReload';
import { COMPACT } from './ui/compact';
import './ui/styles.css';

reloadOnUpdate(COMPACT);

const root = document.getElementById('root');
if (!root) throw new Error('#root missing');
createRoot(root).render(<StrictMode><App /></StrictMode>);
