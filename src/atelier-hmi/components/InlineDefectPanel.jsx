import React from 'react';
import { IconCheck, IconCamera, IconAlertTriangle } from '../../assets/Icons';

/**
 * Inline Defect Selection Panel (replaces modal popup inside Region C).
 * Uses ONLY the existing preliminary paper-form defect list (no invented official codes).
 * REJETÉ requires an explicit inline second-step confirmation before recording.
 */
export function InlineDefectPanel({
  outcome,
  defects,
  selectedIds,
  onToggleDefect,
  comment,
  onChangeComment,
  photoAttached,
  onTogglePhoto,
  confirmingReject,
  onRequestRejectConfirm,
  onCancelRejectConfirm,
  onCancel,
  onCommit,
  activeOF,
  inspectionMode,
}) {
  const isRejet = outcome === 'rejete';
  const selectedLabels = selectedIds
    .map((id) => defects.find((d) => d.id === id)?.label || id)
    .join(', ');

  return (
    <section
      className="ahmi-defect-panel"
      aria-label={isRejet ? 'Sélection des défauts — Rejeté' : 'Sélection des défauts — Retouche'}
    >
      <div className={`ahmi-defect-head ${outcome}`}>
        <div>
          <div className="ahmi-defect-title">
            {isRejet ? 'REJETÉ — Sélection des défauts' : 'RETOUCHE — Sélection des défauts'}
            {' '}
            <span style={{ fontWeight: 600, fontSize: 13, color: '#435161' }}>
              ({inspectionMode === 'reinspection' ? 'Recontrôle' : '1er contrôle'})
            </span>
          </div>
          <div className="ahmi-note">
            <strong>{selectedIds.length}</strong> occurrence(s) sélectionnée(s) pour <strong>1 pièce</strong> ·
            Liste préliminaire issue de la fiche papier (aucun code officiel inventé).
          </div>
        </div>
        <button type="button" className="ahmi-action-btn cancel" onClick={onCancel} style={{ minHeight: 42, padding: '0 16px' }}>
          Fermer
        </button>
      </div>

      <div className="ahmi-defect-body">
        <div className="ahmi-defect-grid">
          {defects.map((def) => {
            const isSelected = selectedIds.includes(def.id);
            return (
              <button
                key={def.id}
                type="button"
                className={`ahmi-defect-tile ${isSelected ? `selected ${outcome}` : ''}`}
                onClick={() => onToggleDefect(def.id)}
                aria-pressed={isSelected}
              >
                <span className="ahmi-defect-box" aria-hidden="true">
                  {isSelected && <IconCheck size={14} strokeWidth={3.2} />}
                </span>
                <span>
                  <span className="ahmi-defect-label">{def.label}</span>
                  {def.wordingToVerify && (
                    <span className="ahmi-defect-warn">Libellé à vérifier</span>
                  )}
                </span>
              </button>
            );
          })}
        </div>

        <div className="ahmi-defect-extras">
          <input
            type="text"
            className="ahmi-input"
            value={comment}
            onChange={(e) => onChangeComment(e.target.value)}
            placeholder="Commentaire optionnel (ex. poche poitrine gauche, zip)..."
            aria-label="Commentaire optionnel"
          />
          <button
            type="button"
            className={`ahmi-photo-btn ${photoAttached ? 'attached' : ''}`}
            onClick={onTogglePhoto}
          >
            <IconCamera size={18} />
            <span>{photoAttached ? 'Photo jointe (simulé)' : 'Joindre photo (simulé)'}</span>
          </button>
        </div>
      </div>

      {isRejet && confirmingReject ? (
        <div className="ahmi-confirm-bar" role="alertdialog" aria-label="Confirmation de rejet définitif">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#7F1D1D', fontSize: 13.5, fontWeight: 700, flex: 1, minWidth: 220 }}>
            <IconAlertTriangle size={22} />
            <span>
              Confirmer le <strong>REJET DÉFINITIF</strong> de 1 pièce ({activeOF.numeroOF}) —{' '}
              {selectedIds.length} défaut(s) : {selectedLabels}.
            </span>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" className="ahmi-action-btn cancel" onClick={onCancelRejectConfirm}>
              Retour
            </button>
            <button type="button" className="ahmi-action-btn rejete" onClick={onCommit}>
              <IconCheck size={18} strokeWidth={3} />
              <span>Confirmer le REJET</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="ahmi-defect-foot">
          <button type="button" className="ahmi-action-btn cancel" onClick={onCancel}>
            Annuler
          </button>

          {isRejet ? (
            <button
              type="button"
              className="ahmi-action-btn rejete"
              disabled={selectedIds.length === 0}
              onClick={onRequestRejectConfirm}
            >
              <span>Continuer vers confirmation ({selectedIds.length})</span>
            </button>
          ) : (
            <button
              type="button"
              className="ahmi-action-btn retouche"
              disabled={selectedIds.length === 0}
              onClick={onCommit}
            >
              <IconCheck size={18} strokeWidth={3} />
              <span>Valider RETOUCHE ({selectedIds.length} défaut{selectedIds.length > 1 ? 's' : ''})</span>
            </button>
          )}
        </div>
      )}
    </section>
  );
}
