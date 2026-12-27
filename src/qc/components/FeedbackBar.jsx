import React from 'react';
import { IconCheck, IconX, IconUndo } from '../../assets/Icons';
import { IconWrench, IconInfo, IconArrowRight } from './QcIcons';
import { formatEventSentence } from '../utils/inspection';

function FeedbackIcon({ tone }) {
  if (tone === 'retouche') return <IconWrench size={15} />;
  if (tone === 'rejete') return <IconX size={16} strokeWidth={2.8} />;
  if (tone === 'neutral') return <IconInfo size={16} />;
  return <IconCheck size={16} strokeWidth={3} />;
}

export function FeedbackBar({
  lastAction,
  undoNotice,
  restoredNotice = false,
  canUndo,
  onUndo,
  onOpenHistory,
  busy = false,
  undoBusy = false,
}) {
  const hasAction = Boolean(lastAction);
  const tone = !hasAction || undoNotice || restoredNotice ? 'neutral' : lastAction.outcome;
  const sentence = hasAction ? formatEventSentence(lastAction) : null;
  const prefix = undoNotice
    ? 'Action annulée — dernier événement : '
    : restoredNotice
      ? 'Session restaurée — dernière action : '
      : 'Dernière action : ';
  const emptyText = undoNotice
    ? 'Action annulée — cette session ne contient plus de pièce.'
    : 'Aucune pièce enregistrée dans cette session.';

  return (
    <div className={`qc-feedback ${tone}`} role="status" aria-live="polite">
      <div className="qc-feedback-left">
        <span className="qc-feedback-icon" aria-hidden="true">
          <FeedbackIcon tone={tone} />
        </span>
        <span className="qc-feedback-text">
          {hasAction ? (
            <>
              {prefix}
              {sentence.prefix}
              <strong>{sentence.outcome}</strong>
              {sentence.suffix}
            </>
          ) : (
            emptyText
          )}
        </span>
      </div>

      <div className="qc-feedback-actions">
        <button
          type="button"
          className="qc-btn-undo"
          onClick={onUndo}
          disabled={!canUndo || busy}
          aria-busy={undoBusy || undefined}
        >
          <IconUndo size={15} />
          <span>{undoBusy ? 'Annulation…' : 'Annuler'}</span>
        </button>
        <button
          type="button"
          className="qc-link-history"
          onClick={onOpenHistory}
          disabled={busy}
        >
          <span>Historique</span>
          <IconArrowRight size={15} />
        </button>
      </div>
    </div>
  );
}
