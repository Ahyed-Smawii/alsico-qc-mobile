import React from 'react';
import { IconAlertTriangle, IconShield } from '../../assets/Icons';
import { IconArrowLeft, IconPlus, IconArrowRight } from '../components/QcIcons';
import { ProductReferencesPanel } from '../components/ProductReferencesPanel';
import { getGarmentById } from '../config/garmentCatalogue';
import { resolveGarmentId } from '../config/garmentAssignments';
import { BackupModal } from './BackupModal';

export function OrdersView({
  order,
  otherOrders = [],
  onBack,
  backupOpen = false,
  onOpenBackup,
  onCloseBackup,
  onRestored,
  onCreateOrder,
  onActivateOrder,
  activatingId = null,
  error = null,
  assignments = {},
  onAssignGarment,
  describeGarmentError,
}) {
  const activeId = order ? order.numeroOF : null;
  const seen = new Set();
  const allOrders = [];
  for (const item of [...(order ? [order] : []), ...otherOrders]) {
    if (!item || seen.has(item.numeroOF)) continue;
    seen.add(item.numeroOF);
    allOrders.push(item);
  }

  return (
    <main className="qc-page">
      <div className="qc-page-head">
        <div>
          <div className="qc-eyebrow-order">ORDRES DE FABRICATION</div>
          <h1 className="qc-page-title">Ordres de la chaîne</h1>
          <div className="qc-page-sub">
            Ordres enregistrés localement sur cet appareil · saisie manuelle, Divatex non connecté
          </div>
        </div>
        <div className="qc-page-actions">
          <button
            type="button"
            className="qc-btn-validate qc-btn-new-order"
            onClick={onCreateOrder}
          >
            <IconPlus size={17} />
            <span>Nouvel ordre</span>
          </button>
          <button
            type="button"
            className="qc-btn-cancel qc-btn-backup"
            onClick={onOpenBackup}
            aria-haspopup="dialog"
          >
            <IconShield size={17} />
            <span>Sauvegarde</span>
          </button>
          <button type="button" className="qc-btn-cancel qc-btn-back" onClick={onBack}>
            <IconArrowLeft size={16} />
            <span>Retour à l&apos;inspection</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="qc-save-alert qc-orders-alert" role="alert">
          <span className="qc-save-alert-icon" aria-hidden="true">
            <IconAlertTriangle size={17} />
          </span>
          <span className="qc-save-alert-text">{error}</span>
        </div>
      )}

      {allOrders.length === 0 ? (
        <section className="qc-page-card qc-empty-state qc-orders-empty" aria-label="Ordres de fabrication">
          <h2 className="qc-empty-title">Aucun ordre de fabrication sur cet appareil</h2>
          <p className="qc-empty-text">
            Créez un ordre par saisie manuelle locale pour ouvrir une session d&apos;inspection.
            Aucune donnée n&apos;est reprise de Divatex.
          </p>
          <button type="button" className="qc-btn-validate qc-btn-create-order" onClick={onCreateOrder}>
            <IconPlus size={17} />
            <span>Créer un ordre de fabrication</span>
          </button>
        </section>
      ) : (
        <section className="qc-orders-list" aria-label="Ordres de fabrication">
          {allOrders.map((item) => {
            const isActive = item.numeroOF === activeId;
            const activating = activatingId === item.numeroOF;
            const garment = getGarmentById(resolveGarmentId(assignments, item.referenceProduit));
            return (
              <article key={item.numeroOF} className={`qc-order-card ${isActive ? 'active' : ''}`}>
                <div className="qc-order-card-top">
                  <div>
                    <div className="qc-order-card-ref">{item.referenceProduit}</div>
                    <h2 className="qc-order-card-title">{item.designation}</h2>
                  </div>
                  <div className="qc-order-card-side">
                    <span className={`qc-order-status ${isActive ? 'active' : ''}`}>
                      {isActive ? 'Actif' : item.statut}
                    </span>
                    {!isActive && (
                      <button
                        type="button"
                        className="qc-btn-activate"
                        onClick={() => onActivateOrder(item.numeroOF)}
                        disabled={Boolean(activatingId)}
                        aria-busy={activating || undefined}
                      >
                        <span>{activating ? 'Ouverture…' : 'Activer'}</span>
                        <IconArrowRight size={14} />
                      </button>
                    )}
                  </div>
                </div>
                <dl className="qc-order-card-meta">
                  <div><dt>N° OF</dt><dd>{item.numeroOF}</dd></div>
                  <div><dt>Chaîne</dt><dd>{item.ligne}</dd></div>
                  <div><dt>Opérateur</dt><dd>{item.operateur || '—'}</dd></div>
                  <div><dt>Date</dt><dd>{item.dateInspection}</dd></div>
                  <div><dt>Quantité planifiée</dt><dd>{item.quantitePlanifiee} pièces</dd></div>
                  <div>
                    <dt>Illustration</dt>
                    <dd className={garment ? '' : 'qc-order-meta-warn'}>
                      {garment ? garment.shortName : 'Non associée'}
                    </dd>
                  </div>
                </dl>
              </article>
            );
          })}
        </section>
      )}

      {allOrders.length > 0 && (
        <ProductReferencesPanel
          orders={allOrders}
          assignments={assignments}
          busy={Boolean(activatingId)}
          onAssign={onAssignGarment}
          describeError={describeGarmentError}
        />
      )}

      {backupOpen && <BackupModal onClose={onCloseBackup} onRestored={onRestored} />}
    </main>
  );
}
