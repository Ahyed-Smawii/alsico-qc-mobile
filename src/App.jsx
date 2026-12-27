import React, { useState, useMemo } from 'react';
import { AppShell } from './components/AppShell';
import { Modal } from './components/Modal';
import { StatusBadge } from './components/StatusBadge';
import { LoginScreen } from './screens/LoginScreen';
import { DashboardScreen } from './screens/DashboardScreen';
import { InspectionScreen, DefectSelectionView } from './screens/InspectionScreen';
import { DefectSelectionScreen } from './screens/DefectSelectionScreen';
import { SummaryScreen } from './screens/SummaryScreen';
import { HistoryScreen } from './screens/HistoryScreen';
import { ReportsScreen } from './screens/ReportsScreen';
import { ProfileSettingsScreen } from './screens/ProfileSettingsScreen';
import { SupervisorScreen } from './screens/SupervisorScreen';
import { PRELIMINARY_DEFECTS } from './mock-data/defects';
import { MOCK_USERS } from './mock-data/users';
import { MOCK_PRODUCTION_ORDERS } from './mock-data/productionOrders';
import { INITIAL_SESSION_COUNTS, INITIAL_HISTORY_RECORDS } from './mock-data/inspections';

const BREADCRUMBS = {
  dashboard: 'OF Actif / Tableau de bord',
  inspection: 'Contrôle Qualité Fin de Chaîne',
  defects: 'Sélection des défauts',
  summary: "Synthèse de l'inspection",
  history: 'Historique & Corrections',
  reports: 'Rapports Qualité',
  profile: 'Profil & Paramètres',
  supervisor: 'Interface Superviseur',
};

function nowTime() {
  return new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function getInitialScreen() {
  const params = new URLSearchParams(window.location.search);
  const s = params.get('screen');
  if (s === 'login') return { loggedIn: false, screen: 'dashboard' };
  if (s && BREADCRUMBS[s]) return { loggedIn: true, screen: s };
  // Default landing after login or straight into dashboard for rapid review
  return { loggedIn: false, screen: 'dashboard' };
}

export default function App() {
  const init = useMemo(getInitialScreen, []);
  const [isLoggedIn, setIsLoggedIn] = useState(init.loggedIn);
  const [activeScreen, setActiveScreen] = useState(init.screen);
  const [user, setUser] = useState(MOCK_USERS[0]);
  const [activeOF, setActiveOF] = useState(MOCK_PRODUCTION_ORDERS[0]);
  const [isOffline, setIsOffline] = useState(false);

  // Live Inspection State (local prototype only)
  const [sessionCounts, setSessionCounts] = useState(INITIAL_SESSION_COUNTS);
  const [inspectionMode, setInspectionMode] = useState('firstPass'); // 'firstPass' | 'reinspection'
  const [undoStack, setUndoStack] = useState([]);
  const [recentLog, setRecentLog] = useState([
    {
      id: 'seed-1',
      outcome: 'conforme',
      mode: 'firstPass',
      detail: 'Pièce conforme enregistrée (1 appui)',
      time: '11:41:12',
    },
    {
      id: 'seed-2',
      outcome: 'retouche',
      mode: 'firstPass',
      detail: '2 défauts : Points cassés, Fil non coupé',
      time: '11:40:28',
    },
    {
      id: 'seed-3',
      outcome: 'conforme',
      mode: 'reinspection',
      detail: 'Recontrôle après retouche validé conforme',
      time: '11:39:05',
    },
  ]);
  const [lastAction, setLastAction] = useState(null);

  // Defect Modal State (Screen 4 invoked from Screen 3)
  const [defectModalOpen, setDefectModalOpen] = useState(false);
  const [modalOutcome, setModalOutcome] = useState('retouche');
  const [modalSelectedIds, setModalSelectedIds] = useState([]);
  const [modalComment, setModalComment] = useState('');
  const [modalPhoto, setModalPhoto] = useState(false);

  // History State (Screen 6)
  const [historyRecords, setHistoryRecords] = useState(INITIAL_HISTORY_RECORDS);

  const pushSnapshot = () => {
    setUndoStack((prev) => [
      {
        counts: JSON.parse(JSON.stringify(sessionCounts)),
        log: [...recentLog],
      },
      ...prev.slice(0, 19),
    ]);
  };

  const handleRecordConforme = () => {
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
    const t = nowTime();
    const msg =
      mode === 'reinspection'
        ? 'Recontrôle enregistré : CONFORME (sortie de file retouche).'
        : 'Pièce enregistrée : CONFORME (+1).';
    setLastAction({ tone: 'conforme', message: msg, time: t });
    setRecentLog((prev) => [
      { id: `act-${Date.now()}`, outcome: 'conforme', mode, detail: msg, time: t },
      ...prev,
    ]);
  };

  const openDefectModal = (outcome) => {
    setModalOutcome(outcome);
    setModalSelectedIds([]);
    setModalComment('');
    setModalPhoto(false);
    setDefectModalOpen(true);
  };

  const toggleModalDefect = (id) => {
    setModalSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const recordNonConforme = ({ outcome, defectIds, comment, photoAttached, modeOverride }) => {
    pushSnapshot();
    const mode = modeOverride || inspectionMode;
    setSessionCounts((prev) => {
      const nextOcc = { ...prev.defectOccurrences };
      defectIds.forEach((id) => {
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

    const labels = defectIds
      .map((id) => PRELIMINARY_DEFECTS.find((d) => d.id === id)?.label || id)
      .join(', ');
    const t = nowTime();
    const extra = `${comment ? ' · note' : ''}${photoAttached ? ' · photo' : ''}`;
    const msg = `${outcome === 'rejete' ? 'REJETÉ' : 'RETOUCHE'} (+1 pièce, +${defectIds.length} occ.) : ${labels}${extra}`;
    setLastAction({ tone: outcome, message: msg, time: t });
    setRecentLog((prev) => [
      { id: `act-${Date.now()}`, outcome, mode, detail: msg, time: t },
      ...prev,
    ]);
  };

  const handleValidateDefectModal = () => {
    recordNonConforme({
      outcome: modalOutcome,
      defectIds: modalSelectedIds,
      comment: modalComment,
      photoAttached: modalPhoto,
    });
    setDefectModalOpen(false);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const [latest, ...rest] = undoStack;
    setSessionCounts(latest.counts);
    setRecentLog(latest.log);
    setUndoStack(rest);
    setLastAction({
      tone: 'info',
      message: 'Dernière action annulée — compteurs restaurés.',
      time: nowTime(),
    });
  };

  const handleSaveCorrection = (recordId, { conforme, retouche, rejete, motif, auteur }) => {
    setHistoryRecords((prev) =>
      prev.map((rec) => {
        if (rec.id !== recordId) return rec;
        const oldVal = `C: ${rec.conforme} | Ret: ${rec.retouche} | Rej: ${rec.rejete}`;
        const newVal = `C: ${conforme} | Ret: ${retouche} | Rej: ${rejete}`;
        return {
          ...rec,
          conforme,
          retouche,
          rejete,
          quantiteControlee: conforme + retouche + rejete,
          corrections: [
            {
              id: `cor-${Date.now()}`,
              date: `24/12/2026 ${nowTime().slice(0, 5)}`,
              auteur,
              champ: 'Quantités qualité',
              ancienneValeur: oldVal,
              nouvelleValeur: newVal,
              motif,
            },
            ...rec.corrections,
          ],
        };
      })
    );
  };

  const handleValidateRecord = (recordId) => {
    setHistoryRecords((prev) =>
      prev.map((rec) => (rec.id === recordId ? { ...rec, statutValidation: 'Validé' } : rec))
    );
  };

  const handleCloseSession = () => {
    const fp = sessionCounts.firstPass;
    const ri = sessionCounts.reinspection;
    const totalOcc = Object.values(sessionCounts.defectOccurrences).reduce((a, b) => a + b, 0);
    const newEntry = {
      id: `hist-${Date.now()}`,
      date: activeOF.dateInspection,
      heure: nowTime().slice(0, 5),
      numeroOF: activeOF.numeroOF,
      referenceProduit: activeOF.referenceProduit,
      designation: activeOF.designation,
      ligne: activeOF.ligne,
      inspectrice: user.fullName,
      matricule: user.matricule,
      quantiteControlee: fp.conforme + fp.retouche + fp.rejete,
      conforme: fp.conforme,
      retouche: fp.retouche,
      rejete: fp.rejete,
      recontroleOk: ri.conforme,
      occurrencesDefauts: totalOcc,
      statutSynchro: isOffline ? 'En attente' : 'Synchronisé',
      statutValidation: 'En revue',
      corrections: [],
    };
    setHistoryRecords((prev) => [newEntry, ...prev]);
  };

  const handleLogin = (selectedUser) => {
    setUser(selectedUser);
    setIsLoggedIn(true);
    setActiveScreen(selectedUser.role === 'superviseur' ? 'supervisor' : 'dashboard');
  };

  if (!isLoggedIn) {
    return <LoginScreen users={MOCK_USERS} onLogin={handleLogin} />;
  }

  return (
    <AppShell
      activeScreen={activeScreen}
      onNavigate={setActiveScreen}
      user={user}
      onLogout={() => setIsLoggedIn(false)}
      breadcrumb={BREADCRUMBS[activeScreen] || 'Accueil'}
      isOffline={isOffline}
      onToggleOffline={() => setIsOffline((v) => !v)}
      reworkPending={sessionCounts.reworkPending}
    >
      {activeScreen === 'dashboard' && (
        <DashboardScreen
          user={user}
          activeOF={activeOF}
          allOFs={MOCK_PRODUCTION_ORDERS}
          onSelectOF={setActiveOF}
          sessionCounts={sessionCounts}
          onStartInspection={() => setActiveScreen('inspection')}
          onNavigate={setActiveScreen}
        />
      )}

      {activeScreen === 'inspection' && (
        <InspectionScreen
          activeOF={activeOF}
          user={user}
          sessionCounts={sessionCounts}
          lastAction={lastAction}
          canUndo={undoStack.length > 0}
          onRecordConforme={handleRecordConforme}
          onOpenDefectModal={openDefectModal}
          onUndo={handleUndo}
          onGoSummary={() => setActiveScreen('summary')}
          recentLog={recentLog}
          inspectionMode={inspectionMode}
          onChangeMode={setInspectionMode}
        />
      )}

      {activeScreen === 'defects' && (
        <DefectSelectionScreen
          defects={PRELIMINARY_DEFECTS}
          onCancel={() => setActiveScreen('inspection')}
          onValidateAndRecord={(payload) => {
            recordNonConforme({ ...payload, modeOverride: inspectionMode });
            setActiveScreen('inspection');
          }}
        />
      )}

      {activeScreen === 'summary' && (
        <SummaryScreen
          activeOF={activeOF}
          user={user}
          defects={PRELIMINARY_DEFECTS}
          sessionCounts={sessionCounts}
          onContinue={() => setActiveScreen('inspection')}
          onCloseSession={handleCloseSession}
        />
      )}

      {activeScreen === 'history' && (
        <HistoryScreen
          records={historyRecords}
          user={user}
          onSaveCorrection={handleSaveCorrection}
        />
      )}

      {activeScreen === 'reports' && <ReportsScreen />}

      {activeScreen === 'profile' && (
        <ProfileSettingsScreen
          user={user}
          isOffline={isOffline}
          onToggleOffline={() => setIsOffline((v) => !v)}
          onLogout={() => setIsLoggedIn(false)}
        />
      )}

      {activeScreen === 'supervisor' && (
        <SupervisorScreen
          users={MOCK_USERS}
          defects={PRELIMINARY_DEFECTS}
          historyRecords={historyRecords}
          onValidateRecord={handleValidateRecord}
        />
      )}

      {/* Modal Defect Picker launched directly from Screen 3 */}
      <Modal
        open={defectModalOpen}
        onClose={() => setDefectModalOpen(false)}
        title={modalOutcome === 'rejete' ? 'Déclarer une pièce REJETÉE' : 'Déclarer une pièce en RETOUCHE'}
        subtitle={`${activeOF.numeroOF} · ${activeOF.referenceProduit} · ${inspectionMode === 'reinspection' ? 'Recontrôle après retouche' : '1er contrôle'}`}
        badge={
          <StatusBadge variant={modalOutcome}>
            {modalOutcome === 'rejete' ? 'Rejeté' : 'Retouche'}
          </StatusBadge>
        }
        maxWidth={880}
      >
        <DefectSelectionView
          defects={PRELIMINARY_DEFECTS}
          outcome={modalOutcome}
          selectedIds={modalSelectedIds}
          onToggleDefect={toggleModalDefect}
          comment={modalComment}
          onChangeComment={setModalComment}
          photoAttached={modalPhoto}
          onTogglePhoto={() => setModalPhoto((p) => !p)}
          onCancel={() => setDefectModalOpen(false)}
          onValidate={handleValidateDefectModal}
          showOutcomeSwitcher
          onChangeOutcome={setModalOutcome}
        />
      </Modal>
    </AppShell>
  );
}
