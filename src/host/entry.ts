import './../styles.css';
import { HostApp } from './app';

const root = document.getElementById('app');
const canvas = document.getElementById('game-canvas');

if (root && canvas instanceof HTMLCanvasElement) {
  const app = new HostApp(root, canvas);
  app.start().catch((err) => {
    console.error('[host] fatal', err);
    root.textContent = String(err);
  });
}
