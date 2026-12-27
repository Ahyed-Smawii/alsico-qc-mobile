import React from 'react';
import { computeStats } from '../utils/inspection';

export function InspectionCounters({ counts, occurrences, mode }) {
  const stats = computeStats(counts, occurrences);
  const piecesLabel = stats.defectivePieces > 1 ? 'pièces' : 'pièce';

  return (
    <section className="qc-counters" aria-label="Quantités de la session">
      <div className="qc-counter-main">
        <div className="qc-counter-label">
          QUANTITÉ CONTRÔLÉE
          {mode === 'reinspection' && <span className="qc-mode-chip">Recontrôle</span>}
        </div>
        <div className="qc-counter-value">{stats.controlled}</div>
        <div className="qc-counter-formula">
          = {counts.conforme} + {counts.retouche} + {counts.rejete}
        </div>
      </div>

      <div className="qc-counter-divider" aria-hidden="true" />

      <div className="qc-counter-outcomes">
        <div className="qc-outcome-stat">
          <span className="qc-outcome-name">Conforme</span>
          <span className="qc-outcome-line">
            <span className="qc-outcome-dot ok" aria-hidden="true" />
            <span className="qc-outcome-number ok">{counts.conforme}</span>
          </span>
        </div>
        <div className="qc-outcome-stat">
          <span className="qc-outcome-name">Retouche</span>
          <span className="qc-outcome-line">
            <span className="qc-outcome-dot warn" aria-hidden="true" />
            <span className="qc-outcome-number warn">{counts.retouche}</span>
          </span>
        </div>
        <div className="qc-outcome-stat">
          <span className="qc-outcome-name">Rejeté</span>
          <span className="qc-outcome-line">
            <span className="qc-outcome-dot err" aria-hidden="true" />
            <span className="qc-outcome-number err">{counts.rejete}</span>
          </span>
        </div>
      </div>

      <div className="qc-counter-divider" aria-hidden="true" />

      <div className="qc-counter-occ">
        <div className="qc-occ-label">Occurrences de défauts</div>
        <div className="qc-occ-value">
          <strong>{stats.totalOccurrences}</strong> sur {stats.defectivePieces} {piecesLabel}
        </div>
        <div className="qc-occ-note">≠ pièces défectueuses</div>
      </div>

      <div className="qc-counter-rate">
        <div className="qc-rate-label">Taux de conformité</div>
        <div className="qc-rate-value">
          {stats.conformity === null ? '—' : `${stats.conformity.toFixed(1)} %`}
        </div>
      </div>
    </section>
  );
}
