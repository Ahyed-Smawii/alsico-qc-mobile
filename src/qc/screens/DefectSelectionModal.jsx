import React, { useEffect, useMemo, useRef, useState } from 'react';
import { IconAlertTriangle, IconCamera, IconCheck, IconImage, IconRefresh, IconX } from '../../assets/Icons';
import { IconChat } from '../components/QcIcons';
import { GarmentDiagram } from '../components/GarmentDiagram';
import { captureNativePhoto } from '../utils/photoCapture';
import { isNativePlatform } from '../utils/fileTransfer';
import { describePhotoError } from '../utils/storageFeedback';
import { useDialogFocus } from '../hooks/useDialogFocus';

export function DefectSelectionModal({
  draft,
  defects,
  zoneConfig,
  garment = null,
  nextSequence,
  saving = false,
  saveError = null,
  onRetrySave,
  onToggleDefect,
  onToggleLocation,
  onZoneFilter,
  onChangeComment,
  onAttachPhoto,
  onRemovePhoto,
  photoSheetOpen = false,
  onPhotoSheetOpenChange,
  onCancel,
  onValidate,
}) {
  const fileInputRef = useRef(null);
  const dialogRef = useRef(null);
  const photoSheetRef = useRef(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState(null);
  const isRejete = draft.outcome === 'rejete';
  const accent = isRejete ? 'rejete' : 'retouche';

  useDialogFocus(dialogRef, { paused: photoSheetOpen });
  useDialogFocus(photoSheetRef, { active: photoSheetOpen });

  useEffect(() => {
    const handleKey = (event) => {
      if (event.key !== 'Escape') return;
      if (photoSheetOpen && !photoBusy) {
        setPhotoError(null);
        if (onPhotoSheetOpenChange) onPhotoSheetOpenChange(false);
        return;
      }
      if (!saving && !photoBusy) onCancel();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onCancel, saving, photoSheetOpen, photoBusy, onPhotoSheetOpenChange]);

  const defectById = useMemo(() => {
    const map = {};
    defects.forEach((defect) => {
      map[defect.id] = defect;
    });
    return map;
  }, [defects]);

  const categoryById = useMemo(() => {
    const map = {};
    zoneConfig.categories.forEach((category) => {
      map[category.id] = category;
    });
    return map;
  }, [zoneConfig]);

  const locationById = useMemo(() => {
    const map = {};
    zoneConfig.locations.forEach((location) => {
      map[location.id] = location;
    });
    return map;
  }, [zoneConfig]);

  const categoryOf = (defectId) => categoryById[zoneConfig.defectCategory[defectId]] || null;

  const filteredDefects = useMemo(() => {
    if (draft.zoneFilter === 'all') return defects;
    return defects.filter((defect) => zoneConfig.defectCategory[defect.id] === draft.zoneFilter);
  }, [defects, draft.zoneFilter, zoneConfig]);

  const selectedDefects = draft.selectedIds
    .map((id) => defectById[id])
    .filter(Boolean);

  // Markers are driven only by explicitly selected locations and verified
  // per-garment coordinates. Defect selection never assigns a location.
  const selectedLocations = (draft.locationIds || [])
    .map((id) => locationById[id])
    .filter(Boolean);
  const garmentPins = (garment && garment.locationPins) || {};
  const pins = selectedLocations
    .map((location) => garmentPins[location.id])
    .filter(Boolean)
    .map(([x, y]) => ({ x, y }));
  const hasConfiguredPins = Boolean(garment && Object.keys(garmentPins).length > 0);

  const handleFileChange = (event) => {
    const file = event.target.files && event.target.files[0];
    if (file) onAttachPhoto(file);
    event.target.value = '';
  };

  const closePhotoSheet = () => {
    if (photoBusy) return;
    setPhotoError(null);
    if (onPhotoSheetOpenChange) onPhotoSheetOpenChange(false);
  };

  const handlePhotoButton = () => {
    if (saving || photoBusy) return;
    if (isNativePlatform()) {
      setPhotoError(null);
      if (onPhotoSheetOpenChange) onPhotoSheetOpenChange(true);
      return;
    }
    if (fileInputRef.current) fileInputRef.current.click();
  };

  const handleNativePhoto = async (source) => {
    if (photoBusy) return;
    setPhotoBusy(true);
    setPhotoError(null);
    try {
      const file = await captureNativePhoto(source);
      if (file) onAttachPhoto(file);
      setPhotoError(null);
      if (onPhotoSheetOpenChange) onPhotoSheetOpenChange(false);
    } catch {
      setPhotoError(describePhotoError());
    } finally {
      setPhotoBusy(false);
    }
  };

  const selectedCount = draft.selectedIds.length;
  const canValidate = selectedCount > 0;

  return (
    <>
    <div
      className="qc-modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (!saving && event.target === event.currentTarget) onCancel();
      }}
    >
      <div
        ref={dialogRef}
        className={`qc-defect-modal ${accent}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="qc-defect-title"
        tabIndex={-1}
      >
        <header className="qc-modal-head">
          <div>
            <div className={`qc-modal-eyebrow ${accent}`}>
              <span className="qc-modal-dot" aria-hidden="true" />
              <span>{isRejete ? 'REJETÉ' : 'RETOUCHE'}</span>
            </div>
            <h2 id="qc-defect-title" className="qc-modal-title">
              Pièce N° {nextSequence} — Identification des défauts
            </h2>
            <div className="qc-modal-sub">Choisissez un ou plusieurs défauts.</div>
          </div>
          <button
            type="button"
            className="qc-modal-close"
            onClick={onCancel}
            aria-label="Fermer"
            disabled={saving}
          >
            <IconX size={19} />
          </button>
        </header>

        <div className="qc-defect-body">
          <nav className="qc-zone-panel" aria-label="Filtrer par catégorie de défaut">
            <div className="qc-zone-heading">Catégorie</div>
            <button
              type="button"
              className={`qc-zone-item ${draft.zoneFilter === 'all' ? 'active' : ''}`}
              aria-pressed={draft.zoneFilter === 'all'}
              onClick={() => onZoneFilter('all')}
              disabled={saving}
            >
              Toutes
            </button>
            {zoneConfig.categories.map((zone) => (
              <button
                key={zone.id}
                type="button"
                className={`qc-zone-item ${draft.zoneFilter === zone.id ? 'active' : ''}`}
                aria-pressed={draft.zoneFilter === zone.id}
                onClick={() => onZoneFilter(zone.id)}
                disabled={saving}
              >
                {zone.label}
              </button>
            ))}
          </nav>

          <div className="qc-defect-grid" role="group" aria-label="Défauts préliminaires">
            {filteredDefects.map((defect) => {
              const isSelected = draft.selectedIds.includes(defect.id);
              const category = categoryOf(defect.id);
              return (
                <button
                  key={defect.id}
                  type="button"
                  className={`qc-defect-card ${accent} ${isSelected ? 'selected' : ''}`}
                  aria-pressed={isSelected}
                  onClick={() => onToggleDefect(defect.id)}
                  disabled={saving}
                >
                  <span className="qc-defect-check" aria-hidden="true">
                    {isSelected && <IconCheck size={14} strokeWidth={3.2} />}
                  </span>
                  <span className="qc-defect-content">
                    <span className="qc-defect-name">{defect.label}</span>
                    <span className="qc-defect-meta">
                      {category && <span className="qc-defect-zone">{category.label}</span>}
                      {defect.wordingToVerify && <span className="qc-defect-flag">À vérifier</span>}
                    </span>
                  </span>
                </button>
              );
            })}
            {filteredDefects.length === 0 && (
              <p className="qc-defect-empty">Aucun défaut dans cette catégorie.</p>
            )}
          </div>

          <aside className="qc-affected-panel" aria-label="Défauts sélectionnés et localisation indicative">
            <div className="qc-affected-heading">Défauts sélectionnés</div>

            {selectedDefects.length === 0 ? (
              <div className="qc-affected-empty">
                Aucun défaut sélectionné.
              </div>
            ) : (
              <ul className="qc-affected-list">
                {selectedDefects.map((defect) => (
                  <li key={defect.id} className={`qc-affected-item ${accent}`}>
                    <span className="qc-affected-dot" aria-hidden="true" />
                    <span className="qc-affected-name">{defect.label}</span>
                    <button
                      type="button"
                      className="qc-affected-remove"
                      onClick={() => onToggleDefect(defect.id)}
                      aria-label={`Retirer ${defect.label}`}
                      disabled={saving}
                    >
                      <IconX size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="qc-locate-head">
              <span className="qc-affected-heading">Localisation</span>
              <span className="qc-optional-tag">Optionnel</span>
            </div>

            <GarmentDiagram
              garment={garment}
              pins={pins}
              tone={accent}
              className="qc-affected-garment"
            />

            <div className="qc-location-chips" role="group" aria-label="Localisation indicative optionnelle">
              {zoneConfig.locations.map((location) => {
                const isSelected = (draft.locationIds || []).includes(location.id);
                return (
                  <button
                    key={location.id}
                    type="button"
                    className={`qc-location-chip ${accent} ${isSelected ? 'selected' : ''}`}
                    aria-pressed={isSelected}
                    aria-label={
                      isSelected
                        ? `Retirer le repère ${location.label}`
                        : `Ajouter le repère ${location.label}`
                    }
                    onClick={() => onToggleLocation(location.id)}
                    disabled={saving}
                  >
                    <span className="qc-location-marker" aria-hidden="true" />
                    <span>{location.shortLabel || location.label}</span>
                    {isSelected && <IconX size={12} />}
                  </button>
                );
              })}
            </div>
            <p className="qc-location-hint">
              {hasConfiguredPins
                ? 'Repères indicatifs.'
                : 'Repères indicatifs (non positionnés sur ce dessin).'}
            </p>

            <div className="qc-affected-count" aria-live="polite">
              <span>
                <strong>{selectedCount}</strong> défaut{selectedCount > 1 ? 's' : ''} sélectionné
                {selectedCount > 1 ? 's' : ''}
              </span>
              <div className="qc-affected-fine">Libellés préliminaires</div>
            </div>
          </aside>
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

        <footer className="qc-modal-foot">
          <div className="qc-foot-left">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="qc-file-input"
              onChange={handleFileChange}
              disabled={saving}
            />
            {draft.photo ? (
              <div className="qc-photo-preview">
                <img src={draft.photo.url} alt="Aperçu de la photo jointe" />
                <span>{draft.photo.name || 'Photo jointe'}</span>
                <button
                  type="button"
                  className="qc-photo-remove"
                  onClick={onRemovePhoto}
                  aria-label="Retirer la photo"
                  disabled={saving}
                >
                  <IconX size={14} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="qc-photo-btn"
                onClick={handlePhotoButton}
                disabled={saving || photoBusy}
                aria-busy={photoBusy || undefined}
              >
                <IconCamera size={17} />
                <span>{photoBusy ? 'Photo…' : 'Photo'}</span>
              </button>
            )}

            <div className="qc-comment-wrap">
              <span className="qc-comment-icon" aria-hidden="true">
                <IconChat size={16} />
              </span>
              <input
                type="text"
                className="qc-comment-input"
                value={draft.comment}
                onChange={(event) => onChangeComment(event.target.value)}
                placeholder="Commentaire optionnel..."
                aria-label="Commentaire optionnel"
                disabled={saving}
              />
            </div>
          </div>

          <div className="qc-foot-right">
            <button type="button" className="qc-btn-cancel" onClick={onCancel} disabled={saving}>
              Annuler
            </button>
            <button
              type="button"
              className={`qc-btn-validate ${accent}`}
              disabled={!canValidate || saving}
              aria-busy={saving || undefined}
              onClick={onValidate}
            >
              {saving ? 'Enregistrement…' : isRejete ? 'Continuer vers le rejet' : 'Valider la retouche'}
            </button>
          </div>
        </footer>
      </div>
    </div>

    {photoSheetOpen && (
      <div
        className="qc-photo-source-backdrop"
        role="presentation"
        onMouseDown={(event) => {
          if (!photoBusy && event.target === event.currentTarget) closePhotoSheet();
        }}
      >
        <div
          ref={photoSheetRef}
          className="qc-photo-source-sheet"
          role="dialog"
          aria-modal="true"
          aria-labelledby="qc-photo-source-title"
          tabIndex={-1}
        >
          <div className="qc-photo-source-head">
            <div>
              <h3 id="qc-photo-source-title" className="qc-photo-source-title">Ajouter une photo</h3>
              <p className="qc-photo-source-sub">Choisissez la source de l&apos;image.</p>
            </div>
            <button
              type="button"
              className="qc-modal-close"
              onClick={closePhotoSheet}
              aria-label="Fermer le choix de photo"
              disabled={photoBusy}
            >
              <IconX size={19} />
            </button>
          </div>
          <div className="qc-photo-source-actions">
            <button
              type="button"
              className="qc-photo-source-btn"
              onClick={() => handleNativePhoto('camera')}
              disabled={photoBusy}
            >
              <span className="qc-photo-source-icon" aria-hidden="true">
                <IconCamera size={22} />
              </span>
              <span className="qc-photo-source-text">
                <strong>Prendre une photo</strong>
                <small>Appareil photo de la tablette</small>
              </span>
            </button>
            <button
              type="button"
              className="qc-photo-source-btn qc-photo-source-gallery"
              onClick={() => handleNativePhoto('gallery')}
              disabled={photoBusy}
            >
              <span className="qc-photo-source-icon" aria-hidden="true">
                <IconImage size={22} />
              </span>
              <span className="qc-photo-source-text">
                <strong>Choisir dans la galerie</strong>
                <small>Image déjà enregistrée sur l&apos;appareil</small>
              </span>
            </button>
          </div>
          {photoBusy && (
            <div className="qc-photo-source-busy" role="status">Ouverture en cours…</div>
          )}
          {photoError && (
            <div className="qc-save-alert qc-photo-source-alert" role="alert">
              <span className="qc-save-alert-icon" aria-hidden="true">
                <IconAlertTriangle size={17} />
              </span>
              <span className="qc-save-alert-text">{photoError}</span>
            </div>
          )}
          <button
            type="button"
            className="qc-btn-cancel qc-photo-source-cancel"
            onClick={closePhotoSheet}
            disabled={photoBusy}
          >
            Annuler
          </button>
        </div>
      </div>
    )}
    </>
  );
}
