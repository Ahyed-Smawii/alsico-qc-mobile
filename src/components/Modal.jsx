import React from 'react';
import { IconX } from '../assets/Icons';

export function Modal({ open, onClose, title, subtitle, badge, footer, children, maxWidth = 900 }) {
  if (!open) return null;
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div
        className="modal-panel"
        style={{ maxWidth }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <h2 style={{ fontSize: 19, fontWeight: 700, color: '#FFFFFF' }}>{title}</h2>
              {badge}
            </div>
            {subtitle && <div style={{ fontSize: 12.5, color: '#7C8EA5', marginTop: 3 }}>{subtitle}</div>}
          </div>
          <button
            type="button"
            className="icon-circle-btn"
            onClick={onClose}
            aria-label="Fermer"
          >
            <IconX size={18} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>
  );
}
