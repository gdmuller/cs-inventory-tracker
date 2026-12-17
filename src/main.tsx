import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
// @ts-ignore -- CSS imports are handled by the bundler (for example, Vite)
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
