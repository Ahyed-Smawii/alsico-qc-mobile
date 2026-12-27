import { STORES } from '../storage/schema.js';
import { createId, openDatabase, requestAsPromise, withTransaction } from '../storage/database.js';
import { APP_CHANNEL } from '../config/appMetadata.js';
import {
  DATA_OWNERSHIP,
  DEFAULT_EXPORT_POLICY,
  EXPORT_PERMISSIONS,
  INTEGRATION_CONTRACT_VERSION,
  QUALITY_EXPORT_FORMAT,
  QUALITY_EXPORT_SCHEMA_VERSION,
  buildSourceApplication,
  normalizeExportPolicy,
} from './integrationContracts.js';
import { buildAnnulmentRecord, buildQualityEvent } from './qualityEventSchema.js';
import { buildQualitySession } from './qualitySessionSchema.js';

const MODES = ['firstPass', 'reinspection'];
const OUTCOMES = ['conforme', 'retouche', 'rejete'];
const DEMO_ORIGIN = 'demo-seed';

function isDemoRecord(event, session, order) {
  return (
    (event && event.origin === DEMO_ORIGIN) ||
    (session && session.origin === DEMO_ORIGIN) ||
    (order && order.origin === DEMO_ORIGIN)
  );
}

function emptyOutcomeCounts() {
  return { conforme: 0, retouche: 0, rejete: 0 };
}

function rate(numerator, denominator) {
  if (!denominator) return null;
  return Math.round((numerator / denominator) * 10000) / 10000;
}

function makeBucket(labelKey, label) {
  const bucket = {
    [labelKey]: label,
    inspected: 0,
    ...emptyOutcomeCounts(),
    firstPassInspected: 0,
    firstPassConforme: 0,
    firstPassQualityRate: null,
  };
  return bucket;
}

function finalizeBucket(bucket, labelKey) {
  const { [labelKey]: label, ...rest } = bucket;
  return {
    [labelKey]: label,
    inspected: rest.inspected,
    conforme: rest.conforme,
    retouche: rest.retouche,
    rejete: rest.rejete,
    qualityRate: rate(rest.conforme, rest.inspected),
    firstPassInspected: rest.firstPassInspected,
    firstPassConforme: rest.firstPassConforme,
    firstPassQualityRate: rate(rest.firstPassConforme, rest.firstPassInspected),
  };
}

function sortEvents(a, b) {
  const dateA = a.recordedAt || '';
  const dateB = b.recordedAt || '';
  if (dateA !== dateB) return dateA.localeCompare(dateB);
  if (a.sessionId !== b.sessionId) return a.sessionId.localeCompare(b.sessionId);
  return a.sequence - b.sequence;
}

/**
 * Pure builder: transforms local repository records into a versioned,
 * read-only quality export. The local database stays the source of truth.
 */
export function buildQualityExport({
  orders = [],
  sessions = [],
  events = [],
  journal = [],
  policy = DEFAULT_EXPORT_POLICY,
  scope = {},
  exportedAt = new Date().toISOString(),
  exportId = createId('exp'),
} = {}) {
  const normalizedPolicy = normalizeExportPolicy(policy);
  const orderFilter = Array.isArray(scope.orderNumbers) && scope.orderNumbers.length > 0
    ? new Set(scope.orderNumbers)
    : null;

  const orderMap = new Map(orders.map((order) => [order.numeroOF, order]));
  const sessionMap = new Map(sessions.map((session) => [session.id, session]));

  const annulmentByEvent = new Map();
  const orderedJournal = journal
    .filter((entry) => entry && entry.type === 'action-undone' && typeof entry.eventId === 'string' && entry.eventId)
    .slice()
    .sort((a, b) => String(a.at || '').localeCompare(String(b.at || '')));
  for (const entry of orderedJournal) {
    if (!annulmentByEvent.has(entry.eventId)) annulmentByEvent.set(entry.eventId, entry);
  }

  let demoEventsExcluded = 0;
  let demoRecordsDetected = false;
  const selectedSessions = [];
  for (const session of sessions) {
    const order = orderMap.get(session.orderId) || null;
    if ((session.origin === DEMO_ORIGIN) || (order && order.origin === DEMO_ORIGIN)) {
      demoRecordsDetected = true;
      continue;
    }
    if (orderFilter && !orderFilter.has(session.orderId)) continue;
    selectedSessions.push(session);
  }
  const includedSessionIds = new Set(selectedSessions.map((session) => session.id));

  const activeEvents = [];
  const annulledEvents = [];
  const activeBySession = new Map();
  const annulledBySession = new Map();
  let outOfScopeEvents = 0;

  for (const event of events) {
    if (!event || typeof event.id !== 'string') continue;
    const session = sessionMap.get(event.sessionId) || null;
    const order = orderMap.get(event.orderId) || null;
    if (isDemoRecord(event, session, order)) {
      demoEventsExcluded += 1;
      demoRecordsDetected = true;
      continue;
    }
    if (!includedSessionIds.has(event.sessionId)) {
      outOfScopeEvents += 1;
      continue;
    }
    const annulment = annulmentByEvent.get(event.id);
    if (annulment) {
      // Annuled events are never emitted as valid defects and never aggregated.
      annulledEvents.push(buildAnnulmentRecord({ journalEntry: annulment, event }));
      if (!annulledBySession.has(event.sessionId)) annulledBySession.set(event.sessionId, []);
      annulledBySession.get(event.sessionId).push(event.id);
      if (!activeBySession.has(event.sessionId)) activeBySession.set(event.sessionId, []);
      continue;
    }
    activeEvents.push(buildQualityEvent({ event, order, policy: normalizedPolicy }));
    if (!activeBySession.has(event.sessionId)) activeBySession.set(event.sessionId, []);
    activeBySession.get(event.sessionId).push(event.id);
  }

  activeEvents.sort(sortEvents);
  annulledEvents.sort((a, b) => String(a.annulledAt || '').localeCompare(String(b.annulledAt || '')) || a.eventId.localeCompare(b.eventId));

  const sessionRecords = selectedSessions
    .slice()
    .sort((a, b) => String(a.orderId || '').localeCompare(String(b.orderId || '')) || a.id.localeCompare(b.id))
    .map((session) =>
      buildQualitySession({
        session,
        order: orderMap.get(session.orderId) || null,
        activeEventIds: (activeBySession.get(session.id) || []).slice(),
        annulledEventIds: (annulledBySession.get(session.id) || []).slice(),
      }),
    );

  return {
    format: QUALITY_EXPORT_FORMAT,
    schemaVersion: QUALITY_EXPORT_SCHEMA_VERSION,
    contractVersion: INTEGRATION_CONTRACT_VERSION,
    exportId,
    exportedAt,
    sourceApplication: { ...buildSourceApplication(), channel: APP_CHANNEL },
    dataOwnership: DATA_OWNERSHIP,
    exportPermissions: EXPORT_PERMISSIONS,
    policy: normalizedPolicy,
    scope: {
      orderNumbers: orderFilter ? [...orderFilter].sort() : null,
      allLocallyStoredOrders: orderFilter === null,
      period: {
        from: null,
        to: null,
        note: 'Chaque événement porte recordedAt (ISO 8601 UTC) et eventLocalTime ; chaque session porte openedAt et updatedAt.',
      },
    },
    idempotency: {
      stableIdentifier: 'eventId',
      annulmentIdentifier: 'eventId',
      duplicateHandling:
        'Réimporter ou réexporter conserve les mêmes eventId. Un consommateur déduplique sur eventId et traite annulledEvents comme annulations définitives.',
      exportId,
    },
    exclusionSummary: {
      demoOriginAlwaysExcluded: true,
      demoRecordsDetected,
      demoEventsExcluded,
      outOfScopeEvents,
      photosExcluded: true,
      commentsExcluded: !normalizedPolicy.includeComments,
      operatorReferencesExcluded: !normalizedPolicy.includeOperatorReference,
      inspectorReferencesExcluded: !normalizedPolicy.includeInspectorReference,
    },
    recordCounts: {
      ordersIncluded: orderFilter
        ? orders.filter((order) => orderFilter.has(order.numeroOF) && order.origin !== DEMO_ORIGIN).length
        : orders.filter((order) => order.origin !== DEMO_ORIGIN).length,
      sessions: sessionRecords.length,
      activeEvents: activeEvents.length,
      annulledEvents: annulledEvents.length,
      rawEventsConsidered: events.length,
    },
    events: activeEvents,
    annulledEvents,
    sessions: sessionRecords,
    aggregates: buildAggregates(activeEvents, orderMap),
  };
}

function buildAggregates(activeEvents, orderMap) {
  const byOutcome = emptyOutcomeCounts();
  const byMode = {};
  for (const mode of MODES) byMode[mode] = emptyOutcomeCounts();
  const defects = new Map();
  const byLine = new Map();
  const byProduct = new Map();
  const byOrder = new Map();

  for (const event of activeEvents) {
    byOutcome[event.outcome] += 1;
    byMode[event.mode][event.outcome] += 1;

    const lineLabel = event.productionLine || 'Non renseignée';
    const productLabel = event.productReference || 'Non renseignée';
    const orderLabel = event.orderNumber || 'Non renseigné';
    if (!byLine.has(lineLabel)) byLine.set(lineLabel, makeBucket('productionLine', lineLabel));
    if (!byProduct.has(productLabel)) byProduct.set(productLabel, makeBucket('productReference', productLabel));
    if (!byOrder.has(orderLabel)) byOrder.set(orderLabel, makeBucket('orderNumber', orderLabel));

    for (const bucket of [byLine.get(lineLabel), byProduct.get(productLabel), byOrder.get(orderLabel)]) {
      bucket.inspected += 1;
      bucket[event.outcome] += 1;
      if (event.mode === 'firstPass') {
        bucket.firstPassInspected += 1;
        if (event.outcome === 'conforme') bucket.firstPassConforme += 1;
      }
    }

    if (event.outcome !== 'conforme') {
      for (const defectId of event.defectIds) {
        if (!defects.has(defectId)) {
          defects.set(defectId, {
            defectId,
            occurrences: 0,
            pieces: 0,
            byMode: {
              firstPass: { occurrences: 0, pieces: 0 },
              reinspection: { occurrences: 0, pieces: 0 },
            },
          });
        }
        const entry = defects.get(defectId);
        entry.occurrences += 1;
        entry.pieces += 1;
        entry.byMode[event.mode].occurrences += 1;
        entry.byMode[event.mode].pieces += 1;
      }
    }
  }

  const sortedBuckets = (map, labelKey) =>
    [...map.values()]
      .sort((a, b) => b.inspected - a.inspected || String(a[labelKey]).localeCompare(String(b[labelKey])))
      .map((bucket) => finalizeBucket(bucket, labelKey));

  const firstPass = byMode.firstPass;
  const firstPassInspected = firstPass.conforme + firstPass.retouche + firstPass.rejete;

  return {
    derived: true,
    derivedFrom: 'events actifs uniquement (annulations exclues, origine demonstration exclue)',
    totalInspected: activeEvents.length,
    byOutcome,
    byMode,
    qualityRate: {
      overall: rate(byOutcome.conforme, activeEvents.length),
      firstPass: rate(firstPass.conforme, firstPassInspected),
    },
    defects: [...defects.values()].sort(
      (a, b) => b.occurrences - a.occurrences || a.defectId.localeCompare(b.defectId),
    ),
    byProductionLine: sortedBuckets(byLine, 'productionLine'),
    byProduct: sortedBuckets(byProduct, 'productReference'),
    byOrder: sortedBuckets(byOrder, 'orderNumber'),
  };
}

/**
 * Reads the existing local IndexedDB in a single read-only transaction and
 * builds the export. No network call, no write, no secondary record store.
 */
export async function createQualityExport(options = {}) {
  await openDatabase();
  const raw = await withTransaction(
    [STORES.ORDERS, STORES.SESSIONS, STORES.EVENTS, STORES.JOURNAL],
    'readonly',
    async (transaction) => ({
      orders:
        (await requestAsPromise(transaction.objectStore(STORES.ORDERS).getAll())) || [],
      sessions:
        (await requestAsPromise(transaction.objectStore(STORES.SESSIONS).getAll())) || [],
      events:
        (await requestAsPromise(transaction.objectStore(STORES.EVENTS).getAll())) || [],
      journal:
        (await requestAsPromise(transaction.objectStore(STORES.JOURNAL).getAll())) || [],
    }),
  );
  return buildQualityExport({ ...raw, ...options });
}
