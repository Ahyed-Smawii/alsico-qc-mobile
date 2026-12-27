import React, { useState, useMemo } from 'react';
import { ProductionHeader } from './components/ProductionHeader';
import { InspectionActionPanel } from './components/InspectionActionPanel';
import { InspectionLedgerPanel } from './components/InspectionLedgerPanel';
import { DefectSplitWorkspace } from './components/DefectSplitWorkspace';
import { PRELIMINARY_DEFECTS } from '../mock-data/defects';
import { MOCK_USERS } from '../mock-data/users';
import { MOCK_PRODUCTION_ORDERS } from '../mock-data/productionOrders';
import { INITIAL_SESSION_COUNTS } from '../mock-data/inspections';
import { IconX, IconHome, IconCheckSquare, IconReport, IconHistory, IconChart } from '../assets/Icons';

function nowTime() {
  return new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function getInitialState() {
  const params = new URLSearchParams(window.location.search);
  const view = params.get('view');
  if (view === 'retouche') {
    return { outcome: 'retouche', selected: ['def-points-casses', 'def-fil-non-coupe'], confirm: false };
  }
  if (view === 'rejete') {
    return { outcome: 'rejete', selected: ['def-couture-mal-faite', 'def-tache'], confirm: false };
  }
  if (view === 'rejete-confirm') {
    return { outcome: 'rejete', selected: ['def-couture-mal-faite', 'def-tache'], confirm: true };
  }
  return { outcome: null, selected: [], confirm: false };
}

const INITIAL_LOG = [
  { id: 'lg-1', outcome: 'conforme', mode: 'firstPass', shortDetail: 'Pièce validée (1 appui)', time: '11:41:12' },
  { id: 'lg-2', outcome: 'retouche', mode: 'firstPass', shortDetail: 'Points cassés, Fil non coupé', time: '11:40:28' },
  { id: 'lg-3', outcome: 'conforme', mode: 'reinspection', shortDetail: 'Sortie file retouche', time: '11:39:05' },
  { id: 'lg-4', outcome: 'conforme', mode: 'firstPass', shortDetail: 'Pièce validée (1 appui)', time: '11:37:44' },
  { id: 'lg-5', outcome: 'retouche', mode: 'firstPass', shortDetail: 'Ourlet', time: '11:35:19' },
  { id: 'lg-6', outcome: 'rejete', mode: 'firstPass', shortDetail: 'Tache', time: '11:32:07' },
];

export function TextileInspectionApp() {
  const init = useMemo(getInitialState, []);
  const user = MOCK_USERS[0];
  const activeOF = MOCK_PRODUCTION_ORDERS[0];

  const [sessionCounts, setSessionCounts] = useState(INITIAL_SESSION_COUNTS);
  const [inspectionMode, setInspectionMode] = useState('firstPass');
  const [recentLog, setRecentLog] = useState(INITIAL_LOG);
  const [undoStack, setUndoStack] = useState([]);
  const [lastAction, setLastAction] = useState({
    tone: 'conforme',
    message: 'Dernière pièce : CONFORME (+1) — 1er passage',
    time: '11:41:12',
  });

  // Defect workspace state
  const [activeOutcome, setActiveOutcome] = useState(init.outcome);
  const [selectedIds, setSelectedIds] = useState(init.selected);
  const [comment, setComment] = useState('');
  const [photoAttached, setPhotoAttached] = useState(false);
  const [confirmingReject, setConfirmingReject] = useState(init.confirm);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const pushSnapshot = () => {
    setUndoStack((prev) => [
      {
        counts: JSON.parse(JSON.stringify(sessionCounts)),
        log: [...recentLog],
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
      [mode]: { ...prev[mode], conforme: prev[mode].conforme + 1 },
      reworkPending: mode === 'reinspection' ? Math.max(0, prev.reworkPending - 1) : prev.reworkPending,
    }));
    const t = nowTime();
    setLastAction({
      tone: 'conforme',
      message: mode === 'reinspection'
        ? 'Recontrôle validé : CONFORME (sortie file retouche)'
        : 'Dernière pièce : CONFORME (+1)',
      time: t,
    });
    setRecentLog((prev) => [
      {
        id: `lg-${Date.now()}`,
        outcome: 'conforme',
        mode,
        shortDetail: mode === 'reinspection' ? 'Sortie file retouche' : 'Pièce validée (1 appui)',
        time: t,
      },
      ...prev,
    ]);
  };

  const openDefects = (outcome) => {
    setActiveOutcome(outcome);
    setSelectedIds([]);
    setComment('');
    setPhotoAttached(false);
    setConfirmingReject(false);
  };

  const closeDefects = () => {
    setActiveOutcome(null);
    setConfirmingReject(false);
  };

  const toggleDefect = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
    setConfirmingReject(false);
  };

  const commitDefects = () => {
    if (!activeOutcome || selectedIds.length === 0) return;
    pushSnapshot();
    const outcome = activeOutcome;
    const mode = inspectionMode;

    setSessionCounts((prev) => {
      const nextOcc = { ...prev.defectOccurrences };
      selectedIds.forEach((id) => { nextOcc[id] = (nextOcc[id] || 0) + 1; });
      let reworkDelta = 0;
      if (mode === 'firstPass' && outcome === 'retouche') reworkDelta = 1;
      if (mode === 'reinspection' && outcome === 'rejete') reworkDelta = -1;
      return {
        ...prev,
        [mode]: { ...prev[mode], [outcome]: prev[mode][outcome] + 1 },
        defectOccurrences: nextOcc,
        reworkPending: Math.max(0, prev.reworkPending + reworkDelta),
      };
    });

    const labels = selectedIds
      .map((id) => PRELIMINARY_DEFECTS.find((d) => d.id === id)?.label || id)
      .join(', ');
    const t = nowTime();
    setLastAction({
      tone: outcome,
      message: `${outcome === 'rejete' ? 'REJETÉ' : 'RETOUCHE'} (+1 pc · +${selectedIds.length} déf.) : ${labels}`,
      time: t,
    });
    setRecentLog((prev) => [
      { id: `lg-${Date.now()}`, outcome, mode, shortDetail: labels, time: t },
      ...prev,
    ]);
    closeDefects();
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const [latest, ...rest] = undoStack;
    setSessionCounts(latest.counts);
    setRecentLog(latest.log);
    setUndoStack(rest);
    setLastAction({
      tone: '',
      message: 'Dernière action annulée — compteurs restaurés.',
      time: nowTime(),
    });
  };

  return (
    <div className="tx-shell">
      <ProductionHeader
        activeOF={activeOF}
        user={user}
        inspectionMode={inspectionMode}
        onChangeMode={setInspectionMode}
        reworkPending={sessionCounts.reworkPending}
        onOpenMenu={() => setDrawerOpen(true)}
        inDefectMode={Boolean(activeOutcome)}
        onBackFromDefects={closeDefects}
      />

      {activeOutcome ? (
        <DefectSplitWorkspace
          outcome={activeOutcome}
          defects={PRELIMINARY_DEFECTS}
          selectedIds={selectedIds}
          onToggleDefect={toggleDefect}
          comment={comment}
          onChangeComment={setComment}
          photoAttached={photoAttached}
          onTogglePhoto={() => setPhotoAttached((v) => !v)}
          confirmingReject={confirmingReject}
          onRequestRejectConfirm={() => setConfirmingReject(true)}
          onCancelRejectConfirm={() => setConfirmingReject(false)}
          onCancel={closeDefects}
          onCommit={commitDefects}
          activeOF={activeOF}
          inspectionMode={inspectionMode}
        />
      ) : (
        <main className="tx-workspace">
          <InspectionActionPanel
            inspectionMode={inspectionMode}
            sessionCounts={sessionCounts}
            lastAction={lastAction}
            canUndo={undoStack.length > 0}
            onConforme={handleConforme}
            onRetouche={() => openDefects('retouche')}
            onRejete={() => openDefects('rejete')}
            onUndo={handleUndo}
          />
          <InspectionLedgerPanel
            activeOF={activeOF}
            sessionCounts={sessionCounts}
            recentLog={recentLog}
          />
        </main>
      )}

      {drawerOpen && (
        <div
          className="tx-drawer-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setDrawerOpen(false)}
        >
          <nav className="tx-drawer" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <div className="tx-logo-mark" style={{ borderRight: 'none' }}>
                <span className="tx-logo-text">ALSICO</span>
                <span className="tx-logo-tag">QC</span>
              </div>
              <button type="button" className="tx-menu-btn" style={{ minHeight: 38 }} onClick={() => setDrawerOpen(false)} aria-label="Fermer">
                <IconX size={16} />
              </button>
            </div>
            <a className="tx-drawer-link" href="/?screen=dashboard"><IconHome size={17} /> OF Actif / Accueil</a>
            <button type="button" className="tx-drawer-link active" onClick={() => setDrawerOpen(false)}><IconCheckSquare size={17} /> Contrôle Qualité</button>
            <a className="tx-drawer-link" href="/?screen=summary"><IconReport size={17} /> Synthèse de la session</a>
            <a className="tx-drawer-link" href="/?screen=history"><IconHistory size={17} /> Historique</a>
            <a className="tx-drawer-link" href="/?screen=reports"><IconChart size={17} /> Rapports</a>
          </nav>
        </div>
      )}
    </div>
  );
}
