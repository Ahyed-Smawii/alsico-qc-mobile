import { STORES, SYNC_STATUS } from '../storage/schema.js';
import { requestAsPromise } from '../storage/database.js';
import { WORKSTATION_CONFIG_KEY } from '../config/workstationConfig.js';
import {
  QC_ORDER,
  QC_OTHER_ORDERS,
  QC_USER,
  createDemoInitialSession,
} from './demoFixture.js';

export const DEMO_ACTIVE_SESSION_ID = `session-${QC_ORDER.numeroOF}`;

export async function seedDemoDatabase(transaction, { seedVersion }) {
  const metaStore = transaction.objectStore(STORES.META);
  const sessionsStore = transaction.objectStore(STORES.SESSIONS);
  const seedMeta = await requestAsPromise(metaStore.get('seed'));
  if (seedMeta && seedMeta.version >= seedVersion) {
    return { seeded: false };
  }

  const existingSessions = await requestAsPromise(sessionsStore.count());
  const now = new Date().toISOString();
  if (existingSessions > 0) {
    await requestAsPromise(
      metaStore.put({
        key: 'seed',
        version: seedVersion,
        seededAt: now,
        adoptedExisting: true,
      }),
    );
    return { seeded: false };
  }

  const ordersStore = transaction.objectStore(STORES.ORDERS);
  for (const order of [QC_ORDER, ...QC_OTHER_ORDERS]) {
    const existing = await requestAsPromise(ordersStore.get(order.numeroOF));
    if (!existing) {
      await requestAsPromise(
        ordersStore.put({ ...order, createdAt: now, updatedAt: now, origin: 'demo-seed' }),
      );
    }
  }

  const initial = createDemoInitialSession();
  const session = {
    id: DEMO_ACTIVE_SESSION_ID,
    orderId: QC_ORDER.numeroOF,
    status: 'active',
    createdAt: now,
    updatedAt: now,
    revision: 0,
    current: initial.current,
    past: initial.past,
    origin: 'demo-seed',
    clockMode: 'demo',
    schemaVersion: 1,
  };
  await requestAsPromise(sessionsStore.put(session));

  const eventsStore = transaction.objectStore(STORES.EVENTS);
  for (const event of initial.current.events) {
    await requestAsPromise(
      eventsStore.put({
        ...event,
        actionId: event.id,
        locationIds: [],
        photoId: null,
        sessionId: session.id,
        orderId: QC_ORDER.numeroOF,
        recordedAt: now,
        origin: 'demo-seed',
        syncStatus: SYNC_STATUS.NOT_APPLICABLE,
        syncAttempts: 0,
        syncError: null,
        lastSyncAttemptAt: null,
      }),
    );
  }

  const journalStore = transaction.objectStore(STORES.JOURNAL);
  await requestAsPromise(
    journalStore.put({
      id: 'jnl-seed',
      type: 'session-seeded',
      sessionId: session.id,
      eventId: null,
      at: now,
      seedVersion,
    }),
  );

  await requestAsPromise(metaStore.put({ key: 'seed', version: seedVersion, seededAt: now }));
  await requestAsPromise(metaStore.put({ key: 'activeSessionId', value: session.id }));
  await requestAsPromise(
    metaStore.put({
      key: WORKSTATION_CONFIG_KEY,
      value: {
        ligne: QC_ORDER.ligne,
        inspecteurRef: QC_USER.name,
        langue: 'fr',
        updatedAt: now,
      },
    }),
  );

  return { seeded: true };
}
