import React from 'react';
import { IconCheck, IconCamera, IconAlertTriangle } from '../../assets/Icons';

/**
 * Redesigned Defect Selection Workspace (Split Left Catalogue / Right Slip + Sticky Footer).
 * Zero empty void! Preserves EXACT preliminary paper-form defect wording (zero invented codes).
 */
const DEFECT_GROUPS = [
  { key: 'Couture', title: 'Couture', ids: ['def-points-casses', 'def-points-sautes', 'def-arret', 'def-couture-mal-faite'] },
  { key: 'Finition', title: 'Finition & aspect', ids: ['def-ourlet', 'def-fil-non-coupe', 'def-tache', 'def-trace-aiguille'] },
  { key: 'Autres', title: 'À vérifier & divers', ids: ['def-fourrure-couture', 'def-autre'] },
];

export function DefectSplitWorkspace({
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
  const selectedObjects = selectedIds
    .map((id) => defects.find((d) => d.id === id))
    .filter(Boolean);

  return (
    <div className="tx-defect-workspace">
      <div className="tx-defect-split">
        {/* LEFT — Structured Preliminary Defect Catalogue */}
        <section className="tx-defect-left" aria-label="Catalogue des défauts préliminaires">
          <div className={`tx-pane-banner ${outcome}`}>
            <div>
              <div className="tx-pane-title">
                {isRejet ? 'REJETÉ — Sélection des défauts' : 'RETOUCHE — Sélection des défauts'}
              </div>
              <div className="tx-pane-sub">
                Libellés préliminaires issus de la fiche papier (aucun code officiel inventé) · Sélection multiple active
              </div>
            </div>
            <span className={`tx-pill-tag ${inspectionMode === 'reinspection' ? 'rework' : 'petrol'}`}>
              {inspectionMode === 'reinspection' ? 'Recontrôle' : '1er contrôle'}
            </span>
          </div>

          <div className="tx-defect-scroll">
            {DEFECT_GROUPS.map((group) => {
              const items = group.ids
                .map((id) => defects.find((d) => d.id === id))
                .filter(Boolean);
              return (
                <div key={group.key}>
                  <div className="tx-group-heading">{group.title}</div>
                  <div className="tx-defect-grid">
                    {items.map((def) => {
                      const isSelected = selectedIds.includes(def.id);
                      return (
                        <button
                          key={def.id}
                          type="button"
                          className={`tx-defect-item ${isSelected ? `selected ${outcome}` : ''}`}
                          onClick={() => onToggleDefect(def.id)}
                          aria-pressed={isSelected}
                        >
                          <span className="tx-check-sq" aria-hidden="true">
                            {isSelected && <IconCheck size={14} strokeWidth={3.2} />}
                          </span>
                          <span>
                            <span className="tx-defect-name">{def.label}</span>
                            {def.wordingToVerify && (
                              <span className="tx-defect-flag">Libellé à vérifier</span>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* RIGHT — Inspection Slip Summary, Comment & Photo */}
        <aside className="tx-defect-right" aria-label="Fiche récapitulative de la pièce">
          <div className="tx-pane-banner">
            <div>
              <div className="tx-pane-title" style={{ fontSize: 15 }}>
                <span className="tx-section-num">04</span>
                Fiche de non-conformité
              </div>
              <div className="tx-pane-sub">
                {activeOF.numeroOF} · {activeOF.referenceProduit}
              </div>
            </div>
          </div>

          <div className="tx-slip-body">
            <div className="tx-slip-counter">
              <div>
                <div className="tx-field-lbl" style={{ marginBottom: 2 }}>Défauts sélectionnés</div>
                <div style={{ fontSize: 12.5, color: '#525E69' }}>
                  pour <strong>1 pièce</strong> déclarée en{' '}
                  <strong style={{ color: isRejet ? '#871F1F' : '#754304' }}>
                    {isRejet ? 'REJETÉ' : 'RETOUCHE'}
                  </strong>
                </div>
              </div>
              <span className="tx-slip-big">{selectedIds.length}</span>
            </div>

            <div>
              <div className="tx-field-lbl">Résumé de la sélection</div>
              {selectedObjects.length === 0 ? (
                <div className="tx-empty-hint">
                  Sélectionnez au moins un défaut dans le catalogue à gauche.
                </div>
              ) : (
                <div className="tx-slip-chips">
                  {selectedObjects.map((d) => (
                    <span key={d.id} className={`tx-sel-chip ${outcome}`}>
                      <span>{d.label}</span>
                      <button
                        type="button"
                        onClick={() => onToggleDefect(d.id)}
                        aria-label={`Retirer ${d.label}`}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <hr className="tx-stitch-h" />

            <div>
              <label className="tx-field-lbl" htmlFor="tx-defect-comment">
                Commentaire (optionnel)
              </label>
              <textarea
                id="tx-defect-comment"
                className="tx-textarea"
                value={comment}
                onChange={(e) => onChangeComment(e.target.value)}
                placeholder="Préciser la zone du vêtement si utile (ex. poche poitrine gauche, patte de zip, ourlet manche)..."
              />
            </div>

            <div>
              <span className="tx-field-lbl">Pièce jointe photographique (simulation UI)</span>
              <button
                type="button"
                className={`tx-photo-zone ${photoAttached ? 'attached' : ''}`}
                onClick={onTogglePhoto}
              >
                <IconCamera size={22} />
                <span>
                  {photoAttached
                    ? 'Photo jointe à la fiche (simulé) — Appuyer pour retirer'
                    : 'Prendre / joindre une photo (caméra tablette)'}
                </span>
              </button>
            </div>
          </div>
        </aside>
      </div>

      {/* STICKY ACTION FOOTER — Explicit Confirm Guard for REJETÉ */}
      {isRejet && confirmingReject ? (
        <footer className="tx-sticky-footer confirming" role="alertdialog" aria-label="Confirmation de rejet définitif">
          <div className="tx-foot-summary" style={{ color: '#871F1F', fontWeight: 700, flex: 1, minWidth: 260 }}>
            <IconAlertTriangle size={22} />
            <span>
              Confirmer le <strong>REJET DÉFINITIF</strong> d&apos;1 pièce ({selectedIds.length} défaut{selectedIds.length > 1 ? 's' : ''}) sur{' '}
              <span className="tx-mono">{activeOF.numeroOF}</span> ?
            </span>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" className="tx-foot-btn cancel" onClick={onCancelRejectConfirm}>
              Retour
            </button>
            <button type="button" className="tx-foot-btn rejete-solid" onClick={onCommit}>
              <IconCheck size={18} strokeWidth={3} />
              <span>Confirmer le REJET</span>
            </button>
          </div>
        </footer>
      ) : (
        <footer className="tx-sticky-footer">
          <button type="button" className="tx-foot-btn cancel" onClick={onCancel}>
            Annuler
          </button>

          <div className="tx-foot-summary">
            <span className="tx-mono" style={{ fontWeight: 700, color: '#10212E' }}>
              1 pièce · {selectedIds.length} défaut{selectedIds.length > 1 ? 's' : ''}
            </span>
            <span style={{ color: '#525E69' }}>
              {isRejet ? 'Étape suivante : confirmation de rejet' : 'Action réversible via Annuler'}
            </span>
          </div>

          {isRejet ? (
            <button
              type="button"
              className="tx-foot-btn rejete-outline"
              disabled={selectedIds.length === 0}
              onClick={onRequestRejectConfirm}
            >
              <span>Continuer vers confirmation ({selectedIds.length})</span>
            </button>
          ) : (
            <button
              type="button"
              className="tx-foot-btn retouche"
              disabled={selectedIds.length === 0}
              onClick={onCommit}
            >
              <IconCheck size={18} strokeWidth={3} />
              <span>Valider RETOUCHE ({selectedIds.length})</span>
            </button>
          )}
        </footer>
      )}
    </div>
  );
}
