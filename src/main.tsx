import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/gochi-hand';
import '@fontsource/patrick-hand';
import App from './App';

const css = document.createElement('style');
css.textContent = '*{box-sizing:border-box;min-width:0}html,body{margin:0;height:100%;color-scheme:light}button:focus-visible,input:focus-visible,a:focus-visible{outline:3px solid #2F72F5;outline-offset:2px}';
document.head.appendChild(css);
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
