import React from 'react';

export function StatusBadge({ variant = 'muted', dot = true, children }) {
  return (
    <span className={`status-badge ${variant}`}>
      {dot && <span className="dot" aria-hidden="true" />}
      {children}
    </span>
  );
}
