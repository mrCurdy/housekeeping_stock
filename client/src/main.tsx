import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { reloadOnce } from './components/layout/RouteError';
import './styles/index.css';

// Vite: a preloaded chunk is gone (new deploy) → reload once.
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  reloadOnce();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
