# ALSICO QC — Local Database Schema (IndexedDB v1–v2)

Database name: `alsico-qc` — schema version: `2` (V2 daily scheduling addendum in §7) — defined in `src/qc/storage/schema.js`. Sections 1–6 document the v1 baseline and V1.6 conventions, preserved by the v2 migration.

## 1. Object stores

| Store | Key path | Purpose |
| --- | --- | --- |
| `meta` | `key` | Schema/seed markers, the active session pointer and the local `garmentAssignments` configuration record. |
| `orders` | `numeroOF` | Production orders (active order + other demo orders). |
| `sessions` | `id` | Inspection session snapshot, counters, undo stack and revision. |
| `events` | `id` | Append-only log of inspection events (one per recorded piece). |
| `photos` | `id` | Photograph records containing the Blob itself. |
| `journal` | `id` | Append-only log of session mutations (seed, record, undo). |

### Indexes (created in migration v1)

| Store | Index | Key | Unique | Use |
| --- | --- | --- | --- | --- |
| `orders` | `by_statut` | `statut` | no | Filtering orders by status. |
| `sessions` | `by_order` | `orderId` | no | Sessions of an order. |
| `sessions` | `by_status` | `status` | no | Active sessions. |
| `events` | `by_action` | `actionId` | **yes** | Idempotency / duplicate prevention. |
| `events` | `by_session` | `sessionId` | no | List session events. |
| `events` | `by_sync_status` | `syncStatus` | no | Future sync queue (`pending`, `failed`…). |
| `events` | `by_recorded` | `recordedAt` | no | Chronological audit queries. |
| `photos` | `by_session` | `sessionId` | no | Photos of a session. |
| `photos` | `by_event` | `eventId` | no | Photo attached to an event. |
| `journal` | `by_session` | `sessionId` | no | Session journal. |
| `journal` | `by_request` | `requestId` | **yes** | Idempotent undo retries. |
| `journal` | `by_at` | `at` | no | Journal ordering. |

## 2. Record shapes

### `meta`
```js
// Schema marker (written by onupgradeneeded)
{ key: 'schema', value: { version: 1, appliedMigrations: [1], upgradedAt: ISOString } }
// Seed marker (written once by bootstrapStorage)
{ key: 'seed', version: 1, seededAt: ISOString, adoptedExisting?: true }
// Active session pointer
{ key: 'activeSessionId', value: 'session-OF-2026-45821' }
// Garment illustration assignments (V1.3 — written only on manual selection; absent initially)
{
  key: 'garmentAssignments',
  value: {
    assignments: { 'BL-MEWA-240-NV': 'veste-face-dos-annotee' }, // reference -> catalogue id
    updatedAt: ISOString
  }
}
// Sound feedback preferences (V1.5 — written only when the user changes a setting; absent initially)
{
  key: 'soundPreferences',
  value: { enabled: true, level: 'discreet', updatedAt: ISOString } // level: 'discreet' | 'normal'
}
```

`garmentAssignments` uses the existing key-value `meta` store, so schema version 1 has no new
store, index or migration. Keys are trimmed product references; values must be one of the five
catalogue IDs in `src/qc/config/garmentCatalogue.js`. Clearing a reference removes its key;
an empty map is stored as `{ assignments: {}, updatedAt }`. Invalid entries are ignored by
`loadGarmentAssignments()`.

`soundPreferences` also uses the existing `meta` store (schema version 1 unchanged). It is
absent until the user changes a sound setting; defaults (`enabled: true`, `level: 'discreet'`)
apply when it is missing or invalid. Backup validation accepts backups without this key and
rejects records with a non-boolean `enabled` or an unknown `level`.

### `orders`
Demo fields copied unchanged from `qcMockData.js` (`numeroOF`, `designation`, `reference`,
`quantitePlanifiee`, `chaine`, `operateur`, `inspectrice`, `date`, `statut`, `synchroCount`, …)
plus:
```js
{ createdAt: ISOString, updatedAt: ISOString, origin: 'demo-seed' }
```

### `sessions`
```js
{
  id: 'session-OF-2026-45821',
  orderId: 'OF-2026-45821',
  status: 'active',
  createdAt: ISOString,
  updatedAt: ISOString,
  revision: 0,                 // incremented on every recorded/undone mutation
  origin: 'demo-seed',         // 'demo-seed' | 'inspector' (seed creates this session)
  schemaVersion: 1,
  current: {
    clock: 'HH:MM',
    sessionCount: 84,          // sequence number of the last recorded piece
    counts: {
      firstPass:    { conforme: 76, retouche: 7, rejete: 1 },
      reinspection: { conforme: 0,  retouche: 0, rejete: 0 }
    },
    occurrences: {
      firstPass:    { [defectId]: Number, … },   // 12 occurrences over 8 pieces in seed
      reinspection: { [defectId]: Number, … }
    },
    events: [ /* newest first — see event shape below */ ],
    lastAction: {
      id, sequence, time, mode, outcome, defectIds, locationIds,
      comment, photoAttached, photoId, actionId
    }
  },
  past: [ /* previous snapshots, oldest → newest, capped to UNDO_LIMIT = 30 */ ],
  lastMutation: {               // added by record/undo transactions
    type: 'inspection-recorded' | 'action-undone',
    actionId?, requestId?, eventId?, undoneEventId?, sequence?, restoredSequence?, at
  }
}
```
`current` is exactly the UI state shape produced by `applyAction()` / `createInitialSession()`
in `src/qc/utils/inspection.js`; `past` stores complete `current` snapshots for snapshot undo.
The invariant `Contrôlée = Conforme + Retouche + Rejeté` holds per mode inside `current.counts`.

### `events`
Append-only; never updated or deleted by application code.
```js
{
  id: 'ev-<uuid>',
  actionId: 'req-<uuid>',      // unique — client request id used for idempotency
  sequence: 85,                // session sequence number, unique per recording
  time: '09:42',               // = previous session clock before +1 minute
  mode: 'firstPass' | 'reinspection',
  outcome: 'conforme' | 'retouche' | 'rejete',
  defectIds: ['def-points-casses', 'def-tache'],  // [] for conforme
  locationIds: ['col'],        // optional indicative location markers
  comment: 'Fermeture à reprendre',
  photoAttached: true,
  photoId: 'photo-<uuid>' | null,
  sessionId: 'session-OF-2026-45821',
  orderId: 'OF-2026-45821',
  recordedAt: ISOString,
  origin: 'inspector' | 'demo-seed',
  syncStatus: 'pending' | 'not-applicable' | 'synced' | 'failed',
  syncAttempts: 0,
  syncError: null,
  lastSyncAttemptAt: null
}
```
Seed events use `actionId = id`, `locationIds: []`, `photoId: null`, `origin: 'demo-seed'`,
`syncStatus: 'not-applicable'`. Inspector events start `origin: 'inspector'`, `syncStatus: 'pending'`.
`synced` / `failed` are reserved for a future sync worker; nothing sets them today.

### `photos`
```js
{
  id: 'photo-<uuid>',
  name: 'defaut.png',
  type: 'image/png',           // Blob MIME type
  size: 1234,                  // Blob size in bytes
  blob: Blob,                  // structured-cloned binary data — no object URL or base64
  sessionId, eventId, orderId,
  createdAt: ISOString
}
```

### `journal`
```js
// Seed (one entry)
{ id: 'jnl-seed', type: 'session-seeded', sessionId, eventId: null, at, seedVersion: 1 }

// Recording
{ id, type: 'inspection-recorded', sessionId, requestId: actionId, eventId,
  sequence, mode, outcome, at }

// Undo (append-only — the undone event stays in `events`)
{ id, type: 'action-undone', sessionId, requestId, eventId: undoneEventId,
  sequence: undoneSequence, restoredSequence, at }
```

## 3. Transactions

| Operation | Stores (readwrite) | Atomic effect |
| --- | --- | --- |
| `bootstrapStorage()` | `meta`, `orders`, `sessions`, `events`, `journal` | Seed orders + session + 4 events + journal + markers once. Skipped when the seed marker or any session exists. |
| `recordInspection(payload)` | `sessions`, `events`, `photos`, `journal` | Duplicate check (`by_action`) → validate → write photo (if any) → put event → put next session + revision + undo push → journal entry. |
| `undoLastAction({ requestId })` | `sessions`, `journal` | Duplicate check (`by_request`) → pop `past` → write restored snapshot + revision → journal entry. |
| `saveGarmentAssignment(reference, garmentId)` | `meta` | Validate reference/ID → read current `garmentAssignments` → merge or delete entry → put `{ assignments, updatedAt }` in one transaction; resolves on commit. No inspection store is touched. |
| Reads (`loadInspectionState`, `getSession`, `listEvents`, `getPhoto`, `listPhotosByEvent`, …) | readonly | Used by boot, history photo loading and tests. |

Rollback behaviour: any thrown error (including injected `put` failures) aborts the IndexedDB
transaction; `withTransaction` rejects only after `onabort`, so no partial photo/event/session
state is ever committed and the UI can safely retry with the same idempotency key.

## 4. Migrations

- `MIGRATIONS` in `schema.js` is an ordered array of `{ version, description, migrate(db, tx) }`.
- `runMigrations(db, oldVersion, newVersion, tx)` runs every entry with
  `oldVersion < version <= newVersion` inside the `versionchange` transaction.
- v1 creates all six stores and their indexes and writes the `meta.schema` marker.
- Future versions append a new entry (never edit v1) and bump `DB_VERSION`; existing records are
  preserved and transformed in place. The migration path is covered by the storage test
  `Migrations versionnées et préservation des données`.

## 5. Seed-once rules

- Seed only runs when the database is first created (no `meta.seed` marker and no session).
- If a database contains sessions but no marker (e.g. from an interrupted older build), the
  existing data is adopted and only the marker is written.
- Demo production values in `qcMockData.js` are never modified by storage code; they are copied
  into `orders` and used to build the initial session via `createInitialSession()`.
- Reloading the app never re-seeds and never overwrites `sessions`, `events`, `photos` or `journal`.
- Seeding never writes or resets `meta.garmentAssignments`; existing assignments survive reload,
  reopen and migration.

## 6. V1.6 addendum — pilot schema usage (DB_VERSION remains 1)

No object store or index changed; V1.6 reuses the existing v1 schema with these conventions:

### `meta` keys

| key | Value | Notes |
| --- | --- | --- |
| `schema` | `{ version, updatedAt }` | written on open |
| `seed` | `{ version, seededAt, adoptedExisting? }` | **demo mode only**; absent in production/pilot |
| `activeSessionId` | `'session-<numeroOF>'` | absent when no order is active (first launch or restored empty backup) |
| `garmentAssignments` | `{ assignments, updatedAt }` | unchanged |
| `soundPreferences` | `{ enabled, level, updatedAt }` | unchanged |
| `workstationConfig` | `{ ligne, inspecteurRef, langue, updatedAt }` | local workstation context, not authentication |
| `lastRestore` | `{ restoredAt, backupExportedAt, summary }` | written by restore |

### `orders` (pilot)

Manual orders created by `orderRepository.createManualOrder`:

```js
{
  numeroOF: 'OF-PILOTE-0001',
  referenceProduit: 'REF-PILOTE-001',
  designation: 'Veste pilote',
  ligne: 'Ligne pilote 07',
  operateur: 'OP-PILOTE' | '—',
  inspectrice: '<workstation inspecteurRef>' | '—',
  dateInspection: '26 décembre 2026',
  quantitePlanifiee: 10,
  statut: 'Actif' | 'Planifié',
  origin: 'local-manual',
  createdAt, updatedAt
}
```

Demo orders (demo mode only) use `origin: 'demo-seed'`.

### `sessions`

Production/manual session shape:

```js
{
  id: 'session-OF-PILOTE-0001',
  orderId: 'OF-PILOTE-0001',
  status: 'active',
  createdAt, updatedAt, revision,
  current: { clock: 'HH:MM', sessionCount, counts, occurrences, events, lastAction },
  past: [],
  origin: 'local-manual',
  clockMode: 'realtime',
  schemaVersion: 1
}
```

Demo sessions use `origin: 'demo-seed'` and `clockMode: 'demo'`. `clockMode: 'realtime'` causes
`recordInspection` to stamp `event.time` from the real local clock; events still keep
`origin: 'inspector'`, `syncStatus: 'pending'`.

### `journal`

Additional pilot entry: `{ id, type: 'session-created', sessionId, orderId, requestId, at }`.
`action-undone` entries continue to be the sole marker of annulled events; `events` remains
append-only.

### Backup object

`alsico-qc-backup` v1 now also carries `activeSessionId` and accepts an empty database (no
orders/sessions/events). See `docs/backup-restore.md`.


## 7. V2 addendum — daily scheduling schema (`DB_VERSION = 2`)

Migration **v2** (`MIGRATIONS[1]`) adds five object stores to the existing six. No v1 store, index
or record is modified or deleted; existing data is preserved through the upgrade.

### 7.1 New stores and indexes

| Store | Key path | Indexes (all non-unique) |
| --- | --- | --- |
| `scheduleSnapshots` | `versionId` | `by_export_id` (`exportId`), `by_sequence` (`sequenceNumber`), `by_applied` (`appliedAt`) |
| `scheduleDays` | `id` (`${versionId}::${dayKey}`) | `by_date` (`businessDate`), `by_line_key` (`lineKey`), `by_version` (`versionId`) |
| `scheduleEntries` | `id` (`${versionId}::${scheduleEntryId}`) | `by_entry_id`, `by_day`, `by_date`, `by_line_key`, `by_version`, `by_order` |
| `inspectionPeriods` | `id` (`per-${entryRecordId}`) | `by_entry_record`, `by_entry_id`, `by_order`, `by_day`, `by_date`, `by_line_key`, `by_session`, `by_status` |
| `orderTransitions` | `id` (`tr-…`) | `by_period`, `by_order`, `by_session`, `by_day`, `by_type`, `by_at` |

### 7.2 Additional `meta` keys (V2)

| key | Value | Notes |
| --- | --- | --- |
| `activeSchedule` | `{ versionId, exportId, revisionLabel, sequenceNumber, status: 'published', appliedAt, exportedAt, lineKeyAtImport, businessDateAtImport, coveredDateRange, supersedesVersionId, restoredFromVersionId, sourceApplication, sourceProvenance, recordCounts, previousVersionId }` | Active applied revision; absent until the first schedule is applied. |
| `activePeriodId` | `'per-…'` \| `null` | Period currently open or paused; set to `null` (key kept) after completion, carry-over or cancellation. |
| `activeSessionId` | `'session-per-…'` \| `null` | Already used in v1; now points to the active period session and is cleared with it. |
| `scheduleRevisionNotice` | `{ id, versionId, previousVersionId, previousRevisionLabel, revisionLabel, sequenceNumber, message, activeOrderNumber, activeOrderChanged, previousActivePeriodId, createdAt, acknowledgedAt }` | Present only when a newer revision was applied while a period was active; `acknowledgedAt` is set by acknowledgement. |

The synthetic presentation dataset is never written automatically and never stored in `meta` as a
seed marker.

### 7.3 Record shapes

#### `scheduleSnapshots`
```js
{
  versionId, exportId, sequenceNumber, revisionLabel,
  statusAtImport: 'published',
  active: true | false,                 // previous active snapshot becomes active:false
  supersededByVersionId?, supersededAt?,
  supersedesVersionId, restoredFromVersionId, revisionReason, coveredDateRange,
  exportedAt, appliedAt,
  lineKeyAtImport, businessDateAtImport,
  sourceApplication, sourceProvenance,
  recordCounts,
  package                               // complete validated Study 4 package, stored offline
}
```

#### `scheduleDays`
```js
{
  id: '<versionId>::<dayKey>', dayKey, versionId, businessDate,
  lineKey, productionLine, revisionLabel, sequenceNumber,
  entryIds: ['<versionId>::<scheduleEntryId>', …],
  orderNumbers: ['SYNTH-OF-2001', …],
  source,                               // provenance sourceSystem or 'local-carry-over'
  createdAt, updatedAt
}
```

#### `scheduleEntries`
```js
{
  id: '<versionId>::<scheduleEntryId>', scheduleEntryId, versionId, exportId,
  businessDate, productionLine, productionLineRaw, lineKey,
  orderNumber, productReference, productDesignation,
  dailyScheduledQuantity,               // provisional daily QC planning quantity
  totalOrderQuantity, sequenceInDay, shift,
  entryStatus: 'active' | 'cancelled',  // cancellation is a status change, record is kept
  cancelledAt?, cancelReason?,
  sourceRowNumber, sourceExtras, compositeKey, dayKey,
  origin: 'schedule-import' | 'local-carry-over',
  importedAt,
  // carry-over fields (local-carry-over origin only)
  carriedFromEntryId, carriedFromEntryRecordId, carriedFromPeriodId,
  carriedFromBusinessDate, carryOverReason, planningQuantityLabel
}
```

#### `inspectionPeriods`
```js
{
  id: 'per-<entryRecordId>',
  scheduleEntryRecordId, scheduleEntryId, versionId,
  orderNumber, businessDate, dayKey, lineKey, productionLine,
  dailyScheduledQuantity, totalOrderQuantity, planningQuantityLabel,
  status: 'upcoming' | 'in-progress' | 'paused' | 'target-reached' | 'completed' | 'carried-over' | 'cancelled',
  sessionId: 'session-<periodId>',
  firstPassInspected, firstPassConforme, firstPassRetouche, firstPassRejete,
  reinspectionInspected, reinspectionConforme, reinspectionRetouche, reinspectionRejete,
  overTargetCount, overTargetAuthorized, overTargetReason, overTargetAuthorizedAt?,
  overTargetHistory: [{ reason, at, actionId, sequence, mode: 'firstPass' }],
  actualProducedQuantity: null,         // never derived from QC events in the pilot
  productionCompletionStatus: 'unconfirmed',
  origin: 'schedule-import' | 'local-carry-over',
  carriedFromPeriodId, carriedFromEntryId, carriedFromBusinessDate, carryOverReason,
  carriedToPeriodId, carriedToEntryId, carriedToEntryRecordId, carriedToBusinessDate,
  remainingPlannedQcTarget?,            // stored only on carried-over periods
  completionReason?, startedAt, completedAt, closedAt,
  carriedOverAt?, createdAt, updatedAt
}
```
`remainingPlannedQcTarget` is derived on read by `periodCounters()` (`max(0, dailyScheduledQuantity −
firstPassInspected)`); it is not stored on regular periods.

#### `orderTransitions`
Append-only audit log (never updated/deleted by application code):
```js
{
  id: 'tr-…', at, actor: 'local-workstation', type,
  periodId, orderNumber, sessionId, scheduleEntryId, dayKey,
  businessDate, lineKey, fromStatus, toStatus, reason, details
}
```
Observed `type` values: `schedule-applied`, `schedule-revision-applied` (journal only),
`period-started`, `period-resumed`, `order-switched-away`, `order-switched` (switch into target),
`period-completed`, `period-carried-over`, `carry-over-created`, `entry-cancelled`,
`target-reached`, `over-target-authorized`, `over-target-continued`, `action-undone`.

#### Extensions to existing stores (additive)

- `sessions` may carry `periodId`, `scheduleEntryId`, `scheduleEntryRecordId`, `businessDate`,
  `lineKey`, `line` and `origin: 'schedule-import' | 'local-carry-over'`. Sessions are never deleted;
  pause/close changes `status` and the active pointer only.
- `events` may carry `periodId`, `scheduleEntryId`, `businessDate`; over-target first-pass events
  add `overTarget: true`, `overTargetReason`, `auditFlags: ['over-target']`. Reinspection events keep
  `mode: 'reinspection'` and are counted only in the `reinspection*` period fields.
- `journal` entries may carry `periodId`, `scheduleEntryId`, `businessDate`, `versionId`,
  `revisionLabel`, `activeOrderChanged`; over-target entries carry `overTarget`, `overTargetReason`,
  `auditFlags: ['over-target']`; revision entries may be written without a session.
- `orders` created from a schedule use `origin: 'schedule-import'` and include
  `totalOrderQuantity` and `dailyScheduledQuantity`.

### 7.4 Transactions (V2)

| Operation | Stores (readwrite) | Atomic effect |
| --- | --- | --- |
| `applySchedulePackage` | `scheduleSnapshots`, `scheduleDays`, `scheduleEntries`, `inspectionPeriods`, `orders`, `meta`, `orderTransitions`, `journal` | Validates/rejects stale, conflicting, revoked or duplicate-export versions; stores snapshot (marks previous inactive), entries/days/periods/order shells, meta active schedule, optional revision notice, transitions and journal; all or nothing. |
| `startPeriod` / `resumePeriod` | `inspectionPeriods`, `sessions`, `meta`, `orderTransitions` | Pauses any other active period/session, starts or resumes the target, updates `activePeriodId`/`activeSessionId`, logs switch/start/resume transitions. |
| `recordInspection` | `sessions`, `events`, `photos`, `journal`, `inspectionPeriods`, `meta`, `orderTransitions` | Rejects closed/paused/cancelled periods, enforces target rule and over-target reason, updates period counters and status, flags over-target audit, logs `target-reached` and/or `over-target-*` transitions; photo + event + session + period in one transaction. |
| `undoLastAction` | `sessions`, `events`, `journal`, `inspectionPeriods`, `meta`, `orderTransitions` | Pops session snapshot, recomputes period counters/over-target state, keeps annulled event and audit trail. |
| `continueOverTarget` | `inspectionPeriods`, `orderTransitions` | Requires non-empty reason on a target-reached period; stores authorisation and reason, logs `over-target-authorized`. |
| `completePeriod` | `inspectionPeriods`, `sessions`, `meta`, `orderTransitions` | Closes period (`completed`, `productionCompletionStatus: 'unconfirmed'`), closes session, clears active pointers, logs `period-completed`. |
| `carryOverPeriod` | `scheduleEntries`, `scheduleDays`, `inspectionPeriods`, `sessions`, `orders`, `meta`, `orderTransitions`, `journal` | Creates linked `local-carry-over` entry/day/period on the chosen next working date, closes source period as `carried-over` with preserved events/session, logs `period-carried-over` and `carry-over-created`. |
| `cancelEntry` | `scheduleEntries`, `inspectionPeriods`, `sessions`, `meta`, `orderTransitions` | Marks entry `cancelled`, closes period as `cancelled`, preserves session/events, clears active pointers, logs `entry-cancelled`; idempotent. |
| `acknowledgeRevisionNotice` | `meta` | Sets `acknowledgedAt` on the stored revision notice. |

Failure of any write aborts the whole IndexedDB transaction; tests inject failures and verify no
partial schedule/period/event state and no loss of prior data.

### 7.5 Backup / restore impact

Backup format `alsico-qc-backup` v1 is unchanged at the envelope level, but `data` now contains all
eleven stores; the five schedule stores are optional when reading older V1.6 backups (treated as
empty arrays during validation). See `docs/backup-restore.md` §7.
