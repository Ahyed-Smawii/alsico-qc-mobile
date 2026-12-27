import React from 'react';
import { IconSettings } from '../../assets/Icons';
import { IconClipboard, IconPlus, IconArrowLeft, IconInfo } from '../components/QcIcons';

export function FirstLaunchView({
  workstation,
  hasOrders,
  onConfigure,
  onCreateOrder,
  onOpenOrders,
  onOpenPlanning,
  onImportSchedule,
}) {
  const configured = Boolean(workstation.ligne && workstation.inspecteurRef);
  return (
    <main className="qc-page qc-first-launch" data-testid="first-launch">
      <div className="qc-page-head">
        <div>
          <div className="qc-eyebrow-order">ALSICO QC · CONTRÔLE QUALITÉ FIN DE CHAÎNE</div>
          <h1 className="qc-page-title">Aucun ordre en cours</h1>
          <div className="qc-page-sub">
            Les inspections sont enregistrées uniquement sur cette tablette.
          </div>
        </div>
      </div>

      <section className="qc-page-card qc-empty-state qc-first-card" aria-label="Première utilisation">
        <span className="qc-empty-icon" aria-hidden="true">
          <IconClipboard size={26} />
        </span>
        <h2 className="qc-empty-title">Prêt pour la première inspection</h2>
        <p className="qc-empty-text">
          Aucune session n&apos;existe encore sur cet appareil. Vérifiez la configuration locale
          du poste de travail, puis créez ou activez un ordre de fabrication pour ouvrir une
          session d&apos;inspection.
        </p>

        <dl className="qc-first-workstation">
          <div>
            <dt>Chaîne de production</dt>
            <dd>{workstation.ligne || 'Non renseignée'}</dd>
          </div>
          <div>
            <dt>Matricule / référence inspecteur</dt>
            <dd>{workstation.inspecteurRef || 'Non renseigné'}</dd>
          </div>
          <div>
            <dt>Langue</dt>
            <dd>Français</dd>
          </div>
        </dl>
        <p className={`qc-first-status ${configured ? 'ready' : 'pending'}`}>
          <IconInfo size={15} />
          <span>
            {configured
              ? 'Poste de travail configuré localement sur cette tablette.'
              : 'Configuration du poste à compléter avant le pilote.'}
          </span>
        </p>

        <div className="qc-empty-actions">
          <button
            type="button"
            className="qc-btn-validate qc-btn-first-create"
            onClick={onCreateOrder}
            data-testid="first-create-order"
          >
            <IconPlus size={17} />
            <span>Créer un ordre de fabrication</span>
          </button>
          {hasOrders && (
            <button
              type="button"
              className="qc-btn-cancel qc-btn-first-orders"
              onClick={onOpenOrders}
              data-testid="first-open-orders"
            >
              <span>Voir les ordres enregistrés</span>
            </button>
          )}
          <button
            type="button"
            className="qc-btn-cancel qc-btn-first-settings"
            onClick={onConfigure}
            data-testid="first-open-settings"
          >
            <IconSettings size={16} />
            <span>Configurer le poste</span>
          </button>
        </div>

        <p className="qc-first-note">
          Saisie manuelle locale temporaire pour le pilote : aucune connexion Divatex, aucun compte
          utilisateur authentifié.
        </p>
      </section>

      <section
        className="qc-page-card qc-empty-state qc-first-planning"
        aria-label="Planning du jour"
        data-testid="first-planning-empty"
      >
        <span className="qc-empty-icon" aria-hidden="true">
          <IconClipboard size={26} />
        </span>
        <h2 className="qc-empty-title">Aucun planning disponible.</h2>
        <p className="qc-empty-text">
          Aucune commande planifiée n&apos;est chargée automatiquement sur cet appareil. Importez un
          package JSON de planning approuvé exporté par Study 4, ou consultez l&apos;écran Planning
          du Jour.
        </p>
        <div className="qc-empty-actions">
          <button
            type="button"
            className="qc-btn-validate qc-first-import-schedule"
            onClick={onImportSchedule}
            data-testid="first-import-schedule"
          >
            <IconPlus size={17} />
            <span>Importer un planning approuvé</span>
          </button>
          <button
            type="button"
            className="qc-btn-cancel qc-first-open-planning"
            onClick={onOpenPlanning}
            data-testid="first-open-planning"
          >
            <span>Ouvrir Planning du Jour</span>
          </button>
        </div>
        <p className="qc-first-note">
          Une absence de planning n&apos;est jamais remplacée par des commandes fictives. La
          synchronisation externe n&apos;est pas configurée.
        </p>
      </section>
    </main>
  );
}

export function EmptyHistoryView({ onBack }) {
  return (
    <main className="qc-page qc-empty-history" data-testid="empty-history">
      <div className="qc-page-head">
        <div>
          <div className="qc-eyebrow-order">HISTORIQUE DE LA SESSION</div>
          <h1 className="qc-page-title">Historique local</h1>
          <div className="qc-page-sub">Aucune inspection enregistrée sur cet appareil.</div>
        </div>
        <button type="button" className="qc-btn-cancel qc-btn-back" onClick={onBack}>
          <IconArrowLeft size={16} />
          <span>Retour à l&apos;accueil</span>
        </button>
      </div>
      <section className="qc-page-card qc-empty-state">
        <h2 className="qc-empty-title">Aucun historique local</h2>
        <p className="qc-empty-text">
          L&apos;historique d&apos;une session apparaît ici dès qu&apos;un ordre de fabrication
          est actif et qu&apos;une pièce est enregistrée.
        </p>
      </section>
    </main>
  );
}
