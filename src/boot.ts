import './style.css';
import { restore } from './game/store.ts';

void restore().catch(console.error).then(() => import('./main.ts'));
