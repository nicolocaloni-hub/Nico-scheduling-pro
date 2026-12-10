import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
async function boot() {
  const cloud = await import('./services/cloud');
  // Both a password-reset link and OpenRouter come back with ?code=: handle them before the router reads the URL.
  const recovered = await cloud.completePasswordRecovery().catch(() => false);
  if (!recovered) {
    const result = await import('./services/openRouter').then(m => m.completeOpenRouterConnect()).catch(() => 'failed' as const);
    if (result !== 'none') sessionStorage.setItem('nsp_openrouter_result', result);
  }
  // Signed-in users: download projects saved from other devices before the first screen.
  await cloud.startCloud();
}
boot().catch(() => {}).finally(() => {
  root.render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
});
