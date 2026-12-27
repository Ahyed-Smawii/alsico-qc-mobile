import React from 'react';
import { GarmentDiagram } from '../components/GarmentDiagram';
import { InspectionCounters } from '../components/InspectionCounters';
import { OutcomeActions } from '../components/OutcomeActions';
import { FeedbackBar } from '../components/FeedbackBar';
import { IconCube } from '../components/QcIcons';
import { IconAlertTriangle, IconRefresh } from '../../assets/Icons';
import { computeStats } from '../utils/inspection';
import { GARMENT_CATALOGUE, describeGarmentViews } from '../config/garmentCatalogue';
import { APP_VERSION } from '../config/appMetadata';
import { ENTRY_STATUS_LABELS, formatIsoDateFrench, periodCounters } from '../utils/schedule';

export function InspectionWorkspace({
  order,
  zoneConfig,
  garment = null,
  garmentValue = '',
  onSelectGarment,
  mode,
  onChangeMode,
  session,
  period = null,
  nextEntry = null,
  periodBusy = false,
  undoNotice,
  restoredNotice = false,
  savingOutcome = null,
  busy = false,
  undoBusy = false,
  saveAlert = null,
  onConforme,
  onOpenDefects,
  onUndo,
  onOpenHistory,
  onCompletePeriod,
  onOverTarget,
  onCarryOver,
  onSwitchNext,
}) {
  const current = session.current;
  const nextSequence = current.sessionCount + 1;
  const firstPass = current.counts.firstPass;
  const activeCounts = current.counts[mode];
  const activeOccurrences = current.occurrences[mode];

  const firstPassStats = computeStats(firstPass, current.occurrences.firstPass);
  const isScheduled = Boolean(period);
  const counters = isScheduled ? periodCounters(period) : null;
  const planned = isScheduled ? counters.dailyScheduledQuantity : order.quantitePlanifiee;
  const controlled = isScheduled ? counters.firstPassInspected : firstPassStats.controlled;
  const remaining = isScheduled
    ? counters.remainingPlannedQcTarget
    : Math.max(0, planned - firstPassStats.controlled);
  const pct = (value) => `${Math.min(100, (value / (planned || 1)) * 100)}%`;
  const targetReached = Boolean(
    isScheduled &&
      (period.status === 'target-reached' || counters.firstPassInspected >= planned),
  );
  const overAuthorized = Boolean(isScheduled && period.overTargetAuthorized);
  const firstPassBlocked = Boolean(
    isScheduled && mode === 'firstPass' && targetReached && !overAuthorized,
  );
  const statusLabel = isScheduled
    ? ENTRY_STATUS_LABELS[period.status] || period.status
    : null;
  const progressFoot = isScheduled
    ? targetReached
      ? overAuthorized
        ? `Objectif atteint — dépassement autorisé (+${counters.overTargetCount})`
        : 'Objectif atteint — clôturez, autorisez un dépassement ou passez en recontrôle'
      : `${remaining} pièce${remaining > 1 ? 's' : ''} restante${remaining > 1 ? 's' : ''}`
    : `${remaining} pièces restantes à produire`;

  return (
    <div className={`qc-workspace${saveAlert ? ' has-save-alert' : ''}${isScheduled ? ' has-period' : ''}`}>
      {isScheduled && (
        <section className="qc-period-bar" aria-label="Période de contrôle planifiée" data-testid="period-bar">
          <div className="qc-period-bar-main">
            <span className="qc-period-kicker">PÉRIODE QC PLANIFIÉE</span>
            <strong className="qc-period-order">N° {period.orderNumber}</strong>
            <span className="qc-period-date">{formatIsoDateFrench(period.businessDate)}</span>
            <span className={`qc-planning-status status-${period.status}`}>{statusLabel}</span>
            <span className="qc-period-target">
              Objectif quotidien provisoire : {counters.dailyScheduledQuantity} pièces
            </span>
            <span className="qc-period-production">Production officielle : en attente de confirmation</span>
          </div>
          {!targetReached && (
            <div className="qc-period-actions">
              <button
                type="button"
                className="qc-btn-cancel qc-period-action"
                onClick={onCompletePeriod}
                disabled={busy || periodBusy}
                data-testid="period-complete-open"
              >
                <span>Terminer le contrôle</span>
              </button>
              {counters.remainingPlannedQcTarget > 0 && (
                <button
                  type="button"
                  className="qc-btn-cancel qc-period-action"
                  onClick={onCarryOver}
                  disabled={busy || periodBusy}
                  data-testid="period-carryover-open"
                >
                  <span>Reporter le reliquat</span>
                </button>
              )}
              <button
                type="button"
                className="qc-btn-cancel qc-period-action"
                onClick={onSwitchNext}
                disabled={busy || periodBusy || !nextEntry}
                title={!nextEntry ? 'Aucune autre commande planifiée pour cette date' : undefined}
                data-testid="period-next-open"
              >
                <span>Commande suivante</span>
              </button>
            </div>
          )}
        </section>
      )}

      {isScheduled && targetReached && (
        <section className="qc-target-panel" role="status" aria-live="polite" data-testid="target-reached-panel">
          <div className="qc-target-head">
            <span className="qc-target-mark" aria-hidden="true">✓</span>
            <div className="qc-target-head-text">
              <strong>Objectif quotidien atteint</strong>
              <span>
                {counters.firstPassInspected} / {counters.dailyScheduledQuantity} en 1er contrôle.
              </span>
            </div>
          </div>

          <dl className="qc-target-summary">
            <div>
              <dt>1er contrôle</dt>
              <dd>{counters.firstPassInspected} / {counters.dailyScheduledQuantity}</dd>
            </div>
            <div>
              <dt>Conforme</dt>
              <dd>{counters.conforme}</dd>
            </div>
            <div>
              <dt>Retouche</dt>
              <dd>{counters.retouche}</dd>
            </div>
            <div>
              <dt>Rejeté</dt>
              <dd>{counters.rejete}</dd>
            </div>
            <div>
              <dt>Recontrôles (séparés)</dt>
              <dd>{counters.reinspectionInspected}</dd>
            </div>
            <div>
              <dt>Hors objectif</dt>
              <dd>{counters.overTargetCount}</dd>
            </div>
          </dl>

          <div className="qc-target-next" data-testid="target-next-order">
            {nextEntry ? (
              <span>
                Suivante : <strong>N° {nextEntry.orderNumber}</strong> ·{' '}
                {nextEntry.productDesignation || '—'} · {nextEntry.dailyScheduledQuantity} pièces
              </span>
            ) : (
              <span>Aucune autre commande planifiée aujourd&apos;hui.</span>
            )}
          </div>

          {overAuthorized && (
            <div className="qc-target-over-authorized" data-testid="target-over-authorized">
              Dépassement autorisé (+{counters.overTargetCount} pièce(s)) · Motif :{' '}
              <strong>{period.overTargetReason || '—'}</strong>
            </div>
          )}

          <div className="qc-target-actions">
            <button
              type="button"
              className="qc-btn-validate qc-target-primary"
              onClick={onCompletePeriod}
              disabled={busy || periodBusy}
              data-testid="target-complete"
            >
              <span>Terminer le contrôle</span>
            </button>
            {!overAuthorized && (
              <button
                type="button"
                className="qc-btn-cancel qc-target-action"
                onClick={onOverTarget}
                disabled={busy || periodBusy}
                data-testid="target-overtarget"
              >
                <span>Autoriser un dépassement</span>
              </button>
            )}
            <button
              type="button"
              className="qc-btn-cancel qc-target-action"
              onClick={() => onChangeMode('reinspection')}
              disabled={busy || periodBusy}
              data-testid="target-reinspect"
            >
              <span>Effectuer un recontrôle</span>
            </button>
            {counters.remainingPlannedQcTarget > 0 && (
              <button
                type="button"
                className="qc-btn-cancel qc-target-action"
                onClick={onCarryOver}
                disabled={busy || periodBusy}
                data-testid="target-carryover"
              >
                <span>Reporter le reliquat</span>
              </button>
            )}
            <button
              type="button"
              className="qc-btn-cancel qc-target-action"
              onClick={onSwitchNext}
              disabled={busy || periodBusy || !nextEntry}
              data-testid="target-next"
            >
              <span>Passer à la prochaine commande</span>
            </button>
          </div>
        </section>
      )}

      <section className="qc-main-card" aria-label="Poste de contrôle">
        <aside className="qc-garment-panel" aria-label="Référence produit et progression">
          <div className="qc-garment-head">
            <div className="qc-garment-ref">{order.referenceProduit}</div>
            <div className="qc-garment-sub">
              {garment ? describeGarmentViews(garment) : 'Aucune illustration associée'}
            </div>
          </div>

          <div className="qc-garment-visual">
            <GarmentDiagram garment={garment} />
          </div>

          <div className="qc-garment-picker">
            <label className="qc-garment-picker-label" htmlFor="qc-garment-select">
              Illustration
            </label>
            <select
              id="qc-garment-select"
              className="qc-garment-select"
              aria-label={`Illustration du vêtement pour ${order.referenceProduit}`}
              title={garment ? garment.name : 'Aucune illustration associée'}
              value={garmentValue}
              onChange={(event) => onSelectGarment(event.target.value || null)}
              disabled={busy}
            >
              <option value="">Aucune — espace réservé</option>
              {GARMENT_CATALOGUE.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.shortName}
                </option>
              ))}
            </select>
          </div>

          <div className="qc-zone-pills" aria-label="Zones à examiner (repères indicatifs)">
            {zoneConfig.examinationZones.map((zone) => (
              <span key={zone} className="qc-zone-pill">{zone}</span>
            ))}
          </div>

          <div className="qc-progress-block">
            <div className="qc-progress-head">
              <span>{isScheduled ? 'Objectif quotidien de contrôle' : "Progression de l'ordre"}</span>
              <span className="qc-progress-value">{controlled} / {planned}</span>
            </div>
            <div
              className="qc-progress-track"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={planned}
              aria-valuenow={controlled}
              aria-label={isScheduled ? "Progression de l'objectif quotidien" : "Progression de l'ordre"}
            >
              <span className="qc-progress-seg ok" style={{ width: pct(firstPass.conforme) }} />
              <span className="qc-progress-seg warn" style={{ width: pct(firstPass.retouche) }} />
              <span className="qc-progress-seg err" style={{ width: pct(firstPass.rejete) }} />
            </div>
            <div className="qc-progress-foot">{progressFoot}</div>
            {isScheduled && counters.reinspectionInspected > 0 && (
              <div className="qc-progress-reinspection" data-testid="period-reinspection-count">
                Recontrôles séparés : {counters.reinspectionInspected}
              </div>
            )}
          </div>
        </aside>

        <div className="qc-decision-panel">
          <div className="qc-piece-row">
            <div className="qc-piece-id">
              <div className="qc-piece-label">PIÈCE SUIVANTE</div>
              <div className="qc-piece-number">N°{nextSequence}</div>
            </div>

            <div className="qc-session-line">
              <span className="qc-session-kicker">DANS LA SESSION</span>
              <span className="qc-session-main">
                <span className="qc-session-current">{nextSequence}e pièce contrôlée</span>
                <span className="qc-session-note">· Séquence de session</span>
              </span>
            </div>

            <div className="qc-mode-switch" role="tablist" aria-label="Mode d'inspection">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'firstPass'}
                className={`qc-mode-btn ${mode === 'firstPass' ? 'active' : ''}`}
                onClick={() => onChangeMode('firstPass')}
              >
                <IconCube size={15} />
                <span>1er contrôle</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'reinspection'}
                className={`qc-mode-btn ${mode === 'reinspection' ? 'active' : ''}`}
                onClick={() => onChangeMode('reinspection')}
              >
                <IconRefresh size={15} />
                <span>Recontrôle</span>
              </button>
            </div>
          </div>

          <div className="qc-decision-body">
            <div className="qc-decision-heading">
              <h2 className="qc-decision-title">Que vaut cette pièce ?</h2>
              <div className="qc-decision-sub">
                {firstPassBlocked
                  ? 'Objectif quotidien atteint. Clôturez, autorisez un dépassement ou passez en Recontrôle.'
                  : 'Conforme en un appui, sinon choisissez les défauts.'}
              </div>
            </div>

            {firstPassBlocked && (
              <div className="qc-target-block-note" role="status" data-testid="target-firstpass-blocked">
                Une autorisation explicite avec motif est requise pour continuer en 1er contrôle.
              </div>
            )}

            <OutcomeActions
              onConforme={onConforme}
              onRetouche={() => onOpenDefects('retouche')}
              onRejete={() => onOpenDefects('rejete')}
              savingOutcome={savingOutcome}
              disabled={busy || firstPassBlocked}
            />
          </div>
        </div>
      </section>

      <InspectionCounters counts={activeCounts} occurrences={activeOccurrences} mode={mode} />

      {saveAlert && (
        <div className="qc-save-alert" role="alert">
          <span className="qc-save-alert-icon" aria-hidden="true">
            <IconAlertTriangle size={17} />
          </span>
          <span className="qc-save-alert-text">{saveAlert.message}</span>
          <button type="button" className="qc-btn-retry" onClick={saveAlert.onRetry}>
            <IconRefresh size={15} />
            <span>Réessayer</span>
          </button>
        </div>
      )}

      <FeedbackBar
        lastAction={current.lastAction}
        undoNotice={undoNotice}
        restoredNotice={restoredNotice}
        canUndo={session.past.length > 0}
        onUndo={onUndo}
        onOpenHistory={onOpenHistory}
        busy={busy}
        undoBusy={undoBusy}
      />

      <footer className="qc-footer">
        {isScheduled ? (
          <span>
            {order.numeroOF} · période QC du {formatIsoDateFrench(period.businessDate)} · production
            officielle non confirmée — données locales
          </span>
        ) : (
          <span>{order.numeroOF} · Données enregistrées sur cet appareil — synchronisation externe non configurée</span>
        )}
        <span>Version {APP_VERSION} · hors ligne</span>
      </footer>
    </div>
  );
}
