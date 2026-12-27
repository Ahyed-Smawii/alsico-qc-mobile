import React, { useEffect, useRef, useState } from 'react';
import { IconAlertTriangle, IconX } from '../../assets/Icons';
import { IconPlus } from '../components/QcIcons';
import { SUPPORTED_LANGUAGES } from '../config/workstationConfig';
import { useDialogFocus } from '../hooks/useDialogFocus';

export function OrderFormModal({ initialLine = '', saving = false, error = null, onCancel, onSubmit }) {
  const dialogRef = useRef(null);
  const [values, setValues] = useState({
    numeroOF: '',
    referenceProduit: '',
    designation: '',
    ligne: initialLine || '',
    operateur: '',
    quantitePlanifiee: '',
  });

  useDialogFocus(dialogRef);

  useEffect(() => {
    const handleKey = (event) => {
      if (event.key === 'Escape' && !saving) onCancel();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [saving, onCancel]);

  const update = (field) => (event) => {
    const { value } = event.target;
    setValues((previous) => ({ ...previous, [field]: value }));
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (saving) return;
    onSubmit(values);
  };

  return (
    <div
      className="qc-modal-backdrop qc-order-form-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (!saving && event.target === event.currentTarget) onCancel();
      }}
    >
      <div
        ref={dialogRef}
        className="qc-order-form-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="qc-order-form-title"
        data-testid="order-form-modal"
        tabIndex={-1}
      >
        <header className="qc-modal-head">
          <div>
            <div className="qc-modal-eyebrow qc-order-form-eyebrow">
              <span>SAISIE MANUELLE LOCALE</span>
            </div>
            <h2 id="qc-order-form-title" className="qc-modal-title">Nouvel ordre de fabrication</h2>
            <div className="qc-modal-sub">
              Ordre enregistré sur cet appareil et conservé après redémarrage. Aucune connexion
              Divatex n&apos;est effectuée.
            </div>
          </div>
          <button
            type="button"
            className="qc-modal-close"
            onClick={onCancel}
            disabled={saving}
            aria-label="Fermer le formulaire d'ordre"
          >
            <IconX size={19} />
          </button>
        </header>

        <form className="qc-order-form" noValidate onSubmit={handleSubmit}>
          <div className="qc-order-form-body">
            {error && (
              <div className="qc-save-alert qc-order-form-alert" role="alert" data-testid="order-form-error">
                <span className="qc-save-alert-icon" aria-hidden="true">
                  <IconAlertTriangle size={17} />
                </span>
                <span className="qc-save-alert-text">{error}</span>
              </div>
            )}

            <div className="qc-form-grid">
              <label className="qc-field" htmlFor="qc-order-numero">
                <span className="qc-field-label">Numéro d&apos;ordre de fabrication *</span>
                <input
                  id="qc-order-numero"
                  name="numeroOF"
                  className="qc-input"
                  type="text"
                  autoComplete="off"
                  maxLength={40}
                  value={values.numeroOF}
                  onChange={update('numeroOF')}
                  disabled={saving}
                  placeholder="Ex. OF-2027-001"
                />
              </label>
              <label className="qc-field" htmlFor="qc-order-reference">
                <span className="qc-field-label">Référence produit *</span>
                <input
                  id="qc-order-reference"
                  name="referenceProduit"
                  className="qc-input"
                  type="text"
                  autoComplete="off"
                  maxLength={60}
                  value={values.referenceProduit}
                  onChange={update('referenceProduit')}
                  disabled={saving}
                  placeholder="Ex. REF-0001"
                />
              </label>
              <label className="qc-field qc-field-wide" htmlFor="qc-order-designation">
                <span className="qc-field-label">Désignation *</span>
                <input
                  id="qc-order-designation"
                  name="designation"
                  className="qc-input"
                  type="text"
                  autoComplete="off"
                  maxLength={120}
                  value={values.designation}
                  onChange={update('designation')}
                  disabled={saving}
                  placeholder="Ex. Veste de travail haute visibilité"
                />
              </label>
              <label className="qc-field" htmlFor="qc-order-ligne">
                <span className="qc-field-label">Chaîne de production *</span>
                <input
                  id="qc-order-ligne"
                  name="ligne"
                  className="qc-input"
                  type="text"
                  autoComplete="off"
                  maxLength={60}
                  value={values.ligne}
                  onChange={update('ligne')}
                  disabled={saving}
                  placeholder="Ex. Chaîne 01"
                />
              </label>
              <label className="qc-field" htmlFor="qc-order-operateur">
                <span className="qc-field-label">Opérateur (facultatif)</span>
                <input
                  id="qc-order-operateur"
                  name="operateur"
                  className="qc-input"
                  type="text"
                  autoComplete="off"
                  maxLength={60}
                  value={values.operateur}
                  onChange={update('operateur')}
                  disabled={saving}
                  placeholder="Matricule ou code opérateur"
                />
              </label>
              <label className="qc-field" htmlFor="qc-order-quantite">
                <span className="qc-field-label">Quantité planifiée *</span>
                <input
                  id="qc-order-quantite"
                  name="quantitePlanifiee"
                  className="qc-input"
                  type="number"
                  inputMode="numeric"
                  min="1"
                  step="1"
                  value={values.quantitePlanifiee}
                  onChange={update('quantitePlanifiee')}
                  disabled={saving}
                  placeholder="Nombre de pièces"
                />
              </label>
              <div className="qc-field qc-field-readonly">
                <span className="qc-field-label">Langue de l&apos;application</span>
                <span className="qc-field-static">{SUPPORTED_LANGUAGES[0].label}</span>
              </div>
            </div>

            <p className="qc-form-hint">
              Chaque nouvel ordre ouvre une session d&apos;inspection vide : aucun compteur ni
              événement n&apos;est repris d&apos;un autre ordre. * Champs obligatoires.
            </p>
          </div>

          <footer className="qc-modal-foot qc-order-form-foot">
            <button
              type="button"
              className="qc-btn-cancel qc-order-form-cancel"
              onClick={onCancel}
              disabled={saving}
            >
              Annuler
            </button>
            <button
              type="submit"
              className="qc-btn-validate qc-order-form-submit"
              disabled={saving}
              aria-busy={saving || undefined}
              data-testid="order-submit"
            >
              <IconPlus size={17} />
              <span>{saving ? 'Enregistrement…' : "Créer l'ordre de fabrication"}</span>
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}
