export const DEMO_ORIGIN = 'demo-seed';

/**
 * Pure cloud sanitizer for QC Mobile (no IndexedDB / Vite env dependencies).
 * Enforces privacy & demo-seed rules before sending to Supabase:
 * - Excludes demo-seed records (checking event, order, and session origins).
 * - Strips photos, comments, operatorReference, inspectorReference.
 * - Preserves canonical `event_id`, `mode`, `outcome`, `defect_ids`, `location_ids`.
 */
export function sanitizeQcEventForCloud(event, order, session = null) {
  if (!event || typeof event.id !== 'string' || !event.id) return null;
  if (
    event.origin === DEMO_ORIGIN ||
    (order && order.origin === DEMO_ORIGIN) ||
    (session && session.origin === DEMO_ORIGIN)
  ) {
    return null;
  }
  return {
    event_id: event.id,
    session_id: event.sessionId,
    order_number: event.orderId || null,
    product_reference: order?.referenceProduit || null,
    product_designation: order?.designation || null,
    production_line: order?.ligne || null,
    sequence: event.sequence,
    mode: event.mode,
    outcome: event.outcome,
    defect_ids: Array.isArray(event.defectIds) ? event.defectIds : [],
    location_ids: Array.isArray(event.locationIds) ? event.locationIds : [],
    correction_status: 'active',
    recorded_at: event.recordedAt,
    event_local_time:
      typeof event.time === 'string' && /^\d{2}:\d{2}$/.test(event.time) ? event.time : null,
    photo_attached: Boolean(event.photoAttached || event.photoId),
    source_schema_version: '1.0.0',
    source_app_id: 'alsico-qc',
    origin: 'demo-manual',
    is_demo_data: true,
  };
}

export function sanitizeQcAnnulmentForCloud(journalEntry, event, session = null) {
  if (!journalEntry || journalEntry.type !== 'action-undone' || !journalEntry.eventId) return null;
  if (
    journalEntry.origin === DEMO_ORIGIN ||
    (event && event.origin === DEMO_ORIGIN) ||
    (session && session.origin === DEMO_ORIGIN)
  ) {
    return null;
  }
  return {
    event_id: journalEntry.eventId,
    annulment_reference: journalEntry.id,
    session_id: journalEntry.sessionId,
    order_number: event?.orderId || null,
    sequence: Number.isInteger(journalEntry.sequence) ? journalEntry.sequence : null,
    annulled_at: journalEntry.at || new Date().toISOString(),
    reason: 'undo',
    source_schema_version: '1.0.0',
    is_demo_data: true,
  };
}
