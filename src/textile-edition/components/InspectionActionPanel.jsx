import React from 'react';
import { IconCheck, IconAlertTriangle, IconXCircle, IconUndo } from '../../assets/Icons';

/**
 * Region C — Operational Verdict Area.
 * Replaces the giant saturated green/amber/red slabs with a refined, high-contrast
 * Swiss industrial control sheet using restrained semantic tints & structural rails.
 */
export function InspectionActionPanel({
  inspectionMode,
  sessionCounts,
  lastAction,
  canUndo,
  onConforme,
  onRetouche,
  onRejete,
  onUndo,
}) {
  const isReinsp = inspectionMode === 'reinspection';
  const activeSet = isReinsp ? sessionCounts.reinspection : sessionCounts.firstPass;

  return (
    <div className="tx-col">
      <div className="tx-panel-head">
        <span className="tx-section-tag">
          <span className="tx-section-num">01</span>
          Verdict pièce
        </span>
        <span className={`tx-pill-tag ${isReinsp ? 'rework' : 'petrol'}`}>
          {isReinsp ? 'Recontrôle après retouche' : '1er passage · Sortie chaîne'}
        </span>
      </div>

      <section className="tx-actions-surface" aria-label="Enregistrement du résultat d'inspection">
        {/* Dominant, effortless one-tap CONFORME — refined architectural plate */}
        <button type="button" className="tx-verdict-conforme" onClick={onConforme} style={{ flexDirection: 'column', alignItems: 'stretch', justifyContent: 'space-between', padding: '20px 26px 14px' }}>
          <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 20, flex: 1 }}>
            <span className="tx-conforme-main">
              <span className="tx-conforme-emblem" aria-hidden="true">
                <IconCheck size={34} strokeWidth={3.2} />
              </span>
              <span className="tx-conforme-copy">
                <span className="tx-verdict-kicker">Validation rapide · 1 appui</span>
                <span className="tx-verdict-title-lg">CONFORME</span>
                <span className="tx-verdict-desc">
                  {isReinsp
                    ? 'Valide la pièce revenue de retouche et la sort de la file'
                    : 'Enregistre immédiatement la pièce sans ouvrir d’écran'}
                </span>
              </span>
            </span>

            <span className="tx-conforme-cue" aria-hidden="true">
              <span className="tx-conforme-cue-num">{activeSet.conforme}</span>
              <span className="tx-conforme-cue-lbl">+1 pièce</span>
            </span>
          </span>

          <span
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              paddingTop: 10,
              marginTop: 10,
              borderTop: '1px dashed rgba(15, 106, 74, 0.35)',
              fontSize: 12,
              fontWeight: 600,
              color: '#0B533A',
            }}
          >
            <span>Toute la surface verte est active au toucher</span>
            <span className="tx-mono">
              {isReinsp ? `${sessionCounts.reworkPending} en file retouche` : 'Réversible via Annuler'}
            </span>
          </span>
        </button>

        {/* Secondary operational outcomes: RETOUCHE & restrained REJETÉ */}
        <div className="tx-verdict-row">
          <button type="button" className="tx-verdict-retouche" onClick={onRetouche}>
            <div className="tx-sub-verdict-top">
              <span className="tx-sub-icon retouche" aria-hidden="true">
                <IconAlertTriangle size={22} />
              </span>
              <span className="tx-sub-count retouche">{activeSet.retouche}</span>
            </div>
            <div style={{ marginTop: 14 }}>
              <div className="tx-sub-title">RETOUCHE</div>
              <div className="tx-sub-desc">Ouvrir la fiche de sélection multi-défauts</div>
            </div>
          </button>

          <button type="button" className="tx-verdict-rejete" onClick={onRejete}>
            <div className="tx-sub-verdict-top">
              <span className="tx-sub-icon rejete" aria-hidden="true">
                <IconXCircle size={22} />
              </span>
              <span className="tx-sub-count rejete">{activeSet.rejete}</span>
            </div>
            <div style={{ marginTop: 14 }}>
              <div className="tx-sub-title">REJETÉ</div>
              <span className="tx-rare-flag">Cas rare · confirm. requise</span>
            </div>
          </button>
        </div>

        {/* Calm inline feedback + unobtrusive Undo */}
        <div className="tx-action-status">
          <div className="tx-last-feedback" role="status" aria-live="polite">
            <span className={`tx-status-dot ${lastAction?.tone || ''}`} aria-hidden="true" />
            <span className="tx-last-text">
              {lastAction ? lastAction.message : 'Prêt pour le contrôle de la pièce suivante.'}
            </span>
            {lastAction?.time && <span className="tx-last-time">{lastAction.time}</span>}
          </div>

          <button
            type="button"
            className="tx-undo-btn"
            onClick={onUndo}
            disabled={!canUndo}
            aria-label="Annuler la dernière action"
          >
            <IconUndo size={16} />
            <span>Annuler</span>
          </button>
        </div>
      </section>
    </div>
  );
}
