import React from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/global.css';
import App from './App';
import { CloudSyncBar } from './qc/sync/CloudSyncBar.jsx';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <CloudSyncBar />
    <App />
  </React.StrictMode>
);
