import React from 'react';
import { IconMenu, IconCheckSquare, IconRefresh } from '../../assets/Icons';

/**
 * Region A — Compact Production Context Header (Focus Mode: no permanent sidebar).
 */
export function ProductionContextBar({
  activeOF,
  user,
  inspectionMode,
  onChangeMode,
  reworkPending,
  onOpenMenu,
}) {
  return (
    <header className="ahmi-region-a">
      <div className="ahmi-header-left">
        <button
          type="button"
          className="ahmi-menu-btn"
          onClick={onOpenMenu}
          aria-label="Ouvrir le menu de navigation"
        >
          <IconMenu size={18} />
          <span>Menu</span>
        </button>

        <div className="ahmi-brand-mark">
          <strong>ALSICO QC</strong>
          <span>Fin de chaîne</span>
        </div>
      </div>

      <div className="ahmi-context-strip" aria-label="Contexte de production actif">
        <div className="ahmi-ctx-field">
          <span className="ahmi-ctx-label">N° OF</span>
          <span className="ahmi-ctx-value of ahmi-mono">{activeOF.numeroOF}</span>
        </div>
        <span className="ahmi-ctx-sep" aria-hidden="true" />
        <div className="ahmi-ctx-field">
          <span className="ahmi-ctx-label">Réf. produit</span>
          <span className="ahmi-ctx-value ahmi-mono">{activeOF.referenceProduit}</span>
        </div>
        <span className="ahmi-ctx-sep" aria-hidden="true" />
        <div className="ahmi-ctx-field grow">
          <span className="ahmi-ctx-label">Désignation</span>
          <span className="ahmi-ctx-value" title={activeOF.designation}>
            {activeOF.designation}
          </span>
        </div>
        <span className="ahmi-ctx-sep" aria-hidden="true" />
        <div className="ahmi-ctx-field">
          <span className="ahmi-ctx-label">Chaîne</span>
          <span className="ahmi-ctx-value">{activeOF.ligne}</span>
        </div>
        <span className="ahmi-ctx-sep" aria-hidden="true" />
        <div className="ahmi-ctx-field">
          <span className="ahmi-ctx-label">Opérateur</span>
          <span className="ahmi-ctx-value ahmi-mono">
            {activeOF.matriculeOperatrice ? activeOF.matriculeOperatrice.split(' ')[0] : '—'}
          </span>
        </div>
        <span className="ahmi-ctx-sep" aria-hidden="true" />
        <div className="ahmi-ctx-field">
          <span className="ahmi-ctx-label">Inspectrice</span>
          <span className="ahmi-ctx-value">{user.fullName}</span>
        </div>
        <span className="ahmi-ctx-sep" aria-hidden="true" />
        <div className="ahmi-ctx-field">
          <span className="ahmi-ctx-label">Date</span>
          <span className="ahmi-ctx-value ahmi-mono">{activeOF.dateInspection}</span>
        </div>
      </div>

      <div className="ahmi-mode-switch" role="tablist" aria-label="Type d'inspection">
        <button
          type="button"
          role="tab"
          aria-selected={inspectionMode === 'firstPass'}
          className={`ahmi-mode-btn ${inspectionMode === 'firstPass' ? 'active' : ''}`}
          onClick={() => onChangeMode('firstPass')}
        >
          <IconCheckSquare size={15} />
          <span>1er contrôle</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={inspectionMode === 'reinspection'}
          className={`ahmi-mode-btn rework ${inspectionMode === 'reinspection' ? 'active' : ''}`}
          onClick={() => onChangeMode('reinspection')}
        >
          <IconRefresh size={15} />
          <span>Recontrôle ({reworkPending})</span>
        </button>
      </div>
    </header>
  );
}
