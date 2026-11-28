import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { applySavedTheme } from './lib/theme';
import './styles/tokens.css';
import './styles/app.css';
import './styles/admin.css';
import './styles/calm.css';

applySavedTheme();
// Trial look (styles/calm.css), only in builds made with VITE_LOOK=calm.
if (import.meta.env.VITE_LOOK === 'calm') document.documentElement.dataset.look = 'calm';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
