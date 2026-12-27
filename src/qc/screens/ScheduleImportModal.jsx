import React, { useEffect, useRef, useState } from 'react';
import { IconAlertTriangle, IconShield, IconX } from '../../assets/Icons';
import { IconInfo, IconPlus } from '../components/QcIcons';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { previewScheduleForWorkstation, describeScheduleError } from '../storage/scheduleRepository';
import {
  buildDemoSchedulePackage,
  formatDateTimeFrench,
  formatIsoDateFrench,
  normalizeLine,
} from '../utils/schedule';

function readFileText(file) {
  if (file && typeof file.text === 'function') {
    return file.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('read'));
    reader.readAsText(file);
  });
}

function SummaryGrid({ summary }) {
  if (!summary) return null;
  return (
    <dl className="qc-schedule-summary">
      <div>
        <dt>Révision</dt>
        <dd>{summary.revisionLabel} · séquence {summary.sequenceNumber}</dd>
      </div>
      <div>
        <dt>Version</dt>
        <dd>{summary.versionId}</dd>
      </div>
      <div>
        <dt>Source</dt>
        <dd>
          {summary.sourceApplication?.name || summary.sourceApplication?.id || 'Study 4'}
          {summary.sourceProvenance?.fileName ? ` · ${summary.sourceProvenance.fileName}` : ''}
        </dd>
      </div>
      <div>
        <dt>Export</dt>
        <dd>{summary.exportedAt ? formatDateTimeFrench(summary.exportedAt) : '—'}</dd>
      </div>
      <div>
        <dt>Périmètre</dt>
        <dd>
          {summary.entries} entrée(s) · {summary.orders} commande(s) · {summary.lines.join(', ') || '—'}
        </dd>
      </div>
      <div>
        <dt>Chaîne / date du poste</dt>
        <dd>
          {summary.matchingLineEntries} entrée(s) pour cette chaîne · {summary.matchingDateEntries} à la date
          sélectionnée
        </dd>
      </div>
    </dl>
  );
}

function PreviewEntries({ entries, line, businessDate }) {
  const lineKey = normalizeLine(line);
  const matching = entries
    .filter((entry) => normalizeLine(entry.productionLine) === lineKey)
    .slice()
    .sort((a, b) => {
      if (a.businessDate !== b.businessDate) return String(a.businessDate).localeCompare(String(b.businessDate));
      return (a.sequenceInDay ?? 0) - (b.sequenceInDay ?? 0);
    });
  if (matching.length === 0) return null;
  return (
    <div className="qc-schedule-preview-entries">
      <div className="qc-schedule-section-label">Aperçu des entrées pour « {line} »</div>
      <ul>
        {matching.map((entry) => (
          <li
            key={entry.scheduleEntryId}
            className={entry.businessDate === businessDate ? 'matches-date' : ''}
          >
            <span className="qc-schedule-preview-date">
              {formatIsoDateFrench(entry.businessDate)}
            </span>
            <strong>{entry.orderNumber}</strong>
            <span>{entry.productReference}</span>
            <span className="qc-schedule-preview-designation">{entry.productDesignation}</span>
            <span>
              {entry.dailyScheduledQuantity} pcs
              {Number.isInteger(entry.totalOrderQuantity) ? ` / total ${entry.totalOrderQuantity}` : ''}
            </span>
            <span className="qc-schedule-preview-seq">Séquence {entry.sequenceInDay ?? '—'}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ScheduleImportModal({ line, businessDate, onCancel, onApply }) {
  const dialogRef = useRef(null);
  const inputRef = useRef(null);
  const [fileName, setFileName] = useState(null);
  const [sourceMode, setSourceMode] = useState(null);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState(null);
  const [applying, setApplying] = useState(false);
  const [applyError, setApplyError] = useState(null);

  useDialogFocus(dialogRef);

  useEffect(() => {
    const handleKey = (event) => {
      if (event.key === 'Escape' && !applying) onCancel();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [applying, onCancel]);

  const runPreview = async (packageObject, nameOfFile, mode) => {
    setError(null);
    setApplyError(null);
    setFileName(nameOfFile);
    setSourceMode(mode);
    try {
      const result = await previewScheduleForWorkstation(packageObject, { line, businessDate });
      setPreview(result);
    } catch (previewError) {
      setPreview(null);
      setError(describeScheduleError(previewError));
    }
  };

  const handleFile = async (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    setPreview(null);
    setError(null);
    setApplyError(null);
    setFileName(file.name || 'planning.json');
    setSourceMode('file');
    try {
      const content = await readFileText(file);
      let parsed;
      try {
        parsed = JSON.parse(content);
      } catch {
        setError(
          "Le fichier n’est pas un JSON valide. Importez le package JSON exporté par Study 4, sans le modifier.",
        );
        return;
      }
      const result = await previewScheduleForWorkstation(parsed, { line, businessDate });
      setPreview(result);
    } catch (readError) {
      setError(
        "Impossible de lire le fichier sélectionné. Aucune donnée locale n’a été modifiée.",
      );
    } finally {
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleDemo = async () => {
    const demoPackage = buildDemoSchedulePackage({ businessDate, line });
    await runPreview(demoPackage, 'jeu-demo-synthetique.json', 'demo');
  };

  const handleApply = async () => {
    if (!preview || preview.action !== 'apply' || applying) return;
    setApplying(true);
    setApplyError(null);
    try {
      await onApply(preview.package);
    } catch (applyFailure) {
      setApplyError(describeScheduleError(applyFailure));
    } finally {
      setApplying(false);
    }
  };

  const busy = applying;
  const canApply = preview && preview.action === 'apply';
  const isDuplicate = preview && preview.action === 'duplicate';
  const isBlocked = preview && preview.action === 'blocked';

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
        className="qc-order-form-modal qc-schedule-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="qc-schedule-import-title"
        data-testid="schedule-import-modal"
        tabIndex={-1}
      >
        <header className="qc-modal-head">
          <div>
            <div className="qc-modal-eyebrow qc-order-form-eyebrow">
              <span>IMPORT LOCAL · CONTRAT STUDY 4</span>
            </div>
            <h2 id="qc-schedule-import-title" className="qc-modal-title">
              Importer un planning approuvé
            </h2>
            <div className="qc-modal-sub">
              Package JSON exporté par Study 4 · validation locale du schéma, de la provenance, de la
              chaîne « {line || 'non configurée'} » et de la date · aucune connexion réseau.
            </div>
          </div>
          <button
            type="button"
            className="qc-modal-close"
            onClick={onCancel}
            disabled={busy}
            aria-label="Fermer l'import de planning"
          >
            <IconX size={19} />
          </button>
        </header>

        <div className="qc-order-form qc-schedule-modal-body">
          <div className="qc-order-form-body">
            {!line && (
              <div className="qc-schedule-callout warn" role="status">
                <IconAlertTriangle size={18} />
                <span>
                  Configurez d’abord la chaîne de production du poste dans les paramètres avant
                  d’importer un planning.
                </span>
              </div>
            )}

            <section className="qc-schedule-import-source" aria-label="Fichier de planning">
              <div className="qc-schedule-section-label">1 · Choisir le package Study 4</div>
              <input
                ref={inputRef}
                id="qc-schedule-file"
                type="file"
                accept=".json,application/json"
                className="qc-file-input"
                onChange={handleFile}
                disabled={busy}
                data-testid="schedule-file-input"
              />
              <div className="qc-schedule-import-actions">
                <label
                  htmlFor="qc-schedule-file"
                  className={`qc-btn-validate qc-schedule-file-btn ${busy ? 'is-disabled' : ''}`}
                  aria-disabled={busy || undefined}
                  data-testid="schedule-choose-file"
                >
                  <IconPlus size={17} />
                  <span>Choisir un fichier JSON</span>
                </label>
                <span className="qc-schedule-file-name">
                  {fileName ? `Fichier : ${fileName}` : 'Aucun fichier sélectionné'}
                </span>
              </div>
              <p className="qc-form-hint">
                Le fichier est lu localement sur cette tablette. Aucun endpoint, serveur ou navigateur
                Study 4 n’est contacté.
              </p>
            </section>

            <section className="qc-schedule-demo" aria-label="Jeu de démonstration synthétique">
              <div className="qc-schedule-section-label">Présentation uniquement · jeu synthétique</div>
              <p className="qc-form-hint">
                Jeu de données synthétique clairement identifié, réservé à la démonstration
                d’internat. Il ne contient aucune commande, référence ou quantité réelle ALSICO et
                n’est jamais chargé automatiquement.
              </p>
              <button
                type="button"
                className="qc-btn-cancel qc-schedule-demo-btn"
                onClick={handleDemo}
                disabled={busy || !line}
                data-testid="schedule-demo-load"
              >
                <span>Prévisualiser le jeu synthétique de présentation</span>
              </button>
            </section>

            {(error || applyError) && (
              <div className="qc-save-alert qc-schedule-alert" role="alert" data-testid="schedule-import-error">
                <span className="qc-save-alert-icon" aria-hidden="true">
                  <IconAlertTriangle size={17} />
                </span>
                <span className="qc-save-alert-text">{applyError || error}</span>
              </div>
            )}

            {preview && (
              <section className="qc-schedule-preview" aria-label="Aperçu du planning">
                <div className="qc-schedule-section-label">
                  2 · Validation et aperçu
                  <span
                    className={`qc-schedule-state-tag ${
                      canApply ? 'ok' : isDuplicate ? 'info' : 'error'
                    }`}
                    data-testid="schedule-preview-state"
                  >
                    {canApply ? 'Prêt à appliquer' : isDuplicate ? 'Déjà importé' : 'Refusé'}
                  </span>
                </div>

                {sourceMode === 'demo' && (
                  <div className="qc-schedule-callout info" role="note">
                    <IconInfo size={18} />
                    <span>
                      Source : jeu synthétique de présentation uniquement — aucune donnée de
                      production réelle.
                    </span>
                  </div>
                )}

                {isDuplicate && (
                  <div className="qc-schedule-callout info" data-testid="schedule-duplicate-notice">
                    <IconShield size={18} />
                    <span>
                      Cette version de planning ({preview.package.scheduleVersion.revisionLabel}) est
                      déjà enregistrée sur cet appareil. L’import est idempotent : aucune donnée n’est
                      dupliquée ni réécrite.
                    </span>
                  </div>
                )}

                {preview.summary && <SummaryGrid summary={preview.summary} />}

                {preview.errors.length > 0 && (
                  <div className="qc-schedule-issues error" data-testid="schedule-preview-errors">
                    <strong>Import impossible</strong>
                    <ul>
                      {preview.errors.map((item, index) => (
                        <li key={`${item.code}-${index}`}>
                          <span>{item.message}</span>
                          {item.path && <code>{item.path}</code>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {preview.warnings.length > 0 && (
                  <div className="qc-schedule-issues warn" data-testid="schedule-preview-warnings">
                    <strong>Avertissements</strong>
                    <ul>
                      {preview.warnings.map((item, index) => (
                        <li key={`${item.code}-${index}`}>
                          <span>{item.message}</span>
                          {item.path && <code>{item.path}</code>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {preview.package && (
                  <PreviewEntries
                    entries={preview.package.entries}
                    line={line}
                    businessDate={businessDate}
                  />
                )}

                {isBlocked && preview.summary && (
                  <p className="qc-form-hint">
                    Aucune donnée locale n’a été modifiée. Corrigez le package côté Study 4 ou
                    sélectionnez un export publié plus récent.
                  </p>
                )}
              </section>
            )}

            <p className="qc-form-hint">
              Un import valide enregistre le snapshot complet hors ligne, crée les entrées et périodes
              de contrôle locales, et conserve les versions précédentes. Une révision plus ancienne
              est refusée ; les événements historiques ne sont jamais réécrits.
            </p>
          </div>

          <footer className="qc-modal-foot qc-order-form-foot qc-schedule-modal-foot">
            <button
              type="button"
              className="qc-btn-cancel qc-order-form-cancel"
              onClick={onCancel}
              disabled={busy}
            >
              {isDuplicate ? 'Fermer' : 'Annuler'}
            </button>
            <button
              type="button"
              className="qc-btn-validate qc-order-form-submit"
              onClick={handleApply}
              disabled={!canApply || busy}
              aria-busy={busy || undefined}
              data-testid="schedule-apply"
            >
              <IconShield size={17} />
              <span>{busy ? 'Application…' : 'Appliquer le planning'}</span>
            </button>
          </footer>
        </div>
      </div>
    </div>
  );
}
