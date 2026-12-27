import React from 'react';
import { IconCheck, IconX, IconLock } from '../../assets/Icons';
import { IconWrench } from './QcIcons';

export function OutcomeActions({
  onConforme,
  onRetouche,
  onRejete,
  savingOutcome = null,
  disabled = false,
}) {
  const savingConforme = savingOutcome === 'conforme';
  return (
    <div className="qc-actions">
      <div className="qc-actions-grid">
        <button
          type="button"
          className="qc-btn-conforme"
          onClick={onConforme}
          disabled={disabled}
          aria-busy={savingConforme || undefined}
        >
          <span className="qc-action-main">
            <span className="qc-action-icon" aria-hidden="true">
              <IconCheck size={24} strokeWidth={3} />
            </span>
            <span>
              <span className="qc-action-title">CONFORME</span>
              <span className="qc-action-sub">
                {savingConforme ? 'Enregistrement…' : 'Enregistrer · pièce suivante'}
              </span>
            </span>
          </span>
          <span className="qc-action-side" aria-hidden="true">+1</span>
        </button>

        <div className="qc-secondary-actions">
          <button type="button" className="qc-btn-retouche" onClick={onRetouche} disabled={disabled}>
            <span className="qc-action-icon" aria-hidden="true">
              <IconWrench size={20} />
            </span>
            <span>
              <span className="qc-secondary-title">RETOUCHE</span>
              <span className="qc-secondary-sub">Choisir les défauts</span>
            </span>
          </button>

          <button type="button" className="qc-btn-rejete" onClick={onRejete} disabled={disabled}>
            <span className="qc-action-icon" aria-hidden="true">
              <IconX size={20} strokeWidth={2.6} />
            </span>
            <span>
              <span className="qc-secondary-title">REJETÉ</span>
              <span className="qc-secondary-sub">Avec confirmation</span>
            </span>
          </button>
        </div>
      </div>

      <div className="qc-actions-note">
        <IconLock size={14} />
        <span>Rejet tracé dans l&apos;historique.</span>
      </div>
    </div>
  );
}
