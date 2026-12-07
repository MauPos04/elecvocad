import './theme';
import { applyBrandIcons } from './brand';
applyBrandIcons();
import './styles/fonts.css';
import './styles/main.css';
import './styles/v2.css';
import wasmUrl from '../vendor/manifold-3d/manifold.wasm?url';
import { initCsg } from './core/csg';
import { App } from './ui/app';
import { mountCircuits } from './circuits';

// Circuit workspace + [3D | Circuito] switch; registers its project section before the app restores the autosave.
const circuits = mountCircuits();
const root = document.getElementById('app');
if (!root) throw new Error('Missing #app root');
root.textContent = '…';
// Load the WASM boolean engine first so every CSG result is watertight; the app still works if it fails.
void initCsg(() => wasmUrl).finally(() => {
  root.textContent = '';
  new App(root);
  circuits.seedWelcome();
});
