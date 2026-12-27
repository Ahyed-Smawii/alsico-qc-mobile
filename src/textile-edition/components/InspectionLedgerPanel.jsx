import React from 'react';

/**
 * Regions B & D — Editorial Inspection Summary Ledger + Recent Activity Log.
 * Replaces generic KPI dashboard cards with a refined garment-operations specification sheet.
 */
export function InspectionLedgerPanel({ activeOF, sessionCounts, recentLog }) {
  const fp = sessionCounts.firstPass;
  const ri = sessionCounts.reinspection;
  const totalFP = fp.conforme + fp.retouche + fp.rejete;
  const totalRI = ri.conforme + ri.retouche + ri.rejete;
  const totalDefects = Object.values(sessionCounts.defectOccurrences).reduce((a, b) => a + b, 0);
  const nonConformes = fp.retouche + fp.rejete;
  const targetQty = activeOF.quantiteProduction;

  const pct = (v) => (totalFP > 0 ? `${((v / totalFP) * 100).toFixed(1).replace('.', ',')} %` : '0,0 %');
  const barPct = (v) => (totalFP > 0 ? `${(v / totalFP) * 100}%` : '0%');
  const progressPct = targetQty ? Math.round((totalFP / targetQty) * 100) : null;

  return (
    <div className="tx-col">
      <div className="tx-panel-head">
        <span className="tx-section-tag">
          <span className="tx-section-num">02</span>
          Bilan &amp; activité
        </span>
        <span className="tx-pill-tag">+{totalRI} recontrôle(s)</span>
      </div>

      <aside className="tx-ledger-card" aria-label="Bilan statistique de la session">
        {/* Hero Quantity Controlled + Segmented Distribution Bar */}
        <div>
          <div className="tx-hero-stat">
            <div>
              <div className="tx-hero-caption">Quantité contrôlée (1er passage)</div>
              <div className="tx-hero-num-group">
                <span className="tx-hero-num">{totalFP}</span>
                {targetQty && <span className="tx-hero-of">/ {targetQty}</span>}
              </div>
            </div>
            <div className="tx-hero-pct-box">
              <div className="tx-hero-pct">{progressPct !== null ? `${progressPct} %` : pct(fp.conforme)}</div>
              <div className="tx-hero-caption">
                {progressPct !== null ? 'avancement OF' : 'taux conforme'}
              </div>
            </div>
          </div>

          <div className="tx-seg-bar" style={{ marginTop: 10 }} aria-hidden="true">
            <span className="ok" style={{ width: barPct(fp.conforme) }} />
            <span className="warn" style={{ width: barPct(fp.retouche) }} />
            <span className="err" style={{ width: barPct(fp.rejete) }} />
          </div>
        </div>

        {/* Crisp Editorial Ledger Rows */}
        <div className="tx-ledger-rows">
          <div className="tx-ledger-row">
            <span className="tx-ledger-label"><span className="tx-swatch ok" />Conformes</span>
            <span className="tx-ledger-count">{fp.conforme}</span>
            <span className="tx-ledger-pct">{pct(fp.conforme)}</span>
          </div>
          <div className="tx-ledger-row">
            <span className="tx-ledger-label"><span className="tx-swatch warn" />Retouche ({sessionCounts.reworkPending} en file)</span>
            <span className="tx-ledger-count">{fp.retouche}</span>
            <span className="tx-ledger-pct">{pct(fp.retouche)}</span>
          </div>
          <div className="tx-ledger-row" style={{ borderBottom: 'none' }}>
            <span className="tx-ledger-label"><span className="tx-swatch err" />Rejetées</span>
            <span className="tx-ledger-count">{fp.rejete}</span>
            <span className="tx-ledger-pct">{pct(fp.rejete)}</span>
          </div>
        </div>

        {/* Strict Separation: Defect Occurrences ≠ Non-conforming Garments */}
        <div className="tx-occ-band">
          <div>
            <div className="tx-occ-title">Total défauts (occurrences)</div>
            <div className="tx-occ-sub">Distinct des {nonConformes} pièces non conformes</div>
          </div>
          <span className="tx-occ-num">{totalDefects}</span>
        </div>

        {/* Region D — Compact Recent Activity */}
        <div className="tx-activity-section">
          <div className="tx-section-tag" style={{ marginTop: 2 }}>
            <span className="tx-section-num">03</span>
            Journal récent
          </div>
          <div className="tx-activity-list">
            {recentLog.slice(0, 6).map((item) => (
              <div key={item.id} className="tx-activity-item">
                <span className="tx-activity-time">{item.time.slice(0, 5)}</span>
                <span className={`tx-activity-badge ${item.outcome}`}>
                  {item.outcome === 'conforme' ? 'Conforme' : item.outcome === 'retouche' ? 'Retouche' : 'Rejeté'}
                </span>
                <span className="tx-activity-detail">{item.shortDetail}</span>
                <span className="tx-activity-mode">
                  {item.mode === 'reinspection' ? 'Recontr.' : '1er pass.'}
                </span>
              </div>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}
