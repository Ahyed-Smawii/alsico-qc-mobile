import React from 'react';
import { createRoot } from 'react-dom/client';
import './atelier-tokens.css';
import './atelier-hmi.css';
import { AtelierInspectionPreview } from './AtelierInspectionPreview';

createRoot(document.getElementById('atelier-root')).render(
  <React.StrictMode>
    <AtelierInspectionPreview />
  </React.StrictMode>
);
