import React, { useState } from 'react';
import { StatusBadge } from '../components/StatusBadge';
import { Button } from '../components/Button';
import { SectionCard } from '../components/SectionCard';
import {
  IconCheck,
  IconAlertTriangle,
  IconXCircle,
  IconUndo,
  IconRefresh,
  IconCheckSquare,
  IconReport,
  IconCamera,
} from '../assets/Icons';

/**
 * Screen 4 reusable Defect Selection View (used BOTH inside Screen 3 modal AND standalone Screen 4).
 */
export function DefectSelectionView({
  defects,
  outcome = 'retouche',
  selectedIds = [],
  onToggleDefect,
  comment = '',
  onChangeComment,
  photoAttached = false,
  onTogglePhoto,
  onCancel,
  onValidate,
  showOutcomeSwitcher = false,
  onChangeOutcome,
}) {
  const isRejet = outcome === 'rejete';
  const accentClass = isRejet ? 'rejete' : 'retouche';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
          padding: '12px 16px',
          borderRadius: 12,
          background: isRejet ? 'rgba(255,56,59,0.1)' : 'rgba(230,158,0,0.1)',
          border: `1px solid ${isRejet ? 'rgba(255,56,59,0.4)' : 'rgba(230,158,0,0.4)'}`,
        }}
      >
        <div style={{ fontSize: 13.5, color: '#F0F4F9' }}>
          Résultat :{' '}
          <strong style={{ color: isRejet ? '#FF383B' : '#E69E00' }}>
            {isRejet ? 'REJETÉ' : 'RETOUCHE'}
          </strong>
          {' · '}
          <strong>{selectedIds.length}</strong> occurrence(s) de défaut sélectionnée(s) pour{' '}
          <strong>1 pièce</strong>
        </div>

        {showOutcomeSwitcher && onChangeOutcome && (
          <div style={{ display: 'flex', gap: 8 }}>
            <Button
              size="sm"
              variant={outcome === 'retouche' ? 'retouche' : 'outline'}
              onClick={() => onChangeOutcome('retouche')}
            >
              Retouche
            </Button>
            <Button
              size="sm"
              variant={outcome === 'rejete' ? 'rejete' : 'outline'}
              onClick={() => onChangeOutcome('rejete')}
            >
              Rejeté
            </Button>
          </div>
        )}
      </div>

      <div
        style={{
          fontSize: 12,
          color: '#94A3B8',
          padding: '8px 12px',
          borderRadius: 8,
          background: '#161F31',
          border: '1px solid #253046',
        }}
      >
        Liste préliminaire issue de la fiche papier (aucun code défaut officiel inventé — libellés à confirmer).
      </div>

      {/* 10 Defect Buttons — Multi-select, large touch targets */}
      <div className="defect-grid">
        {defects.map((def) => {
          const isSelected = selectedIds.includes(def.id);
          return (
            <button
              key={def.id}
              type="button"
              className={`defect-tile ${isSelected ? `selected ${accentClass}` : ''}`}
              onClick={() => onToggleDefect(def.id)}
              aria-pressed={isSelected}
            >
              <span className="defect-check" aria-hidden="true">
                {isSelected && <IconCheck size={16} strokeWidth={3} />}
              </span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span className="defect-tile-label" style={{ display: 'block' }}>{def.label}</span>
                {def.wordingToVerify && (
                  <span className="defect-tile-note" style={{ display: 'block' }}>
                    ⚠ Libellé à vérifier
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>

      {/* Optional Comment + Photo Attachment */}
      <div className="grid-2">
        <div>
          <label className="field-label" htmlFor="defect-comment">Commentaire (optionnel)</label>
          <textarea
            id="defect-comment"
            className="textarea-box"
            value={comment}
            onChange={(e) => onChangeComment(e.target.value)}
            placeholder="Préciser la zone du vêtement si nécessaire (ex. poche poitrine gauche)..."
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <span className="field-label">Photo justificative (simulation UI)</span>
          <button
            type="button"
            onClick={onTogglePhoto}
            style={{
              minHeight: 88,
              borderRadius: 10,
              border: `1.5px dashed ${photoAttached ? '#22C55E' : '#475569'}`,
              background: photoAttached ? 'rgba(34,197,94,0.1)' : '#141B29',
              color: photoAttached ? '#22C55E' : '#94A3B8',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 10,
              fontSize: 13.5,
              fontWeight: 600,
              padding: '0 14px',
            }}
          >
            <IconCamera size={22} />
            {photoAttached
              ? 'Photo jointe (maquette) — Appuyer pour retirer'
              : 'Ajouter une photo (caméra tablette)'}
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', paddingTop: 6 }}>
        <Button variant="outline" size="lg" onClick={onCancel}>
          Annuler
        </Button>
        <Button
          variant={isRejet ? 'rejete' : 'retouche'}
          size="lg"
          disabled={selectedIds.length === 0}
          onClick={onValidate}
        >
          <IconCheck size={19} />
          Valider {isRejet ? 'Rejeté' : 'Retouche'} ({selectedIds.length} défaut{selectedIds.length > 1 ? 's' : ''})
        </Button>
      </div>
    </div>
  );
}

/**
 * Screen 3 — Main Quality Inspection Interface (THE HERO SCREEN).
 */
export function InspectionScreen({
  activeOF,
  user,
  sessionCounts,
  lastAction,
  canUndo,
  onRecordConforme,
  onOpenDefectModal,
  onUndo,
  onGoSummary,
  recentLog,
  inspectionMode,
  onChangeMode,
}) {
  const fp = sessionCounts.firstPass;
  const ri = sessionCounts.reinspection;
  const totalControlled = fp.conforme + fp.retouche + fp.rejete;
  const totalConforme = fp.conforme + ri.conforme;
  const totalRetouche = fp.retouche + ri.retouche;
  const totalRejete = fp.rejete + ri.rejete;
  const totalDefectOccurrences = Object.values(sessionCounts.defectOccurrences).reduce((a, b) => a + b, 0);

  return (
    <>
      {/* Sticky Active OF Context — ZERO re-typing needed */}
      <div className="of-context-bar">
        <div className="of-context-items">
          <div className="of-context-item">
            <span>N° OF actif</span>
            <strong className="mono" style={{ color: '#38BDF8' }}>{activeOF.numeroOF}</strong>
          </div>
          <div className="of-context-item">
            <span>Réf. produit</span>
            <strong className="mono">{activeOF.referenceProduit}</strong>
          </div>
          <div className="of-context-item">
            <span>Chaîne</span>
            <strong>{activeOF.ligne}</strong>
          </div>
          <div className="of-context-item">
            <span>Date</span>
            <strong className="mono">{activeOF.dateInspection}</strong>
          </div>
          <div className="of-context-item">
            <span>Inspectrice</span>
            <strong>{user.fullName}</strong>
          </div>
        </div>
        <Button variant="secondary" size="sm" onClick={onGoSummary}>
          <IconReport size={16} /> Synthèse / Clôturer
        </Button>
      </div>

      {/* Mode Switch: 1er contrôle vs Recontrôle après retouche */}
      <div className="inspection-mode-bar">
        <div className="mode-switch" role="tablist" aria-label="Type de passage">
          <button
            type="button"
            className={inspectionMode === 'firstPass' ? 'active' : ''}
            onClick={() => onChangeMode('firstPass')}
          >
            <IconCheckSquare size={17} /> 1er contrôle (sortie chaîne)
          </button>
          <button
            type="button"
            className={`rework ${inspectionMode === 'reinspection' ? 'active' : ''}`}
            onClick={() => onChangeMode('reinspection')}
          >
            <IconRefresh size={17} /> Recontrôle après retouche ({sessionCounts.reworkPending})
          </button>
        </div>

        <Button variant="amber-outline" onClick={onUndo} disabled={!canUndo}>
          <IconUndo size={18} /> Annuler la dernière action
        </Button>
      </div>

      {/* 5 DISTINCT Live Counters — Never conflate garments & defect occurrences */}
      <section className="kpi-grid-5">
        <div className="kpi-card" style={{ minHeight: 108 }}>
          <div className="kpi-label">Pièces contrôlées (1er passage)</div>
          <div className="kpi-value cyan">{totalControlled}</div>
          <div style={{ fontSize: 11, color: '#64748A' }}>+{ri.conforme + ri.retouche + ri.rejete} recontrôle(s)</div>
        </div>

        <div className="kpi-card" style={{ minHeight: 108, borderColor: 'rgba(34,197,94,0.3)' }}>
          <div className="kpi-label">Pièces conformes</div>
          <div className="kpi-value green">{fp.conforme}</div>
          <div style={{ fontSize: 11, color: '#64748A' }}>+{ri.conforme} après retouche (total {totalConforme})</div>
        </div>

        <div className="kpi-card" style={{ minHeight: 108, borderColor: 'rgba(230,158,0,0.3)' }}>
          <div className="kpi-label">Pièces à retoucher</div>
          <div className="kpi-value amber">{fp.retouche}</div>
          <div style={{ fontSize: 11, color: '#64748A' }}>{ri.retouche} renvoyée(s) en retouche (total {totalRetouche})</div>
        </div>

        <div className="kpi-card" style={{ minHeight: 108, borderColor: 'rgba(255,56,59,0.3)' }}>
          <div className="kpi-label">Pièces rejetées</div>
          <div className="kpi-value red">{fp.rejete}</div>
          <div style={{ fontSize: 11, color: '#64748A' }}>+{ri.rejete} en recontrôle (total {totalRejete})</div>
        </div>

        <div className="kpi-card" style={{ minHeight: 108, borderColor: 'rgba(167,138,249,0.38)' }}>
          <div className="kpi-label">Occurrences de défauts</div>
          <div className="kpi-value lavender">{totalDefectOccurrences}</div>
          <div style={{ fontSize: 11, color: '#94A3B8' }}>≠ pièces non conformes</div>
        </div>
      </section>

      {/* Instant Visual Feedback Toast */}
      {lastAction && (
        <div className={`feedback-toast ${lastAction.tone}`} role="status">
          <span>{lastAction.message}</span>
          <span className="mono" style={{ fontSize: 12, opacity: 0.85 }}>{lastAction.time}</span>
        </div>
      )}

      {/* MAIN ONE-TAP INSPECTION PAD */}
      <div className="outcome-pad-grid">
        <button type="button" className="outcome-btn conforme" onClick={onRecordConforme}>
          <span className="outcome-btn-icon"><IconCheck size={30} strokeWidth={3} /></span>
          <span className="outcome-btn-title">CONFORME</span>
          <span className="outcome-btn-sub">1 appui = enregistrer immédiatement cette pièce</span>
          <span className="outcome-btn-count" style={{ color: '#22C55E' }}>
            {inspectionMode === 'firstPass' ? `${fp.conforme} conformes` : `${ri.conforme} recontrôles OK`}
          </span>
        </button>

        <button type="button" className="outcome-btn retouche" onClick={() => onOpenDefectModal('retouche')}>
          <span className="outcome-btn-icon"><IconAlertTriangle size={28} /></span>
          <span className="outcome-btn-title">RETOUCHE</span>
          <span className="outcome-btn-sub">Choisir 1 ou plusieurs défauts</span>
          <span className="outcome-btn-count" style={{ color: '#E69E00' }}>
            {inspectionMode === 'firstPass' ? `${fp.retouche} retouches` : `${ri.retouche} à retoucher`}
          </span>
        </button>

        <button type="button" className="outcome-btn rejete" onClick={() => onOpenDefectModal('rejete')}>
          <span className="outcome-btn-icon"><IconXCircle size={28} /></span>
          <span className="outcome-btn-title">REJETÉ</span>
          <span className="outcome-btn-sub">Cas rare · défauts obligatoires</span>
          <span className="outcome-btn-count" style={{ color: '#FF383B' }}>
            {totalRejete} rejet(s)
          </span>
        </button>
      </div>

      {/* Live Recent Activity Ticker */}
      <SectionCard
        chip="JOURNAL"
        title="Dernières pièces enregistrées"
        subtitle="Vérification rapide — appuyez sur « Annuler la dernière action » en cas d'erreur de frappe"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {recentLog.length === 0 ? (
            <div style={{ fontSize: 13, color: '#64748A', padding: '10px 0' }}>
              Aucune action enregistrée depuis l&apos;ouverture de cet écran. Appuyez sur CONFORME, RETOUCHE ou REJETÉ.
            </div>
          ) : (
            recentLog.slice(0, 5).map((entry) => (
              <div
                key={entry.id}
                className="info-row"
                style={{ justifyContent: 'space-between', flexWrap: 'wrap', padding: '10px 14px' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <StatusBadge variant={entry.outcome}>
                    {entry.outcome === 'conforme' ? 'Conforme' : entry.outcome === 'retouche' ? 'Retouche' : 'Rejeté'}
                  </StatusBadge>
                  <StatusBadge variant={entry.mode === 'reinspection' ? 'lavender' : 'muted'} dot={false}>
                    {entry.mode === 'reinspection' ? 'Recontrôle' : '1er contrôle'}
                  </StatusBadge>
                  <span style={{ fontSize: 13, color: '#E2E8F0' }}>{entry.detail}</span>
                </div>
                <span className="mono" style={{ fontSize: 12, color: '#7C8EA5' }}>{entry.time}</span>
              </div>
            ))
          )}
        </div>
      </SectionCard>
    </>
  );
}
