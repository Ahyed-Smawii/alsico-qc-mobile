import React from 'react';
import { IconUndo } from '../../assets/Icons';

/**
 * Operational Status Strip + Always-accessible Undo control.
 */
export function FeedbackUndoBar({ lastAction, canUndo, onUndo }) {
  const tone = lastAction ? lastAction.tone : 'neutral';
  const text = lastAction
    ? lastAction.message
    : 'Prêt pour le contrôle — appuyez sur CONFORME, RETOUCHE ou REJETÉ.';
  const time = lastAction ? lastAction.time : '';

  return (
    <div className="ahmi-feedback-row">
      <div className={`ahmi-feedback-strip ${tone}`} role="status" aria-live="polite">
        <span className="ahmi-feedback-text">{text}</span>
        {time && <span className="ahmi-feedback-time ahmi-mono">{time}</span>}
      </div>

      <button
        type="button"
        className="ahmi-undo-btn"
        onClick={onUndo}
        disabled={!canUndo}
        aria-label="Annuler la dernière action enregistrée"
      >
        <IconUndo size={18} />
        <span>Annuler la dernière action</span>
      </button>
    </div>
  );
}
