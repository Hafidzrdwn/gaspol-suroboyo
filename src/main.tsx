import { render } from 'preact';
import { App } from './ui/App';
import './ui/styles/tokens.css';
import './ui/styles/base.css';

const root = document.getElementById('app');
if (!root) throw new Error('Elemen #app tidak ada di index.html');
render(<App />, root);
