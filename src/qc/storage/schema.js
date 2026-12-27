export const DB_NAME = import.meta.env.VITE_QC_DB_NAME || 'alsico-qc';
export const DB_VERSION = 2;

export const STORES = {
  META: 'meta',
  ORDERS: 'orders',
  SESSIONS: 'sessions',
  EVENTS: 'events',
  PHOTOS: 'photos',
  JOURNAL: 'journal',
  SCHEDULE_SNAPSHOTS: 'scheduleSnapshots',
  SCHEDULE_DAYS: 'scheduleDays',
  SCHEDULE_ENTRIES: 'scheduleEntries',
  INSPECTION_PERIODS: 'inspectionPeriods',
  ORDER_TRANSITIONS: 'orderTransitions',
};

export const UNDO_LIMIT = 30;

// Reserved for the future synchronisation worker. No service toggles these values today.
export const SYNC_STATUS = {
  PENDING: 'pending',
  SYNCED: 'synced',
  FAILED: 'failed',
  NOT_APPLICABLE: 'not-applicable',
};

export const MIGRATIONS = [
  {
    version: 1,
    description: 'Initial schema: meta, orders, sessions, events, photos, journal',
    migrate(db) {
      db.createObjectStore(STORES.META, { keyPath: 'key' });

      const orders = db.createObjectStore(STORES.ORDERS, { keyPath: 'numeroOF' });
      orders.createIndex('by_statut', 'statut', { unique: false });

      const sessions = db.createObjectStore(STORES.SESSIONS, { keyPath: 'id' });
      sessions.createIndex('by_order', 'orderId', { unique: false });
      sessions.createIndex('by_status', 'status', { unique: false });

      const events = db.createObjectStore(STORES.EVENTS, { keyPath: 'id' });
      events.createIndex('by_action', 'actionId', { unique: true });
      events.createIndex('by_session', 'sessionId', { unique: false });
      events.createIndex('by_sync_status', 'syncStatus', { unique: false });
      events.createIndex('by_recorded', 'recordedAt', { unique: false });

      const photos = db.createObjectStore(STORES.PHOTOS, { keyPath: 'id' });
      photos.createIndex('by_session', 'sessionId', { unique: false });
      photos.createIndex('by_event', 'eventId', { unique: false });

      const journal = db.createObjectStore(STORES.JOURNAL, { keyPath: 'id' });
      journal.createIndex('by_session', 'sessionId', { unique: false });
      journal.createIndex('by_request', 'requestId', { unique: true });
      journal.createIndex('by_at', 'at', { unique: false });
    },
  },
  {
    version: 2,
    description:
      'Daily production scheduling: snapshots, days, entries, inspection periods and order transitions',
    migrate(db) {
      const snapshots = db.createObjectStore(STORES.SCHEDULE_SNAPSHOTS, { keyPath: 'versionId' });
      snapshots.createIndex('by_export_id', 'exportId', { unique: false });
      snapshots.createIndex('by_sequence', 'sequenceNumber', { unique: false });
      snapshots.createIndex('by_applied', 'appliedAt', { unique: false });

      const days = db.createObjectStore(STORES.SCHEDULE_DAYS, { keyPath: 'id' });
      days.createIndex('by_date', 'businessDate', { unique: false });
      days.createIndex('by_line_key', 'lineKey', { unique: false });
      days.createIndex('by_version', 'versionId', { unique: false });

      const entries = db.createObjectStore(STORES.SCHEDULE_ENTRIES, { keyPath: 'id' });
      entries.createIndex('by_entry_id', 'scheduleEntryId', { unique: false });
      entries.createIndex('by_day', 'dayKey', { unique: false });
      entries.createIndex('by_date', 'businessDate', { unique: false });
      entries.createIndex('by_line_key', 'lineKey', { unique: false });
      entries.createIndex('by_version', 'versionId', { unique: false });
      entries.createIndex('by_order', 'orderNumber', { unique: false });

      const periods = db.createObjectStore(STORES.INSPECTION_PERIODS, { keyPath: 'id' });
      periods.createIndex('by_entry_record', 'scheduleEntryRecordId', { unique: false });
      periods.createIndex('by_entry_id', 'scheduleEntryId', { unique: false });
      periods.createIndex('by_order', 'orderNumber', { unique: false });
      periods.createIndex('by_day', 'dayKey', { unique: false });
      periods.createIndex('by_date', 'businessDate', { unique: false });
      periods.createIndex('by_line_key', 'lineKey', { unique: false });
      periods.createIndex('by_session', 'sessionId', { unique: false });
      periods.createIndex('by_status', 'status', { unique: false });

      const transitions = db.createObjectStore(STORES.ORDER_TRANSITIONS, { keyPath: 'id' });
      transitions.createIndex('by_period', 'periodId', { unique: false });
      transitions.createIndex('by_order', 'orderNumber', { unique: false });
      transitions.createIndex('by_session', 'sessionId', { unique: false });
      transitions.createIndex('by_day', 'dayKey', { unique: false });
      transitions.createIndex('by_type', 'type', { unique: false });
      transitions.createIndex('by_at', 'at', { unique: false });
    },
  },
];

/**
 * Runs every migration newer than `oldVersion` up to `newVersion` inside the
 * versionchange transaction provided by IndexedDB.
 */
export function runMigrations(db, oldVersion, newVersion, transaction, migrations = MIGRATIONS) {
  const applied = [];
  const target = newVersion == null ? migrations[migrations.length - 1].version : newVersion;
  for (const migration of migrations) {
    if (migration.version > oldVersion && migration.version <= target) {
      migration.migrate(db, transaction);
      applied.push(migration.version);
    }
  }
  return applied;
}
