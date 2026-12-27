import { STORES } from './schema.js';
import { StorageError, openDatabase, requestAsPromise, withTransaction } from './database.js';
import { seedDemoDatabase } from '@qc-demo-seed';
import { loadGarmentAssignments } from './garmentRepository.js';
import { loadWorkstationConfig } from './workstationRepository.js';

export const SEED_VERSION = 1;

/**
 * Demo/test builds seed the demonstration fixture once through the
 * @qc-demo-seed alias. Production builds alias to a stub: the database starts
 * with zero order, session, event, photo or journal record.
 */
export async function bootstrapStorage() {
  await openDatabase();
  return withTransaction(
    [STORES.META, STORES.ORDERS, STORES.SESSIONS, STORES.EVENTS, STORES.JOURNAL],
    'readwrite',
    async (transaction) => seedDemoDatabase(transaction, { seedVersion: SEED_VERSION }),
  );
}

export async function getActiveSessionId() {
  await openDatabase();
  return withTransaction([STORES.META], 'readonly', async (transaction) => {
    const record = await requestAsPromise(
      transaction.objectStore(STORES.META).get('activeSessionId'),
    );
    return record && typeof record.value === 'string' && record.value ? record.value : null;
  });
}

export async function loadInspectionState(sessionId = null) {
  await openDatabase();
  return withTransaction(
    [
      STORES.META,
      STORES.ORDERS,
      STORES.SESSIONS,
      STORES.INSPECTION_PERIODS,
      STORES.SCHEDULE_ENTRIES,
    ],
    'readonly',
    async (transaction) => {
      const orders =
        (await requestAsPromise(transaction.objectStore(STORES.ORDERS).getAll())) || [];
      const explicit = typeof sessionId === 'string' && sessionId.length > 0;
      let targetId = sessionId;
      if (!explicit) {
        const metaRecord = await requestAsPromise(
          transaction.objectStore(STORES.META).get('activeSessionId'),
        );
        targetId =
          metaRecord && typeof metaRecord.value === 'string' && metaRecord.value
            ? metaRecord.value
            : null;
      }
      if (!targetId) {
        return {
          session: null,
          order: null,
          otherOrders: orders,
          period: null,
          scheduleEntry: null,
        };
      }
      const session = await requestAsPromise(
        transaction.objectStore(STORES.SESSIONS).get(targetId),
      );
      if (!session) {
        if (explicit) {
          throw new StorageError('SESSION_NOT_FOUND', 'Session locale introuvable.');
        }
        return {
          session: null,
          order: null,
          otherOrders: orders,
          period: null,
          scheduleEntry: null,
        };
      }

      let period = null;
      let scheduleEntry = null;
      if (session.periodId) {
        period =
          (await requestAsPromise(
            transaction.objectStore(STORES.INSPECTION_PERIODS).get(session.periodId),
          )) || null;
        if (period && period.scheduleEntryRecordId) {
          scheduleEntry =
            (await requestAsPromise(
              transaction.objectStore(STORES.SCHEDULE_ENTRIES).get(period.scheduleEntryRecordId),
            )) || null;
        }
      }

      let order = orders.find((item) => item.numeroOF === session.orderId);
      if (!order && scheduleEntry) {
        order = {
          numeroOF: session.orderId,
          referenceProduit: scheduleEntry.productReference || '',
          designation: scheduleEntry.productDesignation || '',
          ligne: scheduleEntry.productionLine,
          operateur: '—',
          inspectrice: '',
          dateInspection: scheduleEntry.businessDate,
          quantitePlanifiee:
            scheduleEntry.totalOrderQuantity ?? scheduleEntry.dailyScheduledQuantity,
          totalOrderQuantity: scheduleEntry.totalOrderQuantity ?? null,
          dailyScheduledQuantity: scheduleEntry.dailyScheduledQuantity,
          statut: 'Actif',
          origin: 'schedule-import',
        };
      }
      if (!order) {
        throw new StorageError('ORDER_NOT_FOUND', 'Ordre de production local introuvable.');
      }
      const otherOrders = orders.filter((item) => item.numeroOF !== order.numeroOF);
      return { session, order, otherOrders, period, scheduleEntry };
    },
  );
}

export async function initializeStorage() {
  const { seeded } = await bootstrapStorage();
  const state = await loadInspectionState();
  const garmentAssignments = await loadGarmentAssignments();
  const workstation = await loadWorkstationConfig();
  return { ...state, seeded, garmentAssignments, workstation };
}

export async function getSession(sessionId = null) {
  const targetId = sessionId || (await getActiveSessionId());
  if (!targetId) return null;
  await openDatabase();
  return withTransaction([STORES.SESSIONS], 'readonly', async (transaction) => {
    const session = await requestAsPromise(transaction.objectStore(STORES.SESSIONS).get(targetId));
    return session || null;
  });
}

export async function listSessions() {
  await openDatabase();
  return withTransaction([STORES.SESSIONS], 'readonly', async (transaction) => {
    const sessions = await requestAsPromise(transaction.objectStore(STORES.SESSIONS).getAll());
    return sessions || [];
  });
}

export async function listOrders() {
  await openDatabase();
  return withTransaction([STORES.ORDERS], 'readonly', async (transaction) => {
    const orders = await requestAsPromise(transaction.objectStore(STORES.ORDERS).getAll());
    return orders || [];
  });
}
