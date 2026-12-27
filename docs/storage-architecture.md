# ALSICO QC — V1.2 Storage Architecture

This document describes how ALSICO QC stores and recovers inspection data locally in V1.2.
The milestone is a data-reliability layer on top of the approved V2 interface: the visual design,
calculations and interaction model are unchanged.

## 1. Goals and scope

- Offline-first persistence of production orders, sessions, inspection events, counters,
  defect occurrences, reinspection events, comments, photographs, history and undo snapshots.
- A modular storage boundary that keeps presentation components independent from IndexedDB.
- The architecture is ready for a future Capacitor/SQLite adapter, but **no Capacitor, SQLite,
  Divatex or network sync implementation exists in this milestone**.

## 2. Layers

```
src/qc/AlsicoQCApp.jsx            presentation / orchestration (React state)
        │  calls repository functions only
        ▼
src/qc/storage/inspectionRepository.js   validated inspection + undo transactions
src/qc/storage/sessionRepository.js      boot, seed-once, session/order reads
src/qc/storage/photoRepository.js        photograph Blob records
src/qc/storage/garmentRepository.js      product reference -> illustration assignment (meta)
        │
        ▼
src/qc/storage/database.js        IndexedDB lifecycle, transaction wrapper, error model
        │
        ▼
src/qc/storage/schema.js          DB name/version, stores, indexes, migrations
```

Supporting modules:

| File | Role |
| --- | --- |
| `src/qc/storage/index.js` | Single public barrel for the storage layer. |
| `src/qc/config/garmentCatalogue.js` | Reusable local library of the five garment drawings (assets, IDs, names, types, views, optional verified pins). |
| `src/qc/config/garmentAssignments.js` | Empty-by-default product-reference mapping: `DEFAULT_GARMENT_ASSIGNMENTS`, resolvers and sanitizer. |
| `src/qc/hooks/useStoredPhotoUrl.js` | Loads a stored Blob and creates/revokes a temporary object URL for display. |
| `src/qc/utils/storageFeedback.js` | Maps storage errors to the French user-facing messages. |
| `src/qc/utils/inspection.js` | Pure business rules (`applyAction`, `createInitialSession`, `computeStats`, labels) reused by the repository. |

No component imports `indexedDB` directly. Components receive data and callbacks from
`AlsicoQCApp`, which only calls `initializeStorage`, `recordInspection`, `undoLastAction` and
`saveGarmentAssignment`. The only direct storage read outside the app shell is
`useStoredPhotoUrl` -> `getPhotoBlob`.

## 3. Database lifecycle

1. `openDatabase()` lazily opens `alsico-qc` at the version declared in `schema.js`.
   All schema creation and upgrades run inside `onupgradeneeded` through `runMigrations()`.
2. On first start `initializeStorage()` runs `bootstrapStorage()`:
   - if the `meta` seed marker exists, nothing is written;
   - if sessions already exist without the marker, they are adopted and only the marker is written;
   - otherwise the demo orders, the active demo session, its 4 seed events and a seed journal entry
     are written in a single transaction.
   The demo values (`84` controlled = `76 + 7 + 1`, 12 occurrences over 8 pieces, planned 120)
   come from the unchanged `src/qc/mock-data/qcMockData.js`.
   `initializeStorage()` also returns the sanitized `garmentAssignments` map read from the
   `meta` store (empty by default; see §7.1). Seeding never writes or resets assignments.
3. On every later start only `loadInspectionState()` and `loadGarmentAssignments()` run;
   persisted records are never overwritten.
4. `AlsicoQCApp` shows a loading screen while booting, the error screen with a retry button if
   opening/loading fails, and after a successful boot of an existing database a non-blocking
   `Session restaurée — dernière action : …` notice in the feedback bar.

## 4. Transactions and consistency

`withTransaction(stores, mode, work)` in `database.js` is the only transaction primitive:

- The promise resolves **only on `transaction.oncomplete`**, i.e. after IndexedDB has committed.
- Any thrown error or failed request aborts the transaction and rejects with a `StorageError`.
- `recordInspection()` commits the optional photo record, the event record, the updated session
  (snapshot + counters + undo stack + revision) and the journal entry in **one readwrite
  transaction** over `sessions`, `events`, `photos`, `journal`.
- `undoLastAction()` commits the restored snapshot, the undo stack update and the journal entry
  in **one readwrite transaction** over `sessions`, `journal`.
- The UI never shows a success state before the repository promise resolves: buttons stay
  disabled and busy (`Enregistrement…`, `aria-busy`) until the transaction completes.

### Invariants checked before writing

`validateCurrentState()` verifies the counters and last-action coherence before a session snapshot
is persisted, and `validateInspectionPayload()` rejects malformed payloads before the transaction
starts. Business rules themselves are unchanged:

- `Contrôlée = Conforme + Retouche + Rejeté` (first pass and reinspection kept separately).
- Defect occurrences are stored per defect id and counted independently of the defective piece count.
- Reinspection events carry `mode: 'reinspection'` and never alter first-pass counters.
- Rejection is recorded only after the explicit confirmation modal is confirmed.

## 5. Idempotency and duplicate prevention

- Every recording request carries a client-generated `actionId` (UUID). The UI reuses the same
  `actionId` for the same draft fingerprint (`mode`, `outcome`, defects, locations, comment, photo
  metadata) until the transaction succeeds, so a double click or a retry after an ambiguous
  failure cannot create a second event.
- `events.by_action` is a **unique** index on `actionId`. If the event already exists the
  repository returns `{ session, event, duplicate: true }` without writing anything.
- Every undo request carries a `requestId` derived from the session revision. `journal.by_request`
  is a **unique** index on `requestId`; a duplicate undo is a no-op returning the current session.
- `recordInspection` also uses `put` on a freshly generated event id; events are never updated
  or deleted after creation. The event store is append-only.

## 6. Snapshot undo without erasing history

- Each recorded action pushes the previous `current` snapshot onto `session.past`, capped at
  `UNDO_LIMIT = 30` entries, and increments `session.revision`.
- Undo pops the last snapshot back into `current`, decrements the undo depth and appends an
  `action-undone` entry to `journal` referencing the undone event id.
- The undone event remains in the `events` store (append-only); it is not physically deleted or
  overwritten. The active history view renders `session.current.events`, the snapshot restored by
  undo, while the database retains the full audit trail of recorded and undone actions.
- Undo persists through the same transaction discipline, so it survives a reload and can itself
  be retried safely.

## 7. Photographs

- The selected `File` (a `Blob`) is previewed in the modal with a temporary object URL created in
  `AlsicoQCApp`. That URL is revoked when the photo is replaced, removed, cancelled, or when the
  draft is committed.
- On save, the Blob itself is written to the `photos` store (structured clone, no base64, no
  object URL, no `localStorage`). If the transaction fails, no photo record is committed; the
  draft preview stays available for retry.
- Reading a stored photo goes through `getPhotoBlob(photoId)` and `useStoredPhotoUrl`, which
  creates a **new** object URL from the Blob and revokes it on unmount or when `photoId` changes.
- `localStorage` is not used for inspection events or photographs.

### 7.1 Garment illustration assignments (V1.3)

- The product reference -> illustration mapping is local configuration, not an inspection event.
  It is persisted as one record in the existing key-value `meta` store under
  `garmentAssignments` (`{ assignments: { [reference]: garmentId }, updatedAt }`), so IndexedDB
  schema version `1` and existing stores/indexes are unchanged.
- `garmentRepository.saveGarmentAssignment(reference, garmentId)` validates the reference and a
  known catalogue ID, reads the current map, merges or deletes the entry, and resolves only after
  its `meta` readwrite transaction commits. Passing `null` clears that reference.
- The UI updates the illustration only after commit. On failure the previous selection stays
  visible, an alert with `Réessayer` is shown, and retry calls the same repository function.
- `DEFAULT_GARMENT_ASSIGNMENTS` is empty and every catalogue entry has `productReferences: []`:
  no Divatex product reference is associated until confirmed. The workspace selector writes a
  manual assignment for the active demo order; the placeholder is displayed whenever the
  resolved garment is `null`.
- See `docs/garment-library.md` for the catalogue, UI integration and optional-pin model.

### 7.2 Sound feedback preferences (V1.5)

- Sound settings are UI preferences, not inspection events. They are persisted as one record in
  the existing `meta` store under `soundPreferences`
  (`{ enabled, level, updatedAt }`), so schema version `1` and all stores/indexes are unchanged.
- `preferencesRepository.saveSoundPreferences(input)` sanitizes the input, reads the current
  record, writes `{ ...preferences, updatedAt }` and resolves only after the `meta` readwrite
  transaction commits. The UI applies the setting immediately for the session; if persistence
  fails, an alert with `Réessayer` is shown, the session setting stays active and the footer
  states that saving failed.
- The record is written only when the user changes a setting; boot never writes to the database
  for preferences. `loadSoundPreferences()` falls back to the defaults when the record is absent
  or invalid.
- Audio files are bundled locally under `src/qc/assets/sounds/`; no sound player, token dedupe
  state or pending test timer is persisted. See `docs/v1.5-milestone-report.md` §5.

## 8. Error handling, draft preservation and recovery

| Situation | Behaviour |
| --- | --- |
| Database unavailable at startup | `BootScreen` error state with understandable message and `Réessayer`; retry re-runs initialization. |
| Recording conforme fails | The counter/session state is untouched (transaction rolled back), an error banner `L'enregistrement local a échoué… Réessayez.` appears above the feedback bar with `Réessayer`. |
| Retouche or rejection fails | The modal stays open with the selected defects, location chips, comment and photo preview intact; an error bar with `Réessayer` appears in the modal; counters do not move. |
| Undo fails | The last action is preserved; an error banner explains that the undo was not saved and offers `Réessayer`. |
| Garment illustration assignment fails | The previous illustration stays displayed (selector and images unchanged), an error banner explains that the illustration was not saved and offers `Réessayer`; the database record is unchanged. |
| Validation / quota errors | Mapped to dedicated French messages in `storageFeedback.js`. |

No success feedback (`Dernière action : …`, restored notice) is rendered before the commit resolves.
Failures are injected in tests by patching `IDBObjectStore.prototype.put` to throw once, which
exercises the real IndexedDB abort path.

## 9. Synchronisation preparation (no sync service)

- Events carry `origin` (`'inspector'` or `'demo-seed'`) and `syncStatus` (`pending`, `synced`,
  `failed`, `not-applicable`), `syncAttempts`, `syncError`, `lastSyncAttemptAt`.
- Seeded demo events are `not-applicable`; every inspector-recorded event starts `pending` with
  0 attempts. `listEventsBySyncStatus()` and the `by_sync_status` index prepare a future worker.
- No network call, worker or sync queue exists. The top navigation `Synchro · 4` value comes from
  the unchanged mock order data, is visibly labelled as a demonstration, and never changes when
  events are recorded. Nothing is claimed to have reached Divatex.

## 10. Testing strategy

Run the full suite with:

```bash
npm test
# or a single suite
node tests/run-tests.mjs storage
node tests/run-tests.mjs garments
node tests/run-tests.mjs interaction
node tests/run-tests.mjs persistence
node tests/run-tests.mjs layout
```

No test dependency was added. The runner starts Vite programmatically, launches system
Chrome/Edge headless through the DevTools protocol using Node's built-in `WebSocket`, and drives
the real application in a fresh temporary browser profile per test session.

- `tests/suites/storage.test.mjs` (14 cases): repository-level tests loaded in `tests/harness.html`,
  including garment assignment persistence, validation and rollback.
- `tests/suites/garments.test.mjs` (7 cases): garment library, local assets/proportions,
  cross-screen consistency, real reload assignment persistence, save failure/retry, optional
  location markers and preservation of the photo/history/undo flow.
- `tests/suites/interaction.test.mjs` (9 cases): UI interactions against the local database.
- `tests/suites/persistence.test.mjs` (11 cases): real `Page.reload()` recovery of conforme,
  retouche with defects/comment/photo, confirmed rejection, reinspection isolation and undo;
  object URL lifecycle; fault injection for save and undo failures; boot loading/error preloads;
  double-submit idempotency.
- `tests/suites/layout.test.mjs` (12 cases): layout, overflow, touch targets and font checks for
  the workspace, error states, modals, history, orders, boot screens and selected garment
  illustrations at 1280×800, 1024×768 and 800×1280.

The screenshot script `tests/capture-screenshots.mjs` reproduces the V1.2 captures in
`screenshots/alsico-qc-v1.2/`; `tests/capture-v1.3-screenshots.mjs` reproduces the V1.3 garment
captures in `screenshots/alsico-qc-v1.3/` using the same helpers and fault injection.

## 11. Path to Capacitor / SQLite

The UI depends only on repository function names and shapes. To move to Capacitor SQLite:

1. Keep `src/qc/storage/inspectionRepository.js`, `sessionRepository.js`, `photoRepository.js`
   and `index.js` signatures (`recordInspection`, `undoLastAction`, `initializeStorage`,
   `loadInspectionState`, `getPhotoBlob`, …).
2. Replace `database.js` with a SQLite-backed implementation exposing an equivalent
   `withTransaction` (SQL transaction, commit-before-resolve, rollback on error) and
   `openDatabase` migrations. `schema.js` becomes the migration source for SQL DDL.
3. Store photographs as files or SQLite BLOBs via `photoRepository.js`; `useStoredPhotoUrl` would
   convert the Capacitor file URI / Blob into a displayable URL while keeping the same revoke
   contract. `garmentRepository.js` would address a `meta`-equivalent settings table or local
   preference file with the same `loadGarmentAssignments` / `saveGarmentAssignment` contract.
4. The unique constraints on `actionId` and `requestId` map directly to SQL UNIQUE indexes.

## 12. Current limitations

- Data lives in the browser profile's IndexedDB: it survives reloads and browser restarts on the
  same origin/profile, but is not shared between browsers/devices and is lost if site data is
  cleared or the app is opened on a different origin/port.
- No export/import, no background sync worker and no conflict resolution exist yet.
- History displays the active snapshot; events undone via snapshot undo remain stored in `events`
  and `journal` but have no separate "annulé" visual marker in the interface.
- Stored photos are never garbage-collected: photos attached to undone events remain in the
  `photos` store by design for audit retention.
- The database name is fixed and a single active demo session is bootstrapped; multi-session
  switching is not exposed in the UI.

## 13. V1.6 addendum — pilot storage, workstation config and orders

This addendum supersedes older statements above about fixed demo bootstrapping and missing
backup/import.

- **Database name**: `alsico-qc` by default and for production/pilot builds. Only demo mode
  (`npm run dev:demo`, `npm run build:demo`, `.env.demo`) uses `alsico-qc-demo`. Schema version
  remains `DB_VERSION = 1`; no migration was required.
- **Production bootstrap**: `initializeStorage` opens the database and creates the six stores.
  Seeding uses the `@qc-demo-seed` alias, resolved by `vite.config.js` to the no-op
  `src/qc/demo/demoSeed.stub.js` in every non-demo mode. A new production/pilot database starts
  empty; there is no fabricated order, session, event, inspector or clock.
- **Workstation configuration**: `src/qc/config/workstationConfig.js` and
  `src/qc/storage/workstationRepository.js` persist `meta.workstationConfig = { ligne,
  inspecteurRef, langue, updatedAt }` (sanitised, max 80 chars each, `langue` restricted to `fr`).
  It is a local workstation setting, explicitly not an authenticated account.
- **Manual orders and sessions**: `src/qc/storage/orderRepository.js` provides
  `createManualOrder(input)` and `activateOrder(numeroOF)` inside atomic transactions:
  - order origin `local-manual`; fields `numeroOF`, `referenceProduit`, `designation`, `ligne`,
    optional `operateur` (fallback `—`), `inspectrice` from workstation config,
    `quantitePlanifiee`, `dateInspection`, `statut`;
  - duplicate order numbers are rejected; creating an order creates a fresh empty session
    `session-<numeroOF>` with `clockMode: 'realtime'`, `origin: 'local-manual'`,
    `sessionCount: 0`, zero counters and a `session-created` journal entry;
  - `meta.activeSessionId` points to the active session; activating another order reuses its
    existing session without mixing counters or events.
- **Real-time clock**: `recordInspection` writes `event.time` from `formatClock(new Date(now))` for
  `clockMode: 'realtime'` sessions instead of the demo +1 minute clock.
- **Empty state**: with no orders/sessions, the app shows `FirstLaunchView`; the active-session
  pointer may be absent. Backup validation accepts this empty state and `activeSessionId: null`.
- **Backup/restore**: now implemented in `backupRepository.js` and documented in
  `docs/backup-restore.md`; it includes `meta` (`workstationConfig`, `activeSessionId`,
  preferences, assignments), all stores and base64 photos.
- **Demo fixtures**: `src/qc/demo/demoFixture.js` (fictional Sonia Ben Ali / MEWA orders) is only
  reachable through demo mode and tests; never imported by production code paths. `src/mock-data/`
  belongs to archived prototype screens outside the `src/qc/main.jsx` entry and is not bundled.
- **Integration export layer**: `src/qc/integrations/` reads `orders`, `sessions`, `events` and
  `journal` in a read-only transaction; see `docs/integrations/`.

