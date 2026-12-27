import React from 'react';
import { IconAlertTriangle, IconRefresh } from '../../assets/Icons';

export function BootScreen({ status, message, onRetry }) {
  const isError = status === 'error';
  return (
    <div className="qc-app qc-boot">
      <div
        className={`qc-boot-card ${isError ? 'error' : ''}`}
        role={isError ? 'alert' : 'status'}
        aria-live="polite"
      >
        <div className="qc-boot-badge" aria-hidden="true">A</div>
        <div className="qc-boot-brand">
          ALSICO <span>QC</span>
        </div>
        {isError ? (
          <>
            <div className="qc-boot-eyebrow">
              <IconAlertTriangle size={16} />
              <span>STOCKAGE LOCAL INDISPONIBLE</span>
            </div>
            <p className="qc-boot-text">{message}</p>
            <button type="button" className="qc-boot-retry" onClick={onRetry}>
              <IconRefresh size={16} />
              <span>Réessayer</span>
            </button>
          </>
        ) : (
          <>
            <div className="qc-boot-spinner" aria-hidden="true" />
            <p className="qc-boot-text">Chargement des données locales…</p>
          </>
        )}
      </div>
    </div>
  );
}
