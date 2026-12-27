import React from 'react';

export function FilterChip({ active = false, tab = false, children, onClick }) {
  return (
    <button
      type="button"
      className={`filter-chip ${tab ? 'tab' : ''} ${active ? 'active' : ''}`}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
