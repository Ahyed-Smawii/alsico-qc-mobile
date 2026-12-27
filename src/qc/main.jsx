import React from 'react';
import { createRoot } from 'react-dom/client';
import './qc.css';
import { AlsicoQCApp } from './AlsicoQCApp';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AlsicoQCApp />
  </React.StrictMode>
);
