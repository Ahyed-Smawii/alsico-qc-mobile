import { STORES } from './schema.js';
import {
  StorageError,
  createId,
  openDatabase,
  requestAsPromise,
  withTransaction,
} from './database.js';
import { createEmptySessionState, formatClock } from '../utils/inspection.js';
import { loadWorkstationConfig } from './workstationRepository.js';
import {
  ENTRY_STATUS_LABELS,
  LOCAL_CARRY_OVER_VERSION,
  addDaysIso,
  entryRecordId,
  formatIsoDateFrench,
  isTerminalPeriodStatus,
  isValidIsoDate,
  nextBusinessDateIso,
  normalizeLine,
  periodCounters,
  previewSchedulePackage,
  resolveEntryStatus,
  scheduleCompositeKey,
  scheduleDayKey,
  validateSchedulePackage,
} from '../utils/schedule.js';

export const ACTIVE_SCHEDULE_KEY = 'activeSchedule';
export const ACTIVE_PERIOD_KEY = 'activePeriodId';
export const ACTIVE_SESSION_KEY = 'activeSessionId';
export const REVISION_NOTICE_KEY = 'scheduleRevisionNotice';

const PLANNING_QUANTITY_LABEL =
  'Reliquat de l’objectif QC quotidien — quantité de planification (non issue de la production réelle)';
const PLAN_QUANTITY_LABEL = 'Objectif quotidien provisoire du 1er contrôle (quantité de planification)';

function periodIdForEntryRecord(recordId) {
  return `per-${recordId}`;
}

function sessionIdForPeriod(periodId) {
  return `session-${periodId}`;
}

function trimmed(value, maxLength = 500) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function sortScheduleEntries(entries) {
  return entries.slice().sort((a, b) => {
    const seqA = Number.isInteger(a.sequenceInDay) ? a.sequenceInDay : Number.MAX_SAFE_INTEGER;
    const seqB = Number.isInteger(b.sequenceInDay) ? b.sequenceInDay : Number.MAX_SAFE_INTEGER;
    if (seqA !== seqB) return seqA - seqB;
    const rowA = Number.isInteger(a.sourceRowNumber) ? a.sourceRowNumber : Number.MAX_SAFE_INTEGER;
    const rowB = Number.isInteger(b.sourceRowNumber) ? b.sourceRowNumber : Number.MAX_SAFE_INTEGER;
    if (rowA !== rowB) return rowA - rowB;
    if (a.businessDate !== b.businessDate) return String(a.businessDate).localeCompare(String(b.businessDate));
    if (a.orderNumber !== b.orderNumber) return String(a.orderNumber).localeCompare(String(b.orderNumber));
    return String(a.id).localeCompare(String(b.id));
  });
}

function buildPeriod(entry, now, overrides = {}) {
  const id = overrides.id || periodIdForEntryRecord(entry.id);
  return {
    id,
    scheduleEntryRecordId: entry.id,
    scheduleEntryId: entry.scheduleEntryId,
    versionId: entry.versionId,
    orderNumber: entry.orderNumber,
    businessDate: entry.businessDate,
    dayKey: entry.dayKey,
    lineKey: entry.lineKey,
    productionLine: entry.productionLine,
    dailyScheduledQuantity: entry.dailyScheduledQuantity,
    totalOrderQuantity: entry.totalOrderQuantity ?? null,
    planningQuantityLabel: overrides.planningQuantityLabel || PLAN_QUANTITY_LABEL,
    status: 'upcoming',
    sessionId: sessionIdForPeriod(id),
    firstPassInspected: 0,
    firstPassConforme: 0,
    firstPassRetouche: 0,
    firstPassRejete: 0,
    reinspectionInspected: 0,
    reinspectionConforme: 0,
    reinspectionRetouche: 0,
    reinspectionRejete: 0,
    overTargetCount: 0,
    overTargetAuthorized: false,
    overTargetReason: null,
    overTargetHistory: [],
    actualProducedQuantity: null,
    productionCompletionStatus: 'unconfirmed',
    origin: entry.origin || 'schedule-import',
    carriedFromPeriodId: null,
    carriedFromEntryId: null,
    carriedToPeriodId: null,
    carriedToEntryId: null,
    carriedToEntryRecordId: null,
    carriedToBusinessDate: null,
    startedAt: null,
    completedAt: null,
    closedAt: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function buildOrderForEntry(entry, now, workstation = null) {
  const total = entry.totalOrderQuantity;
  return {
    numeroOF: entry.orderNumber,
    referenceProduit: entry.productReference || '',
    designation: entry.productDesignation || '',
    ligne: entry.productionLine,
    operateur: '—',
    inspectrice: (workstation && workstation.inspecteurRef) || '',
    dateInspection: formatIsoDateFrench(entry.businessDate),
    quantitePlanifiee: Number.isInteger(total) ? total : entry.dailyScheduledQuantity,
    totalOrderQuantity: Number.isInteger(total) ? total : null,
    dailyScheduledQuantity: entry.dailyScheduledQuantity,
    statut: 'Actif',
    createdAt: now,
    updatedAt: now,
    origin: 'schedule-import',
  };
}

async function ensureOrderForEntry(transaction, entry, { now, workstation = null }) {
  const ordersStore = transaction.objectStore(STORES.ORDERS);
  const existing = await requestAsPromise(ordersStore.get(entry.orderNumber));
  if (existing) {
    return existing;
  }
  const order = buildOrderForEntry(entry, now, workstation);
  await requestAsPromise(ordersStore.put(order));
  return order;
}

async function ensureSessionForPeriod(transaction, period, entry, now) {
  const sessionsStore = transaction.objectStore(STORES.SESSIONS);
  const sessionId = period.sessionId || sessionIdForPeriod(period.id);
  const existing = await requestAsPromise(sessionsStore.get(sessionId));
  if (existing) {
    return existing.periodId === period.id
      ? existing
      : { ...existing, periodId: period.id, scheduleEntryId: period.scheduleEntryId };
  }
  const emptyState = createEmptySessionState({ clock: formatClock(new Date(now)) });
  const session = {
    id: sessionId,
    orderId: period.orderNumber,
    status: 'active',
    createdAt: now,
    updatedAt: now,
    revision: 0,
    current: emptyState.current,
    past: emptyState.past,
    origin: 'schedule-import',
    clockMode: 'realtime',
    schemaVersion: 1,
    periodId: period.id,
    scheduleEntryId: period.scheduleEntryId,
    scheduleEntryRecordId: period.scheduleEntryRecordId,
    businessDate: period.businessDate,
    lineKey: period.lineKey,
    line: period.productionLine,
  };
  await requestAsPromise(sessionsStore.put(session));
  return session;
}

async function readMetaValue(transaction, key) {
  const record = await requestAsPromise(transaction.objectStore(STORES.META).get(key));
  return record ? record.value : null;
}

async function putMetaValue(transaction, key, value) {
  await requestAsPromise(transaction.objectStore(STORES.META).put({ key, value }));
}

async function appendTransition(transaction, data) {
  const now = data.at || new Date().toISOString();
  const record = {
    id: createId('tr'),
    at: now,
    actor: data.actor || 'local-workstation',
    type: data.type,
    periodId: data.periodId || null,
    orderNumber: data.orderNumber || null,
    sessionId: data.sessionId || null,
    scheduleEntryId: data.scheduleEntryId || null,
    dayKey: data.dayKey || null,
    businessDate: data.businessDate || null,
    lineKey: data.lineKey || null,
    fromStatus: data.fromStatus || null,
    toStatus: data.toStatus || null,
    reason: data.reason ? trimmed(data.reason) : null,
    details: data.details || null,
  };
  await requestAsPromise(transaction.objectStore(STORES.ORDER_TRANSITIONS).put(record));
  return record;
}

async function appendJournal(transaction, data) {
  if (!data.sessionId) return null;
  const { allowWithoutSession: _ignored, ...rest } = data;
  const record = {
    id: createId('jnl'),
    at: data.at || new Date().toISOString(),
    requestId: data.requestId || createId('req'),
    ...rest,
  };
  await requestAsPromise(transaction.objectStore(STORES.JOURNAL).put(record));
  return record;
}

function decorateRow(entry, period, { activePeriodId, activeVersionId }) {
  const effectivePeriod =
    period ||
    {
      ...buildPeriod(entry, entry.importedAt || new Date().toISOString(), { id: periodIdForEntryRecord(entry.id) }),
    };
  const isActive = Boolean(activePeriodId && effectivePeriod.id === activePeriodId);
  const replaced = Boolean(
    !isActive &&
      activeVersionId &&
      entry.versionId !== activeVersionId &&
      entry.origin !== 'local-carry-over',
  );
  return {
    ...entry,
    recordId: entry.id,
    period: effectivePeriod,
    counters: periodCounters(effectivePeriod),
    status: resolveEntryStatus(entry, effectivePeriod, {
      isActive,
      replaced,
    }),
    isActive,
    priorRevision: replaced,
  };
}

async function listActiveEntriesForDayInTransaction(transaction, { businessDate, lineKey, activeVersionId }) {
  const entriesStore = transaction.objectStore(STORES.SCHEDULE_ENTRIES);
  const allForDate = (await requestAsPromise(entriesStore.index('by_date').getAll(businessDate))) || [];
  const filtered = allForDate.filter(
    (entry) =>
      entry.lineKey === lineKey &&
      (entry.versionId === activeVersionId || entry.origin === 'local-carry-over'),
  );
  return sortScheduleEntries(filtered);
}

async function nextEligibleInTransaction(transaction, { lineKey, businessDate, activeVersionId, excludePeriodId = null }) {
  const entries = await listActiveEntriesForDayInTransaction(transaction, {
    businessDate,
    lineKey,
    activeVersionId,
  });
  const periodsStore = transaction.objectStore(STORES.INSPECTION_PERIODS);
  for (const entry of entries) {
    const periodId = periodIdForEntryRecord(entry.id);
    if (excludePeriodId && periodId === excludePeriodId) continue;
    if (entry.cancelledAt || entry.entryStatus === 'cancelled') continue;
    const period = await requestAsPromise(periodsStore.get(periodId));
    if (!period) return decorateEntryOnly(entry);
    if (period.status === 'upcoming' || period.status === 'paused') return { entry, period };
    if (isTerminalPeriodStatus(period.status)) continue;
  }
  return null;
}

function decorateEntryOnly(entry) {
  return {
    entry,
    period: buildPeriod(entry, entry.importedAt || new Date().toISOString()),
  };
}

export async function applySchedulePackage(input, { line, businessDate = null } = {}) {
  const lineKey = normalizeLine(line);
  if (!lineKey) {
    throw new StorageError(
      'LINE_REQUIRED',
      "Configurez la chaîne de production du poste avant d'importer un planning.",
    );
  }
  const validation = validateSchedulePackage(input);
  if (!validation.valid) {
    const first = validation.errors[0];
    throw new StorageError(first.code, first.message);
  }
  if (businessDate != null && !isValidIsoDate(businessDate)) {
    throw new StorageError('VALIDATION_FAILED', 'Date de travail invalide.');
  }

  const workstation = await loadWorkstationConfig().catch(() => null);
  const version = input.scheduleVersion;
  await openDatabase();

  return withTransaction(
    [
      STORES.META,
      STORES.SCHEDULE_SNAPSHOTS,
      STORES.SCHEDULE_DAYS,
      STORES.SCHEDULE_ENTRIES,
      STORES.INSPECTION_PERIODS,
      STORES.ORDER_TRANSITIONS,
      STORES.ORDERS,
      STORES.JOURNAL,
    ],
    'readwrite',
    async (transaction) => {
      const snapshotsStore = transaction.objectStore(STORES.SCHEDULE_SNAPSHOTS);
      const daysStore = transaction.objectStore(STORES.SCHEDULE_DAYS);
      const entriesStore = transaction.objectStore(STORES.SCHEDULE_ENTRIES);
      const periodsStore = transaction.objectStore(STORES.INSPECTION_PERIODS);
      const now = new Date().toISOString();

      const existingSnapshot = await requestAsPromise(snapshotsStore.get(version.versionId));
      const activeMeta = await readMetaValue(transaction, ACTIVE_SCHEDULE_KEY);
      if (existingSnapshot && (!activeMeta || activeMeta.versionId === version.versionId)) {
        return {
          duplicate: true,
          snapshot: existingSnapshot,
          activeSchedule: activeMeta,
          notice: null,
          entriesCreated: 0,
          periodsCreated: 0,
        };
      }

      const exportCollision = await requestAsPromise(snapshotsStore.index('by_export_id').get(input.exportId));
      if (exportCollision && exportCollision.versionId !== version.versionId) {
        throw new StorageError(
          'DUPLICATE_EXPORT',
          `Cet export (${input.exportId}) correspond déjà à une autre version (${exportCollision.versionId}).`,
        );
      }

      if (version.status !== 'published') {
        throw new StorageError(
          'VERSION_NOT_APPLICABLE',
          `Seule une version publiée peut être appliquée (statut fourni : ${version.status}).`,
        );
      }
      if (activeMeta) {
        if (version.sequenceNumber < activeMeta.sequenceNumber) {
          throw new StorageError(
            'REVISION_STALE',
            `Révision plus ancienne refusée (séquence ${version.sequenceNumber} < version active ${activeMeta.sequenceNumber}).`,
          );
        }
        if (existingSnapshot || version.sequenceNumber === activeMeta.sequenceNumber) {
          throw new StorageError(
            'REVISION_CONFLICT',
            `Une autre révision porte déjà la séquence ${version.sequenceNumber}.`,
          );
        }
      }

      const previousActivePeriodId = await readMetaValue(transaction, ACTIVE_PERIOD_KEY);
      const previousActivePeriod = previousActivePeriodId
        ? await requestAsPromise(periodsStore.get(previousActivePeriodId))
        : null;

      const snapshotRecord = {
        versionId: version.versionId,
        exportId: input.exportId,
        sequenceNumber: version.sequenceNumber,
        revisionLabel: version.revisionLabel,
        statusAtImport: version.status,
        active: true,
        supersedesVersionId: version.supersedesVersionId || null,
        restoredFromVersionId: version.restoredFromVersionId || null,
        revisionReason: version.revisionReason || null,
        coveredDateRange: version.coveredDateRange || null,
        exportedAt: input.exportedAt,
        appliedAt: now,
        lineKeyAtImport: lineKey,
        businessDateAtImport: businessDate,
        sourceApplication: input.sourceApplication,
        sourceProvenance: input.sourceProvenance,
        recordCounts: input.recordCounts,
        package: input,
      };
      await requestAsPromise(snapshotsStore.put(snapshotRecord));

      if (activeMeta && activeMeta.versionId !== version.versionId) {
        const oldSnapshot = await requestAsPromise(snapshotsStore.get(activeMeta.versionId));
        if (oldSnapshot) {
          await requestAsPromise(
            snapshotsStore.put({
              ...oldSnapshot,
              active: false,
              supersededByVersionId: version.versionId,
              supersededAt: now,
            }),
          );
        }
      }

      const entriesCreated = [];
      const periodsCreated = [];
      const daysByKey = new Map();
      for (const raw of input.entries) {
        const entryLineKey = normalizeLine(raw.productionLine);
        const recordId = entryRecordId(version.versionId, raw.scheduleEntryId);
        const dayKey = scheduleDayKey(raw.businessDate, raw.productionLine);
        const record = {
          id: recordId,
          scheduleEntryId: raw.scheduleEntryId,
          versionId: version.versionId,
          exportId: input.exportId,
          businessDate: raw.businessDate,
          productionLine: raw.productionLine,
          productionLineRaw: raw.productionLineRaw ?? raw.productionLine,
          lineKey: entryLineKey,
          orderNumber: raw.orderNumber,
          productReference: raw.productReference || '',
          productDesignation: raw.productDesignation || '',
          dailyScheduledQuantity: raw.dailyScheduledQuantity,
          totalOrderQuantity: raw.totalOrderQuantity ?? null,
          sequenceInDay: raw.sequenceInDay ?? null,
          shift: raw.shift ?? null,
          entryStatus: 'active',
          sourceRowNumber: raw.sourceRowNumber ?? null,
          sourceExtras: raw.sourceExtras ?? null,
          compositeKey: scheduleCompositeKey(raw),
          dayKey,
          origin: 'schedule-import',
          importedAt: now,
        };
        await requestAsPromise(entriesStore.put(record));
        entriesCreated.push(record);
        await ensureOrderForEntry(transaction, record, { now, workstation });

        const periodId = periodIdForEntryRecord(record.id);
        const existingPeriod = await requestAsPromise(periodsStore.get(periodId));
        if (!existingPeriod) {
          const period = buildPeriod(record, now);
          await requestAsPromise(periodsStore.put(period));
          periodsCreated.push(period);
        }

        if (!daysByKey.has(dayKey)) {
          daysByKey.set(dayKey, {
            id: `${version.versionId}::${dayKey}`,
            dayKey,
            versionId: version.versionId,
            businessDate: raw.businessDate,
            lineKey: entryLineKey,
            productionLine: raw.productionLine,
            revisionLabel: version.revisionLabel,
            sequenceNumber: version.sequenceNumber,
            entryIds: [],
            orderNumbers: [],
            source: input.sourceProvenance && input.sourceProvenance.sourceSystem,
            createdAt: now,
            updatedAt: now,
          });
        }
        const day = daysByKey.get(dayKey);
        day.entryIds.push(record.id);
        if (!day.orderNumbers.includes(record.orderNumber)) day.orderNumbers.push(record.orderNumber);
      }
      for (const day of daysByKey.values()) {
        await requestAsPromise(daysStore.put(day));
      }

      let notice = null;
      if (previousActivePeriod && !isTerminalPeriodStatus(previousActivePeriod.status)) {
        const matchingNewEntry = entriesCreated.find(
          (entry) =>
            entry.lineKey === previousActivePeriod.lineKey &&
            entry.businessDate === previousActivePeriod.businessDate &&
            entry.orderNumber === previousActivePeriod.orderNumber,
        );
        const quantityChanged = Boolean(
          matchingNewEntry &&
            matchingNewEntry.dailyScheduledQuantity !== previousActivePeriod.dailyScheduledQuantity,
        );
        const activeOrderChanged = !matchingNewEntry || quantityChanged;
        let message = `Planning mis à jour : révision ${version.revisionLabel} appliquée. Le contrôle en cours (${previousActivePeriod.orderNumber}) est conservé sans modification de ses événements.`;
        if (!matchingNewEntry) {
          message = `Planning mis à jour : révision ${version.revisionLabel} appliquée. La commande active ${previousActivePeriod.orderNumber} n’y figure plus ; son contrôle en cours est conservé tel quel.`;
        } else if (quantityChanged) {
          message = `Planning mis à jour : révision ${version.revisionLabel} appliquée. La quantité planifiée de la commande active ${previousActivePeriod.orderNumber} passe de ${previousActivePeriod.dailyScheduledQuantity} à ${matchingNewEntry.dailyScheduledQuantity} ; le contrôle en cours reste basé sur ${previousActivePeriod.dailyScheduledQuantity}.`;
        }
        notice = {
          id: createId('notice'),
          versionId: version.versionId,
          previousVersionId: activeMeta ? activeMeta.versionId : null,
          previousRevisionLabel: activeMeta ? activeMeta.revisionLabel : null,
          revisionLabel: version.revisionLabel,
          sequenceNumber: version.sequenceNumber,
          message,
          activeOrderNumber: previousActivePeriod.orderNumber,
          activeOrderChanged,
          previousActivePeriodId: previousActivePeriod.id,
          createdAt: now,
          acknowledgedAt: null,
        };
        await putMetaValue(transaction, REVISION_NOTICE_KEY, notice);
      }

      const activeSchedule = {
        versionId: version.versionId,
        exportId: input.exportId,
        revisionLabel: version.revisionLabel,
        sequenceNumber: version.sequenceNumber,
        status: 'published',
        appliedAt: now,
        exportedAt: input.exportedAt,
        lineKeyAtImport: lineKey,
        businessDateAtImport: businessDate,
        coveredDateRange: version.coveredDateRange || null,
        supersedesVersionId: version.supersedesVersionId || null,
        restoredFromVersionId: version.restoredFromVersionId || null,
        sourceApplication: input.sourceApplication,
        sourceProvenance: input.sourceProvenance,
        recordCounts: input.recordCounts,
        previousVersionId: activeMeta ? activeMeta.versionId : null,
      };
      await putMetaValue(transaction, ACTIVE_SCHEDULE_KEY, activeSchedule);

      await appendTransition(transaction, {
        type: 'schedule-applied',
        at: now,
        periodId: previousActivePeriod ? previousActivePeriod.id : null,
        orderNumber: previousActivePeriod ? previousActivePeriod.orderNumber : null,
        dayKey: businessDate ? scheduleDayKey(businessDate, line) : null,
        businessDate,
        lineKey,
        toStatus: 'published',
        details: {
          versionId: version.versionId,
          revisionLabel: version.revisionLabel,
          sequenceNumber: version.sequenceNumber,
          previousVersionId: activeMeta ? activeMeta.versionId : null,
          entriesCreated: entriesCreated.length,
          periodsCreated: periodsCreated.length,
          activeOrderChanged: notice ? notice.activeOrderChanged : false,
        },
      });

      if (previousActivePeriod && notice) {
        await appendJournal(transaction, {
          type: 'schedule-revision-applied',
          sessionId: previousActivePeriod.sessionId || null,
          at: now,
          versionId: version.versionId,
          revisionLabel: version.revisionLabel,
          periodId: previousActivePeriod.id,
          orderNumber: previousActivePeriod.orderNumber,
          activeOrderChanged: notice.activeOrderChanged,
          allowWithoutSession: true,
        });
      }

      return {
        duplicate: false,
        snapshot: snapshotRecord,
        activeSchedule,
        notice,
        entriesCreated: entriesCreated.length,
        periodsCreated: periodsCreated.length,
      };
    },
  );
}

export async function previewScheduleForWorkstation(input, { line, businessDate } = {}) {
  const active = await getActiveSchedule();
  return previewSchedulePackage(input, { line, businessDate, activeSchedule: active });
}

export async function getActiveSchedule() {
  await openDatabase();
  return withTransaction([STORES.META], 'readonly', async (transaction) => {
    const value = await readMetaValue(transaction, ACTIVE_SCHEDULE_KEY);
    return value || null;
  });
}

export async function getRevisionNotice() {
  await openDatabase();
  return withTransaction([STORES.META], 'readonly', async (transaction) => {
    return (await readMetaValue(transaction, REVISION_NOTICE_KEY)) || null;
  });
}

export async function acknowledgeRevisionNotice(versionId = null) {
  await openDatabase();
  return withTransaction([STORES.META], 'readwrite', async (transaction) => {
    const notice = await readMetaValue(transaction, REVISION_NOTICE_KEY);
    if (!notice) return null;
    if (versionId && notice.versionId !== versionId) return notice;
    const updated = { ...notice, acknowledgedAt: new Date().toISOString() };
    await putMetaValue(transaction, REVISION_NOTICE_KEY, updated);
    return updated;
  });
}

export async function listScheduleSnapshots() {
  await openDatabase();
  return withTransaction([STORES.SCHEDULE_SNAPSHOTS], 'readonly', async (transaction) => {
    const snapshots =
      (await requestAsPromise(transaction.objectStore(STORES.SCHEDULE_SNAPSHOTS).getAll())) || [];
    return snapshots.slice().sort((a, b) => (a.sequenceNumber || 0) - (b.sequenceNumber || 0));
  });
}

export async function getPlanningDay({ businessDate, line } = {}) {
  if (!isValidIsoDate(businessDate)) {
    throw new StorageError('VALIDATION_FAILED', 'Date de consultation invalide.');
  }
  const lineKey = normalizeLine(line);
  if (!lineKey) {
    throw new StorageError('LINE_REQUIRED', 'Chaîne de production non configurée.');
  }
  await openDatabase();
  return withTransaction(
    [
      STORES.META,
      STORES.SCHEDULE_SNAPSHOTS,
      STORES.SCHEDULE_ENTRIES,
      STORES.INSPECTION_PERIODS,
      STORES.SESSIONS,
      STORES.ORDERS,
      STORES.ORDER_TRANSITIONS,
    ],
    'readonly',
    async (transaction) => {
      const activeSchedule = await readMetaValue(transaction, ACTIVE_SCHEDULE_KEY);
      const activePeriodId = await readMetaValue(transaction, ACTIVE_PERIOD_KEY);
      const activeSessionId = await readMetaValue(transaction, ACTIVE_SESSION_KEY);
      const notice = await readMetaValue(transaction, REVISION_NOTICE_KEY);
      const entriesStore = transaction.objectStore(STORES.SCHEDULE_ENTRIES);
      const periodsStore = transaction.objectStore(STORES.INSPECTION_PERIODS);
      const now = new Date().toISOString();

      let entries = [];
      let snapshot = null;
      if (activeSchedule) {
        snapshot = await requestAsPromise(
          transaction.objectStore(STORES.SCHEDULE_SNAPSHOTS).get(activeSchedule.versionId),
        );
        const rawEntries = await listActiveEntriesForDayInTransaction(transaction, {
          businessDate,
          lineKey,
          activeVersionId: activeSchedule.versionId,
        });
        for (let index = 0; index < rawEntries.length; index += 1) {
          const entry = rawEntries[index];
          const periodId = periodIdForEntryRecord(entry.id);
          const period = await requestAsPromise(periodsStore.get(periodId));
          const decorated = decorateRow(entry, period, {
            activePeriodId,
            activeVersionId: activeSchedule.versionId,
          });
          entries.push({ ...decorated, position: index + 1 });
        }
      }

      let activePeriod = null;
      let activeEntry = null;
      if (activePeriodId) {
        activePeriod = await requestAsPromise(periodsStore.get(activePeriodId));
        if (activePeriod && activePeriod.scheduleEntryRecordId) {
          const rawActiveEntry = await requestAsPromise(
            entriesStore.get(activePeriod.scheduleEntryRecordId),
          );
          if (rawActiveEntry) {
            activeEntry = decorateRow(rawActiveEntry, activePeriod, {
              activePeriodId,
              activeVersionId: activeSchedule ? activeSchedule.versionId : null,
            });
          }
        }
      }

      let periods = (await requestAsPromise(periodsStore.index('by_day').getAll(scheduleDayKey(businessDate, line)))) || [];
      periods = periods.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));

      const transitions = (await requestAsPromise(
        transaction.objectStore(STORES.ORDER_TRANSITIONS).index('by_day').getAll(scheduleDayKey(businessDate, line)),
      )) || [];

      return {
        businessDate,
        line,
        lineKey,
        dayKey: scheduleDayKey(businessDate, line),
        activeSchedule,
        snapshot: snapshot
          ? {
              versionId: snapshot.versionId,
              exportId: snapshot.exportId,
              revisionLabel: snapshot.revisionLabel,
              sequenceNumber: snapshot.sequenceNumber,
              appliedAt: snapshot.appliedAt,
              exportedAt: snapshot.exportedAt,
              sourceApplication: snapshot.sourceApplication,
              sourceProvenance: snapshot.sourceProvenance,
              coveredDateRange: snapshot.coveredDateRange,
            }
          : null,
        entries,
        periods,
        transitions,
        activePeriod,
        activeEntry,
        activeSessionId: activeSessionId || null,
        revisionNotice: notice,
        generatedAt: now,
      };
    },
  );
}

export async function getScheduleOverview({ line, businessDate } = {}) {
  const [activeSchedule, notice, planning, snapshots] = await Promise.all([
    getActiveSchedule(),
    getRevisionNotice(),
    isValidIsoDate(businessDate) && normalizeLine(line)
      ? getPlanningDay({ businessDate, line })
      : Promise.resolve(null),
    listScheduleSnapshots(),
  ]);
  return {
    activeSchedule,
    revisionNotice: notice,
    snapshots: snapshots.map((snapshot) => ({
      versionId: snapshot.versionId,
      exportId: snapshot.exportId,
      revisionLabel: snapshot.revisionLabel,
      sequenceNumber: snapshot.sequenceNumber,
      active: snapshot.active,
      appliedAt: snapshot.appliedAt,
      exportedAt: snapshot.exportedAt,
      sourceApplication: snapshot.sourceApplication,
      sourceProvenance: snapshot.sourceProvenance,
      supersededByVersionId: snapshot.supersededByVersionId || null,
    })),
    planning,
  };
}

export async function resolveAutomaticSelection({ line, businessDate } = {}) {
  if (!isValidIsoDate(businessDate)) {
    throw new StorageError('VALIDATION_FAILED', 'Date de travail invalide.');
  }
  const lineKey = normalizeLine(line);
  if (!lineKey) {
    return { action: 'none', reason: 'LINE_REQUIRED', planning: null, entry: null, period: null, session: null, order: null };
  }
  await openDatabase();
  const context = await withTransaction(
    [
      STORES.META,
      STORES.SCHEDULE_SNAPSHOTS,
      STORES.SCHEDULE_ENTRIES,
      STORES.INSPECTION_PERIODS,
      STORES.SESSIONS,
      STORES.ORDERS,
    ],
    'readonly',
    async (transaction) => {
      const activePeriodId = await readMetaValue(transaction, ACTIVE_PERIOD_KEY);
      const activeSchedule = await readMetaValue(transaction, ACTIVE_SCHEDULE_KEY);
      const periodsStore = transaction.objectStore(STORES.INSPECTION_PERIODS);
      const entriesStore = transaction.objectStore(STORES.SCHEDULE_ENTRIES);
      const sessionsStore = transaction.objectStore(STORES.SESSIONS);
      const ordersStore = transaction.objectStore(STORES.ORDERS);

      if (activePeriodId) {
        const period = await requestAsPromise(periodsStore.get(activePeriodId));
        if (period && !isTerminalPeriodStatus(period.status) && period.lineKey === lineKey) {
          const entry = await requestAsPromise(entriesStore.get(period.scheduleEntryRecordId));
          const session = period.sessionId
            ? await requestAsPromise(sessionsStore.get(period.sessionId))
            : null;
          const order = await requestAsPromise(ordersStore.get(period.orderNumber));
          if (entry && session && order) {
            return {
              action: 'resume',
              entry: decorateRow(entry, period, {
                activePeriodId,
                activeVersionId: activeSchedule ? activeSchedule.versionId : null,
              }),
              period,
              session,
              order,
              activeSchedule,
            };
          }
        }
      }

      if (!activeSchedule) {
        return { action: 'none', reason: 'NO_SCHEDULE', entry: null, period: null, session: null, order: null, activeSchedule: null };
      }
      const entries = await listActiveEntriesForDayInTransaction(transaction, {
        businessDate,
        lineKey,
        activeVersionId: activeSchedule.versionId,
      });
      for (let index = 0; index < entries.length; index += 1) {
        const entry = entries[index];
        if (entry.cancelledAt || entry.entryStatus === 'cancelled') continue;
        const periodId = periodIdForEntryRecord(entry.id);
        const period = await requestAsPromise(periodsStore.get(periodId));
        const effective = period || buildPeriod(entry, entry.importedAt || new Date().toISOString());
        if (effective.status !== 'upcoming' && effective.status !== 'paused') continue;
        const order = await requestAsPromise(ordersStore.get(entry.orderNumber));
        return {
          action: 'ready',
          entry: {
            ...decorateRow(entry, effective, {
              activePeriodId: activePeriodId || null,
              activeVersionId: activeSchedule.versionId,
            }),
            position: index + 1,
          },
          period: effective,
          session: null,
          order: order || null,
          activeSchedule,
        };
      }
      return {
        action: 'none',
        reason: 'NO_ELIGIBLE_ENTRY',
        entry: null,
        period: null,
        session: null,
        order: null,
        activeSchedule,
      };
    },
  );
  const planning = await getPlanningDay({ businessDate, line });
  return { ...context, planning };
}

export async function startPeriod(periodId, { line = null, confirmSwitch = false } = {}) {
  if (typeof periodId !== 'string' || !periodId) {
    throw new StorageError('VALIDATION_FAILED', 'Période de contrôle manquante.');
  }
  const workstation = await loadWorkstationConfig().catch(() => null);
  await openDatabase();
  return withTransaction(
    [
      STORES.META,
      STORES.INSPECTION_PERIODS,
      STORES.SCHEDULE_ENTRIES,
      STORES.ORDERS,
      STORES.SESSIONS,
      STORES.ORDER_TRANSITIONS,
      STORES.JOURNAL,
    ],
    'readwrite',
    async (transaction) => {
      const periodsStore = transaction.objectStore(STORES.INSPECTION_PERIODS);
      const period = await requestAsPromise(periodsStore.get(periodId));
      if (!period) {
        throw new StorageError('PERIOD_NOT_FOUND', 'Période de contrôle introuvable.');
      }
      if (isTerminalPeriodStatus(period.status)) {
        throw new StorageError('PERIOD_CLOSED', 'Cette période de contrôle est clôturée et ne peut plus être reprise.');
      }
      if (line != null && normalizeLine(line) && normalizeLine(line) !== period.lineKey) {
        throw new StorageError('LINE_MISMATCH', 'Cette commande appartient à une autre chaîne de production.');
      }
      const entry = await requestAsPromise(
        transaction.objectStore(STORES.SCHEDULE_ENTRIES).get(period.scheduleEntryRecordId),
      );
      if (!entry) {
        throw new StorageError('SCHEDULE_ENTRY_NOT_FOUND', 'Entrée de planning introuvable.');
      }
      if (entry.cancelledAt || entry.entryStatus === 'cancelled' || period.status === 'cancelled') {
        throw new StorageError('ENTRY_CANCELLED', 'Cette commande planifiée est annulée.');
      }

      const now = new Date().toISOString();
      const activePeriodId = await readMetaValue(transaction, ACTIVE_PERIOD_KEY);
      let switchedFrom = null;
      let previousPeriod = null;
      if (activePeriodId && activePeriodId !== periodId) {
        previousPeriod = await requestAsPromise(periodsStore.get(activePeriodId));
        if (previousPeriod && !isTerminalPeriodStatus(previousPeriod.status)) {
          if (!confirmSwitch) {
            throw new StorageError(
              'ACTIVE_PERIOD_EXISTS',
              `La commande ${previousPeriod.orderNumber} est déjà active. Confirmez explicitement le changement de commande.`,
            );
          }
          const pausedPeriod = {
            ...previousPeriod,
            status: 'paused',
            pausedAt: now,
            updatedAt: now,
          };
          await requestAsPromise(periodsStore.put(pausedPeriod));
          const previousSession = previousPeriod.sessionId
            ? await requestAsPromise(transaction.objectStore(STORES.SESSIONS).get(previousPeriod.sessionId))
            : null;
          if (previousSession) {
            await requestAsPromise(transaction.objectStore(STORES.SESSIONS).put({
              ...previousSession,
              status: 'paused',
              updatedAt: now,
            }));
          }
          await appendTransition(transaction, {
            type: 'order-switched-away',
            at: now,
            periodId: previousPeriod.id,
            orderNumber: previousPeriod.orderNumber,
            sessionId: previousPeriod.sessionId,
            scheduleEntryId: previousPeriod.scheduleEntryId,
            dayKey: previousPeriod.dayKey,
            businessDate: previousPeriod.businessDate,
            lineKey: previousPeriod.lineKey,
            fromStatus: previousPeriod.status,
            toStatus: 'paused',
            reason: 'Changement explicite de commande planifiée',
            details: { toPeriodId: period.id, toOrderNumber: period.orderNumber },
          });
          switchedFrom = pausedPeriod;
        }
      }

      await ensureOrderForEntry(transaction, entry, { now, workstation });
      const order = await requestAsPromise(transaction.objectStore(STORES.ORDERS).get(period.orderNumber));
      const session = await ensureSessionForPeriod(transaction, period, entry, now);
      if (session.status !== 'active') {
        await requestAsPromise(transaction.objectStore(STORES.SESSIONS).put({
          ...session,
          status: 'active',
          updatedAt: now,
          revision: (session.revision || 0) + 1,
        }));
      }

      const fromStatus = period.status;
      let nextStatus = period.status;
      if (period.status === 'upcoming' || period.status === 'paused') {
        nextStatus = 'in-progress';
      }
      const updatedPeriod = {
        ...period,
        status: nextStatus,
        sessionId: session.id,
        startedAt: period.startedAt || now,
        resumedAt: period.status === 'paused' ? now : period.resumedAt || null,
        updatedAt: now,
      };
      await requestAsPromise(periodsStore.put(updatedPeriod));

      await putMetaValue(transaction, ACTIVE_PERIOD_KEY, updatedPeriod.id);
      await putMetaValue(transaction, ACTIVE_SESSION_KEY, session.id);

      const isSwitch = Boolean(switchedFrom);
      await appendTransition(transaction, {
        type: isSwitch ? 'order-switched-to' : fromStatus === 'paused' ? 'period-resumed' : 'period-started',
        at: now,
        periodId: updatedPeriod.id,
        orderNumber: updatedPeriod.orderNumber,
        sessionId: session.id,
        scheduleEntryId: updatedPeriod.scheduleEntryId,
        dayKey: updatedPeriod.dayKey,
        businessDate: updatedPeriod.businessDate,
        lineKey: updatedPeriod.lineKey,
        fromStatus,
        toStatus: nextStatus,
        reason: isSwitch ? 'Changement explicite de commande planifiée' : null,
        details: isSwitch
          ? {
              fromPeriodId: switchedFrom.id,
              fromOrderNumber: switchedFrom.orderNumber,
              fromStatus: switchedFrom.status,
            }
          : null,
      });

      if (isSwitch) {
        await appendJournal(transaction, {
          type: 'order-switched',
          sessionId: session.id,
          at: now,
          periodId: updatedPeriod.id,
          orderNumber: updatedPeriod.orderNumber,
          fromPeriodId: switchedFrom.id,
          fromOrderNumber: switchedFrom.orderNumber,
          previousSessionId: switchedFrom.sessionId,
        });
      } else if (fromStatus === 'paused') {
        await appendJournal(transaction, {
          type: 'period-resumed',
          sessionId: session.id,
          at: now,
          periodId: updatedPeriod.id,
          orderNumber: updatedPeriod.orderNumber,
        });
      } else {
        await appendJournal(transaction, {
          type: 'period-started',
          sessionId: session.id,
          at: now,
          periodId: updatedPeriod.id,
          orderNumber: updatedPeriod.orderNumber,
        });
      }

      return {
        period: updatedPeriod,
        session,
        order,
        entry,
        switchedFrom,
        targetReached: updatedPeriod.status === 'target-reached',
      };
    },
  );
}

export async function resumePeriod(periodId) {
  return startPeriod(periodId, { confirmSwitch: true });
}

export async function completePeriod(periodId, { reason = '' } = {}) {
  if (typeof periodId !== 'string' || !periodId) {
    throw new StorageError('VALIDATION_FAILED', 'Période de contrôle manquante.');
  }
  await openDatabase();
  return withTransaction(
    [
      STORES.META,
      STORES.INSPECTION_PERIODS,
      STORES.SESSIONS,
      STORES.SCHEDULE_ENTRIES,
      STORES.ORDER_TRANSITIONS,
      STORES.JOURNAL,
    ],
    'readwrite',
    async (transaction) => {
      const periodsStore = transaction.objectStore(STORES.INSPECTION_PERIODS);
      const period = await requestAsPromise(periodsStore.get(periodId));
      if (!period) {
        throw new StorageError('PERIOD_NOT_FOUND', 'Période de contrôle introuvable.');
      }
      if (isTerminalPeriodStatus(period.status)) {
        throw new StorageError('PERIOD_CLOSED', 'Cette période de contrôle est déjà clôturée.');
      }
      const now = new Date().toISOString();
      const trimmedReason = trimmed(reason);
      const updated = {
        ...period,
        status: 'completed',
        completedAt: now,
        closedAt: now,
        completionReason: trimmedReason || null,
        productionCompletionStatus: 'unconfirmed',
        updatedAt: now,
      };
      await requestAsPromise(periodsStore.put(updated));

      const sessionsStore = transaction.objectStore(STORES.SESSIONS);
      let session = period.sessionId ? await requestAsPromise(sessionsStore.get(period.sessionId)) : null;
      if (!session) {
        const entry = await requestAsPromise(
          transaction.objectStore(STORES.SCHEDULE_ENTRIES).get(period.scheduleEntryRecordId),
        );
        if (entry) session = await ensureSessionForPeriod(transaction, period, entry, now);
      }
      if (session) {
        const closedSession = {
          ...session,
          status: 'closed',
          closedAt: now,
          updatedAt: now,
          revision: (session.revision || 0) + 1,
          lastMutation: {
            type: 'period-completed',
            periodId: updated.id,
            at: now,
          },
        };
        await requestAsPromise(sessionsStore.put(closedSession));
      }

      const activePeriodId = await readMetaValue(transaction, ACTIVE_PERIOD_KEY);
      if (activePeriodId === updated.id) {
        await putMetaValue(transaction, ACTIVE_PERIOD_KEY, null);
        await putMetaValue(transaction, ACTIVE_SESSION_KEY, null);
      }

      await appendTransition(transaction, {
        type: 'period-completed',
        at: now,
        periodId: updated.id,
        orderNumber: updated.orderNumber,
        sessionId: updated.sessionId,
        scheduleEntryId: updated.scheduleEntryId,
        dayKey: updated.dayKey,
        businessDate: updated.businessDate,
        lineKey: updated.lineKey,
        fromStatus: period.status,
        toStatus: 'completed',
        reason: trimmedReason || null,
        details: {
          dailyScheduledQuantity: updated.dailyScheduledQuantity,
          firstPassInspected: updated.firstPassInspected,
          productionCompletionStatus: 'unconfirmed',
          qcPeriodClosed: true,
        },
      });
      if (session) {
        await appendJournal(transaction, {
          type: 'period-completed',
          sessionId: session.id,
          at: now,
          periodId: updated.id,
          orderNumber: updated.orderNumber,
          qcPeriodClosed: true,
          productionCompletionStatus: 'unconfirmed',
          reason: trimmedReason || null,
        });
      }

      const activeSchedule = await readMetaValue(transaction, ACTIVE_SCHEDULE_KEY);
      const next = await nextEligibleInTransaction(transaction, {
        lineKey: updated.lineKey,
        businessDate: updated.businessDate,
        activeVersionId: activeSchedule ? activeSchedule.versionId : null,
        excludePeriodId: updated.id,
      });

      return {
        period: updated,
        nextEligible: next
          ? {
              entry: next.entry,
              period: next.period,
            }
          : null,
      };
    },
  );
}

export async function continueOverTarget({ periodId, reason } = {}) {
  if (typeof periodId !== 'string' || !periodId) {
    throw new StorageError('VALIDATION_FAILED', 'Période de contrôle manquante.');
  }
  const trimmedReason = trimmed(reason);
  if (!trimmedReason) {
    throw new StorageError(
      'VALIDATION_FAILED',
      'Un motif est obligatoire pour continuer le contrôle au-delà de l’objectif quotidien.',
    );
  }
  await openDatabase();
  return withTransaction(
    [STORES.INSPECTION_PERIODS, STORES.ORDER_TRANSITIONS, STORES.SESSIONS, STORES.JOURNAL, STORES.META],
    'readwrite',
    async (transaction) => {
      const periodsStore = transaction.objectStore(STORES.INSPECTION_PERIODS);
      const period = await requestAsPromise(periodsStore.get(periodId));
      if (!period) {
        throw new StorageError('PERIOD_NOT_FOUND', 'Période de contrôle introuvable.');
      }
      if (isTerminalPeriodStatus(period.status)) {
        throw new StorageError('PERIOD_CLOSED', 'Cette période de contrôle est clôturée.');
      }
      if (period.firstPassInspected < period.dailyScheduledQuantity) {
        throw new StorageError(
          'TARGET_NOT_REACHED',
          "L'objectif quotidien n'est pas encore atteint ; aucun dépassement n'est à autoriser.",
        );
      }
      const now = new Date().toISOString();
      const updated = {
        ...period,
        overTargetAuthorized: true,
        overTargetReason: trimmedReason,
        overTargetAuthorizedAt: period.overTargetAuthorizedAt || now,
        overTargetCount: Math.max(0, period.firstPassInspected - period.dailyScheduledQuantity),
        updatedAt: now,
      };
      await requestAsPromise(periodsStore.put(updated));
      await appendTransition(transaction, {
        type: 'over-target-authorized',
        at: now,
        periodId: updated.id,
        orderNumber: updated.orderNumber,
        sessionId: updated.sessionId,
        scheduleEntryId: updated.scheduleEntryId,
        dayKey: updated.dayKey,
        businessDate: updated.businessDate,
        lineKey: updated.lineKey,
        fromStatus: period.status,
        toStatus: updated.status,
        reason: trimmedReason,
        details: {
          target: updated.dailyScheduledQuantity,
          inspected: updated.firstPassInspected,
        },
      });
      if (updated.sessionId) {
        await appendJournal(transaction, {
          type: 'over-target-authorized',
          sessionId: updated.sessionId,
          at: now,
          periodId: updated.id,
          orderNumber: updated.orderNumber,
          overTarget: true,
          overTargetReason: trimmedReason,
        });
      }
      return { period: updated };
    },
  );
}

export async function carryOverPeriod(periodId, { reason = '', businessDate: requestedNextDate = null } = {}) {
  if (typeof periodId !== 'string' || !periodId) {
    throw new StorageError('VALIDATION_FAILED', 'Période de contrôle manquante.');
  }
  await openDatabase();
  return withTransaction(
    [
      STORES.META,
      STORES.INSPECTION_PERIODS,
      STORES.SCHEDULE_ENTRIES,
      STORES.SCHEDULE_DAYS,
      STORES.ORDERS,
      STORES.SESSIONS,
      STORES.ORDER_TRANSITIONS,
      STORES.JOURNAL,
    ],
    'readwrite',
    async (transaction) => {
      const periodsStore = transaction.objectStore(STORES.INSPECTION_PERIODS);
      const entriesStore = transaction.objectStore(STORES.SCHEDULE_ENTRIES);
      const daysStore = transaction.objectStore(STORES.SCHEDULE_DAYS);
      const period = await requestAsPromise(periodsStore.get(periodId));
      if (!period) {
        throw new StorageError('PERIOD_NOT_FOUND', 'Période de contrôle introuvable.');
      }
      if (isTerminalPeriodStatus(period.status)) {
        throw new StorageError('PERIOD_CLOSED', 'Cette période de contrôle est déjà clôturée.');
      }
      const oldEntry = await requestAsPromise(entriesStore.get(period.scheduleEntryRecordId));
      if (!oldEntry) {
        throw new StorageError('SCHEDULE_ENTRY_NOT_FOUND', 'Entrée de planning d’origine introuvable.');
      }

      const nextBusinessDate = requestedNextDate || nextBusinessDateIso(period.businessDate);
      if (!isValidIsoDate(nextBusinessDate)) {
        throw new StorageError('VALIDATION_FAILED', 'Date de report invalide.');
      }
      if (nextBusinessDate <= period.businessDate) {
        throw new StorageError('VALIDATION_FAILED', 'La date de report doit être postérieure à la date d’origine.');
      }

      const remaining = Math.max(0, period.dailyScheduledQuantity - period.firstPassInspected);
      const activeSchedule = await readMetaValue(transaction, ACTIVE_SCHEDULE_KEY);
      const versionId = activeSchedule ? activeSchedule.versionId : LOCAL_CARRY_OVER_VERSION;
      const scheduleEntryId = `carry-${period.scheduleEntryId}-${nextBusinessDate}`;
      const recordId = entryRecordId(versionId, scheduleEntryId);
      const existingEntry = await requestAsPromise(entriesStore.get(recordId));
      if (existingEntry) {
        throw new StorageError('CARRY_OVER_EXISTS', 'Une entrée de report existe déjà pour cette date.');
      }
      const now = new Date().toISOString();
      const dayKey = scheduleDayKey(nextBusinessDate, oldEntry.productionLine);
      const sameDayEntries = (await requestAsPromise(entriesStore.index('by_day').getAll(dayKey))) || [];
      const maxSequence = sameDayEntries.reduce(
        (max, entry) => (Number.isInteger(entry.sequenceInDay) && entry.sequenceInDay > max ? entry.sequenceInDay : max),
        0,
      );

      const newRaw = {
        businessDate: nextBusinessDate,
        productionLine: oldEntry.productionLine,
        orderNumber: period.orderNumber,
        shift: oldEntry.shift ?? null,
        sequenceInDay: maxSequence + 1,
      };
      const newEntry = {
        id: recordId,
        scheduleEntryId,
        versionId,
        exportId: activeSchedule ? activeSchedule.exportId : LOCAL_CARRY_OVER_VERSION,
        businessDate: nextBusinessDate,
        productionLine: oldEntry.productionLine,
        productionLineRaw: oldEntry.productionLineRaw || oldEntry.productionLine,
        lineKey: oldEntry.lineKey,
        orderNumber: period.orderNumber,
        productReference: oldEntry.productReference || '',
        productDesignation: oldEntry.productDesignation || '',
        dailyScheduledQuantity: remaining,
        totalOrderQuantity: oldEntry.totalOrderQuantity ?? null,
        sequenceInDay: maxSequence + 1,
        shift: oldEntry.shift ?? null,
        entryStatus: 'active',
        sourceRowNumber: null,
        sourceExtras: null,
        compositeKey: scheduleCompositeKey(newRaw),
        dayKey,
        origin: 'local-carry-over',
        importedAt: now,
        createdAt: now,
        carriedFromEntryId: period.scheduleEntryId,
        carriedFromEntryRecordId: period.scheduleEntryRecordId,
        carriedFromPeriodId: period.id,
        carriedFromBusinessDate: period.businessDate,
        carryOverReason: trimmed(reason) || null,
        planningQuantityLabel: PLANNING_QUANTITY_LABEL,
      };
      await requestAsPromise(entriesStore.put(newEntry));
      await ensureOrderForEntry(transaction, newEntry, { now });

      const newPeriodId = periodIdForEntryRecord(recordId);
      const newPeriod = buildPeriod(newEntry, now, {
        id: newPeriodId,
        planningQuantityLabel: PLANNING_QUANTITY_LABEL,
        carriedFromPeriodId: period.id,
        carriedFromEntryId: period.scheduleEntryId,
        carriedFromBusinessDate: period.businessDate,
        carryOverReason: trimmed(reason) || null,
        origin: 'local-carry-over',
      });
      await requestAsPromise(periodsStore.put(newPeriod));

      const oldDayId = `${versionId}::${dayKey}`;
      const existingDay = await requestAsPromise(daysStore.get(oldDayId));
      const dayRecord = existingDay
        ? {
            ...existingDay,
            entryIds: Array.from(new Set([...(existingDay.entryIds || []), newEntry.id])),
            orderNumbers: Array.from(new Set([...(existingDay.orderNumbers || []), newEntry.orderNumber])),
            updatedAt: now,
          }
        : {
            id: oldDayId,
            dayKey,
            versionId,
            businessDate: nextBusinessDate,
            lineKey: newEntry.lineKey,
            productionLine: newEntry.productionLine,
            revisionLabel: activeSchedule ? activeSchedule.revisionLabel : LOCAL_CARRY_OVER_VERSION,
            sequenceNumber: activeSchedule ? activeSchedule.sequenceNumber : null,
            entryIds: [newEntry.id],
            orderNumbers: [newEntry.orderNumber],
            source: 'local-carry-over',
            createdAt: now,
            updatedAt: now,
          };
      await requestAsPromise(daysStore.put(dayRecord));

      const oldUpdated = {
        ...period,
        status: 'carried-over',
        closedAt: now,
        carriedOverAt: now,
        carryOverReason: trimmed(reason) || null,
        carriedToEntryId: scheduleEntryId,
        carriedToEntryRecordId: recordId,
        carriedToPeriodId: newPeriodId,
        carriedToBusinessDate: nextBusinessDate,
        productionCompletionStatus: 'unconfirmed',
        remainingPlannedQcTarget: remaining,
        updatedAt: now,
      };
      await requestAsPromise(periodsStore.put(oldUpdated));

      const sessionsStore = transaction.objectStore(STORES.SESSIONS);
      const oldSession = period.sessionId
        ? await requestAsPromise(sessionsStore.get(period.sessionId))
        : null;
      if (oldSession) {
        await requestAsPromise(sessionsStore.put({
          ...oldSession,
          status: 'closed',
          closedAt: now,
          updatedAt: now,
          revision: (oldSession.revision || 0) + 1,
          lastMutation: {
            type: 'period-carried-over',
            periodId: oldUpdated.id,
            carriedToPeriodId: newPeriodId,
            at: now,
          },
        }));
      }

      const activePeriodId = await readMetaValue(transaction, ACTIVE_PERIOD_KEY);
      if (activePeriodId === oldUpdated.id) {
        await putMetaValue(transaction, ACTIVE_PERIOD_KEY, null);
        await putMetaValue(transaction, ACTIVE_SESSION_KEY, null);
      }

      await appendTransition(transaction, {
        type: 'period-carried-over',
        at: now,
        periodId: oldUpdated.id,
        orderNumber: oldUpdated.orderNumber,
        sessionId: oldUpdated.sessionId,
        scheduleEntryId: oldUpdated.scheduleEntryId,
        dayKey: oldUpdated.dayKey,
        businessDate: oldUpdated.businessDate,
        lineKey: oldUpdated.lineKey,
        fromStatus: period.status,
        toStatus: 'carried-over',
        reason: trimmed(reason) || null,
        details: {
          remainingPlannedQcTarget: remaining,
          carriedToEntryId: scheduleEntryId,
          carriedToEntryRecordId: recordId,
          carriedToPeriodId: newPeriodId,
          carriedToBusinessDate: nextBusinessDate,
          planningQuantityLabel: PLANNING_QUANTITY_LABEL,
          productionCompletionStatus: 'unconfirmed',
        },
      });
      await appendTransition(transaction, {
        type: 'carry-over-created',
        at: now,
        periodId: newPeriodId,
        orderNumber: newPeriod.orderNumber,
        sessionId: null,
        scheduleEntryId,
        dayKey,
        businessDate: nextBusinessDate,
        lineKey: newPeriod.lineKey,
        fromStatus: null,
        toStatus: 'upcoming',
        reason: trimmed(reason) || null,
        details: {
          carriedFromPeriodId: oldUpdated.id,
          carriedFromEntryId: oldUpdated.scheduleEntryId,
          dailyScheduledQuantity: remaining,
          planningQuantityLabel: PLANNING_QUANTITY_LABEL,
        },
      });
      if (oldSession) {
        await appendJournal(transaction, {
          type: 'period-carried-over',
          sessionId: oldSession.id,
          at: now,
          periodId: oldUpdated.id,
          orderNumber: oldUpdated.orderNumber,
          reason: trimmed(reason) || null,
          remainingPlannedQcTarget: remaining,
          carriedToPeriodId: newPeriodId,
          carriedToBusinessDate: nextBusinessDate,
        });
      }

      return {
        period: oldUpdated,
        nextPeriod: newPeriod,
        nextEntry: newEntry,
      };
    },
  );
}

async function resolveEntryAndPeriod(transaction, entryOrPeriodId) {
  const periodsStore = transaction.objectStore(STORES.INSPECTION_PERIODS);
  const entriesStore = transaction.objectStore(STORES.SCHEDULE_ENTRIES);
  let period = await requestAsPromise(periodsStore.get(entryOrPeriodId));
  if (period) {
    const entry = await requestAsPromise(entriesStore.get(period.scheduleEntryRecordId));
    return { entry, period };
  }
  let entry = await requestAsPromise(entriesStore.get(entryOrPeriodId));
  if (!entry) {
    const byEntryId = (await requestAsPromise(entriesStore.index('by_entry_id').getAll(entryOrPeriodId))) || [];
    const activeSchedule = await readMetaValue(transaction, ACTIVE_SCHEDULE_KEY);
    entry =
      byEntryId.find((item) => activeSchedule && item.versionId === activeSchedule.versionId) ||
      byEntryId[0] ||
      null;
  }
  if (!entry) {
    throw new StorageError('SCHEDULE_ENTRY_NOT_FOUND', 'Entrée de planning introuvable.');
  }
  period = await requestAsPromise(periodsStore.get(periodIdForEntryRecord(entry.id)));
  return { entry, period };
}

export async function cancelEntry(entryOrPeriodId, { reason = '' } = {}) {
  if (typeof entryOrPeriodId !== 'string' || !entryOrPeriodId) {
    throw new StorageError('VALIDATION_FAILED', 'Entrée de planning manquante.');
  }
  await openDatabase();
  return withTransaction(
    [
      STORES.META,
      STORES.INSPECTION_PERIODS,
      STORES.SCHEDULE_ENTRIES,
      STORES.SESSIONS,
      STORES.ORDER_TRANSITIONS,
      STORES.JOURNAL,
    ],
    'readwrite',
    async (transaction) => {
      const { entry, period } = await resolveEntryAndPeriod(transaction, entryOrPeriodId);
      if (!entry) {
        throw new StorageError('SCHEDULE_ENTRY_NOT_FOUND', 'Entrée de planning introuvable.');
      }
      const entriesStore = transaction.objectStore(STORES.SCHEDULE_ENTRIES);
      const periodsStore = transaction.objectStore(STORES.INSPECTION_PERIODS);
      if (entry.cancelledAt && period && period.status === 'cancelled') {
        return { entry, period, duplicate: true };
      }
      if (period && isTerminalPeriodStatus(period.status) && period.status !== 'cancelled') {
        throw new StorageError(
          'PERIOD_CLOSED',
          'Cette entrée a déjà un contrôle clôturé ou reporté ; son historique est conservé.',
        );
      }
      const now = new Date().toISOString();
      const trimmedReason = trimmed(reason);
      const updatedEntry = {
        ...entry,
        entryStatus: 'cancelled',
        cancelledAt: now,
        cancelReason: trimmedReason || null,
        updatedAt: now,
      };
      await requestAsPromise(entriesStore.put(updatedEntry));

      let updatedPeriod = period;
      if (period) {
        updatedPeriod = {
          ...period,
          status: 'cancelled',
          closedAt: now,
          cancelledAt: now,
          cancelReason: trimmedReason || null,
          productionCompletionStatus: 'unconfirmed',
          updatedAt: now,
        };
        await requestAsPromise(periodsStore.put(updatedPeriod));
      }

      let session = null;
      if (period && period.sessionId) {
        const sessionsStore = transaction.objectStore(STORES.SESSIONS);
        session = await requestAsPromise(sessionsStore.get(period.sessionId));
        if (session) {
          await requestAsPromise(sessionsStore.put({
            ...session,
            status: 'closed',
            closedAt: now,
            updatedAt: now,
            revision: (session.revision || 0) + 1,
            lastMutation: {
              type: 'entry-cancelled',
              periodId: period.id,
              at: now,
            },
          }));
        }
      }

      const activePeriodId = await readMetaValue(transaction, ACTIVE_PERIOD_KEY);
      if (period && activePeriodId === period.id) {
        await putMetaValue(transaction, ACTIVE_PERIOD_KEY, null);
        await putMetaValue(transaction, ACTIVE_SESSION_KEY, null);
      }

      await appendTransition(transaction, {
        type: 'entry-cancelled',
        at: now,
        periodId: period ? period.id : null,
        orderNumber: entry.orderNumber,
        sessionId: period ? period.sessionId : null,
        scheduleEntryId: entry.scheduleEntryId,
        dayKey: entry.dayKey,
        businessDate: entry.businessDate,
        lineKey: entry.lineKey,
        fromStatus: period ? period.status : null,
        toStatus: 'cancelled',
        reason: trimmedReason || null,
        details: {
          preservedEvents: Boolean(session && session.current && session.current.sessionCount > 0),
        },
      });
      if (session) {
        await appendJournal(transaction, {
          type: 'entry-cancelled',
          sessionId: session.id,
          at: now,
          periodId: period.id,
          orderNumber: entry.orderNumber,
          reason: trimmedReason || null,
        });
      }

      return { entry: updatedEntry, period: updatedPeriod, duplicate: false };
    },
  );
}

export async function getPeriodContext(periodId) {
  if (typeof periodId !== 'string' || !periodId) {
    throw new StorageError('VALIDATION_FAILED', 'Période de contrôle manquante.');
  }
  await openDatabase();
  return withTransaction(
    [STORES.INSPECTION_PERIODS, STORES.SCHEDULE_ENTRIES, STORES.ORDERS, STORES.SESSIONS],
    'readonly',
    async (transaction) => {
      const period = await requestAsPromise(transaction.objectStore(STORES.INSPECTION_PERIODS).get(periodId));
      if (!period) return null;
      const entry = await requestAsPromise(
        transaction.objectStore(STORES.SCHEDULE_ENTRIES).get(period.scheduleEntryRecordId),
      );
      const order = await requestAsPromise(transaction.objectStore(STORES.ORDERS).get(period.orderNumber));
      const session = period.sessionId
        ? await requestAsPromise(transaction.objectStore(STORES.SESSIONS).get(period.sessionId))
        : null;
      return { period, entry: entry || null, order: order || null, session: session || null };
    },
  );
}

export async function listInspectionPeriods({ orderNumber = null } = {}) {
  await openDatabase();
  return withTransaction([STORES.INSPECTION_PERIODS], 'readonly', async (transaction) => {
    const periods =
      (await requestAsPromise(transaction.objectStore(STORES.INSPECTION_PERIODS).getAll())) || [];
    const filtered = orderNumber ? periods.filter((period) => period.orderNumber === orderNumber) : periods;
    return filtered.slice().sort((a, b) => {
      if (a.businessDate !== b.businessDate) return String(a.businessDate).localeCompare(String(b.businessDate));
      return String(a.createdAt).localeCompare(String(b.createdAt));
    });
  });
}

export async function listOrderTransitions({ orderNumber = null, periodId = null } = {}) {
  await openDatabase();
  return withTransaction([STORES.ORDER_TRANSITIONS], 'readonly', async (transaction) => {
    const transitions =
      (await requestAsPromise(transaction.objectStore(STORES.ORDER_TRANSITIONS).getAll())) || [];
    return transitions
      .filter((transition) => {
        if (orderNumber && transition.orderNumber !== orderNumber) return false;
        if (periodId && transition.periodId !== periodId) return false;
        return true;
      })
      .slice()
      .sort((a, b) => String(a.at).localeCompare(String(b.at)));
  });
}

export function describeScheduleError(error) {
  if (!error) return "L'opération de planification a échoué.";
  const code = error.code;
  const messages = {
    LINE_REQUIRED: "Configurez la chaîne de production du poste avant d'importer un planning.",
    INVALID_FORMAT: 'Ce fichier ne respecte pas le contrat de planning Study 4.',
    LINE_MISMATCH: 'Cette commande appartient à une autre chaîne de production.',
    PERIOD_CLOSED: 'Cette période de contrôle est clôturée.',
    ACTIVE_PERIOD_EXISTS: 'Une autre commande est déjà active sur ce poste.',
    ENTRY_CANCELLED: 'Cette commande planifiée est annulée.',
    SCHEDULE_ENTRY_NOT_FOUND: 'Entrée de planning introuvable.',
    PERIOD_NOT_FOUND: 'Période de contrôle introuvable.',
  };
  return messages[code] || error.message || "L'opération de planification a échoué.";
}

export function entryStatusLabel(code) {
  return ENTRY_STATUS_LABELS[code] || code;
}

export function planningDateAfter(businessDate) {
  return addDaysIso(businessDate, 1);
}

// Keep this list aligned with the schedule module constants used by the UI.
export const SCHEDULE_STATUS_LABELS = ENTRY_STATUS_LABELS;
