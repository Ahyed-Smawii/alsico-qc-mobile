import React, { useState, useMemo } from 'react';
import { GarmentFlatIllustration } from './components/GarmentFlatIllustration';
import { DefectDossierView } from './components/DefectDossierView';
import { PRELIMINARY_DEFECTS } from '../mock-data/defects';
import { MOCK_USERS } from '../mock-data/users';
import { MOCK_PRODUCTION_ORDERS } from '../mock-data/productionOrders';
import { INITIAL_SESSION_COUNTS } from '../mock-data/inspections';
import {
  IconMenu,
  IconCheck,
  IconAlertTriangle,
  IconXCircle,
  IconUndo,
  IconX,
  IconHome,
  IconCheckSquare,
  IconReport,
  IconHistory,
  IconChart,
} from '../assets/Icons';

function nowTime() {
  return new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function getInitialView() {
  const params = new URLSearchParams(window.location.search);
  const v = params.get('view');
  if (v === 'retouche') return { outcome: 'retouche', defects: ['def-points-casses', 'def-fil-non-coupe'], zones: ['poches'], confirm: false };
  if (v === 'rejete') return { outcome: 'rejete', defects: ['def-tache', 'def-couture-mal-faite'], zones: ['manches'], confirm: false };
  if (v === 'rejete-confirm') return { outcome: 'rejete', defects: ['def-tache', 'def-couture-mal-faite'], zones: ['manches'], confirm: true };
  return { outcome: null, defects: [], zones: [], confirm: false };
}

export function WorkwearAtelierApp() {
  const init = useMemo(getInitialView, []);
  const user = MOCK_USERS[0];
  const activeOF = MOCK_PRODUCTION_ORDERS[0];

  const [sessionCounts, setSessionCounts] = useState(INITIAL_SESSION_COUNTS);
  const [inspectionMode, setInspectionMode] = useState('firstPass');
  const [undoStack, setUndoStack] = useState([]);
  const [ticket, setTicket] = useState({
    tone: 'conforme',
    stamp: 'CONFORME',
    msg: 'Pièce #084 enregistrée · 1er passage',
    time: '11:41:12',
  });

  // Defect qualification dossier state
  const [activeOutcome, setActiveOutcome] = useState(init.outcome);
  const [selectedDefectIds, setSelectedDefectIds] = useState(init.defects);
  const [selectedZones, setSelectedZones] = useState(init.zones);
  const [comment, setComment] = useState('');
  const [photoAttached, setPhotoAttached] = useState(false);
  const [confirmingReject, setConfirmingReject] = useState(init.confirm);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const fp = sessionCounts.firstPass;
  const ri = sessionCounts.reinspection;
  const totalFP = fp.conforme + fp.retouche + fp.rejete;
  const totalDefects = Object.values(sessionCounts.defectOccurrences).reduce((a, b) => a + b, 0);
  const targetQty = activeOF.quantiteProduction;
  const pctWidth = (v) => (totalFP > 0 ? `${(v / totalFP) * 100}%` : '0%');
  const activeSet = inspectionMode === 'reinspection' ? ri : fp;

  const pushUndo = () => {
    setUndoStack((prev) => [
      { counts: JSON.parse(JSON.stringify(sessionCounts)), ticket },
      ...prev.slice(0, 19),
    ]);
  };

  const handleConforme = () => {
    pushUndo();
    const mode = inspectionMode;
    const nextNum = totalFP + (mode === 'firstPass' ? 1 : 0);
    setSessionCounts((prev) => ({
      ...prev,
      [mode]: { ...prev[mode], conforme: prev[mode].conforme + 1 },
      reworkPending: mode === 'reinspection' ? Math.max(0, prev.reworkPending - 1) : prev.reworkPending,
    }));
    setTicket({
      tone: 'conforme',
      stamp: 'CONFORME',
      msg: mode === 'reinspection'
        ? 'Recontrôle validé conforme · sortie retouche'
        : `Pièce #${String(nextNum).padStart(3, '0')} enregistrée · 1er passage`,
      time: nowTime(),
    });
  };

  const openDossier = (outcome) => {
    setActiveOutcome(outcome);
    setSelectedDefectIds([]);
    setSelectedZones([]);
    setComment('');
    setPhotoAttached(false);
    setConfirmingReject(false);
  };

  const closeDossier = () => {
    setActiveOutcome(null);
    setSelectedZones([]);
    setConfirmingReject(false);
  };

  const toggleDefect = (id) => {
    setSelectedDefectIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    setConfirmingReject(false);
  };

  const toggleZone = (id) => {
    setSelectedZones((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const commitDossier = () => {
    if (!activeOutcome || selectedDefectIds.length === 0) return;
    pushUndo();
    const outcome = activeOutcome;
    const mode = inspectionMode;
    setSessionCounts((prev) => {
      const nextOcc = { ...prev.defectOccurrences };
      selectedDefectIds.forEach((id) => { nextOcc[id] = (nextOcc[id] || 0) + 1; });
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
    const names = selectedDefectIds.map((id) => PRELIMINARY_DEFECTS.find((d) => d.id === id)?.label || id).join(', ');
    setTicket({
      tone: outcome,
      stamp: outcome === 'rejete' ? 'REJETÉ' : 'RETOUCHE',
      msg: `+1 pc · +${selectedDefectIds.length} déf. : ${names}`,
      time: nowTime(),
    });
    closeDossier();
  };

  const handleUndo = () => {
    if (!undoStack.length) return;
    const [prev, ...rest] = undoStack;
    setSessionCounts(prev.counts);
    setUndoStack(rest);
    setTicket({
      tone: 'neutral',
      stamp: 'ANNULÉ',
      msg: 'Dernière action annulée — compteurs restaurés',
      time: nowTime(),
    });
  };

  return (
    <div className="wa-stage">
      {/* ================================================================
       * LEFT STAGE — Deep Marine Workwear Garment Specimen Plate
       * ================================================================ */}
      <aside className="wa-specimen" aria-label="Fiche visuelle du vêtement actif">
        <div className="wa-specimen-head">
          <div className="wa-wordmark">
            <span className="wa-wordmark-brand">ALSICO</span>
            <span className="wa-wordmark-sub">Fin de chaîne · Marque prov.</span>
          </div>
          <div className="wa-specimen-ref">
            <div className="wa-specimen-ref-code">{activeOF.referenceProduit}</div>
            <div className="wa-specimen-ref-client">{activeOF.client} · Marine</div>
          </div>
        </div>

        <GarmentFlatIllustration
          activeZones={selectedZones}
          onToggleZone={toggleZone}
          interactive={Boolean(activeOutcome)}
        />

        <div className="wa-specimen-foot">
          <div>
            <div className="wa-foot-k">Ordre de fabrication</div>
            <div className="wa-foot-v">{activeOF.numeroOF}</div>
          </div>
          <span className="wa-foot-pill">
            {activeOF.ligne} · {activeOF.dateInspection}
          </span>
        </div>
      </aside>

      {/* ================================================================
       * RIGHT STAGE — Alabaster Editorial Control Studio
       * ================================================================ */}
      <main className="wa-studio">
        {/* Top Row: Menu Trigger + 1er contrôle / Recontrôle Switch */}
        <div className="wa-topbar">
          <button
            type="button"
            className="wa-nav-trigger"
            onClick={activeOutcome ? closeDossier : () => setDrawerOpen(true)}
          >
            <IconMenu size={16} />
            <span>{activeOutcome ? '← Retour' : 'Menu'}</span>
          </button>

          <div className="wa-pass-toggle" role="tablist" aria-label="Type de passage">
            <button
              type="button"
              role="tab"
              aria-selected={inspectionMode === 'firstPass'}
              className={`wa-pass-btn ${inspectionMode === 'firstPass' ? 'active' : ''}`}
              onClick={() => setInspectionMode('firstPass')}
            >
              1er contrôle
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={inspectionMode === 'reinspection'}
              className={`wa-pass-btn rework ${inspectionMode === 'reinspection' ? 'active' : ''}`}
              onClick={() => setInspectionMode('reinspection')}
            >
              Recontrôle ({sessionCounts.reworkPending})
            </button>
          </div>
        </div>

        {activeOutcome ? (
          <DefectDossierView
            outcome={activeOutcome}
            defects={PRELIMINARY_DEFECTS}
            selectedIds={selectedDefectIds}
            onToggleDefect={toggleDefect}
            selectedZones={selectedZones}
            onToggleZone={toggleZone}
            comment={comment}
            onChangeComment={setComment}
            photoAttached={photoAttached}
            onTogglePhoto={() => setPhotoAttached((v) => !v)}
            confirmingReject={confirmingReject}
            onRequestRejectConfirm={() => setConfirmingReject(true)}
            onCancelRejectConfirm={() => setConfirmingReject(false)}
            onCancel={closeDossier}
            onCommit={commitDossier}
            activeOF={activeOF}
          />
        ) : (
          <>
            {/* Editorial Garment Heading */}
            <div className="wa-title-block">
              <div className="wa-eyebrow">
                Contrôle qualité final · {inspectionMode === 'reinspection' ? 'Recontrôle après retouche' : 'Sortie chaîne'}
              </div>
              <h1 className="wa-headline">Blouson de travail MEWA</h1>
              <div className="wa-subline">
                <span>Manches longues — Marine</span>
                <span className="wa-sep">·</span>
                <span className="wa-mono">Op. {activeOF.matriculeOperatrice?.split(' ')[0] || '—'}</span>
                <span className="wa-sep">·</span>
                <span>{user.fullName}</span>
              </div>
            </div>

            {/* Unboxed Editorial Counter Baseline (ZERO KPI cards!) */}
            <section className="wa-stats-strip" aria-label="Progression et résultats">
              <div className="wa-stats-row">
                <div className="wa-stat">
                  <span className="wa-stat-num">{totalFP}</span>
                  <span className="wa-stat-lbl">Contrôlées</span>
                </div>
                <div className="wa-stat">
                  <span className="wa-stat-num ok">{fp.conforme}</span>
                  <span className="wa-stat-lbl">Conformes</span>
                </div>
                <div className="wa-stat">
                  <span className="wa-stat-num warn">{fp.retouche}</span>
                  <span className="wa-stat-lbl">Retouche</span>
                </div>
                <div className="wa-stat">
                  <span className="wa-stat-num err">{fp.rejete}</span>
                  <span className="wa-stat-lbl">Rejetées</span>
                </div>
                <div className="wa-stat occ">
                  <span className="wa-stat-num">{totalDefects}</span>
                  <span className="wa-stat-lbl">Occ. défauts</span>
                </div>
              </div>

              <div className="wa-progress-wrap">
                <div className="wa-progress-track" aria-hidden="true">
                  <span className="ok" style={{ width: pctWidth(fp.conforme) }} />
                  <span className="warn" style={{ width: pctWidth(fp.retouche) }} />
                  <span className="err" style={{ width: pctWidth(fp.rejete) }} />
                </div>
                <span className="wa-progress-meta">
                  {targetQty ? `${Math.round((totalFP / targetQty) * 100)} % · ${totalFP} / ${targetQty}` : `${totalFP} pcs`}
                  {' · '}
                  +{ri.conforme + ri.retouche + ri.rejete} recont.
                </span>
              </div>
            </section>

            {/* Deliberate Verdict Stack */}
            <section className="wa-actions" aria-label="Décisions de contrôle">
              <button type="button" className="wa-btn-conforme" onClick={handleConforme}>
                <span className="wa-conforme-left">
                  <span className="wa-seal-circle" aria-hidden="true">
                    <IconCheck size={28} strokeWidth={3} />
                  </span>
                  <span>
                    <span className="wa-conforme-kicker" style={{ display: 'block' }}>Validation immédiate · 1 appui</span>
                    <span className="wa-conforme-title" style={{ display: 'block' }}>CONFORME</span>
                  </span>
                </span>
                <span className="wa-conforme-right">+1 · {activeSet.conforme}</span>
              </button>

              <div className="wa-secondary-actions">
                <button type="button" className="wa-btn-retouche" onClick={() => openDossier('retouche')}>
                  <div className="wa-sec-top">
                    <IconAlertTriangle size={22} />
                    <span className="wa-sec-tag">{activeSet.retouche} pcs · Ouvrir dossier →</span>
                  </div>
                  <div>
                    <div className="wa-sec-title">RETOUCHE</div>
                    <div className="wa-sec-desc">Sélection multi-défauts &amp; zone</div>
                  </div>
                </button>

                <button type="button" className="wa-btn-rejete" onClick={() => openDossier('rejete')}>
                  <div className="wa-sec-top">
                    <IconXCircle size={22} />
                    <span className="wa-sec-tag err">{activeSet.rejete} pc · Confirm.</span>
                  </div>
                  <div>
                    <div className="wa-sec-title">REJETÉ</div>
                    <div className="wa-sec-desc">Cas rare · dossier requis</div>
                  </div>
                </button>
              </div>
            </section>

            {/* Minimal Woven Ticket Footer + Quiet Undo */}
            <footer className="wa-ticket-footer">
              <div className="wa-ticket" role="status" aria-live="polite">
                <span className={`wa-ticket-stamp ${ticket.tone}`}>{ticket.stamp}</span>
                <span className="wa-ticket-msg">{ticket.msg}</span>
                <span className="wa-ticket-time">{ticket.time}</span>
              </div>
              <button type="button" className="wa-undo-btn" onClick={handleUndo} disabled={!undoStack.length}>
                <IconUndo size={15} />
                <span>Annuler</span>
              </button>
            </footer>
          </>
        )}
      </main>

      {drawerOpen && (
        <div className="wa-drawer-bg" role="dialog" aria-modal="true" onClick={() => setDrawerOpen(false)}>
          <nav className="wa-drawer" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <span className="wa-wordmark-brand" style={{ color: '#182230', fontSize: 18 }}>ALSICO</span>
              <button type="button" className="wa-nav-trigger" style={{ minHeight: 36 }} onClick={() => setDrawerOpen(false)} aria-label="Fermer">
                <IconX size={16} />
              </button>
            </div>
            <a className="wa-drawer-item" href="/?screen=dashboard"><IconHome size={16} /> OF Actif / Accueil</a>
            <button type="button" className="wa-drawer-item active" onClick={() => setDrawerOpen(false)}><IconCheckSquare size={16} /> Contrôle Qualité (v2)</button>
            <a className="wa-drawer-item" href="/?screen=summary"><IconReport size={16} /> Synthèse de la session</a>
            <a className="wa-drawer-item" href="/?screen=history"><IconHistory size={16} /> Historique</a>
            <a className="wa-drawer-item" href="/?screen=reports"><IconChart size={16} /> Rapports</a>
          </nav>
        </div>
      )}
    </div>
  );
}
