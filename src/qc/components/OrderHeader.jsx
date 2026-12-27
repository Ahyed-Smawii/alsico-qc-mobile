import React from 'react';

export function OrderHeader({ order, period = null }) {
  const isScheduled = Boolean(period);
  return (
    <header className="qc-order-header">
      <div className="qc-order-main">
        <div className="qc-eyebrow-order">
          <span>ORDRE EN COURS</span>
          <span className="qc-status-dot" aria-hidden="true" />
          <span className="qc-status-label">{order.statut}</span>
          {isScheduled && <span className="qc-order-planning-tag">PLANNING PILOTE</span>}
        </div>
        <h1 className="qc-order-title">{order.designation}</h1>
        <div className="qc-order-sub">
          <span>{order.referenceProduit}</span>
          {isScheduled ? (
            <>
              <span>{period.dailyScheduledQuantity} pièces planifiées</span>
              {Number.isInteger(period.totalOrderQuantity) && (
                <span>total : {period.totalOrderQuantity}</span>
              )}
            </>
          ) : (
            <span>{order.quantitePlanifiee} pièces planifiées</span>
          )}
        </div>
      </div>

      <dl className="qc-order-meta">
        <div>
          <dt className="qc-meta-label">N° OF</dt>
          <dd className="qc-meta-value">{order.numeroOF}</dd>
        </div>
        <div>
          <dt className="qc-meta-label">Chaîne</dt>
          <dd className="qc-meta-value">{order.ligne}</dd>
        </div>
        <div>
          <dt className="qc-meta-label">Opérateur</dt>
          <dd className="qc-meta-value">{order.operateur || '—'}</dd>
        </div>
        <div>
          <dt className="qc-meta-label">Inspectrice</dt>
          <dd className="qc-meta-value">{order.inspectrice || '—'}</dd>
        </div>
        <div>
          <dt className="qc-meta-label">Date</dt>
          <dd className="qc-meta-value">
            {isScheduled ? period.businessDate : order.dateInspection}
          </dd>
        </div>
      </dl>
    </header>
  );
}
