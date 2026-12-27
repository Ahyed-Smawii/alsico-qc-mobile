import React from 'react';
import { IconAlertTriangle, IconShield } from '../../assets/Icons';
import { IconArrowLeft, IconInfo, IconPlus } from '../components/QcIcons';
import { getGarmentById } from '../config/garmentCatalogue';
import { resolveGarmentId } from '../config/garmentAssignments';
import { formatDateTimeFrench, formatIsoDateFrench, periodCounters } from '../utils/schedule';

function statusClass(code) {
  return `qc-planning-status status-${code}`;
}

function progressSegments(counters) {
  const target = counters.dailyScheduledQuantity || 0;
  if (target <= 0) return { conforme: '0%', retouche: '0%', rejete: '0%' };
  const pct = (value) => `${Math.min(100, (value / target) * 100)}%`;
  return {
    conforme: pct(counters.conforme),
    retouche: pct(counters.retouche),
    rejete: pct(counters.rejete),
  };
}

function PlanningRow({ row, assignments, busy, onStartEntry, onCancelEntry }) {
  const counters = row.counters || periodCounters(row.period);
  const garment = getGarmentById(resolveGarmentId(assignments, row.productReference));
  const status = row.status || { code: 'upcoming', label: 'À venir', productionLabel: null };
  const segments = progressSegments(counters);
  const canStart = ['upcoming', 'paused', 'target-reached', 'in-progress'].includes(status.code);
  const canCancel = status.code === 'upcoming' || status.code === 'paused';
  const startLabel = row.isActive
    ? 'Ouvrir le contrôle'
    : status.code === 'paused' || status.code === 'target-reached'
      ? 'Reprendre'
      : 'Démarrer';
  return (
    <article
      className={`qc-planning-row ${row.isActive ? 'active' : ''}`}
      data-testid={`planning-row-${row.scheduleEntryId}`}
      data-order={row.orderNumber}
      data-status={status.code}
    >
      <div className="qc-planning-pos" aria-label={`Position ${row.position}`}>
        <span className="qc-planning-pos-num">{row.isActive ? '▶' : row.position}</span>
        {row.priorRevision && <span className="qc-planning-prior-tag">Révision antérieure</span>}
      </div>

      <div className="qc-planning-order">
        <div className="qc-planning-order-top">
          <span className="qc-planning-of">N° {row.orderNumber}</span>
          <span className={statusClass(status.code)}>{status.label}</span>
          {status.productionLabel && (
            <span className="qc-planning-prod-status">
              Production : {status.productionLabel}
            </span>
          )}
          {row.origin === 'local-carry-over' && (
            <span className="qc-planning-carry-tag">Report de reliquat</span>
          )}
        </div>
        <div className="qc-planning-ref">{row.productReference || 'Référence non renseignée'}</div>
        <div className="qc-planning-designation">{row.productDesignation || 'Désignation non renseignée'}</div>
        <div className="qc-planning-subline">
          <span>
            Illustration : {garment ? garment.shortName : 'Non associée'}
          </span>
          {row.shift && <span>Équipe : {row.shift}</span>}
          {row.origin === 'local-carry-over' && row.carriedFromBusinessDate && (
            <span>Reportée du {formatIsoDateFrench(row.carriedFromBusinessDate)}</span>
          )}
          {row.carriedToBusinessDate && (
            <span>Reportée au {formatIsoDateFrench(row.carriedToBusinessDate)}</span>
          )}
        </div>
      </div>

      <div className="qc-planning-quantities">
        <div className="qc-planning-qty-main">
          <span className="qc-planning-qty-value">{row.dailyScheduledQuantity}</span>
          <span className="qc-planning-qty-label">objectif quotidien provisoire</span>
        </div>
        {Number.isInteger(row.totalOrderQuantity) && (
          <div className="qc-planning-qty-total">
            Total commande : {row.totalOrderQuantity} pièces
          </div>
        )}
        {row.origin === 'local-carry-over' && (
          <div className="qc-planning-qty-note">
            {row.planningQuantityLabel || 'Reliquat de planification — non issu de la production réelle'}
          </div>
        )}
      </div>

      <div className="qc-planning-progress">
        <div className="qc-planning-progress-head">
          <span>Contrôle QC</span>
          <strong>
            {counters.firstPassInspected} / {counters.dailyScheduledQuantity}
          </strong>
        </div>
        <div
          className="qc-progress-track"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={counters.dailyScheduledQuantity}
          aria-valuenow={counters.firstPassInspected}
          aria-label={`Progression du contrôle ${row.orderNumber}`}
        >
          <span className="qc-progress-seg ok" style={{ width: segments.conforme }} />
          <span className="qc-progress-seg warn" style={{ width: segments.retouche }} />
          <span className="qc-progress-seg err" style={{ width: segments.rejete }} />
        </div>
        <div className="qc-planning-progress-meta">
          <span>1er contrôle : {counters.firstPassInspected}</span>
          <span>Conforme {counters.conforme} · Retouche {counters.retouche} · Rejeté {counters.rejete}</span>
          <span>Recontrôles (hors objectif) : {counters.reinspectionInspected}</span>
          {counters.overTargetCount > 0 && (
            <span className="qc-planning-over">Dépassement : +{counters.overTargetCount}</span>
          )}
        </div>
      </div>

      <div className="qc-planning-actions">
        {canStart && (
          <button
            type="button"
            className="qc-btn-validate qc-planning-start"
            onClick={() => onStartEntry(row)}
            disabled={busy}
            data-testid={`planning-start-${row.scheduleEntryId}`}
          >
            <span>{startLabel}</span>
          </button>
        )}
        {canCancel && (
          <button
            type="button"
            className="qc-btn-cancel qc-planning-cancel"
            onClick={() => onCancelEntry(row)}
            disabled={busy}
            data-testid={`planning-cancel-${row.scheduleEntryId}`}
          >
            <span>Annuler</span>
          </button>
        )}
      </div>
    </article>
  );
}

export function PlanningView({
  businessDate,
  onBusinessDateChange,
  line,
  overview = {},
  planning = null,
  assignments = {},
  busy = false,
  onImport,
  onAcknowledgeNotice,
  onStartEntry,
  onCancelEntry,
  onBack,
}) {
  const activeSchedule = overview.activeSchedule || null;
  const notice = overview.revisionNotice || null;
  const entries = planning && Array.isArray(planning.entries) ? planning.entries : [];
  const activeEntry = planning && planning.activeEntry ? planning.activeEntry : null;
  const activeEntryInRows = activeEntry && entries.some((row) => row.recordId === activeEntry.recordId);
  const snapshots = overview.snapshots || [];

  return (
    <main className="qc-page qc-planning-page" data-testid="planning-view">
      <div className="qc-page-head">
        <div>
          <div className="qc-eyebrow-order">PLANIFICATION QUOTIDIENNE · PILOTE</div>
          <h1 className="qc-page-title">Planning du Jour</h1>
          <div className="qc-page-sub">
            Planning local importé depuis un package Study 4 · aucune synchronisation externe
          </div>
        </div>
        <div className="qc-page-actions">
          <button
            type="button"
            className="qc-btn-validate qc-planning-import-open"
            onClick={onImport}
            disabled={busy}
            data-testid="planning-import-open"
          >
            <IconPlus size={17} />
            <span>Importer un planning</span>
          </button>
          <button type="button" className="qc-btn-cancel qc-btn-back" onClick={onBack}>
            <IconArrowLeft size={16} />
            <span>Retour à l&apos;inspection</span>
          </button>
        </div>
      </div>

      {notice && !notice.acknowledgedAt && (
        <section className="qc-planning-notice" role="status" data-testid="revision-notice">
          <span className="qc-planning-notice-icon" aria-hidden="true">
            <IconAlertTriangle size={18} />
          </span>
          <div className="qc-planning-notice-text">
            <strong>Nouvelle révision appliquée</strong>
            <p>{notice.message}</p>
          </div>
          <button
            type="button"
            className="qc-btn-cancel qc-planning-notice-ack"
            onClick={onAcknowledgeNotice}
          >
            Compris
          </button>
        </section>
      )}

      <section className="qc-planning-toolbar qc-page-card" aria-label="Contexte du planning">
        <label className="qc-planning-field" htmlFor="qc-planning-date">
          <span>Date de production</span>
          <input
            id="qc-planning-date"
            type="date"
            className="qc-planning-date-input"
            value={businessDate}
            onChange={(event) => onBusinessDateChange(event.target.value)}
            data-testid="planning-date"
          />
        </label>

        <div className="qc-planning-fact">
          <span className="qc-planning-fact-label">Chaîne assignée</span>
          <strong className="qc-planning-fact-value">{line || 'Non configurée'}</strong>
        </div>
        <div className="qc-planning-fact">
          <span className="qc-planning-fact-label">Source</span>
          <strong className="qc-planning-fact-value">
            {activeSchedule
              ? `${activeSchedule.sourceProvenance?.sourceSystem || 'Study 4'} · ${activeSchedule.sourceProvenance?.fileName || activeSchedule.exportId}`
              : '—'}
          </strong>
        </div>
        <div className="qc-planning-fact">
          <span className="qc-planning-fact-label">Révision</span>
          <strong className="qc-planning-fact-value">
            {activeSchedule
              ? `${activeSchedule.revisionLabel} · séquence ${activeSchedule.sequenceNumber}`
              : '—'}
          </strong>
        </div>
        <div className="qc-planning-fact">
          <span className="qc-planning-fact-label">Dernier import</span>
          <strong className="qc-planning-fact-value">
            {activeSchedule ? formatDateTimeFrench(activeSchedule.appliedAt || activeSchedule.exportedAt) : '—'}
          </strong>
        </div>
        <div className="qc-planning-fact">
          <span className="qc-planning-fact-label">Commandes planifiées</span>
          <strong className="qc-planning-fact-value">{entries.length}</strong>
        </div>
      </section>

      {!activeSchedule ? (
        <section className="qc-page-card qc-empty-state qc-planning-empty" data-testid="planning-empty">
          <span className="qc-empty-icon" aria-hidden="true">
            <IconShield size={26} />
          </span>
          <h2 className="qc-empty-title">Aucun planning disponible.</h2>
          <p className="qc-empty-text">
            Aucun planning approuvé n&apos;est enregistré sur cet appareil. Importez un package JSON
            exporté par Study 4, ou chargez volontairement le jeu synthétique réservé à la présentation.
          </p>
          <p className="qc-first-note">
            Une absence de planning n&apos;est jamais remplacée par des commandes fictives.
          </p>
          <div className="qc-empty-actions">
            <button
              type="button"
              className="qc-btn-validate qc-planning-import-empty"
              onClick={onImport}
              disabled={busy}
              data-testid="planning-import-empty"
            >
              <IconPlus size={17} />
              <span>Importer un planning approuvé</span>
            </button>
          </div>
        </section>
      ) : (
        <>
          {activeEntry && !activeEntryInRows && (
            <section className="qc-planning-active-prior" data-testid="planning-active-prior">
              <div className="qc-planning-active-prior-head">
                <span className="qc-planning-active-prior-kicker">COMMANDE ACTIVE CONSERVÉE</span>
                <strong>{activeEntry.orderNumber}</strong>
                <span className={statusClass(activeEntry.status.code)}>{activeEntry.status.label}</span>
              </div>
              <p>
                Cette commande active n&apos;apparaît pas dans la file affichée (autre date ou
                révision antérieure). Ses événements sont conservés tels quels.
              </p>
              <button
                type="button"
                className="qc-btn-validate qc-planning-start"
                onClick={() => onStartEntry(activeEntry)}
                disabled={busy}
                data-testid="planning-open-active-prior"
              >
                Ouvrir le contrôle
              </button>
            </section>
          )}

          {entries.length === 0 ? (
            <section className="qc-page-card qc-empty-state qc-planning-empty-date" data-testid="planning-empty-date">
              <span className="qc-empty-icon" aria-hidden="true">
                <IconInfo size={26} />
              </span>
              <h2 className="qc-empty-title">Aucune commande planifiée pour cette date sur cette chaîne</h2>
              <p className="qc-empty-text">
                La révision {activeSchedule.revisionLabel} est disponible pour la chaîne « {line} »,
                mais elle ne contient aucune entrée au {formatIsoDateFrench(businessDate)}.
                Aucune commande fictive n&apos;est ajoutée.
              </p>
            </section>
          ) : (
            <section className="qc-planning-list" aria-label="File des commandes planifiées">
              {entries.map((row) => (
                <PlanningRow
                  key={row.recordId}
                  row={row}
                  assignments={assignments}
                  busy={busy}
                  onStartEntry={onStartEntry}
                  onCancelEntry={onCancelEntry}
                />
              ))}
            </section>
          )}
        </>
      )}

      {snapshots.length > 0 && (
        <details className="qc-planning-snapshots qc-page-card">
          <summary>Versions de planning conservées ({snapshots.length})</summary>
          <ul>
            {snapshots.map((snapshot) => (
              <li key={snapshot.versionId}>
                <strong>{snapshot.revisionLabel}</strong> · séquence {snapshot.sequenceNumber} ·{' '}
                {snapshot.active ? 'active' : `remplacée${snapshot.supersededByVersionId ? ` par ${snapshot.supersededByVersionId}` : ''}`} ·
                importée le {formatDateTimeFrench(snapshot.appliedAt)} ·{' '}
                {snapshot.sourceProvenance?.fileName || snapshot.exportId}
              </li>
            ))}
          </ul>
        </details>
      )}

      <footer className="qc-footer">
        <span>
          Planning local · objectif quotidien provisoire du 1er contrôle — la production officielle reste non confirmée
        </span>
        <span>Version pilote · hors ligne</span>
      </footer>
    </main>
  );
}
