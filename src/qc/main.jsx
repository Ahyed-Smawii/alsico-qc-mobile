import React from 'react';
import { createRoot } from 'react-dom/client';
import './qc.css';
import { AlsicoQCApp } from './AlsicoQCApp';
import { CloudSyncBar } from './sync/CloudSyncBar.jsx';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <CloudSyncBar />
    <AlsicoQCApp />
  </React.StrictMode>
);
