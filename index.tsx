import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

// After a release the old files are gone: reload once to get the new ones.
window.addEventListener('vite:preloadError', event => {
  if (Date.now() - Number(sessionStorage.getItem('nsp_chunk_reload') || 0) < 30_000) return;
  sessionStorage.setItem('nsp_chunk_reload', String(Date.now()));
  event.preventDefault();
  window.location.reload();
});

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
async function boot() {
  const params = new URLSearchParams(window.location.search);
  // Guests never download the account code: only a saved session or an email link needs it.
  const needsCloud = !!localStorage.getItem('smartset-auth') || params.has('sb_recovery') || params.has('sb_confirmed');
  const cloud = needsCloud ? await import('./services/cloud') : null;
  // Both a password-reset link and OpenRouter come back with ?code=: handle them before the router reads the URL.
  const recovered = cloud ? await cloud.completePasswordRecovery().catch(() => false) : false;
  if (!recovered) {
    const result = await import('./services/openRouter').then(m => m.completeOpenRouterConnect()).catch(() => 'failed' as const);
    if (result !== 'none') sessionStorage.setItem('nsp_openrouter_result', result);
  }
  // Signed-in users: download projects saved from other devices before the first screen.
  await cloud?.startCloud();
}
boot().catch(() => {}).finally(() => {
  root.render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
});
