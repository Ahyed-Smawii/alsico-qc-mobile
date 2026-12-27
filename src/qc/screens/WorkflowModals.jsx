import React, { useEffect, useRef, useState } from 'react';
import { IconAlertTriangle, IconX } from '../../assets/Icons';
import { IconArrowRight, IconInfo } from '../components/QcIcons';
import { useDialogFocus } from '../hooks/useDialogFocus';
import {
  addDaysIso,
  formatIsoDateFrench,
  isValidIsoDate,
  nextBusinessDateIso,
  periodCounters,
} from '../utils/schedule';

function ModalShell({
  testId,
  eyebrow,
  title,
  subtitle,
  icon,
  titleId,
  busy,
  onCancel,
  children,
  footer,
  modalClass = '',
}) {
  const dialogRef = useRef(null);
  useDialogFocus(dialogRef);

  useEffect(() => {
    const handleKey = (event) => {
      if (event.key === 'Escape' && !busy) onCancel();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [busy, onCancel]);

  return (
    <div
      className="qc-modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (!busy && event.target === event.currentTarget) onCancel();
      }}
    >
      <div
        ref={dialogRef}
        className={`qc-order-form-modal qc-workflow-modal ${modalClass}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-testid={testId}
        tabIndex={-1}
      >
        <header className="qc-modal-head">
          <div>
            <div className="qc-modal-eyebrow qc-workflow-eyebrow">
              <span>{eyebrow}</span>
            </div>
            <h2 id={titleId} className="qc-modal-title">{title}</h2>
            {subtitle && <div className="qc-modal-sub">{subtitle}</div>}
          </div>
          <button
            type="button"
            className="qc-modal-close"
            onClick={onCancel}
            disabled={busy}
            aria-label="Fermer"
          >
            <IconX size={19} />
          </button>
        </header>
        <div className="qc-order-form">
          <div className="qc-order-form-body">
            {icon}
            {children}
          </div>
          <footer className="qc-modal-foot qc-order-form-foot">{footer}</footer>
        </div>
      </div>
    </div>
  );
}

function ErrorAlert({ error }) {
  if (!error) return null;
  return (
    <div className="qc-save-alert qc-workflow-alert" role="alert" data-testid="workflow-error">
      <span className="qc-save-alert-icon" aria-hidden="true">
        <IconAlertTriangle size={17} />
      </span>
      <span className="qc-save-alert-text">{error}</span>
    </div>
  );
}

function PeriodSummary({ period }) {
  const counters = periodCounters(period);
  return (
    <dl className="qc-workflow-summary">
      <div>
        <dt>Objectif quotidien provisoire</dt>
        <dd>{counters.dailyScheduledQuantity} pièces</dd>
      </div>
      <div>
        <dt>1er contrôle réalisé</dt>
        <dd>{counters.firstPassInspected} pièces</dd>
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
        <dt>Recontrôles (hors objectif)</dt>
        <dd>{counters.reinspectionInspected}</dd>
      </div>
      <div>
        <dt>Reliquat de planification restant</dt>
        <dd>{counters.remainingPlannedQcTarget} pièces</dd>
      </div>
    </dl>
  );
}

export function CompletePeriodModal({
  period,
  nextEntry = null,
  saving = false,
  error = null,
  onCancel,
  onConfirm,
}) {
  const [reason, setReason] = useState('');
  const counters = periodCounters(period);
  return (
    <ModalShell
      testId="complete-period-modal"
      titleId="qc-complete-period-title"
      eyebrow="CLÔTURE DE PÉRIODE QC"
      title="Terminer le contrôle"
      subtitle={`Commande ${period.orderNumber} · ${formatIsoDateFrench(period.businessDate)}`}
      modalClass="qc-complete-modal"
      busy={saving}
      onCancel={onCancel}
      icon={
        <div className="qc-schedule-callout warn">
          <IconAlertTriangle size={18} />
          <span>
            La clôture termine uniquement le contrôle qualité de cette période. Elle ne confirme pas
            la fin officielle de la production : le statut de production reste « En attente de
            confirmation » jusqu’à une source autorisée. Les événements restent conservés.
          </span>
        </div>
      }
      footer={
        <>
          <button type="button" className="qc-btn-cancel" onClick={onCancel} disabled={saving}>
            Annuler
          </button>
          <button
            type="button"
            className="qc-btn-validate"
            onClick={() => onConfirm(reason)}
            disabled={saving}
            aria-busy={saving || undefined}
            data-testid="complete-confirm"
          >
            <span>{saving ? 'Clôture…' : 'Terminer le contrôle'}</span>
          </button>
        </>
      }
    >
      <PeriodSummary period={period} />
      <p className="qc-form-hint">
        {counters.remainingPlannedQcTarget > 0
          ? `${counters.remainingPlannedQcTarget} pièce(s) de l’objectif quotidien n’ont pas été contrôlées. Ce reliquat est une quantité de planification et ne signifie pas que ces pièces n’ont pas été produites.`
          : 'L’objectif quotidien provisoire du 1er contrôle est atteint. La production réelle n’est pas déduite des événements QC.'}
      </p>
      {nextEntry && (
        <div className="qc-workflow-next">
          <span>Commande suivante proposée</span>
          <strong>
            N° {nextEntry.orderNumber} · {nextEntry.productDesignation || '—'} ·{' '}
            {nextEntry.dailyScheduledQuantity} pièces
          </strong>
        </div>
      )}
      <label className="qc-field" htmlFor="qc-complete-reason">
        <span className="qc-field-label">Note de clôture (facultative)</span>
        <textarea
          id="qc-complete-reason"
          className="qc-input qc-textarea"
          rows={2}
          maxLength={240}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          disabled={saving}
          placeholder="Précision locale éventuelle"
        />
      </label>
      <ErrorAlert error={error} />
    </ModalShell>
  );
}

export function OverTargetModal({
  period,
  saving = false,
  error = null,
  onCancel,
  onConfirm,
}) {
  const [reason, setReason] = useState('');
  const target = period.dailyScheduledQuantity;
  const inspected = period.firstPassInspected;
  const canConfirm = reason.trim().length > 0;
  return (
    <ModalShell
      testId="overtarget-modal"
      titleId="qc-overtarget-title"
      eyebrow="DÉPASSEMENT DE L’OBJECTIF QUOTIDIEN"
      title="Continuer le contrôle avec dépassement"
      subtitle={`Commande ${period.orderNumber} · objectif provisoire ${target} pièces · déjà contrôlé ${inspected}`}
      modalClass="qc-overtarget-modal"
      busy={saving}
      onCancel={onCancel}
      icon={
        <div className="qc-schedule-callout warn">
          <IconAlertTriangle size={18} />
          <span>
            L’objectif quotidien est atteint. Toute pièce supplémentaire en 1er contrôle sera
            enregistrée hors objectif comme dépassement explicite et signalée dans le journal
            d’audit. Les recontrôles restent séparés et ne comptent jamais dans l’objectif.
          </span>
        </div>
      }
      footer={
        <>
          <button type="button" className="qc-btn-cancel" onClick={onCancel} disabled={saving}>
            Annuler
          </button>
          <button
            type="button"
            className="qc-btn-validate"
            onClick={() => onConfirm(reason)}
            disabled={saving || !canConfirm}
            aria-busy={saving || undefined}
            data-testid="overtarget-confirm"
          >
            <span>{saving ? 'Autorisation…' : 'Autoriser le dépassement'}</span>
          </button>
        </>
      }
    >
      <PeriodSummary period={period} />
      <label className="qc-field" htmlFor="qc-over-target-reason">
        <span className="qc-field-label">Motif du dépassement (obligatoire) *</span>
        <textarea
          id="qc-over-target-reason"
          className="qc-input qc-textarea"
          rows={3}
          maxLength={240}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          disabled={saving}
          data-testid="overtarget-reason"
          placeholder="Ex. Pièces supplémentaires présentées au contrôle qualité"
        />
      </label>
      <p className="qc-form-hint">
        Ce motif est conservé avec la transition de commande et les enregistrements suivants. Il est
        requis pour chaque autorisation de dépassement.
      </p>
      <ErrorAlert error={error} />
    </ModalShell>
  );
}

export function CarryOverModal({
  period,
  defaultNextDate = null,
  saving = false,
  error = null,
  onCancel,
  onConfirm,
}) {
  const initialDate = defaultNextDate || nextBusinessDateIso(period.businessDate);
  const [nextDate, setNextDate] = useState(initialDate);
  const [reason, setReason] = useState('');
  const counters = periodCounters(period);
  const minDate = addDaysIso(period.businessDate, 1);
  const dateValid = isValidIsoDate(nextDate) && nextDate > period.businessDate;
  return (
    <ModalShell
      testId="carryover-modal"
      titleId="qc-carryover-title"
      eyebrow="REPORT DU RELIQUAT"
      title="Reporter le reliquat"
      subtitle={`Commande ${period.orderNumber} · période du ${formatIsoDateFrench(period.businessDate)}`}
      modalClass="qc-carryover-modal"
      busy={saving}
      onCancel={onCancel}
      icon={
        <div className="qc-schedule-callout info">
          <IconInfo size={18} />
          <span>
            Une nouvelle entrée locale sera créée à la date choisie et liée à l’entrée d’origine. Les
            événements de la période actuelle sont conservés et jamais dupliqués. La quantité reportée
            est une quantité de planification QC, pas une quantité produite ou non produite.
          </span>
        </div>
      }
      footer={
        <>
          <button type="button" className="qc-btn-cancel" onClick={onCancel} disabled={saving}>
            Annuler
          </button>
          <button
            type="button"
            className="qc-btn-validate"
            onClick={() => onConfirm({ businessDate: nextDate, reason })}
            disabled={saving || !dateValid}
            aria-busy={saving || undefined}
            data-testid="carryover-confirm"
          >
            <span>{saving ? 'Report…' : 'Reporter le reliquat'}</span>
          </button>
        </>
      }
    >
      <PeriodSummary period={period} />
      <div className="qc-schedule-callout warn">
        <IconAlertTriangle size={18} />
        <span>
          Quantité reportée : <strong>{counters.remainingPlannedQcTarget} pièce(s)</strong> —
          reliquat de l’objectif QC quotidien (quantité de planification, non issue de la production
          réelle). La production officielle reste non confirmée.
        </span>
      </div>
      <div className="qc-form-grid">
        <label className="qc-field" htmlFor="qc-carry-date">
          <span className="qc-field-label">Date de report *</span>
          <input
            id="qc-carry-date"
            type="date"
            className="qc-input"
            min={minDate}
            value={nextDate}
            onChange={(event) => setNextDate(event.target.value)}
            disabled={saving}
            data-testid="carryover-date"
          />
        </label>
        <label className="qc-field" htmlFor="qc-carry-reason">
          <span className="qc-field-label">Motif du report (facultatif)</span>
          <input
            id="qc-carry-reason"
            type="text"
            className="qc-input"
            maxLength={240}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            disabled={saving}
            placeholder="Ex. Fin de poste, reliquat non contrôlé"
          />
        </label>
      </div>
      {!dateValid && (
        <p className="qc-workflow-inline-error" role="alert">
          La date de report doit être postérieure au {formatIsoDateFrench(period.businessDate)}.
        </p>
      )}
      <p className="qc-form-hint">
        Date proposée par défaut : jour ouvré suivant (règle pilote provisoire, dimanche exclu).
      </p>
      <ErrorAlert error={error} />
    </ModalShell>
  );
}

export function CancelEntryModal({
  entry,
  period = null,
  saving = false,
  error = null,
  onCancel,
  onConfirm,
}) {
  const [reason, setReason] = useState('');
  return (
    <ModalShell
      testId="cancel-entry-modal"
      titleId="qc-cancel-entry-title"
      eyebrow="ANNULATION D’ENTRÉE PLANIFIÉE"
      title="Annuler cette commande planifiée"
      subtitle={`N° ${entry.orderNumber} · ${formatIsoDateFrench(entry.businessDate)} · ${entry.productionLine}`}
      modalClass="qc-cancel-entry-modal"
      busy={saving}
      onCancel={onCancel}
      icon={
        <div className="qc-schedule-callout warn">
          <IconAlertTriangle size={18} />
          <span>
            L’entrée reste dans l’historique avec le statut « Annulé » et sa révision d’origine. Les
            événements déjà enregistrés ne sont pas supprimés. Aucune autre commande n’est inventée
            pour la remplacer.
          </span>
        </div>
      }
      footer={
        <>
          <button type="button" className="qc-btn-cancel" onClick={onCancel} disabled={saving}>
            Conserver
          </button>
          <button
            type="button"
            className="qc-btn-validate rejete"
            onClick={() => onConfirm(reason)}
            disabled={saving}
            aria-busy={saving || undefined}
            data-testid="cancel-entry-confirm"
          >
            <span>{saving ? 'Annulation…' : 'Annuler l’entrée'}</span>
          </button>
        </>
      }
    >
      <dl className="qc-workflow-summary">
        <div>
          <dt>Commande</dt>
          <dd>{entry.orderNumber}</dd>
        </div>
        <div>
          <dt>Désignation</dt>
          <dd>{entry.productDesignation || '—'}</dd>
        </div>
        <div>
          <dt>Objectif quotidien provisoire</dt>
          <dd>{entry.dailyScheduledQuantity} pièces</dd>
        </div>
        <div>
          <dt>Événements déjà enregistrés</dt>
          <dd>{period ? periodCounters(period).firstPassInspected + periodCounters(period).reinspectionInspected : 0}</dd>
        </div>
      </dl>
      <label className="qc-field" htmlFor="qc-cancel-reason">
        <span className="qc-field-label">Motif d’annulation (facultatif)</span>
        <input
          id="qc-cancel-reason"
          type="text"
          className="qc-input"
          maxLength={240}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          disabled={saving}
          placeholder="Ex. Commande retirée du planning"
        />
      </label>
      <ErrorAlert error={error} />
    </ModalShell>
  );
}

export function SwitchOrderModal({
  currentPeriod = null,
  targetEntry,
  saving = false,
  error = null,
  onCancel,
  onConfirm,
}) {
  const hasCurrent = Boolean(currentPeriod && currentPeriod.id !== targetEntry?.period?.id);
  return (
    <ModalShell
      testId="switch-order-modal"
      titleId="qc-switch-order-title"
      eyebrow="CHANGEMENT DE COMMANDE"
      title={hasCurrent ? 'Passer à cette commande' : 'Démarrer cette commande'}
      subtitle={`N° ${targetEntry.orderNumber} · ${targetEntry.productDesignation || '—'}`}
      modalClass="qc-switch-modal"
      busy={saving}
      onCancel={onCancel}
      icon={
        <div className="qc-schedule-callout info">
          <IconInfo size={18} />
          <span>
            {hasCurrent
              ? 'La commande active sera mise en pause avec tous ses événements conservés ; elle pourra être reprise depuis le planning. Le changement est tracé dans le journal d’audit.'
              : 'La commande sera ouverte pour le contrôle. Aucun événement d’une autre commande n’est repris.'}
          </span>
        </div>
      }
      footer={
        <>
          <button type="button" className="qc-btn-cancel" onClick={onCancel} disabled={saving}>
            Annuler
          </button>
          <button
            type="button"
            className="qc-btn-validate"
            onClick={onConfirm}
            disabled={saving}
            aria-busy={saving || undefined}
            data-testid="switch-confirm"
          >
            <IconArrowRight size={17} />
            <span>
              {saving
                ? 'Changement…'
                : hasCurrent
                  ? 'Changer de commande'
                  : 'Démarrer le contrôle'}
            </span>
          </button>
        </>
      }
    >
      {hasCurrent && (
        <div className="qc-workflow-next">
          <span>Commande actuellement active</span>
          <strong>
            N° {currentPeriod.orderNumber} · {currentPeriod.firstPassInspected} /{' '}
            {currentPeriod.dailyScheduledQuantity} contrôlées
          </strong>
        </div>
      )}
      <div className="qc-workflow-next">
        <span>Commande cible</span>
        <strong>
          N° {targetEntry.orderNumber} · {targetEntry.productReference || '—'} ·{' '}
          {targetEntry.dailyScheduledQuantity} pièces planifiées
        </strong>
      </div>
      <ErrorAlert error={error} />
    </ModalShell>
  );
}
