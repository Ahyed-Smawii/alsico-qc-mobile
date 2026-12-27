import React from 'react';
import { IconAlertTriangle, IconSettings, IconShield } from '../../assets/Icons';
import { IconArrowRight, IconClipboard, IconInfo, IconPlus } from '../components/QcIcons';
import { getGarmentById } from '../config/garmentCatalogue';
import { resolveGarmentId } from '../config/garmentAssignments';
import { formatIsoDateFrench, periodCounters } from '../utils/schedule';

export function ReadyToStartView({
  selection = null,
  businessDate,
  line,
  assignments = {},
  busy = false,
  error = null,
  onStart,
  onOpenPlanning,
  onImport,
  onConfigure,
}) {
  const action = selection ? selection.action : 'none';
  const reason = selection ? selection.reason : null;
  const entry = selection && selection.entry ? selection.entry : null;
  const period = selection && selection.period ? selection.period : null;
  const order = selection && selection.order ? selection.order : null;
  const activeSchedule = selection && selection.activeSchedule ? selection.activeSchedule : null;
  const garment = entry ? getGarmentById(resolveGarmentId(assignments, entry.productReference)) : null;
  const counters = period ? periodCounters(period) : null;

  const header = (
    <div className="qc-page-head">
      <div>
        <div className="qc-eyebrow-order">PLANNING DU JOUR · SÉLECTION AUTOMATIQUE</div>
        <h1 className="qc-page-title">
          {action === 'ready' || action === 'resume'
            ? 'Commande prête à démarrer'
            : 'Aucune commande à démarrer'}
        </h1>
        <div className="qc-page-sub">
          Chaîne {line || 'non configurée'} · {formatIsoDateFrench(businessDate)} · sélection locale
          depuis le planning approuvé en cache
        </div>
      </div>
      <div className="qc-page-actions">
        <button type="button" className="qc-btn-cancel" onClick={onOpenPlanning}>
          <span>Planning du Jour</span>
        </button>
      </div>
    </div>
  );

  if ((action === 'ready' || action === 'resume') && entry) {
    const statusLabel = action === 'resume' || entry.status?.code === 'paused' ? 'Reprendre le contrôle' : 'Démarrer le contrôle';
    return (
      <main className="qc-page qc-ready-view" data-testid="ready-to-start">
        {header}
        {error && (
          <div className="qc-save-alert" role="alert">
            <span className="qc-save-alert-icon" aria-hidden="true">
              <IconAlertTriangle size={17} />
            </span>
            <span className="qc-save-alert-text">{error}</span>
          </div>
        )}
        <section className="qc-page-card qc-ready-card" aria-label="Première commande éligible">
          <div className="qc-ready-main">
            <div className="qc-ready-kicker">
              <span className="qc-ready-position">Position {entry.position ?? order?.position ?? '—'}</span>
              <span className="qc-ready-revision">
                {activeSchedule
                  ? `${activeSchedule.revisionLabel} · séquence ${activeSchedule.sequenceNumber}`
                  : 'Planning local'}
              </span>
            </div>
            <div className="qc-ready-order-number">N° {entry.orderNumber}</div>
            <div className="qc-ready-designation">{entry.productDesignation || 'Désignation non renseignée'}</div>
            <div className="qc-ready-reference">{entry.productReference || 'Référence non renseignée'}</div>

            <dl className="qc-ready-facts">
              <div>
                <dt>Objectif quotidien provisoire</dt>
                <dd>{counters ? counters.dailyScheduledQuantity : entry.dailyScheduledQuantity} pièces</dd>
              </div>
              <div>
                <dt>Déjà contrôlées (1er contrôle)</dt>
                <dd>{counters ? counters.firstPassInspected : 0} pièces</dd>
              </div>
              <div>
                <dt>Total commande</dt>
                <dd>
                  {Number.isInteger(entry.totalOrderQuantity)
                    ? `${entry.totalOrderQuantity} pièces`
                    : 'Non renseigné'}
                </dd>
              </div>
              <div>
                <dt>Illustration associée</dt>
                <dd>{garment ? garment.shortName : 'Non associée'}</dd>
              </div>
            </dl>

            <div className="qc-schedule-callout info">
              <IconInfo size={18} />
              <span>
                L’objectif quotidien est une cible provisoire du 1er contrôle QC. La production
                officielle n’est ni confirmée ni déduite des événements QC. Rien n’est enregistré
                avant votre confirmation explicite.
              </span>
            </div>

            <div className="qc-ready-actions">
              <button
                type="button"
                className="qc-btn-validate qc-ready-start"
                onClick={() => onStart(entry)}
                disabled={busy}
                data-testid="ready-start"
              >
                <IconClipboard size={18} />
                <span>{busy ? 'Ouverture…' : statusLabel}</span>
              </button>
              <button type="button" className="qc-btn-cancel" onClick={onOpenPlanning} disabled={busy}>
                <span>Voir toute la file du jour</span>
              </button>
            </div>
          </div>
          <aside className="qc-ready-side" aria-hidden="true">
            <IconShield size={32} />
            <div className="qc-ready-side-title">Objectif atteint ≠ production terminée</div>
            <p>
              Le contrôle QC d’une commande peut être clôturé et la production officielle rester
              « En attente de confirmation ».
            </p>
          </aside>
        </section>
      </main>
    );
  }

  return (
    <main className="qc-page qc-ready-view" data-testid="ready-to-start">
      {header}
      {error && (
        <div className="qc-save-alert" role="alert">
          <span className="qc-save-alert-icon" aria-hidden="true">
            <IconAlertTriangle size={17} />
          </span>
          <span className="qc-save-alert-text">{error}</span>
        </div>
      )}
      <section className="qc-page-card qc-empty-state qc-ready-empty" data-testid="ready-empty">
        <span className="qc-empty-icon" aria-hidden="true">
          <IconInfo size={26} />
        </span>
        <h2 className="qc-empty-title">
          {reason === 'LINE_REQUIRED'
            ? 'Chaîne de production non configurée'
            : reason === 'NO_SCHEDULE'
              ? 'Aucun planning disponible.'
              : 'Aucune commande éligible sur cette date'}
        </h2>
        <p className="qc-empty-text">
          {reason === 'LINE_REQUIRED'
            ? 'La chaîne assignée au poste est nécessaire pour sélectionner automatiquement la première commande planifiée.'
            : reason === 'NO_SCHEDULE'
              ? 'Importez un package de planning approuvé exporté par Study 4. Aucune commande fictive n’est chargée automatiquement.'
              : 'Toutes les commandes planifiées de cette chaîne pour cette date sont clôturées, reportées ou annulées, ou aucune entrée ne correspond à cette date. Consultez le planning du jour.'}
        </p>
        <div className="qc-empty-actions">
          {reason === 'LINE_REQUIRED' ? (
            <button type="button" className="qc-btn-validate" onClick={onConfigure}>
              <IconSettings size={16} />
              <span>Configurer le poste</span>
            </button>
          ) : (
            <button type="button" className="qc-btn-validate" onClick={onImport}>
              <IconPlus size={17} />
              <span>Importer un planning approuvé</span>
            </button>
          )}
          <button type="button" className="qc-btn-cancel" onClick={onOpenPlanning}>
            <IconArrowRight size={16} />
            <span>Ouvrir Planning du Jour</span>
          </button>
        </div>
      </section>
    </main>
  );
}
