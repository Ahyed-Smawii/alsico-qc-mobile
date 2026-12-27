import React, { useEffect, useRef, useState } from 'react';
import { IconAlertTriangle, IconCheck, IconReport, IconShield, IconX } from '../../assets/Icons';
import { createBackup, getBackupSummary, getStorageSummary, parseBackupText, restoreBackup } from '../storage/backupRepository';
import { exportBackupFile, readTextFile } from '../utils/fileTransfer';
import {
  BACKUP_EXPORT_ERROR_MESSAGE,
  describeBackupImportError,
  describeBackupRestoreError,
} from '../utils/storageFeedback';
import { useDialogFocus } from '../hooks/useDialogFocus';

function formatDateTime(iso) {
  if (!iso) return 'date inconnue';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'date inconnue';
  const pad = (value) => String(value).padStart(2, '0');
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} à ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function plural(count, singular, pluralLabel) {
  return `${count} ${count > 1 ? pluralLabel || `${singular}s` : singular}`;
}

function SummaryCounts({ summary }) {
  return (
    <div className="qc-backup-counts">
      <span><strong>{summary.orders}</strong> ordre{summary.orders > 1 ? 's' : ''}</span>
      <span><strong>{summary.sessions}</strong> session{summary.sessions > 1 ? 's' : ''}</span>
      <span><strong>{summary.events}</strong> événement{summary.events > 1 ? 's' : ''}</span>
      <span><strong>{summary.photos}</strong> photo{summary.photos > 1 ? 's' : ''}</span>
      <span><strong>{summary.journal}</strong> entrée{summary.journal > 1 ? 's' : ''} de journal</span>
      <span><strong>{summary.garmentAssignments}</strong> association{summary.garmentAssignments > 1 ? 's' : ''}</span>
    </div>
  );
}

export function BackupModal({ onClose, onRestored }) {
  const [storageSummary, setStorageSummary] = useState({ status: 'loading' });
  const [busy, setBusy] = useState(null);
  const [notice, setNotice] = useState(null);
  const [pending, setPending] = useState(null);
  const fileInputRef = useRef(null);
  const dialogRef = useRef(null);

  useDialogFocus(dialogRef);

  const isBusy = Boolean(busy);

  useEffect(() => {
    let active = true;
    getStorageSummary()
      .then((summary) => {
        if (active) setStorageSummary({ status: 'ready', summary });
      })
      .catch(() => {
        if (active) setStorageSummary({ status: 'error' });
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const handleKey = (event) => {
      if (event.key === 'Escape' && !isBusy) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isBusy, onClose]);

  const handleExport = async () => {
    if (isBusy) return;
    setBusy('export');
    setNotice(null);
    try {
      const backup = await createBackup();
      const result = await exportBackupFile(backup);
      let text;
      if (result.method === 'download') {
        text = `Sauvegarde téléchargée : ${result.fileName}.`;
      } else if (result.method === 'share') {
        text = `Sauvegarde exportée : ${result.fileName}. Enregistrez-la à l'emplacement de votre choix.`;
      } else if (result.cancelled) {
        text = `Sauvegarde générée (${result.fileName}), partage annulé. Elle reste dans le cache temporaire de l'application.`;
      } else {
        text = `Sauvegarde générée : ${result.fileName} (partage indisponible sur cet appareil).`;
      }
      setNotice({ tone: 'success', text });
    } catch {
      setNotice({ tone: 'error', text: BACKUP_EXPORT_ERROR_MESSAGE });
    } finally {
      setBusy(null);
    }
  };

  const handleFileChange = async (event) => {
    const file = event.target.files && event.target.files[0];
    event.target.value = '';
    if (!file || isBusy) return;
    setBusy('import');
    setNotice(null);
    setPending(null);
    try {
      const text = await readTextFile(file);
      const backup = parseBackupText(text);
      const summary = getBackupSummary(backup);
      setPending({ backup, summary, fileName: file.name || 'sauvegarde.json' });
    } catch (error) {
      setNotice({ tone: 'error', text: describeBackupImportError(error) });
    } finally {
      setBusy(null);
    }
  };

  const handleConfirmRestore = async () => {
    if (!pending || isBusy) return;
    setBusy('restore');
    setNotice(null);
    try {
      await restoreBackup(pending.backup, { confirm: true });
      setPending(null);
      setNotice({ tone: 'success', text: 'Sauvegarde restaurée. Rechargement des données locales…' });
      setBusy(null);
      onRestored();
    } catch (error) {
      setBusy(null);
      setNotice({ tone: 'error', text: describeBackupRestoreError(error) });
    }
  };

  const currentSummary = storageSummary.status === 'ready' ? storageSummary.summary : null;

  return (
    <div
      className="qc-modal-backdrop qc-backup-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (!isBusy && event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="qc-backup-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="qc-backup-title"
        data-testid="backup-modal"
        tabIndex={-1}
      >
        <header className="qc-modal-head">
          <div>
            <div className="qc-modal-eyebrow qc-backup-eyebrow">
              <IconShield size={15} />
              <span>DONNÉES LOCALES</span>
            </div>
            <h2 id="qc-backup-title" className="qc-modal-title">Sauvegarde et restauration</h2>
            <div className="qc-modal-sub">
              Exporter ou restaurer les données locales de cette tablette.
            </div>
          </div>
          <button
            type="button"
            className="qc-modal-close"
            onClick={onClose}
            aria-label="Fermer la sauvegarde"
            disabled={isBusy}
          >
            <IconX size={19} />
          </button>
        </header>

        <div className="qc-backup-body">
          <p className="qc-backup-intro">
            Les données restent sur cet appareil. Une sauvegarde contient les sessions, événements,
            annulations, défauts, commentaires, photographies et associations produit/illustration.
            Aucune donnée n&apos;est envoyée vers un serveur externe.
          </p>

          <section className="qc-backup-card" aria-label="Données locales actuelles">
            <h3 className="qc-backup-card-title">Données locales actuelles</h3>
            {storageSummary.status === 'loading' && (
              <div className="qc-backup-muted">Lecture des données locales…</div>
            )}
            {storageSummary.status === 'error' && (
              <div className="qc-backup-muted">Résumé local indisponible.</div>
            )}
            {currentSummary && <SummaryCounts summary={currentSummary} />}
          </section>

          <section className="qc-backup-card" aria-label="Exporter une sauvegarde">
            <h3 className="qc-backup-card-title">Exporter une sauvegarde</h3>
            <p className="qc-backup-text">
              Un fichier JSON unique, photographies incluses. Sur Android, choisissez ensuite
              l&apos;emplacement d&apos;enregistrement (Fichiers, Drive…).
            </p>
            <div className="qc-backup-card-actions">
              <button
                type="button"
                className="qc-btn-validate qc-backup-action qc-backup-export"
                onClick={handleExport}
                disabled={isBusy}
                aria-busy={busy === 'export' || undefined}
              >
                <IconReport size={17} />
                <span>{busy === 'export' ? 'Préparation…' : 'Exporter la sauvegarde'}</span>
              </button>
            </div>
          </section>

          <section className="qc-backup-card" aria-label="Restaurer une sauvegarde">
            <h3 className="qc-backup-card-title">Restaurer une sauvegarde</h3>
            <p className="qc-backup-text">
              Le fichier est vérifié avant toute modification. La restauration remplace toutes les
              données locales de cette tablette.
            </p>
            <div className="qc-backup-card-actions">
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                className="qc-file-input qc-backup-file-input"
                onChange={handleFileChange}
                disabled={isBusy}
              />
              <button
                type="button"
                className="qc-btn-cancel qc-backup-action qc-backup-choose"
                onClick={() => fileInputRef.current && fileInputRef.current.click()}
                disabled={isBusy}
                aria-busy={busy === 'import' || undefined}
              >
                <span>{busy === 'import' ? 'Vérification…' : 'Choisir un fichier de sauvegarde'}</span>
              </button>
            </div>
          </section>

          {pending && (
            <section className="qc-backup-confirm" data-testid="backup-confirm" aria-label="Confirmer la restauration">
              <div className="qc-backup-confirm-head">
                <IconAlertTriangle size={18} />
                <h3>Confirmer la restauration</h3>
              </div>
              <div className="qc-backup-confirm-file">Fichier : {pending.fileName}</div>
              <div className="qc-backup-confirm-meta">
                Export du {formatDateTime(pending.summary.exportedAt)} · {plural(pending.summary.events, 'événement')} · {plural(pending.summary.photos, 'photo')} · {plural(pending.summary.journal, 'entrée de journal', 'entrées de journal')} · {plural(pending.summary.garmentAssignments, 'association')}
              </div>
              <div className="qc-backup-warning" role="alert">
                Toutes les données locales actuelles
                {currentSummary
                  ? ` (${plural(currentSummary.events, 'événement')}, ${plural(currentSummary.photos, 'photo')})`
                  : ''}{' '}
                seront définitivement remplacées par le contenu de cette sauvegarde. Cette action est
                irréversible.
              </div>
              <div className="qc-backup-confirm-actions">
                <button
                  type="button"
                  className="qc-btn-cancel qc-backup-cancel-restore"
                  onClick={() => setPending(null)}
                  disabled={isBusy}
                >
                  Annuler
                </button>
                <button
                  type="button"
                  className="qc-btn-validate rejete qc-backup-confirm-btn"
                  onClick={handleConfirmRestore}
                  disabled={isBusy}
                  aria-busy={busy === 'restore' || undefined}
                >
                  {busy === 'restore' ? 'Restauration…' : 'Remplacer les données locales'}
                </button>
              </div>
            </section>
          )}

          {notice && (
            <div
              className={`qc-backup-notice ${notice.tone}`}
              role={notice.tone === 'error' ? 'alert' : 'status'}
              data-testid="backup-notice"
            >
              <span className="qc-backup-notice-icon" aria-hidden="true">
                {notice.tone === 'success' ? <IconCheck size={16} /> : <IconAlertTriangle size={16} />}
              </span>
              <span className="qc-backup-notice-text">{notice.text}</span>
            </div>
          )}
        </div>

        <footer className="qc-modal-foot qc-backup-foot">
          <button
            type="button"
            className="qc-btn-cancel qc-backup-close"
            onClick={onClose}
            disabled={isBusy}
          >
            Fermer
          </button>
        </footer>
      </div>
    </div>
  );
}
