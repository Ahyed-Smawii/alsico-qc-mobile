import React from 'react';
import { createRoot } from 'react-dom/client';
import './textile-tokens.css';
import './textile-hmi.css';
import { TextileInspectionApp } from './TextileInspectionApp';

createRoot(document.getElementById('textile-root')).render(
  <React.StrictMode>
    <TextileInspectionApp />
  </React.StrictMode>
);
