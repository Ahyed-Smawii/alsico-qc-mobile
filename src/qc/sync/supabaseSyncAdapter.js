import { STORES, SYNC_STATUS } from '../storage/schema.js';
import { openDatabase, requestAsPromise, withTransaction } from '../storage/database.js';
import { applySchedulePackage, getScheduleOverview } from '../storage/scheduleRepository.js';
import { loadWorkstationConfig } from '../storage/workstationRepository.js';
import { getSupabaseClient } from './supabaseClient.js';
import {
  DEMO_ORIGIN,
  sanitizeQcEventForCloud,
  sanitizeQcAnnulmentForCloud,
} from './qcSyncSanitizer.js';

export { sanitizeQcEventForCloud, sanitizeQcAnnulmentForCloud };

/**
 * QC Mobile Offline-First Synchronization Module (Phase 4 — Audited).
 *
 * Scope (per approved decision):
 * - Pushes ONLY `qc_events` and `qc_annulments` (+ minimal parent `qc_orders` / `qc_sessions`
 *   headers required by PostgreSQL foreign keys).
 * - Does NOT synchronize schedules in this phase.
 * - Does NOT upload photos, comments, operatorReference, inspectorReference, or demo-seed rows.
 * - Never reports SYNC_OK if any order, session, event, annulment, or receipt write failed.
 */

export async function getPendingSyncSummary() {
  await openDatabase();
  return withTransaction([STORES.SESSIONS, STORES.EVENTS, STORES.JOURNAL], 'readonly', async (tx) => {
    const sessions = (await requestAsPromise(tx.objectStore(STORES.SESSIONS).getAll())) || [];
    const events = (await requestAsPromise(tx.objectStore(STORES.EVENTS).getAll())) || [];
    const journal = (await requestAsPromise(tx.objectStore(STORES.JOURNAL).getAll())) || [];
    const sessionMap = new Map(sessions.map((s) => [s.id, s]));
    const eventMap = new Map(events.map((e) => [e.id, e]));

    const pendingEvents = events.filter(
      (e) =>
        e.origin !== DEMO_ORIGIN &&
        sessionMap.get(e.sessionId)?.origin !== DEMO_ORIGIN &&
        e.syncStatus !== SYNC_STATUS.SYNCED,
    );
    const pendingAnnulments = journal.filter(
      (j) =>
        j.type === 'action-undone' &&
        j.origin !== DEMO_ORIGIN &&
        eventMap.get(j.eventId)?.origin !== DEMO_ORIGIN &&
        sessionMap.get(j.sessionId)?.origin !== DEMO_ORIGIN &&
        j.syncStatus !== SYNC_STATUS.SYNCED,
    );
    return {
      pendingEventsCount: pendingEvents.length,
      pendingAnnulmentsCount: pendingAnnulments.length,
      totalPending: pendingEvents.length + pendingAnnulments.length,
    };
  });
}

async function markLocalSyncStatuses({
  syncedEventIds = [],
  failedEventIds = [],
  syncedJournalIds = [],
  failedJournalIds = [],
}) {
  if (
    !syncedEventIds.length &&
    !failedEventIds.length &&
    !syncedJournalIds.length &&
    !failedJournalIds.length
  ) {
    return;
  }
  await openDatabase();
  return withTransaction([STORES.EVENTS, STORES.JOURNAL], 'readwrite', async (tx) => {
    const eventsStore = tx.objectStore(STORES.EVENTS);
    const journalStore = tx.objectStore(STORES.JOURNAL);

    for (const id of syncedEventIds) {
      const rec = await requestAsPromise(eventsStore.get(id));
      if (rec) await requestAsPromise(eventsStore.put({ ...rec, syncStatus: SYNC_STATUS.SYNCED }));
    }
    for (const id of failedEventIds) {
      const rec = await requestAsPromise(eventsStore.get(id));
      if (rec && rec.syncStatus !== SYNC_STATUS.SYNCED) {
        await requestAsPromise(eventsStore.put({ ...rec, syncStatus: SYNC_STATUS.FAILED }));
      }
    }
    for (const id of syncedJournalIds) {
      const rec = await requestAsPromise(journalStore.get(id));
      if (rec) await requestAsPromise(journalStore.put({ ...rec, syncStatus: SYNC_STATUS.SYNCED }));
    }
    for (const id of failedJournalIds) {
      const rec = await requestAsPromise(journalStore.get(id));
      if (rec && rec.syncStatus !== SYNC_STATUS.SYNCED) {
        await requestAsPromise(journalStore.put({ ...rec, syncStatus: SYNC_STATUS.FAILED }));
      }
    }
  });
}

/**
 * Pushes pending local QC events and annulments idempotently to Supabase.
 * Safe to call repeatedly: retries use `ignoreDuplicates: true` on `event_id`.
 */
export async function syncQcEventsAndAnnulments({ client = getSupabaseClient() } = {}) {
  if (!client) {
    return {
      ok: false,
      code: 'SYNC_NOT_CONFIGURED',
      message: 'Supabase non configuré — fonctionnement hors ligne local uniquement.',
      stats: { eventsSynced: 0, annulmentsSynced: 0, failed: 0, failedOrders: 0, failedSessions: 0, failedReceipts: 0 },
    };
  }

  const { data: sessionData } = await client.auth.getSession();
  const user = sessionData?.session?.user || null;
  if (!user) {
    return {
      ok: false,
      code: 'AUTH_REQUIRED',
      message: 'Connexion requise pour synchroniser vers Supabase.',
      stats: { eventsSynced: 0, annulmentsSynced: 0, failed: 0, failedOrders: 0, failedSessions: 0, failedReceipts: 0 },
    };
  }

  await openDatabase();
  const snapshot = await withTransaction(
    [STORES.ORDERS, STORES.SESSIONS, STORES.EVENTS, STORES.JOURNAL],
    'readonly',
    async (tx) => ({
      orders: (await requestAsPromise(tx.objectStore(STORES.ORDERS).getAll())) || [],
      sessions: (await requestAsPromise(tx.objectStore(STORES.SESSIONS).getAll())) || [],
      events: (await requestAsPromise(tx.objectStore(STORES.EVENTS).getAll())) || [],
      journal: (await requestAsPromise(tx.objectStore(STORES.JOURNAL).getAll())) || [],
    }),
  );

  const orderMap = new Map(snapshot.orders.map((o) => [o.numeroOF, o]));
  const sessionMap = new Map(snapshot.sessions.map((s) => [s.id, s]));
  const eventMap = new Map(snapshot.events.map((e) => [e.id, e]));

  const pendingEvents = snapshot.events.filter(
    (e) =>
      e.origin !== DEMO_ORIGIN &&
      sessionMap.get(e.sessionId)?.origin !== DEMO_ORIGIN &&
      orderMap.get(e.orderId)?.origin !== DEMO_ORIGIN &&
      e.syncStatus !== SYNC_STATUS.SYNCED,
  );
  const pendingAnnulments = snapshot.journal.filter(
    (j) =>
      j.type === 'action-undone' &&
      j.origin !== DEMO_ORIGIN &&
      eventMap.get(j.eventId)?.origin !== DEMO_ORIGIN &&
      sessionMap.get(j.sessionId)?.origin !== DEMO_ORIGIN &&
      j.syncStatus !== SYNC_STATUS.SYNCED,
  );

  if (pendingEvents.length === 0 && pendingAnnulments.length === 0) {
    return {
      ok: true,
      code: 'UP_TO_DATE',
      message: 'Tout est déjà synchronisé.',
      stats: { eventsSynced: 0, annulmentsSynced: 0, failed: 0, failedOrders: 0, failedSessions: 0, failedReceipts: 0 },
    };
  }

  const syncedEventIds = [];
  const failedEventIds = [];
  const syncedJournalIds = [];
  const failedJournalIds = [];
  let failedOrders = 0;
  let failedSessions = 0;
  let failedReceipts = 0;

  // 1. Ensure parent orders & sessions exist for pending events (FK integrity)
  const failedOrderSet = new Set();
  const failedSessionSet = new Set();
  const neededOrderIds = new Set(pendingEvents.map((e) => e.orderId).filter(Boolean));
  const neededSessionIds = new Set(pendingEvents.map((e) => e.sessionId).filter(Boolean));

  for (const orderNo of neededOrderIds) {
    const o = orderMap.get(orderNo);
    if (!o || o.origin === DEMO_ORIGIN) continue;
    const { error } = await client.from('qc_orders').upsert(
      {
        order_number: o.numeroOF,
        product_reference: o.referenceProduit || 'NON-RENSEIGNEE',
        product_designation: o.designation || null,
        production_line: o.ligne || 'NON-RENSEIGNEE',
        planned_quantity: Number.isInteger(o.quantitePlanifiee) ? o.quantitePlanifiee : null,
        status: 'active',
        origin: 'demo-manual',
        is_demo_data: true,
        submitted_by: user.id,
      },
      { onConflict: 'order_number', ignoreDuplicates: true },
    );
    if (error) {
      failedOrders += 1;
      failedOrderSet.add(orderNo);
    }
  }

  for (const sessId of neededSessionIds) {
    const s = sessionMap.get(sessId);
    if (!s || s.origin === DEMO_ORIGIN) continue;
    if (s.orderId && failedOrderSet.has(s.orderId)) {
      failedSessions += 1;
      failedSessionSet.add(sessId);
      continue;
    }
    const o = orderMap.get(s.orderId);
    const { error } = await client.from('qc_sessions').upsert(
      {
        session_id: s.id,
        order_number: s.orderId || null,
        product_reference: o?.referenceProduit || null,
        production_line: o?.ligne || null,
        session_status: s.status === 'closed' ? 'closed' : 'active',
        origin: 'demo-manual',
        opened_at: s.createdAt || null,
        session_updated_at: s.updatedAt || null,
        revision: Number.isInteger(s.revision) ? s.revision : 0,
        is_demo_data: true,
        submitted_by: user.id,
      },
      { onConflict: 'session_id', ignoreDuplicates: true },
    );
    if (error) {
      failedSessions += 1;
      failedSessionSet.add(sessId);
    }
  }

  // 2. Push raw events idempotently (append-only, never duplicated on retry)
  for (const ev of pendingEvents) {
    if (failedSessionSet.has(ev.sessionId) || (ev.orderId && failedOrderSet.has(ev.orderId))) {
      failedEventIds.push(ev.id);
      continue;
    }
    const payload = sanitizeQcEventForCloud(ev, orderMap.get(ev.orderId), sessionMap.get(ev.sessionId));
    if (!payload) continue;
    const { error } = await client
      .from('qc_events')
      .upsert({ ...payload, submitted_by: user.id }, { onConflict: 'event_id', ignoreDuplicates: true });

    if (error) {
      failedEventIds.push(ev.id);
    } else {
      syncedEventIds.push(ev.id);
      const { error: recErr } = await client.from('sync_receipts').upsert(
        {
          idempotency_key: `alsico-qc::qc-event::${ev.id}`,
          source_app_id: 'alsico-qc',
          entity_type: 'qc-event',
          entity_key: ev.id,
          local_revision: 1,
          outcome: 'accepted',
          contract_version: '1.0.0',
          is_demo_data: true,
          submitted_by: user.id,
        },
        { onConflict: 'idempotency_key', ignoreDuplicates: true },
      );
      if (recErr) failedReceipts += 1;
    }
  }

  // 3. Push authoritative annulments (append-only, never mutates qc_events)
  for (const jnl of pendingAnnulments) {
    const payload = sanitizeQcAnnulmentForCloud(
      jnl,
      eventMap.get(jnl.eventId),
      sessionMap.get(jnl.sessionId),
    );
    if (!payload) continue;
    const { error } = await client
      .from('qc_annulments')
      .upsert({ ...payload, submitted_by: user.id }, { onConflict: 'event_id', ignoreDuplicates: true });

    if (error) {
      failedJournalIds.push(jnl.id);
    } else {
      syncedJournalIds.push(jnl.id);
      const { error: recErr } = await client.from('sync_receipts').upsert(
        {
          idempotency_key: `alsico-qc::qc-annulment::${jnl.eventId}`,
          source_app_id: 'alsico-qc',
          entity_type: 'qc-annulment',
          entity_key: jnl.eventId,
          local_revision: 1,
          outcome: 'accepted',
          contract_version: '1.0.0',
          is_demo_data: true,
          submitted_by: user.id,
        },
        { onConflict: 'idempotency_key', ignoreDuplicates: true },
      );
      if (recErr) failedReceipts += 1;
    }
  }

  await markLocalSyncStatuses({
    syncedEventIds,
    failedEventIds,
    syncedJournalIds,
    failedJournalIds,
  });

  const totalFailed = failedEventIds.length + failedJournalIds.length;
  const allOk = totalFailed === 0 && failedOrders === 0 && failedSessions === 0 && failedReceipts === 0;

  return {
    ok: allOk,
    code: allOk ? 'SYNC_OK' : 'SYNC_PARTIAL',
    message: allOk
      ? `${syncedEventIds.length} événement(s) et ${syncedJournalIds.length} annulation(s) synchronisé(s).`
      : `${syncedEventIds.length} évt / ${syncedJournalIds.length} ann. synchronisé(s), ${totalFailed} échec(s) (reçus en échec : ${failedReceipts}). Nouvel essai requis.`,
    stats: {
      eventsSynced: syncedEventIds.length,
      annulmentsSynced: syncedJournalIds.length,
      failed: totalFailed,
      failedOrders,
      failedSessions,
      failedReceipts,
    },
  };
}

/**
 * Pulls the latest `published` schedule version + entries from Supabase and applies it
 * idempotently using QC Mobile's existing `applySchedulePackage()` contract validator.
 * Dispatches `alsico-qc-schedule-updated` so the UI refreshes immediately.
 */
export async function pullLatestScheduleFromSupabase({ client = getSupabaseClient() } = {}) {
  if (!client) {
    return { ok: false, code: 'SYNC_NOT_CONFIGURED', updated: false, message: 'Supabase non configuré.' };
  }
  const { data: sessionData } = await client.auth.getSession();
  if (!sessionData?.session?.user) {
    return { ok: false, code: 'AUTH_REQUIRED', updated: false, message: 'Connexion requise.' };
  }

  const { data: latestVer, error: verErr } = await client
    .from('schedule_versions')
    .select('*')
    .eq('status', 'published')
    .order('sequence_number', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (verErr) {
    return { ok: false, code: 'SUPABASE_READ_ERROR', updated: false, message: verErr.message };
  }
  if (!latestVer) {
    return { ok: true, code: 'NO_REMOTE_SCHEDULE', updated: false, message: 'Aucun planning publié sur Supabase.' };
  }

  const workstation = await loadWorkstationConfig().catch(() => null);
  const overview = await getScheduleOverview({
    line: (workstation && workstation.ligne) || '',
    businessDate: null,
  }).catch(() => ({ activeSchedule: null }));

  if (overview?.activeSchedule?.versionId === latestVer.version_id) {
    return {
      ok: true,
      code: 'SCHEDULE_UP_TO_DATE',
      updated: false,
      versionId: latestVer.version_id,
      revisionLabel: latestVer.revision_label,
      message: `Planning ${latestVer.revision_label} déjà actif.`,
    };
  }

  const { data: entries, error: entErr } = await client
    .from('schedule_entries')
    .select('*')
    .eq('version_id', latestVer.version_id)
    .order('business_date', { ascending: true })
    .order('sequence_in_day', { ascending: true });

  if (entErr) {
    return { ok: false, code: 'SUPABASE_READ_ERROR', updated: false, message: entErr.message };
  }
  if (!entries || entries.length === 0) {
    return { ok: true, code: 'EMPTY_REMOTE_SCHEDULE', updated: false, message: 'Planning distant vide.' };
  }

  const normalizedEntries = entries
    .filter((e) => e.business_date && e.production_line && e.order_number && Number.isInteger(e.daily_scheduled_quantity) && e.daily_scheduled_quantity >= 1)
    .map((e, idx) => ({
      schemaVersion: '1.0.0',
      recordType: 'production-schedule-entry',
      scheduleEntryId: String(e.schedule_entry_id),
      businessDate: e.business_date,
      productionLine: e.production_line,
      productionLineRaw: e.production_line,
      orderNumber: e.order_number,
      productReference: e.product_reference || null,
      productDesignation: e.product_designation || null,
      dailyScheduledQuantity: e.daily_scheduled_quantity,
      totalOrderQuantity: Number.isInteger(e.total_order_quantity) && e.total_order_quantity >= 1 ? e.total_order_quantity : null,
      sequenceInDay: Number.isInteger(e.sequence_in_day) && e.sequence_in_day >= 1 ? e.sequence_in_day : idx + 1,
      shift: e.shift || null,
      entryStatus: 'active',
      sourceRowNumber: Number.isInteger(e.source_row_number) && e.source_row_number >= 1 ? e.source_row_number : idx + 2,
      sourceExtras: e.source_extras || null,
    }));

  if (normalizedEntries.length === 0) {
    return { ok: true, code: 'NO_VALID_ENTRIES', updated: false, message: 'Aucune ligne valide dans le planning distant.' };
  }

  const targetLine =
    (workstation && workstation.ligne && String(workstation.ligne).trim()) ||
    normalizedEntries[0].productionLine;

  const pkg = {
    format: 'alsico-study4-schedule-export',
    schemaVersion: '1.0.0',
    contractVersion: '1.0.0',
    contractStatus: 'provisional-pending-alsico-signoff',
    exportId: `supa-sched-${latestVer.version_id}`,
    exportedAt: latestVer.updated_at || latestVer.created_at || new Date().toISOString(),
    sourceApplication: {
      id: 'alsico-study4-dashboard',
      name: 'ALSICO Study 4 Dashboard',
      version: '0.2.0',
    },
    scheduleVersion: {
      versionId: latestVer.version_id,
      revisionLabel: latestVer.revision_label,
      sequenceNumber: latestVer.sequence_number,
      status: 'published',
      supersedesVersionId: latestVer.supersedes_version_id || null,
      restoredFromVersionId: latestVer.restored_from_version_id || null,
      revisionReason: latestVer.revision_reason || '',
      coveredDateRange: {
        from: latestVer.covered_from || null,
        to: latestVer.covered_to || null,
      },
      createdAt: latestVer.created_at || new Date().toISOString(),
    },
    sourceProvenance: {
      sourceSystem: latestVer.source_system || 'supabase-study4-sync',
      fileName: latestVer.source_file_name || `${latestVer.revision_label}.json`,
      fileType: 'supabase-sync',
      fileSha256: latestVer.source_file_sha256 || null,
      importedAt: latestVer.created_at || new Date().toISOString(),
    },
    idempotency: {
      stableVersionKey: 'versionId',
      stableEntryKey: 'scheduleEntryId',
      compositeBusinessKey: ['businessDate', 'productionLine', 'orderNumber', 'shift', 'sequenceInDay'],
    },
    recordCounts: {
      entries: normalizedEntries.length,
      distinctOrders: new Set(normalizedEntries.map((e) => e.orderNumber)).size,
      distinctLines: new Set(normalizedEntries.map((e) => e.productionLine)).size,
    },
    entries: normalizedEntries,
  };

  try {
    const applied = await applySchedulePackage(pkg, { line: targetLine });
    if (!applied.duplicate && typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('alsico-qc-schedule-updated', {
          detail: {
            versionId: latestVer.version_id,
            revisionLabel: latestVer.revision_label,
            entriesCreated: applied.entriesCreated || 0,
            line: targetLine,
          },
        }),
      );
    }
    return {
      ok: true,
      code: applied.duplicate ? 'SCHEDULE_UP_TO_DATE' : 'SCHEDULE_UPDATED',
      updated: !applied.duplicate,
      versionId: latestVer.version_id,
      revisionLabel: latestVer.revision_label,
      entriesCount: normalizedEntries.length,
      message: applied.duplicate
        ? `Planning ${latestVer.revision_label} déjà synchronisé.`
        : `Planning ${latestVer.revision_label} reçu automatiquement depuis Étude 4 (${normalizedEntries.length} lignes).`,
    };
  } catch (err) {
    return {
      ok: false,
      code: err.code || 'SCHEDULE_APPLY_ERROR',
      updated: false,
      message: `Planning distant non appliqué : ${err.message}`,
    };
  }
}

/**
 * Subscribes to Realtime changes on `schedule_versions` so QC Mobile updates immediately
 * when Study 4 publishes a new planning version.
 */
export function subscribeToScheduleRealtime({ onChange, client = getSupabaseClient() }) {
  if (!client || typeof onChange !== 'function') return () => {};
  const channel = client
    .channel('qc-mobile-schedule-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'schedule_versions' }, () => onChange())
    .subscribe();
  return () => {
    client.removeChannel(channel);
  };
}
