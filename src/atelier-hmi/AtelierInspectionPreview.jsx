import React, { useState, useMemo } from 'react';
import { ProductionContextBar } from './components/ProductionContextBar';
import { InspectionCountersStrip } from './components/InspectionCountersStrip';
import { FeedbackUndoBar } from './components/FeedbackUndoBar';
import { OutcomeControlPad } from './components/OutcomeControlPad';
import { InlineDefectPanel } from './components/InlineDefectPanel';
import { PRELIMINARY_DEFECTS } from '../mock-data/defects';
import { MOCK_USERS } from '../mock-data/users';
import { MOCK_PRODUCTION_ORDERS } from '../mock-data/productionOrders';
import { INITIAL_SESSION_COUNTS } from '../mock-data/inspections';
import { IconX, IconHome, IconCheckSquare, IconReport, IconHistory, IconChart } from '../assets/Icons';

function nowTime() {
  return new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function getInitialView() {
  const params = new URLSearchParams(window.location.search);
  const view = params.get('view');
  if (view === 'retouche') return { panel: 'retouche', selected: ['def-points-casses', 'def-fil-non-coupe'], confirm: false };
  if (view === 'rejete-confirm') return { panel: 'rejete', selected: ['def-tache', 'def-couture-mal-faite'], confirm: true };
  return { panel: null, selected: [], confirm: false };
}

/**
 * Isolated Screen 3 Preview — Atelier Jour × Industrial HMI
 * Reuses existing mock data read-only; modifies NO existing project files.
 */
export function AtelierInspectionPreview() {
  const initView = useMemo(getInitialView, []);
  const user = MOCK_USERS[0];
  const activeOF = MOCK_PRODUCTION_ORDERS[0];

  const [sessionCounts, setSessionCounts] = useState(INITIAL_SESSION_COUNTS);
  const [inspectionMode, setInspectionMode] = useState('firstPass');
  const [undoStack, setUndoStack] = useState([]);
  const [lastAction, setLastAction] = useState({
    tone: 'conforme',
    message: 'Dernière pièce : CONFORME (+1) — 1er contrôle',
    time: '11:41:12',
  });

  // Inline Defect Panel State (null | 'retouche' | 'rejete')
  const [activeDefectOutcome, setActiveDefectOutcome] = useState(initView.panel);
  const [selectedDefectIds, setSelectedDefectIds] = useState(initView.selected);
  const [comment, setComment] = useState('');
  const [photoAttached, setPhotoAttached] = useState(false);
  const [confirmingReject, setConfirmingReject] = useState(initView.confirm);

  // Focus Mode Drawer
  const [drawerOpen, setDrawerOpen] = useState(false);

  const pushSnapshot = () => {
    setUndoStack((prev) => [
      {
        counts: JSON.parse(JSON.stringify(sessionCounts)),
        lastAction,
      },
      ...prev.slice(0, 19),
    ]);
  };

  const handleConforme = () => {
    pushSnapshot();
    const mode = inspectionMode;
    setSessionCounts((prev) => ({
      ...prev,
      [mode]: {
        ...prev[mode],
        conforme: prev[mode].conforme + 1,
      },
      reworkPending: mode === 'reinspection' ? Math.max(0, prev.reworkPending - 1) : prev.reworkPending,
    }));
    setLastAction({
      tone: 'conforme',
      message: mode === 'reinspection'
        ? 'Recontrôle enregistré : CONFORME (sortie file retouche)'
        : 'Pièce enregistrée : CONFORME (+1)',
      time: nowTime(),
    });
  };

  const openDefectPanel = (outcome) => {
    setActiveDefectOutcome(outcome);
    setSelectedDefectIds([]);
    setComment('');
    setPhotoAttached(false);
    setConfirmingReject(false);
  };

  const closeDefectPanel = () => {
    setActiveDefectOutcome(null);
    setConfirmingReject(false);
  };

  const toggleDefect = (id) => {
    setSelectedDefectIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
    setConfirmingReject(false);
  };

  const commitDefectRecord = () => {
    if (!activeDefectOutcome || selectedDefectIds.length === 0) return;
    pushSnapshot();
    const outcome = activeDefectOutcome;
    const mode = inspectionMode;

    setSessionCounts((prev) => {
      const nextOcc = { ...prev.defectOccurrences };
      selectedDefectIds.forEach((id) => {
        nextOcc[id] = (nextOcc[id] || 0) + 1;
      });
      let reworkDelta = 0;
      if (mode === 'firstPass' && outcome === 'retouche') reworkDelta = 1;
      if (mode === 'reinspection' && outcome === 'rejete') reworkDelta = -1;
      return {
        ...prev,
        [mode]: {
          ...prev[mode],
          [outcome]: prev[mode][outcome] + 1,
        },
        defectOccurrences: nextOcc,
        reworkPending: Math.max(0, prev.reworkPending + reworkDelta),
      };
    });

    const labels = selectedDefectIds
      .map((id) => PRELIMINARY_DEFECTS.find((d) => d.id === id)?.label || id)
      .join(', ');
    const extras = `${comment ? ' · note' : ''}${photoAttached ? ' · photo' : ''}`;
    setLastAction({
      tone: outcome,
      message: `${outcome === 'rejete' ? 'REJETÉ' : 'RETOUCHE'} (+1 pièce · +${selectedDefectIds.length} déf.) : ${labels}${extras}`,
      time: nowTime(),
    });
    closeDefectPanel();
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const [latest, ...rest] = undoStack;
    setSessionCounts(latest.counts);
    setUndoStack(rest);
    setLastAction({
      tone: 'neutral',
      message: 'Dernière action annulée — compteurs restaurés.',
      time: nowTime(),
    });
  };

  return (
    <div className="ahmi-shell">
      {/* Region A — Compact Production Context Header */}
      <ProductionContextBar
        activeOF={activeOF}
        user={user}
        inspectionMode={inspectionMode}
        onChangeMode={setInspectionMode}
        reworkPending={sessionCounts.reworkPending}
        onOpenMenu={() => setDrawerOpen(true)}
      />

      <main className="ahmi-body">
        {/* Region B — Compact 5-Counter Readout Strip */}
        <InspectionCountersStrip sessionCounts={sessionCounts} />

        {/* Live Status Feedback + Always-Accessible Undo */}
        <FeedbackUndoBar
          lastAction={lastAction}
          canUndo={undoStack.length > 0}
          onUndo={handleUndo}
        />

        {/* Region C — Ambidextrous Inspection Pad OR Inline Defect Selection */}
        {activeDefectOutcome ? (
          <InlineDefectPanel
            outcome={activeDefectOutcome}
            defects={PRELIMINARY_DEFECTS}
            selectedIds={selectedDefectIds}
            onToggleDefect={toggleDefect}
            comment={comment}
            onChangeComment={setComment}
            photoAttached={photoAttached}
            onTogglePhoto={() => setPhotoAttached((p) => !p)}
            confirmingReject={confirmingReject}
            onRequestRejectConfirm={() => setConfirmingReject(true)}
            onCancelRejectConfirm={() => setConfirmingReject(false)}
            onCancel={closeDefectPanel}
            onCommit={commitDefectRecord}
            activeOF={activeOF}
            inspectionMode={inspectionMode}
          />
        ) : (
          <OutcomeControlPad
            inspectionMode={inspectionMode}
            onConforme={handleConforme}
            onRetouche={() => openDefectPanel('retouche')}
            onRejete={() => openDefectPanel('rejete')}
          />
        )}
      </main>

      {/* Focus Mode Navigation Drawer (replaces permanent 240px sidebar) */}
      {drawerOpen && (
        <div
          className="ahmi-drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation ALSICO QC"
          onClick={() => setDrawerOpen(false)}
        >
          <nav className="ahmi-drawer" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <div className="ahmi-brand-mark">
                <strong>ALSICO QC</strong>
                <span>Mode Focus</span>
              </div>
              <button
                type="button"
                className="ahmi-menu-btn"
                style={{ minHeight: 40, padding: '0 10px' }}
                onClick={() => setDrawerOpen(false)}
                aria-label="Fermer le menu"
              >
                <IconX size={18} />
              </button>
            </div>

            <a className="ahmi-drawer-item" href="/?screen=dashboard"><IconHome size={18} /> OF Actif / Accueil</a>
            <button type="button" className="ahmi-drawer-item active" onClick={() => setDrawerOpen(false)}><IconCheckSquare size={18} /> Contrôle Qualité (Écran 3)</button>
            <a className="ahmi-drawer-item" href="/?screen=summary"><IconReport size={18} /> Synthèse de la session</a>
            <a className="ahmi-drawer-item" href="/?screen=history"><IconHistory size={18} /> Historique</a>
            <a className="ahmi-drawer-item" href="/?screen=reports"><IconChart size={18} /> Rapports</a>

            <div className="ahmi-note" style={{ marginTop: 'auto', paddingTop: 12, borderTop: '1px solid #BAC4CF' }}>
              Aperçu isolé <strong>Atelier Jour × Industrial HMI</strong>. Aucun fichier de production existant n&apos;a été modifié.
            </div>
          </nav>
        </div>
      )}
    </div>
  );
}
