import React from 'react';
import { createRoot } from 'react-dom/client';
import './atelier-v2-tokens.css';
import './atelier-v2.css';
import { WorkwearAtelierApp } from './WorkwearAtelierApp';

createRoot(document.getElementById('atelier-v2-root')).render(
  <React.StrictMode>
    <WorkwearAtelierApp />
  </React.StrictMode>
);
