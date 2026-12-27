import React from 'react';
import { IconMenu, IconCheckSquare, IconRefresh } from '../../assets/Icons';

/**
 * Region A — Editorial Garment Production Context Bar.
 * Groups core order identification cleanly on line 1, supporting metadata on line 2
 * separated by a fine tailoring stitch-line seam divider.
 */
export function ProductionHeader({
  activeOF,
  user,
  inspectionMode,
  onChangeMode,
  reworkPending,
  onOpenMenu,
  inDefectMode = false,
  onBackFromDefects,
}) {
  return (
    <header className="tx-header">
      <div className="tx-header-top">
        <div className="tx-header-brand">
          <button
            type="button"
            className="tx-menu-btn"
            onClick={inDefectMode ? onBackFromDefects : onOpenMenu}
            aria-label={inDefectMode ? 'Retour au contrôle principal' : 'Ouvrir le menu'}
          >
            <IconMenu size={16} />
            <span>{inDefectMode ? '← Retour' : 'Menu'}</span>
          </button>

          <div className="tx-logo-mark" aria-label="ALSICO QC">
            <span className="tx-logo-text">ALSICO</span>
            <span className="tx-logo-tag">QC</span>
          </div>

          <div className="tx-of-headline">
            <span className="tx-of-code">{activeOF.numeroOF}</span>
            <span className="tx-of-name" title={activeOF.designation}>
              {activeOF.designation}
            </span>
          </div>
        </div>

        <div className="tx-mode-switch" role="tablist" aria-label="Type de passage">
          <button
            type="button"
            role="tab"
            aria-selected={inspectionMode === 'firstPass'}
            className={`tx-mode-btn ${inspectionMode === 'firstPass' ? 'active' : ''}`}
            onClick={() => onChangeMode('firstPass')}
          >
            <IconCheckSquare size={15} />
            <span>1er contrôle</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={inspectionMode === 'reinspection'}
            className={`tx-mode-btn rework ${inspectionMode === 'reinspection' ? 'active' : ''}`}
            onClick={() => onChangeMode('reinspection')}
          >
            <IconRefresh size={15} />
            <span>Recontrôle ({reworkPending})</span>
          </button>
        </div>
      </div>

      <div className="tx-meta-row" aria-label="Informations de production">
        <div className="tx-meta-group">
          <span className="tx-meta-item">
            <span className="tx-meta-k">Réf.</span>
            <span className="tx-meta-v tx-mono accent">{activeOF.referenceProduit}</span>
          </span>
          <span className="tx-meta-dot" aria-hidden="true">·</span>
          <span className="tx-meta-item">
            <span className="tx-meta-k">Chaîne</span>
            <span className="tx-meta-v">{activeOF.ligne}</span>
          </span>
          <span className="tx-meta-dot" aria-hidden="true">·</span>
          <span className="tx-meta-item">
            <span className="tx-meta-k">Opérateur</span>
            <span className="tx-meta-v tx-mono">
              {activeOF.matriculeOperatrice ? activeOF.matriculeOperatrice.split(' ')[0] : '—'}
            </span>
          </span>
        </div>

        <div className="tx-meta-group">
          <span className="tx-meta-item">
            <span className="tx-meta-k">Inspectrice</span>
            <span className="tx-meta-v">{user.fullName}</span>
          </span>
          <span className="tx-meta-dot" aria-hidden="true">·</span>
          <span className="tx-meta-item">
            <span className="tx-meta-k">Date</span>
            <span className="tx-meta-v tx-mono">{activeOF.dateInspection}</span>
          </span>
        </div>
      </div>
    </header>
  );
}
