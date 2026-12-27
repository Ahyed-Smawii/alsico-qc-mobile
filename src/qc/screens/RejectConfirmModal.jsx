import React, { useEffect, useMemo, useRef } from 'react';
import { IconAlertTriangle, IconRefresh, IconX } from '../../assets/Icons';
import { MODE_LABELS } from '../utils/inspection';
import { GarmentDiagram } from '../components/GarmentDiagram';
import { useDialogFocus } from '../hooks/useDialogFocus';

export function RejectConfirmModal({
  draft,
  defects,
  zoneConfig,
  order,
  garment = null,
  nextSequence,
  mode,
  saving = false,
  saveError = null,
  onRetrySave,
  onBack,
  onConfirm,
}) {
  const dialogRef = useRef(null);
  useDialogFocus(dialogRef);

  useEffect(() => {
    const handleKey = (event) => {
      if (event.key === 'Escape' && !saving) onBack();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onBack, saving]);

  const defectById = useMemo(() => {
    const map = {};
    defects.forEach((defect) => {
      map[defect.id] = defect;
    });
    return map;
  }, [defects]);

  const categoryLabelById = useMemo(() => {
    const map = {};
    zoneConfig.categories.forEach((category) => {
      map[category.id] = category.label;
    });
    return map;
  }, [zoneConfig]);

  const selectedDefects = draft.selectedIds.map((id) => defectById[id]).filter(Boolean);
  const count = selectedDefects.length;

  return (
    <div
      className="qc-modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (!saving && event.target === event.currentTarget) onBack();
      }}
    >
      <div
        ref={dialogRef}
        className="qc-reject-modal"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="qc-reject-title"
        aria-describedby="qc-reject-desc"
        tabIndex={-1}
      >
        <header className="qc-reject-head">
          <div className="qc-reject-badge" aria-hidden="true">
            <IconX size={21} strokeWidth={2.8} />
          </div>
          <div className="qc-reject-heading-text">
            <div className="qc-reject-eyebrow">CONFIRMATION DE REJET</div>
            <h2 id="qc-reject-title" className="qc-reject-title">
              Confirmer le rejet — Pièce N° {nextSequence}
            </h2>
          </div>
          <div className="qc-reject-garment">
            <GarmentDiagram garment={garment} compact />
          </div>
        </header>

        <p id="qc-reject-desc" className="qc-reject-desc">
          Vérifiez les défauts. Cette pièce sera retirée du lot et tracée dans l&apos;historique.
        </p>

        <div className="qc-reject-context" aria-label="Contexte de production">
          <span className="qc-reject-context-strong">{order.numeroOF}</span>
          <span aria-hidden="true">·</span>
          <span>{order.referenceProduit}</span>
          <span aria-hidden="true">·</span>
          <span>Pièce N° {nextSequence}</span>
          <span aria-hidden="true">·</span>
          <span>{MODE_LABELS[mode]}</span>
        </div>

        <div className="qc-reject-section">
          <div className="qc-reject-section-label">
            <span>DÉFAUTS ENREGISTRÉS</span>
            <span className="qc-reject-count">
              {count} occurrence{count > 1 ? 's' : ''}
            </span>
          </div>

          <ul className="qc-reject-list">
            {selectedDefects.map((defect) => (
              <li key={defect.id} className="qc-reject-item">
                <span className="qc-reject-item-dot" aria-hidden="true" />
                <span className="qc-reject-item-name">{defect.label}</span>
                {zoneConfig.defectCategory[defect.id] && (
                  <span className="qc-reject-item-tag">
                    {categoryLabelById[zoneConfig.defectCategory[defect.id]]}
                  </span>
                )}
              </li>
            ))}
          </ul>

          {draft.comment && (
            <div className="qc-reject-extra">
              <strong>Commentaire :</strong> {draft.comment}
            </div>
          )}

          {draft.photo && (
            <div className="qc-reject-extra qc-reject-photo">
              <img src={draft.photo.url} alt="Aperçu de la photo jointe" />
              <span>Photo jointe</span>
            </div>
          )}
        </div>

        <div className="qc-reject-warning">
          <IconAlertTriangle size={17} />
          <span>La pièce sera retirée du lot après confirmation.</span>
        </div>

        {saveError && (
          <div className="qc-save-alert qc-modal-alert" role="alert">
            <span className="qc-save-alert-icon" aria-hidden="true">
              <IconAlertTriangle size={17} />
            </span>
            <span className="qc-save-alert-text">{saveError}</span>
            <button type="button" className="qc-btn-retry" onClick={onRetrySave}>
              <IconRefresh size={15} />
              <span>Réessayer</span>
            </button>
          </div>
        )}

        <footer className="qc-reject-foot">
          <button type="button" className="qc-btn-cancel" onClick={onBack} disabled={saving}>
            Annuler — Revenir aux défauts
          </button>
          <button
            type="button"
            className="qc-btn-reject-confirm"
            onClick={onConfirm}
            disabled={saving}
            aria-busy={saving || undefined}
          >
            <IconX size={16} strokeWidth={2.8} />
            <span>{saving ? 'Enregistrement…' : 'Confirmer le rejet définitif'}</span>
          </button>
        </footer>
      </div>
    </div>
  );
}
