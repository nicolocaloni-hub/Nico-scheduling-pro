import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
// Coming back from OpenRouter (?code=...): exchange the code before the router reads the URL.
import('./services/openRouter').then(m => m.completeOpenRouterConnect()).catch(() => 'failed' as const)
  .then(result => {
    if (result !== 'none') sessionStorage.setItem('nsp_openrouter_result', result);
    root.render(
      <React.StrictMode>
        <App />
      </React.StrictMode>
    );
  });
