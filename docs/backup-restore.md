# ALSICO QC — Local Backup and Restore (V1.6, extended in V2)

This document describes the backup/restore behaviour of the internship pilot build (`1.6.0`) and
its V2 daily-scheduling extension (section 7). Backup/restore remains entirely local: no file is
uploaded to a server.

## 1. Purpose and guarantees

- Protect inspection evidence against tablet loss or reset using a single portable JSON file.
- Include photographs (base64 data URLs) so a backup is self-contained.
- Cover the entire local pilot database, including the workstation configuration and the
  active-session pointer, so a restored tablet resumes in the exact same context.
- Allow a backup of an **empty database** (first launch, before any order exists) so the
  "no active session" state can be captured and restored.
- Validate the file fully before touching local data; restore is atomic and explicit.

## 2. Implementation

| Module | Responsibility |
| --- | --- |
| `src/qc/storage/backupRepository.js` | `createBackup`, `validateBackup`, `parseBackupText`, `restoreBackup`, `getStorageSummary` |
| `src/qc/screens/BackupModal.jsx` | Local summary, export and restore UI with explicit confirmation |
| `src/qc/utils/fileTransfer.js` | Browser download / file input and Android Filesystem + Share plugins |

Backup format `alsico-qc-backup`, version `1`. The backup object contains:

```js
{
  format: 'alsico-qc-backup',
  version: 1,
  exportedAt: ISOString,
  summary: { orders, sessions, events, photos, journal, garmentAssignments },
  activeSessionId: 'session-…' | null,
  data: {
    meta:       [...], // schema, seed, activeSessionId, garmentAssignments, soundPreferences,
                       // workstationConfig, lastRestore
    orders:     [...],
    sessions:   [...], // current + past snapshots, revision, clockMode, origin
    events:     [...], // append-only inspection events, including demo-seeded rows in demo DB
    photos:     [...], // blob converted to base64 data URL for transport
    journal:    [...]  // inspection-recorded, action-undone, session-created, session-seeded…
  }
}
```

Annulled events stay in `events` and are identified by `journal` entries of type
`action-undone`; the backup preserves both so analytical exports can exclude them later.

## 3. Validation before restore

`validateBackup` rejects the file before any write when it detects:

- wrong format or unsupported version;
- malformed or missing stores;
- duplicate record identifiers;
- inconsistent counters or state invariants (`Contrôlée = Conforme + Retouche + Rejeté`);
- invalid event/defect references, missing orders or sessions;
- missing active session when `activeSessionId` is set;
- invalid `workstationConfig`, `garmentAssignments`, `soundPreferences` or `meta` records;
- invalid photo data (non-base64, empty, size/MIME mismatch, external URL);
- broken event/session/order references.

Validation accepts an empty pilot database (zero orders/sessions/events, `activeSessionId: null`,
meta containing only `schema` or valid preference records).

## 4. Restore behaviour

1. The user chooses a backup file and explicitly confirms replacement of all local data.
2. The file is parsed and validated; any validation error aborts without modifying local data.
3. All six stores (`meta`, `orders`, `sessions`, `events`, `photos`, `journal`) are replaced in a
   single IndexedDB readwrite transaction. If any write fails, the transaction aborts and the
   previous data is preserved.
4. `meta.lastRestore` records the restore timestamp, source export timestamp and summary.
5. On success the application reloads and boots from the restored database:
   - restoring an empty backup returns the app to the first-launch screen;
   - restoring a configured backup restores workstation config, orders, sessions, assignments
     and sound preferences.

## 5. Export and import on each platform

| Platform | Export | Import |
| --- | --- | --- |
| Web browser | JSON file download | File input |
| Android | JSON written to app cache, then Android Share sheet (Files, Drive, etc.) | System file picker |

The Android share sheet and file picker still require verification on the physical factory
tablet (see `docs/android-deployment-report.md`). The file is plain JSON with base64 photos and is
not encrypted; store backups on company-approved media only.

## 6. Automated coverage

- `tests/suites/release.test.mjs` — "Sauvegarde/restauration sur base pilote : base vide acceptée,
  configuration du poste incluse": backup of an empty pilot DB is valid; after configuring a
  workstation and recording events, the backup summary and restored state match; restoring the
  empty backup returns to first launch with no fabricated order.
- `tests/browser/storage-cases.js` and `tests/suites/persistence.test.mjs` — export, invalid file
  refusal, confirmation, restore after reload, photo round-trip, rollback on write failure,
  preferences and garment mapping preservation.

## 7. V2 addendum — scheduling snapshots, periods and transitions

V2 keeps the same `alsico-qc-backup` format and version `1`, and keeps the `summary` object with
its exact six keys `{ orders, sessions, events, photos, journal, garmentAssignments }` so existing
backup consumers are unaffected. Scheduling data is carried alongside in `data`:

```js
data: {
  meta, orders, sessions, events, photos, journal,      // required, unchanged
  scheduleSnapshots,                                     // optional in older backups → []
  scheduleDays,
  scheduleEntries,
  inspectionPeriods,
  orderTransitions
}
```

### 7.1 What is included

- `scheduleSnapshots`: every applied Study 4 revision with its full offline `package`, `active`
  flag, supersession link, `revisionLabel`, `sequenceNumber`, `sourceApplication`,
  `sourceProvenance` and `exportId`.
- `scheduleDays`, `scheduleEntries`: imported and local carry-over entries, including cancelled
  entries and their history.
- `inspectionPeriods`: QC periods with first-pass and reinspection counters, over-target
  authorisation/reason/history, carry-over links, `actualProducedQuantity` and
  `productionCompletionStatus: 'unconfirmed'`.
- `orderTransitions`: append-only lifecycle audit trail (imports, starts, switches, completions,
  carry-overs, cancellations, over-target events, undo).
- `meta`: `activeSchedule` (applied revision metadata), `activePeriodId`, `activeSessionId`,
  `scheduleRevisionNotice`, workstation config and existing V1.6 keys.

`activeSessionId` at the top level of the backup still reflects `meta.activeSessionId`, which for
scheduled periods is `session-per-…`; empty databases remain valid.

### 7.2 Validation

`validateBackup` validates schedule sections before any write:

- snapshot: unique non-empty `versionId`, non-empty `exportId`, object `package`;
- day: unique non-empty `id`;
- entry: unique non-empty `id`, non-empty `scheduleEntryId`, non-negative integer
  `dailyScheduledQuantity`, and its `versionId` (unless `origin: 'local-carry-over'`) must reference a
  snapshot present in the backup;
- period: unique non-empty `id`, non-empty `orderNumber` and `status`, non-negative integer
  `dailyScheduledQuantity`, and `scheduleEntryRecordId` must reference an entry in the backup;
- transition: unique non-empty `id`, non-empty `type`.

A V1.6 backup without the five scheduling sections is still accepted: missing sections are treated
as empty arrays and restored as empty (the schedule then appears as absent — no fake orders).

### 7.3 Restore

Restore clears and repopulates **all eleven stores** in a single readwrite IndexedDB transaction
(atomic). On any failure the transaction aborts and all previous data — including schedule
snapshots, periods and events — is preserved. After restore and reload:

- schedule revisions, active revision metadata, planning rows, periods, carry-over links,
  transitions and events match the backed-up state;
- a restored active period resumes in the workspace for its original date/revision;
- revision notice state (including acknowledgement) is restored;
- restoring a backup without scheduling data returns to « Aucun planning disponible. ».

`meta.lastRestore` records the restore timestamp, backup export timestamp and the six-key
`summary`.

### 7.4 Automated coverage

`tests/browser/schedule-cases.js` (case « Sauvegarde et restauration : snapshots, révisions
appliquées, périodes, transitions et événements ») creates revisions, periods, over-target events
and carry-over, exports a backup, wipes the database, restores with `confirm: true`, reopens the
database and asserts that snapshots, active revision metadata, periods, transitions and events are
all recovered. The existing V1.6 backup/restore tests continue to pass.
