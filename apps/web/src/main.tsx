// SPDX-License-Identifier: AGPL-3.0-only
import '@fontsource-variable/inter';
import './styles/tokens.css';
import './styles/base.css';
import './ui/ui.css';
import './app/shell.css';
import './features/features.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App.tsx';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
