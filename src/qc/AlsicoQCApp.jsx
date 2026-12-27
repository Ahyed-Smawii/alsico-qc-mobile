import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { TopNav } from './components/TopNav';
import { OrderHeader } from './components/OrderHeader';
import { IconAlertTriangle, IconX } from '../assets/Icons';
import { InspectionWorkspace } from './screens/InspectionWorkspace';
import { DefectSelectionModal } from './screens/DefectSelectionModal';
import { RejectConfirmModal } from './screens/RejectConfirmModal';
import { HistoryView } from './screens/HistoryView';
import { OrdersView } from './screens/OrdersView';
import { BootScreen } from './screens/BootScreen';
import { SettingsModal } from './screens/SettingsModal';
import { FirstLaunchView, EmptyHistoryView } from './screens/FirstLaunchView';
import { OrderFormModal } from './screens/OrderFormModal';
import { PlanningView } from './screens/PlanningView';
import { ScheduleImportModal } from './screens/ScheduleImportModal';
import { ReadyToStartView } from './screens/ReadyToStartView';
import {
  CancelEntryModal,
  CarryOverModal,
  CompletePeriodModal,
  OverTargetModal,
  SwitchOrderModal,
} from './screens/WorkflowModals';
import { PRELIMINARY_DEFECTS } from './config/defectCatalogue';
import { QC_ZONE_CONFIG } from './config/zoneConfig';
import { EMPTY_DRAFT, formatClock } from './utils/inspection';
import { createId } from './storage/database';
import { initializeStorage, loadInspectionState } from './storage/sessionRepository';
import { recordInspection, undoLastAction } from './storage/inspectionRepository';
import { saveGarmentAssignment } from './storage/garmentRepository';
import { loadSoundPreferences, saveSoundPreferences } from './storage/preferencesRepository';
import { saveWorkstationConfig } from './storage/workstationRepository';
import { createManualOrder, activateOrder } from './storage/orderRepository';
import {
  acknowledgeRevisionNotice,
  applySchedulePackage,
  cancelEntry,
  carryOverPeriod,
  completePeriod,
  continueOverTarget,
  describeScheduleError,
  getScheduleOverview,
  listInspectionPeriods,
  resolveAutomaticSelection,
  startPeriod,
} from './storage/scheduleRepository';
import {
  formatIsoDateFrench,
  isTerminalPeriodStatus,
  isValidIsoDate,
  localDateIso,
  nextBusinessDateIso,
  normalizeLine,
} from './utils/schedule';
import { DEFAULT_SOUND_PREFERENCES } from './config/soundPreferences';
import { DEFAULT_WORKSTATION_CONFIG, sanitizeWorkstationConfig } from './config/workstationConfig';
import { deriveWorkstationUser } from './utils/workstation';
import { DEFAULT_GARMENT_ASSIGNMENTS, resolveGarment, resolveGarmentId } from './config/garmentAssignments';
import { resolveBackAction } from './utils/backButton';
import {
  applySoundPreferences,
  playErrorCue,
  playRecordCue,
  playUndoCue,
  preloadSounds,
} from './sound/soundFeedback';
import {
  describeBootError,
  describeGarmentError,
  describeOrderError,
  describeSaveError,
  describeSoundPreferencesError,
  describeUndoError,
  describeWorkstationSaveError,
} from './utils/storageFeedback';

const DEMO_MODE = typeof __QC_DEMO_MODE__ !== 'undefined' && __QC_DEMO_MODE__;

let bootPromise = null;

function loadInitialState() {
  if (!bootPromise) {
    bootPromise = initializeStorage().catch((error) => {
      bootPromise = null;
      throw error;
    });
  }
  return bootPromise;
}

function makeDraft(overrides = {}) {
  return { ...EMPTY_DRAFT, selectedIds: [], locationIds: [], ...overrides };
}

function parsePreviewLocations(searchParams) {
  const raw = searchParams.get('loc');
  if (!raw) return [];
  const validIds = new Set(QC_ZONE_CONFIG.locations.map((location) => location.id));
  return raw.split(',').filter((id) => validIds.has(id));
}

function getInitialPreview() {
  if (!DEMO_MODE) {
    return { view: 'inspection', stage: 'workspace', draft: makeDraft() };
  }
  const params = new URLSearchParams(window.location.search);
  const modal = params.get('modal');
  const viewParam = params.get('view');
  const locationIds = parsePreviewLocations(params);

  if (modal === 'retouche') {
    return {
      view: 'inspection',
      stage: 'defects',
      draft: makeDraft({
        outcome: 'retouche',
        selectedIds: ['def-points-casses', 'def-tache'],
        locationIds,
      }),
    };
  }
  if (modal === 'rejete') {
    return {
      view: 'inspection',
      stage: 'defects',
      draft: makeDraft({
        outcome: 'rejete',
        selectedIds: ['def-couture-mal-faite', 'def-tache'],
        locationIds,
      }),
    };
  }
  if (modal === 'reject-confirm' || modal === 'rejete-confirm') {
    return {
      view: 'inspection',
      stage: 'reject-confirm',
      draft: makeDraft({
        outcome: 'rejete',
        selectedIds: ['def-couture-mal-faite', 'def-tache'],
        locationIds,
      }),
    };
  }
  return {
    view: viewParam === 'history' || viewParam === 'orders' ? viewParam : 'inspection',
    stage: 'workspace',
    draft: makeDraft(),
  };
}

function buildRecordFingerprint({ mode, outcome, defectIds, locationIds, comment, photo }) {
  return JSON.stringify({
    mode,
    outcome,
    defectIds,
    locationIds,
    comment,
    photo: photo
      ? { name: photo.name || '', size: photo.size || 0, type: photo.type || '' }
      : null,
  });
}

export function AlsicoQCApp() {
  const preview = useMemo(getInitialPreview, []);
  const [bootAttempt, setBootAttempt] = useState(0);
  const [boot, setBoot] = useState({ status: 'loading' });
  const [view, setView] = useState(preview.view);
  const [mode, setMode] = useState('firstPass');
  const [order, setOrder] = useState(null);
  const [otherOrders, setOtherOrders] = useState([]);
  const [session, setSession] = useState(null);
  const [garmentAssignments, setGarmentAssignments] = useState(DEFAULT_GARMENT_ASSIGNMENTS);
  const [undoNotice, setUndoNotice] = useState(false);
  const [restoredNotice, setRestoredNotice] = useState(false);
  const [stage, setStage] = useState(preview.stage);
  const [draft, setDraft] = useState(preview.draft);
  const [saveState, setSaveState] = useState({ status: 'idle' });
  const [backupOpen, setBackupOpen] = useState(false);
  const [photoSheetOpen, setPhotoSheetOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [soundPreferences, setSoundPreferences] = useState(DEFAULT_SOUND_PREFERENCES);
  const [settingsPersistence, setSettingsPersistence] = useState({ status: 'idle' });
  const [workstation, setWorkstation] = useState({ ...DEFAULT_WORKSTATION_CONFIG });
  const [workstationPersistence, setWorkstationPersistence] = useState({ status: 'idle' });
  const [orderForm, setOrderForm] = useState({ open: false, saving: false, error: null });
  const [ordersBusy, setOrdersBusy] = useState(null);
  const [ordersError, setOrdersError] = useState(null);
  const [businessDate, setBusinessDate] = useState(() => localDateIso());
  const [overview, setOverview] = useState({
    activeSchedule: null,
    revisionNotice: null,
    snapshots: [],
  });
  const [planning, setPlanning] = useState(null);
  const [autoSelection, setAutoSelection] = useState(null);
  const [period, setPeriod] = useState(null);
  const [scheduleEntry, setScheduleEntry] = useState(null);
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [scheduleBusy, setScheduleBusy] = useState(false);
  const [scheduleError, setScheduleError] = useState(null);
  const [scheduleRefreshToken, setScheduleRefreshToken] = useState(0);
  const [workflowModal, setWorkflowModal] = useState(null);
  const [workflowError, setWorkflowError] = useState(null);
  const [appNotice, setAppNotice] = useState(null);
  const [liveClock, setLiveClock] = useState(() => formatClock(new Date()));
  const pendingRequestRef = useRef(null);
  const soundPreferencesRef = useRef(DEFAULT_SOUND_PREFERENCES);
  const settingsSaveChainRef = useRef(Promise.resolve());
  const settingsSaveSeqRef = useRef(0);

  const applyScheduleData = (data) => {
    setOverview({
      activeSchedule: (data && data.activeSchedule) || null,
      revisionNotice: (data && data.revisionNotice) || null,
      snapshots: (data && data.snapshots) || [],
    });
    setPlanning((data && data.planning) || null);
  };

  useEffect(() => {
    let cancelled = false;
    setBoot({ status: 'loading' });
    Promise.all([
      loadInitialState(),
      loadSoundPreferences().catch(() => ({ ...DEFAULT_SOUND_PREFERENCES })),
    ])
      .then(async ([state, storedPreferences]) => {
        if (cancelled) return;
        const activePreferences = applySoundPreferences(storedPreferences);
        soundPreferencesRef.current = activePreferences;
        setSoundPreferences(activePreferences);
        preloadSounds();
        setOrder(state.order);
        setOtherOrders(state.otherOrders);
        setSession(state.session);
        setPeriod(state.period || null);
        setScheduleEntry(state.scheduleEntry || null);
        setWorkstation(state.workstation || { ...DEFAULT_WORKSTATION_CONFIG });
        setGarmentAssignments(state.garmentAssignments || DEFAULT_GARMENT_ASSIGNMENTS);
        const initialLine = (state.workstation || DEFAULT_WORKSTATION_CONFIG).ligne || '';
        const initialDate =
          state.period && isValidIsoDate(state.period.businessDate)
            ? state.period.businessDate
            : localDateIso();
        setBusinessDate(initialDate);
        try {
          const data = await getScheduleOverview({ line: initialLine, businessDate: initialDate });
          if (cancelled) return;
          setOverview({
            activeSchedule: data.activeSchedule || null,
            revisionNotice: data.revisionNotice || null,
            snapshots: data.snapshots || [],
          });
          setPlanning(data.planning || null);
          if (!state.session) {
            const selection = await resolveAutomaticSelection({
              line: initialLine,
              businessDate: initialDate,
            });
            if (cancelled) return;
            setAutoSelection(selection);
          } else {
            setAutoSelection(null);
          }
        } catch (scheduleFailure) {
          if (!cancelled) setScheduleError(describeScheduleError(scheduleFailure));
        }
        if (cancelled) return;
        setRestoredNotice(!state.seeded && Boolean(state.session));
        setBoot({ status: 'ready' });
      })
      .catch((error) => {
        if (cancelled) return;
        setBoot({ status: 'error', message: describeBootError(error) });
      });
    return () => {
      cancelled = true;
    };
  }, [bootAttempt]);

  useEffect(() => {
    if (!session || session.clockMode === 'demo') return undefined;
    const tick = () => setLiveClock(formatClock(new Date()));
    tick();
    const timer = window.setInterval(tick, 30000);
    return () => window.clearInterval(timer);
  }, [session]);

  useEffect(() => {
    if (boot.status !== 'ready') return undefined;
    let cancelled = false;
    (async () => {
      try {
        const data = await getScheduleOverview({
          line: workstation.ligne,
          businessDate,
        });
        if (cancelled) return;
        applyScheduleData(data);
        if (!session) {
          const selection = await resolveAutomaticSelection({
            line: workstation.ligne,
            businessDate,
          });
          if (!cancelled) setAutoSelection(selection);
        }
      } catch (error) {
        if (!cancelled) setScheduleError(describeScheduleError(error));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [boot.status, businessDate, workstation.ligne, session, scheduleRefreshToken]);

  useEffect(() => {
    const onScheduleUpdated = (ev) => {
      setScheduleRefreshToken((token) => token + 1);
      const label = ev?.detail?.revisionLabel || 'nouvelle révision';
      setAppNotice({
        tone: 'ok',
        text: `Planning mis à jour automatiquement depuis Étude 4 : ${label}.`,
      });
    };
    window.addEventListener('alsico-qc-schedule-updated', onScheduleUpdated);
    return () => window.removeEventListener('alsico-qc-schedule-updated', onScheduleUpdated);
  }, []);

  const nextSequence = session ? session.current.sessionCount + 1 : 0;

  const dismissSaveError = () => {
    setSaveState((previous) => (previous.status === 'error' ? { status: 'idle' } : previous));
  };

  const getRequestId = (fingerprint) => {
    if (pendingRequestRef.current && pendingRequestRef.current.fingerprint === fingerprint) {
      return pendingRequestRef.current.actionId;
    }
    const actionId = createId('req');
    pendingRequestRef.current = { fingerprint, actionId };
    return actionId;
  };

  const discardDraft = () => {
    if (draft.photo && draft.photo.url) URL.revokeObjectURL(draft.photo.url);
    setDraft(makeDraft());
    setPhotoSheetOpen(false);
    setStage('workspace');
  };

  const submitRecord = async (payload, options) => {
    if (!session || saveState.status === 'saving') return;
    const comment = (payload.comment || '').trim();
    const defectIds = payload.defectIds || [];
    const locationIds = payload.locationIds || [];
    const photoForRequest =
      payload.photo && payload.photo.blob
        ? { blob: payload.photo.blob, name: payload.photo.name || 'Photo jointe' }
        : null;
    const fingerprint = buildRecordFingerprint({
      mode: payload.mode,
      outcome: payload.outcome,
      defectIds,
      locationIds,
      comment,
      photo: photoForRequest,
    });
    const actionId = getRequestId(fingerprint);
    setSaveState({ status: 'saving', kind: 'record', stage: options.stage, outcome: payload.outcome });

    try {
      const result = await recordInspection({
        sessionId: session.id,
        actionId,
        mode: payload.mode,
        outcome: payload.outcome,
        defectIds,
        locationIds,
        comment,
        photo: photoForRequest,
        allowOverTarget: Boolean(period && period.overTargetAuthorized),
        overTargetReason: (period && period.overTargetReason) || '',
      });
      pendingRequestRef.current = null;
      setSession(result.session);
      if (result.period) setPeriod(result.period);
      setUndoNotice(false);
      setRestoredNotice(false);
      setSaveState({ status: 'idle' });
      if (options.closeDraft) discardDraft();
      playRecordCue(result, { outcome: payload.outcome, mode: payload.mode });
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('alsico-qc-event-recorded'));
      }
    } catch (error) {
      setSaveState({
        status: 'error',
        kind: 'record',
        stage: options.stage,
        outcome: payload.outcome,
        message: describeSaveError(error),
      });
      playErrorCue();
    }
  };

  const handleConforme = () => {
    if (saveState.status === 'saving') return;
    submitRecord(
      { mode, outcome: 'conforme', defectIds: [], locationIds: [], comment: '', photo: null },
      { stage: 'workspace', closeDraft: false },
    );
  };

  const handleOpenDefects = (outcome) => {
    if (saveState.status === 'saving') return;
    if (draft.photo && draft.photo.url) URL.revokeObjectURL(draft.photo.url);
    setDraft(makeDraft({ outcome, selectedIds: [] }));
    setPhotoSheetOpen(false);
    setStage('defects');
    dismissSaveError();
  };

  const handleToggleDefect = (id) => {
    dismissSaveError();
    setDraft((previous) => ({
      ...previous,
      selectedIds: previous.selectedIds.includes(id)
        ? previous.selectedIds.filter((item) => item !== id)
        : [...previous.selectedIds, id],
    }));
  };

  const handleToggleLocation = (id) => {
    dismissSaveError();
    setDraft((previous) => ({
      ...previous,
      locationIds: previous.locationIds.includes(id)
        ? previous.locationIds.filter((item) => item !== id)
        : [...previous.locationIds, id],
    }));
  };

  const handleZoneFilter = (zoneFilter) => {
    setDraft((previous) => ({ ...previous, zoneFilter }));
  };

  const handleComment = (comment) => {
    dismissSaveError();
    setDraft((previous) => ({ ...previous, comment }));
  };

  const handleAttachPhoto = (file) => {
    dismissSaveError();
    const url = URL.createObjectURL(file);
    setDraft((previous) => {
      if (previous.photo && previous.photo.url) URL.revokeObjectURL(previous.photo.url);
      return {
        ...previous,
        photo: {
          url,
          name: file.name || 'Photo jointe',
          blob: file,
          type: file.type || 'image/*',
          size: typeof file.size === 'number' ? file.size : 0,
        },
      };
    });
  };

  const handleRemovePhoto = () => {
    dismissSaveError();
    setDraft((previous) => {
      if (previous.photo && previous.photo.url) URL.revokeObjectURL(previous.photo.url);
      return { ...previous, photo: null };
    });
  };

  const handleValidateDefects = () => {
    if (saveState.status === 'saving') return;
    if (draft.selectedIds.length === 0) return;
    if (draft.outcome === 'rejete') {
      setPhotoSheetOpen(false);
      setStage('reject-confirm');
      return;
    }
    submitRecord(
      {
        mode,
        outcome: 'retouche',
        defectIds: draft.selectedIds,
        locationIds: draft.locationIds,
        comment: draft.comment,
        photo: draft.photo,
      },
      { stage: 'defects', closeDraft: true },
    );
  };

  const handleConfirmReject = () => {
    if (saveState.status === 'saving') return;
    if (draft.selectedIds.length === 0) return;
    submitRecord(
      {
        mode,
        outcome: 'rejete',
        defectIds: draft.selectedIds,
        locationIds: draft.locationIds,
        comment: draft.comment,
        photo: draft.photo,
      },
      { stage: 'reject-confirm', closeDraft: true },
    );
  };

  const handleBackToDefects = () => {
    if (saveState.status === 'saving') return;
    setStage('defects');
  };

  const handleCancelDraft = () => {
    if (saveState.status === 'saving') return;
    dismissSaveError();
    discardDraft();
  };

  const handleUndo = async () => {
    if (!session || session.past.length === 0 || saveState.status === 'saving') return;
    const fingerprint = `undo:${session.id}:${session.revision || 0}`;
    const requestId = getRequestId(fingerprint);
    setSaveState({ status: 'saving', kind: 'undo', stage: 'workspace' });
    try {
      const result = await undoLastAction({ sessionId: session.id, requestId });
      pendingRequestRef.current = null;
      setSession(result.session);
      if (result.period) setPeriod(result.period);
      setUndoNotice(true);
      setRestoredNotice(false);
      setSaveState({ status: 'idle' });
      playUndoCue(result, { requestId });
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('alsico-qc-event-recorded'));
      }
    } catch (error) {
      setSaveState({
        status: 'error',
        kind: 'undo',
        stage: 'workspace',
        message: describeUndoError(error),
      });
      playErrorCue();
    }
  };

  const handleSelectGarment = async (garmentId) => {
    if (!order || !session || saveState.status === 'saving') return;
    const reference = order.referenceProduit;
    const currentId = resolveGarmentId(garmentAssignments, reference);
    const nextId = garmentId || null;
    if (currentId === nextId) return;
    setSaveState({ status: 'saving', kind: 'garment', stage: 'workspace', garmentId: nextId });
    try {
      const result = await saveGarmentAssignment(reference, nextId);
      setGarmentAssignments(result.assignments);
      setSaveState({ status: 'idle' });
    } catch (error) {
      setSaveState({
        status: 'error',
        kind: 'garment',
        stage: 'workspace',
        garmentId: nextId,
        message: describeGarmentError(error),
      });
      playErrorCue();
    }
  };

  // Manual association from the orders screen (product-reference level).
  // Throws on failure so the calling panel can surface its own inline error,
  // without hijacking the inspection workspace alert.
  const assignGarmentForReference = async (reference, garmentId) => {
    const nextId = garmentId || null;
    if (resolveGarmentId(garmentAssignments, reference) === nextId) return;
    const result = await saveGarmentAssignment(reference, nextId);
    setGarmentAssignments(result.assignments);
  };

  const persistSoundPreferences = (normalized) => {
    setSettingsPersistence({ status: 'saving' });
    const seq = settingsSaveSeqRef.current + 1;
    settingsSaveSeqRef.current = seq;
    settingsSaveChainRef.current = settingsSaveChainRef.current
      .catch(() => {})
      .then(async () => {
        try {
          await saveSoundPreferences(normalized);
          if (seq === settingsSaveSeqRef.current) setSettingsPersistence({ status: 'saved' });
        } catch (error) {
          if (seq === settingsSaveSeqRef.current) {
            setSettingsPersistence({
              status: 'error',
              message: describeSoundPreferencesError(error),
            });
          }
        }
      });
  };

  const handleChangeSoundPreferences = (nextPreferences) => {
    const normalized = applySoundPreferences(nextPreferences);
    soundPreferencesRef.current = normalized;
    setSoundPreferences(normalized);
    persistSoundPreferences(normalized);
  };

  const handleRetrySoundPreferences = () => {
    persistSoundPreferences(soundPreferencesRef.current);
  };

  const handleRetryWorkspaceSave = () => {
    if (saveState.status !== 'error') return;
    if (saveState.kind === 'undo') {
      handleUndo();
      return;
    }
    if (saveState.kind === 'garment') {
      handleSelectGarment(saveState.garmentId);
      return;
    }
    if (saveState.kind === 'record' && saveState.outcome === 'conforme') {
      handleConforme();
    }
  };

  const handleSaveWorkstation = async (draftWorkstation) => {
    if (workstationPersistence.status === 'saving') return;
    const normalized = sanitizeWorkstationConfig(draftWorkstation);
    setWorkstationPersistence({ status: 'saving' });
    try {
      const result = await saveWorkstationConfig(normalized);
      setWorkstation(result.config);
      setWorkstationPersistence({ status: 'saved' });
    } catch (error) {
      setWorkstationPersistence({ status: 'error', message: describeWorkstationSaveError(error) });
    }
  };

  const resetInspectionView = () => {
    pendingRequestRef.current = null;
    setMode('firstPass');
    setDraft(makeDraft());
    setStage('workspace');
    setPhotoSheetOpen(false);
    setUndoNotice(false);
    setRestoredNotice(false);
    setSaveState({ status: 'idle' });
  };

  const refreshScheduleNow = async (lineArg = workstation.ligne, dateArg = businessDate) => {
    const data = await getScheduleOverview({ line: lineArg, businessDate: dateArg });
    applyScheduleData(data);
    return data;
  };

  const adoptPeriodResult = (result) => {
    setPeriod(result.period);
    setSession(result.session);
    setOrder(result.order);
    setScheduleEntry(result.entry || null);
    if (result.period && isValidIsoDate(result.period.businessDate)) {
      setBusinessDate(result.period.businessDate);
    }
    setAutoSelection(null);
    setWorkflowModal(null);
    setWorkflowError(null);
    setScheduleError(null);
    resetInspectionView();
    setView('inspection');
    setScheduleRefreshToken((token) => token + 1);
  };

  const computeNextEntry = (currentPeriod) => {
    if (!currentPeriod || !planning || !Array.isArray(planning.entries)) return null;
    return (
      planning.entries.find(
        (row) =>
          row.period &&
          row.period.id !== currentPeriod.id &&
          row.status &&
          (row.status.code === 'upcoming' || row.status.code === 'paused'),
      ) || null
    );
  };

  const handleBusinessDateChange = (value) => {
    if (!isValidIsoDate(value)) return;
    setScheduleError(null);
    setBusinessDate(value);
  };

  const handleOpenImport = () => {
    if (isSaving || scheduleBusy) return;
    setScheduleError(null);
    setScheduleModalOpen(true);
  };

  const handleApplySchedule = async (pkg) => {
    if (scheduleBusy) return null;
    setScheduleBusy(true);
    setScheduleError(null);
    try {
      const result = await applySchedulePackage(pkg, {
        line: workstation.ligne,
        businessDate,
      });
      setScheduleModalOpen(false);
      await refreshScheduleNow();
      if (!session) {
        const selection = await resolveAutomaticSelection({
          line: workstation.ligne,
          businessDate,
        });
        setAutoSelection(selection);
        setView('inspection');
      }
      setScheduleRefreshToken((token) => token + 1);
      const synthetic =
        result.snapshot &&
        result.snapshot.sourceApplication &&
        result.snapshot.sourceApplication.id === 'alsico-qc-synthetic-dataset';
      if (result.duplicate) {
        setAppNotice({
          tone: 'info',
          text: `Import idempotent : la révision ${result.snapshot.revisionLabel} était déjà enregistrée. Aucune donnée n’a été réécrite.`,
        });
      } else {
        setAppNotice({
          tone: 'ok',
          text: `${
            synthetic
              ? 'Jeu de démonstration synthétique (présentation uniquement)'
              : 'Planning approuvé'
          } appliqué · révision ${result.snapshot.revisionLabel} · ${result.entriesCreated} entrée(s) locale(s) créée(s). Production officielle non confirmée.`,
        });
      }
      return result;
    } finally {
      setScheduleBusy(false);
    }
  };

  const handleAcknowledgeNotice = async () => {
    const versionId = overview.revisionNotice ? overview.revisionNotice.versionId : null;
    try {
      const updated = await acknowledgeRevisionNotice(versionId);
      setOverview((previous) => ({ ...previous, revisionNotice: updated || null }));
    } catch (error) {
      setScheduleError(describeScheduleError(error));
    }
  };

  const handleStartEntry = async (row) => {
    if (!row || !row.period || scheduleBusy || saveState.status === 'saving') return;
    if (period && row.period.id === period.id) {
      setView('inspection');
      return;
    }
    if (period && !isTerminalPeriodStatus(period.status)) {
      setWorkflowError(null);
      setScheduleError(null);
      setWorkflowModal({ type: 'switch', currentPeriod: period, targetEntry: row });
      return;
    }
    setScheduleBusy(true);
    setScheduleError(null);
    try {
      const result = await startPeriod(row.period.id, {
        line: workstation.ligne || null,
        confirmSwitch: true,
      });
      adoptPeriodResult(result);
    } catch (error) {
      setScheduleError(describeScheduleError(error));
    } finally {
      setScheduleBusy(false);
    }
  };

  const handleStartReady = async (entry) => {
    const targetPeriodId = entry && entry.period ? entry.period.id : null;
    if (!targetPeriodId || scheduleBusy || saveState.status === 'saving') return;
    setScheduleBusy(true);
    setScheduleError(null);
    try {
      const result = await startPeriod(targetPeriodId, {
        line: workstation.ligne || null,
        confirmSwitch: true,
      });
      adoptPeriodResult(result);
    } catch (error) {
      setScheduleError(describeScheduleError(error));
    } finally {
      setScheduleBusy(false);
    }
  };

  const closeWorkflowModal = () => {
    if (scheduleBusy) return;
    setWorkflowModal(null);
    setWorkflowError(null);
  };

  const handleOpenWorkflow = (type) => {
    if (!period || scheduleBusy || saveState.status === 'saving') return;
    setWorkflowError(null);
    setScheduleError(null);
    if (type === 'carryover') {
      setWorkflowModal({
        type,
        period,
        defaultNextDate: nextBusinessDateIso(period.businessDate),
      });
    } else if (type === 'complete') {
      setWorkflowModal({ type, period, nextEntry: computeNextEntry(period) });
    } else {
      setWorkflowModal({ type, period });
    }
  };

  const handleOpenCancel = (row) => {
    if (!row || scheduleBusy || saveState.status === 'saving') return;
    setWorkflowError(null);
    setScheduleError(null);
    setWorkflowModal({ type: 'cancel', entry: row, period: row.period || null });
  };

  const handleOpenSwitchNext = () => {
    if (!period || scheduleBusy) return;
    const next = computeNextEntry(period);
    if (!next) return;
    setWorkflowError(null);
    setScheduleError(null);
    setWorkflowModal({ type: 'switch', currentPeriod: period, targetEntry: next });
  };

  const handleConfirmSwitch = async () => {
    if (!workflowModal || workflowModal.type !== 'switch' || scheduleBusy) return;
    setScheduleBusy(true);
    setWorkflowError(null);
    try {
      const result = await startPeriod(workflowModal.targetEntry.period.id, {
        line: workstation.ligne || null,
        confirmSwitch: true,
      });
      adoptPeriodResult(result);
    } catch (error) {
      setWorkflowError(describeScheduleError(error));
    } finally {
      setScheduleBusy(false);
    }
  };

  const handleConfirmComplete = async (reason) => {
    if (!workflowModal || workflowModal.type !== 'complete' || scheduleBusy) return;
    setScheduleBusy(true);
    setWorkflowError(null);
    try {
      const target = workflowModal.period;
      const result = await completePeriod(target.id, { reason });
      setWorkflowModal(null);
      setPeriod(null);
      setSession(null);
      setOrder(null);
      setScheduleEntry(null);
      setAutoSelection(null);
      resetInspectionView();
      setView('inspection');
      const data = await getScheduleOverview({
        line: workstation.ligne,
        businessDate,
      });
      applyScheduleData(data);
      const selection = await resolveAutomaticSelection({
        line: workstation.ligne,
        businessDate,
      });
      setAutoSelection(selection);
      setScheduleRefreshToken((token) => token + 1);
      const next =
        result.nextEligible && result.nextEligible.entry ? result.nextEligible.entry : null;
      setAppNotice({
        tone: 'ok',
        text: next
          ? `Contrôle QC de ${target.orderNumber} terminé. Production officielle : en attente de confirmation. Commande suivante proposée : ${next.orderNumber} (${next.dailyScheduledQuantity} pièces).`
          : `Contrôle QC de ${target.orderNumber} terminé. Production officielle : en attente de confirmation. Aucune autre commande éligible sur cette date.`,
        action: {
          type: 'open-planning',
          businessDate: target.businessDate,
          label: 'Ouvrir Planning du Jour',
        },
      });
    } catch (error) {
      setWorkflowError(describeScheduleError(error));
    } finally {
      setScheduleBusy(false);
    }
  };

  const handleConfirmOverTarget = async (reason) => {
    if (!workflowModal || workflowModal.type !== 'overtarget' || scheduleBusy) return;
    setScheduleBusy(true);
    setWorkflowError(null);
    try {
      const target = workflowModal.period;
      const result = await continueOverTarget({ periodId: target.id, reason });
      setPeriod(result.period);
      setWorkflowModal(null);
      setScheduleRefreshToken((token) => token + 1);
      setAppNotice({
        tone: 'warn',
        text: `Dépassement explicite autorisé pour ${target.orderNumber}. Motif enregistré et signalé dans le journal d’audit.`,
      });
    } catch (error) {
      setWorkflowError(describeScheduleError(error));
    } finally {
      setScheduleBusy(false);
    }
  };

  const handleConfirmCarryOver = async ({ businessDate: nextDate, reason }) => {
    if (!workflowModal || workflowModal.type !== 'carryover' || scheduleBusy) return;
    setScheduleBusy(true);
    setWorkflowError(null);
    try {
      const target = workflowModal.period;
      const result = await carryOverPeriod(target.id, { reason, businessDate: nextDate });
      setWorkflowModal(null);
      setPeriod(null);
      setSession(null);
      setOrder(null);
      setScheduleEntry(null);
      setAutoSelection(null);
      resetInspectionView();
      setView('inspection');
      const data = await getScheduleOverview({
        line: workstation.ligne,
        businessDate,
      });
      applyScheduleData(data);
      const selection = await resolveAutomaticSelection({
        line: workstation.ligne,
        businessDate,
      });
      setAutoSelection(selection);
      setScheduleRefreshToken((token) => token + 1);
      setAppNotice({
        tone: 'ok',
        text: `Reliquat de ${result.nextEntry.orderNumber} reporté au ${formatIsoDateFrench(result.nextEntry.businessDate)} — ${result.nextEntry.dailyScheduledQuantity} pièce(s) de planification QC (non issues de la production réelle). Événements d’origine conservés.`,
        action: {
          type: 'open-planning',
          businessDate: result.nextEntry.businessDate,
          label: 'Voir le planning du report',
        },
      });
    } catch (error) {
      setWorkflowError(describeScheduleError(error));
    } finally {
      setScheduleBusy(false);
    }
  };

  const handleConfirmCancel = async (reason) => {
    if (!workflowModal || workflowModal.type !== 'cancel' || scheduleBusy) return;
    setScheduleBusy(true);
    setWorkflowError(null);
    try {
      const targetEntry = workflowModal.entry;
      const targetPeriod = workflowModal.period;
      const wasActive = Boolean(period && targetPeriod && period.id === targetPeriod.id);
      const result = await cancelEntry(targetEntry.recordId || targetEntry.id, { reason });
      setWorkflowModal(null);
      if (wasActive) {
        setPeriod(null);
        setSession(null);
        setOrder(null);
        setScheduleEntry(null);
        setAutoSelection(null);
        resetInspectionView();
        setView('inspection');
      }
      const data = await getScheduleOverview({
        line: workstation.ligne,
        businessDate,
      });
      applyScheduleData(data);
      if (!session || wasActive) {
        const selection = await resolveAutomaticSelection({
          line: workstation.ligne,
          businessDate,
        });
        setAutoSelection(selection);
      }
      setScheduleRefreshToken((token) => token + 1);
      setAppNotice({
        tone: 'info',
        text: `Entrée ${targetEntry.orderNumber} marquée « Annulé »${result.duplicate ? ' (déjà annulée)' : ''}. Elle reste dans l’historique avec ses événements conservés.`,
        action: {
          type: 'open-planning',
          businessDate,
          label: 'Ouvrir Planning du Jour',
        },
      });
    } catch (error) {
      setWorkflowError(describeScheduleError(error));
    } finally {
      setScheduleBusy(false);
    }
  };

  const handleAppNoticeAction = () => {
    const action = appNotice && appNotice.action;
    if (!action) return;
    if (action.type === 'open-planning') {
      if (action.businessDate && isValidIsoDate(action.businessDate)) {
        setBusinessDate(action.businessDate);
      }
      setAppNotice(null);
      setView('planning');
    }
  };

  const handleOpenOrderForm = () => {
    if (saveState.status === 'saving') return;
    setOrdersError(null);
    setOrderForm({ open: true, saving: false, error: null });
  };

  const handleCloseOrderForm = () => {
    if (orderForm.saving) return;
    setOrderForm({ open: false, saving: false, error: null });
  };

  const applyOrderState = (state) => {
    setOrder(state.order);
    setOtherOrders(state.otherOrders || []);
    setSession(state.session);
    setPeriod(state.period || null);
    setScheduleEntry(state.scheduleEntry || null);
    setAutoSelection(null);
  };

  const handleCreateOrder = async (values) => {
    if (orderForm.saving) return;
    setOrderForm((previous) => ({ ...previous, saving: true, error: null }));
    try {
      await createManualOrder(values);
      const state = await loadInspectionState();
      applyOrderState(state);
      setOrderForm({ open: false, saving: false, error: null });
      setBackupOpen(false);
      resetInspectionView();
      setView('inspection');
    } catch (error) {
      setOrderForm((previous) => ({
        ...previous,
        saving: false,
        error: describeOrderError(error),
      }));
    }
  };

  const handleActivateOrder = async (numeroOF) => {
    if (ordersBusy || saveState.status === 'saving') return;
    setOrdersBusy(numeroOF);
    setOrdersError(null);
    try {
      const periodsForOrder = await listInspectionPeriods({ orderNumber: numeroOF });
      const openPeriods = periodsForOrder.filter((item) => !isTerminalPeriodStatus(item.status));
      if (periodsForOrder.length > 0) {
        if (openPeriods.length === 0) {
          setOrdersError(
            "Cet ordre planifié n'a pas de période de contrôle ouverte. Consultez le Planning du Jour pour créer un report ou une nouvelle entrée.",
          );
          return;
        }
        const lineKey = normalizeLine(workstation.ligne);
        const matching = openPeriods.filter((item) => !lineKey || item.lineKey === lineKey);
        if (matching.length === 0) {
          setOrdersError(
            "Cet ordre planifié appartient à une autre chaîne de production que celle configurée sur ce poste.",
          );
          return;
        }
        const result = await startPeriod(matching[0].id, {
          line: workstation.ligne || null,
          confirmSwitch: true,
        });
        adoptPeriodResult(result);
        return;
      }
      await activateOrder(numeroOF);
      const state = await loadInspectionState();
      applyOrderState(state);
      resetInspectionView();
      setView('inspection');
    } catch (error) {
      setOrdersError(describeOrderError(error));
    } finally {
      setOrdersBusy(null);
    }
  };

  const handleNavigate = (nextView) => {
    if (saveState.status === 'saving') return;
    setPhotoSheetOpen(false);
    setSettingsOpen(false);
    if (nextView !== 'orders') {
      setBackupOpen(false);
      setOrdersError(null);
    }
    setView(nextView);
  };

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return undefined;
    let cancelled = false;
    let handle = null;
    const subscription = CapacitorApp.addListener('backButton', () => {
      if (orderForm.open) {
        if (!orderForm.saving) handleCloseOrderForm();
        return;
      }
      const action = resolveBackAction({
        view,
        stage,
        saving: saveState.status === 'saving' || scheduleBusy,
        backupOpen,
        settingsOpen,
        photoSheetOpen,
        scheduleModalOpen,
        workflowModalOpen: Boolean(workflowModal),
      });
      if (action === 'close-settings') {
        setSettingsOpen(false);
      } else if (action === 'close-backup') {
        setBackupOpen(false);
      } else if (action === 'close-schedule-import') {
        setScheduleModalOpen(false);
      } else if (action === 'close-workflow-modal') {
        setWorkflowModal(null);
        setWorkflowError(null);
      } else if (action === 'close-photo-sheet') {
        setPhotoSheetOpen(false);
      } else if (action === 'back-to-defects') {
        handleBackToDefects();
      } else if (action === 'cancel-draft') {
        handleCancelDraft();
      } else if (action === 'go-inspection') {
        setBackupOpen(false);
        setSettingsOpen(false);
        setPhotoSheetOpen(false);
        setView('inspection');
      } else if (action === 'exit') {
        CapacitorApp.exitApp();
      }
    });
    Promise.resolve(subscription).then((listener) => {
      if (cancelled) listener.remove();
      else handle = listener;
    });
    return () => {
      cancelled = true;
      if (handle) handle.remove();
    };
  }, [
    view,
    stage,
    saveState.status,
    backupOpen,
    settingsOpen,
    photoSheetOpen,
    orderForm.open,
    orderForm.saving,
    scheduleBusy,
    scheduleModalOpen,
    workflowModal,
  ]);

  if (boot.status !== 'ready') {
    return (
      <BootScreen
        status={boot.status === 'error' ? 'error' : 'loading'}
        message={boot.message}
        onRetry={() => setBootAttempt((attempt) => attempt + 1)}
      />
    );
  }

  const hasSession = Boolean(session && order);
  const isSaving = saveState.status === 'saving';
  const workspaceSaveAlert =
    saveState.status === 'error' &&
    (saveState.kind === 'undo' || saveState.kind === 'garment' || saveState.stage === 'workspace')
      ? { message: saveState.message, onRetry: handleRetryWorkspaceSave }
      : null;
  const garmentValue = hasSession
    ? resolveGarmentId(garmentAssignments, order.referenceProduit) || ''
    : '';
  const garment = hasSession ? resolveGarment(garmentAssignments, order.referenceProduit) : null;
  const navClock = session
    ? session.clockMode === 'demo'
      ? session.current.clock
      : liveClock
    : liveClock;
  const navUser = deriveWorkstationUser(workstation, order);
  const defectsSaveError =
    saveState.status === 'error' && saveState.kind === 'record' && saveState.stage === 'defects'
      ? saveState.message
      : null;
  const rejectSaveError =
    saveState.status === 'error' &&
    saveState.kind === 'record' &&
    saveState.stage === 'reject-confirm'
      ? saveState.message
      : null;
  const defectsSaving = isSaving && saveState.stage === 'defects';
  const rejectSaving = isSaving && saveState.stage === 'reject-confirm';
  const savingOutcome = isSaving && saveState.stage === 'workspace' ? saveState.outcome : null;
  const nextScheduledEntry = period ? computeNextEntry(period) : null;

  return (
    <div className="qc-app">
      <TopNav
        view={view}
        onNavigate={handleNavigate}
        onOpenSettings={() => setSettingsOpen(true)}
        settingsOpen={settingsOpen}
        clock={navClock}
        user={navUser}
      />

      {overview.revisionNotice && !overview.revisionNotice.acknowledgedAt && view !== 'planning' && (
        <section className="qc-revision-banner" role="status" data-testid="revision-banner">
          <span className="qc-revision-banner-icon" aria-hidden="true">
            <IconAlertTriangle size={18} />
          </span>
          <div className="qc-revision-banner-text">
            <strong>Nouvelle révision de planning appliquée</strong>
            <p>{overview.revisionNotice.message}</p>
          </div>
          <button
            type="button"
            className="qc-btn-cancel"
            onClick={handleAcknowledgeNotice}
            data-testid="revision-ack"
          >
            <span>Compris</span>
          </button>
        </section>
      )}

      {scheduleError && (view !== 'inspection' || hasSession) && (
        <div className="qc-save-alert qc-schedule-error" role="alert" data-testid="schedule-error">
          <span className="qc-save-alert-icon" aria-hidden="true">
            <IconAlertTriangle size={17} />
          </span>
          <span className="qc-save-alert-text">{scheduleError}</span>
          <button type="button" className="qc-btn-retry" onClick={() => setScheduleError(null)}>
            <IconX size={15} />
            <span>Fermer</span>
          </button>
        </div>
      )}

      {appNotice && (
        <div
          className={`qc-app-notice tone-${appNotice.tone || 'info'}`}
          role="status"
          data-testid="app-notice"
        >
          <span className="qc-app-notice-text">{appNotice.text}</span>
          {appNotice.action && (
            <button
              type="button"
              className="qc-btn-cancel qc-app-notice-action"
              onClick={handleAppNoticeAction}
            >
              <span>{appNotice.action.label}</span>
            </button>
          )}
          <button
            type="button"
            className="qc-modal-close qc-app-notice-close"
            onClick={() => setAppNotice(null)}
            aria-label="Fermer la notification"
          >
            <IconX size={17} />
          </button>
        </div>
      )}

      {view === 'planning' && (
        <PlanningView
          businessDate={businessDate}
          onBusinessDateChange={handleBusinessDateChange}
          line={workstation.ligne}
          overview={overview}
          planning={planning}
          assignments={garmentAssignments}
          busy={scheduleBusy || isSaving}
          onImport={handleOpenImport}
          onAcknowledgeNotice={handleAcknowledgeNotice}
          onStartEntry={handleStartEntry}
          onCancelEntry={handleOpenCancel}
          onBack={() => setView('inspection')}
        />
      )}

      {view === 'inspection' && !hasSession && overview.activeSchedule && (
        <ReadyToStartView
          selection={autoSelection}
          businessDate={businessDate}
          line={workstation.ligne}
          assignments={garmentAssignments}
          busy={scheduleBusy || isSaving}
          error={scheduleError}
          onStart={handleStartReady}
          onOpenPlanning={() => setView('planning')}
          onImport={handleOpenImport}
          onConfigure={() => setSettingsOpen(true)}
        />
      )}

      {view === 'inspection' && !hasSession && !overview.activeSchedule && (
        <FirstLaunchView
          workstation={workstation}
          hasOrders={otherOrders.length > 0}
          onConfigure={() => setSettingsOpen(true)}
          onCreateOrder={handleOpenOrderForm}
          onOpenOrders={() => setView('orders')}
          onOpenPlanning={() => setView('planning')}
          onImportSchedule={handleOpenImport}
        />
      )}

      {view === 'inspection' && hasSession && (
        <>
          <OrderHeader order={order} period={period} />
          <InspectionWorkspace
            order={order}
            zoneConfig={QC_ZONE_CONFIG}
            garment={garment}
            garmentValue={garmentValue}
            onSelectGarment={handleSelectGarment}
            mode={mode}
            onChangeMode={setMode}
            session={session}
            period={period}
            nextEntry={nextScheduledEntry}
            periodBusy={scheduleBusy}
            undoNotice={undoNotice}
            restoredNotice={restoredNotice}
            savingOutcome={savingOutcome}
            busy={isSaving}
            undoBusy={isSaving && saveState.kind === 'undo'}
            saveAlert={workspaceSaveAlert}
            onConforme={handleConforme}
            onOpenDefects={handleOpenDefects}
            onUndo={handleUndo}
            onOpenHistory={() => setView('history')}
            onCompletePeriod={() => handleOpenWorkflow('complete')}
            onOverTarget={() => handleOpenWorkflow('overtarget')}
            onCarryOver={() => handleOpenWorkflow('carryover')}
            onSwitchNext={handleOpenSwitchNext}
          />

          {stage === 'defects' && (
            <DefectSelectionModal
              draft={draft}
              defects={PRELIMINARY_DEFECTS}
              zoneConfig={QC_ZONE_CONFIG}
              garment={garment}
              nextSequence={nextSequence}
              saving={defectsSaving}
              saveError={defectsSaveError}
              onRetrySave={handleValidateDefects}
              onToggleDefect={handleToggleDefect}
              onToggleLocation={handleToggleLocation}
              onZoneFilter={handleZoneFilter}
              onChangeComment={handleComment}
              onAttachPhoto={handleAttachPhoto}
              onRemovePhoto={handleRemovePhoto}
              photoSheetOpen={photoSheetOpen}
              onPhotoSheetOpenChange={setPhotoSheetOpen}
              onCancel={handleCancelDraft}
              onValidate={handleValidateDefects}
            />
          )}

          {stage === 'reject-confirm' && (
            <RejectConfirmModal
              draft={draft}
              defects={PRELIMINARY_DEFECTS}
              zoneConfig={QC_ZONE_CONFIG}
              order={order}
              garment={garment}
              nextSequence={nextSequence}
              mode={mode}
              saving={rejectSaving}
              saveError={rejectSaveError}
              onRetrySave={handleConfirmReject}
              onBack={handleBackToDefects}
              onConfirm={handleConfirmReject}
            />
          )}
        </>
      )}

      {view === 'history' && hasSession && (
        <HistoryView
          events={session.current.events}
          order={order}
          defects={PRELIMINARY_DEFECTS}
          onBack={() => setView('inspection')}
        />
      )}

      {view === 'history' && !hasSession && (
        <EmptyHistoryView onBack={() => setView('inspection')} />
      )}

      {view === 'orders' && (
        <OrdersView
          order={order}
          otherOrders={otherOrders}
          onBack={() => setView('inspection')}
          backupOpen={backupOpen}
          onOpenBackup={() => {
            if (saveState.status === 'saving') return;
            setBackupOpen(true);
          }}
          onCloseBackup={() => setBackupOpen(false)}
          onRestored={() => window.location.reload()}
          onCreateOrder={handleOpenOrderForm}
          onActivateOrder={handleActivateOrder}
          activatingId={ordersBusy}
          error={ordersError}
          assignments={garmentAssignments}
          onAssignGarment={assignGarmentForReference}
          describeGarmentError={describeGarmentError}
        />
      )}

      {orderForm.open && (
        <OrderFormModal
          initialLine={workstation.ligne || ''}
          saving={orderForm.saving}
          error={orderForm.error}
          onCancel={handleCloseOrderForm}
          onSubmit={handleCreateOrder}
        />
      )}

      {scheduleModalOpen && (
        <ScheduleImportModal
          line={workstation.ligne}
          businessDate={businessDate}
          onCancel={() => {
            if (!scheduleBusy) setScheduleModalOpen(false);
          }}
          onApply={handleApplySchedule}
        />
      )}

      {workflowModal && workflowModal.type === 'complete' && (
        <CompletePeriodModal
          period={workflowModal.period}
          nextEntry={workflowModal.nextEntry}
          saving={scheduleBusy}
          error={workflowError}
          onCancel={closeWorkflowModal}
          onConfirm={handleConfirmComplete}
        />
      )}

      {workflowModal && workflowModal.type === 'overtarget' && (
        <OverTargetModal
          period={workflowModal.period}
          saving={scheduleBusy}
          error={workflowError}
          onCancel={closeWorkflowModal}
          onConfirm={handleConfirmOverTarget}
        />
      )}

      {workflowModal && workflowModal.type === 'carryover' && (
        <CarryOverModal
          period={workflowModal.period}
          defaultNextDate={workflowModal.defaultNextDate}
          saving={scheduleBusy}
          error={workflowError}
          onCancel={closeWorkflowModal}
          onConfirm={handleConfirmCarryOver}
        />
      )}

      {workflowModal && workflowModal.type === 'cancel' && (
        <CancelEntryModal
          entry={workflowModal.entry}
          period={workflowModal.period}
          saving={scheduleBusy}
          error={workflowError}
          onCancel={closeWorkflowModal}
          onConfirm={handleConfirmCancel}
        />
      )}

      {workflowModal && workflowModal.type === 'switch' && (
        <SwitchOrderModal
          currentPeriod={workflowModal.currentPeriod}
          targetEntry={workflowModal.targetEntry}
          saving={scheduleBusy}
          error={workflowError}
          onCancel={closeWorkflowModal}
          onConfirm={handleConfirmSwitch}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          preferences={soundPreferences}
          persistence={settingsPersistence}
          onChangePreferences={handleChangeSoundPreferences}
          onRetrySave={handleRetrySoundPreferences}
          onClose={() => setSettingsOpen(false)}
          workstation={workstation}
          workstationPersistence={workstationPersistence}
          onSaveWorkstation={handleSaveWorkstation}
        />
      )}
    </div>
  );
}
