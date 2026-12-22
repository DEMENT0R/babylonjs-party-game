import './../styles.css';
import { PhoneApp } from './app';

const root = document.getElementById('app');
if (root) {
  new PhoneApp(root).start();
}
