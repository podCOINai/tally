import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Fonts are bundled, so no request leaves the site. Latin only, to keep the download small.
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/poppins/latin-600.css';
import '@fontsource/poppins/latin-700.css';
import './styles.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Offline play after the first visit.
// Only on TallyJibe's own sites; previews elsewhere may not allow a service worker.
const ownSite = /(^|\.)tallyjibe\.(app|com)$|\.workers\.dev$|^localhost$|^127\.0\.0\.1$/.test(window.location.hostname);
if ('serviceWorker' in navigator && import.meta.env.PROD && ownSite) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      /* offline support is optional */
    });
  });
}
