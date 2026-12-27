import React from 'react';
import { IconCheck, IconAlertTriangle, IconXCircle } from '../../assets/Icons';

/**
 * Region C — Ambidextrous Primary Inspection Controls.
 * Two-tier full-width layout avoids left-hand/right-hand bias:
 *   - Top tier (full width): Dominant one-tap CONFORME
 *   - Bottom tier: Clear RETOUCHE + deliberately restrained REJETÉ (rare, confirmation required)
 */
export function OutcomeControlPad({
  inspectionMode,
  onConforme,
  onRetouche,
  onRejete,
}) {
  const isReinsp = inspectionMode === 'reinspection';

  return (
    <section className="ahmi-region-c" aria-label="Commandes principales de contrôle">
      <button type="button" className="ahmi-conforme-btn" onClick={onConforme}>
        <span className="ahmi-conforme-icon" aria-hidden="true">
          <IconCheck size={34} strokeWidth={3.2} />
        </span>
        <span className="ahmi-conforme-title">CONFORME</span>
        <span className="ahmi-conforme-sub">
          {isReinsp
            ? '1 appui = valider le recontrôle conforme (sortie file retouche)'
            : '1 appui = enregistrer immédiatement la pièce conforme'}
        </span>
      </button>

      <div className="ahmi-secondary-row">
        <button type="button" className="ahmi-retouche-btn" onClick={onRetouche}>
          <IconAlertTriangle size={28} />
          <span className="ahmi-retouche-title">RETOUCHE</span>
          <span className="ahmi-retouche-sub">Sélectionner 1 ou plusieurs défauts</span>
        </button>

        <button type="button" className="ahmi-rejete-btn" onClick={onRejete}>
          <IconXCircle size={26} />
          <span className="ahmi-rejete-title">REJETÉ</span>
          <span className="ahmi-rejete-sub">Cas rare · confirmation requise</span>
        </button>
      </div>
    </section>
  );
}
