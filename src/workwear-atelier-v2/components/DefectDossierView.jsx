import React from 'react';
import { IconCheck, IconCamera, IconAlertTriangle } from '../../assets/Icons';
import { GARMENT_ZONES } from './GarmentFlatIllustration';

const DEFECT_GROUPS = [
  { key: 'couture', label: '01 · Couture', ids: ['def-points-casses', 'def-points-sautes', 'def-arret', 'def-couture-mal-faite'] },
  { key: 'finition', label: '02 · Finition & aspect', ids: ['def-ourlet', 'def-fil-non-coupe', 'def-tache', 'def-trace-aiguille'] },
  { key: 'divers', label: '03 · À vérifier & divers', ids: ['def-fourrure-couture', 'def-autre'] },
];

export function DefectDossierView({
  outcome,
  defects,
  selectedIds,
  onToggleDefect,
  selectedZones,
  onToggleZone,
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
}) {
  const isRejet = outcome === 'rejete';
  const selectedDefects = selectedIds.map((id) => defects.find((d) => d.id === id)).filter(Boolean);
  const selectedZoneLabels = selectedZones
    .map((id) => GARMENT_ZONES.find((z) => z.id === id)?.label)
    .filter(Boolean);

  return (
    <>
      <div className="wa-title-block" style={{ paddingBottom: 10 }}>
        <div className="wa-eyebrow" style={{ color: isRejet ? '#8E2228' : '#8A4F10' }}>
          {isRejet ? 'Dossier de rejet · confirmation obligatoire' : 'Dossier de retouche · sélection multi-défauts'}
        </div>
        <h1 className="wa-headline" style={{ fontSize: 25 }}>
          {isRejet ? 'Déclaration de rejet' : 'Déclaration de retouche'}
        </h1>
        <div className="wa-subline" style={{ marginTop: 3, fontSize: 12.5 }}>
          <span>Libellés préliminaires de la fiche papier (aucun code officiel inventé)</span>
          <span className="wa-sep">·</span>
          <strong className="wa-mono">{activeOF.numeroOF}</strong>
        </div>
      </div>

      <div className="wa-dossier-scroll">
        {DEFECT_GROUPS.map((group) => {
          const items = group.ids.map((id) => defects.find((d) => d.id === id)).filter(Boolean);
          return (
            <div key={group.key}>
              <div className="wa-def-group-lbl">{group.label}</div>
              <div className="wa-def-grid">
                {items.map((def) => {
                  const sel = selectedIds.includes(def.id);
                  return (
                    <button
                      key={def.id}
                      type="button"
                      className={`wa-def-btn ${sel ? `sel ${outcome}` : ''}`}
                      onClick={() => onToggleDefect(def.id)}
                      aria-pressed={sel}
                    >
                      <span className="wa-def-box" aria-hidden="true">
                        {sel && <IconCheck size={13} strokeWidth={3.2} />}
                      </span>
                      <span>
                        <span className="wa-def-label">{def.label}</span>
                        {def.wordingToVerify && (
                          <span className="wa-def-verify">Libellé à vérifier</span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}

        {/* Selected Chips Summary (Defects + Optional Garment Zones) */}
        {(selectedDefects.length > 0 || selectedZoneLabels.length > 0) && (
          <div>
            <div className="wa-def-group-lbl">
              Sélection active · {selectedDefects.length} défaut{selectedDefects.length > 1 ? 's' : ''} pour 1 pièce
              {selectedZoneLabels.length > 0 ? ` · Zone(s) : ${selectedZoneLabels.join(', ')}` : ''}
            </div>
            <div className="wa-chips">
              {selectedDefects.map((d) => (
                <span key={d.id} className={`wa-chip ${outcome}`}>
                  <span>{d.label}</span>
                  <button type="button" onClick={() => onToggleDefect(d.id)} aria-label={`Retirer ${d.label}`}>×</button>
                </span>
              ))}
              {selectedZones.map((zid) => {
                const z = GARMENT_ZONES.find((x) => x.id === zid);
                if (!z) return null;
                return (
                  <span key={zid} className="wa-chip" style={{ background: '#182230', borderColor: '#182230', color: '#F4F1EA' }}>
                    <span>{z.num} · {z.label}</span>
                    <button type="button" onClick={() => onToggleZone(zid)} aria-label={`Retirer zone ${z.label}`}>×</button>
                  </span>
                );
              })}
            </div>
          </div>
        )}

        {/* Comment + Photographic Evidence */}
        <div className="wa-dossier-extras">
          <div>
            <label htmlFor="wa-comment" className="wa-def-group-lbl" style={{ border: 'none', marginBottom: 4, display: 'block' }}>
              Note d&apos;inspection (optionnelle)
            </label>
            <textarea
              id="wa-comment"
              className="wa-textarea"
              value={comment}
              onChange={(e) => onChangeComment(e.target.value)}
              placeholder="Préciser la localisation ou l'anomalie..."
            />
          </div>
          <div>
            <span className="wa-def-group-lbl" style={{ border: 'none', marginBottom: 4, display: 'block' }}>
              Photo (simulation UI)
            </span>
            <button
              type="button"
              className={`wa-photo-slot ${photoAttached ? 'attached' : ''}`}
              onClick={onTogglePhoto}
            >
              <IconCamera size={19} />
              <span>{photoAttached ? 'Photo jointe (retirer)' : 'Joindre une photo'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Validation / Explicit Reject Confirmation Bar */}
      {isRejet && confirmingReject ? (
        <div className="wa-dossier-foot confirming" role="alertdialog" aria-label="Confirmation de rejet">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#781B21', fontWeight: 700, fontSize: 13.5, flex: 1, minWidth: 220 }}>
            <IconAlertTriangle size={20} />
            <span>
              Confirmer le <strong>REJET DÉFINITIF</strong> d&apos;1 pièce ({selectedIds.length} défaut{selectedIds.length > 1 ? 's' : ''}) ?
            </span>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="wa-foot-cta cancel" onClick={onCancelRejectConfirm}>Retour</button>
            <button type="button" className="wa-foot-cta rejete-confirm" onClick={onCommit}>
              <IconCheck size={17} strokeWidth={3} />
              Confirmer le REJET
            </button>
          </div>
        </div>
      ) : (
        <div className="wa-dossier-foot">
          <button type="button" className="wa-foot-cta cancel" onClick={onCancel}>
            Annuler
          </button>
          <span className="wa-mono" style={{ fontSize: 12.5, fontWeight: 700, color: '#574F46' }}>
            1 pièce · {selectedIds.length} défaut{selectedIds.length > 1 ? 's' : ''}
          </span>
          {isRejet ? (
            <button
              type="button"
              className="wa-foot-cta rejete-step1"
              disabled={selectedIds.length === 0}
              onClick={onRequestRejectConfirm}
            >
              Continuer vers confirmation ({selectedIds.length})
            </button>
          ) : (
            <button
              type="button"
              className="wa-foot-cta retouche"
              disabled={selectedIds.length === 0}
              onClick={onCommit}
            >
              <IconCheck size={17} strokeWidth={3} />
              Valider RETOUCHE ({selectedIds.length})
            </button>
          )}
        </div>
      )}
    </>
  );
}
