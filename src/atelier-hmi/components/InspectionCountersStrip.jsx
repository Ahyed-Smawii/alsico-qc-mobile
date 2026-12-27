import React from 'react';

/**
 * Region B — Compact Inspection Counters Strip.
 * Strictly separates garment-level metrics (4 left plates) from defect occurrences (right plate).
 */
export function InspectionCountersStrip({ sessionCounts }) {
  const fp = sessionCounts.firstPass;
  const ri = sessionCounts.reinspection;
  const totalFP = fp.conforme + fp.retouche + fp.rejete;
  const totalRI = ri.conforme + ri.retouche + ri.rejete;
  const totalDefects = Object.values(sessionCounts.defectOccurrences).reduce((a, b) => a + b, 0);

  return (
    <section className="ahmi-counters-grid" aria-label="Compteurs d'inspection en direct">
      <div className="ahmi-counter-plate">
        <div className="ahmi-counter-meta">
          <span className="ahmi-counter-label">Contrôlées</span>
          <span className="ahmi-counter-sub">+{totalRI} recontrôle(s)</span>
        </div>
        <span className="ahmi-counter-val ahmi-mono">{totalFP}</span>
      </div>

      <div className="ahmi-counter-plate conforme">
        <div className="ahmi-counter-meta">
          <span className="ahmi-counter-label">Conformes</span>
          <span className="ahmi-counter-sub">+{ri.conforme} après ret.</span>
        </div>
        <span className="ahmi-counter-val ahmi-mono">{fp.conforme}</span>
      </div>

      <div className="ahmi-counter-plate retouche">
        <div className="ahmi-counter-meta">
          <span className="ahmi-counter-label">Retouche</span>
          <span className="ahmi-counter-sub">{sessionCounts.reworkPending} à recontrôler</span>
        </div>
        <span className="ahmi-counter-val ahmi-mono">{fp.retouche}</span>
      </div>

      <div className="ahmi-counter-plate rejete">
        <div className="ahmi-counter-meta">
          <span className="ahmi-counter-label">Rejetées</span>
          <span className="ahmi-counter-sub">+{ri.rejete} en recont.</span>
        </div>
        <span className="ahmi-counter-val ahmi-mono">{fp.rejete}</span>
      </div>

      <div className="ahmi-counter-divider" aria-hidden="true">|</div>

      <div className="ahmi-counter-plate defauts">
        <div className="ahmi-counter-meta">
          <span className="ahmi-counter-label">Total défauts</span>
          <span className="ahmi-counter-sub">Occurrences ≠ pièces</span>
        </div>
        <span className="ahmi-counter-val ahmi-mono">{totalDefects}</span>
      </div>
    </section>
  );
}
