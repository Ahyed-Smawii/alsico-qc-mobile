# ALSICO QC — Data Ownership and Privacy (V1.6)

## 1. Ownership and location

- All inspection data produced on the tablet belongs to ALSICO and stays in the local IndexedDB
  database `alsico-qc` on that device.
- ALSICO QC is the single source of truth for inspection events. No second inspection database,
  cloud copy or derived store is created.
- The pilot build contains no external analytics tracker, no cloud storage, no remote image
  hosting, no unapproved third-party API and no hardcoded credentials, passwords or API keys.
- The Android app declares only `android.permission.INTERNET` (required by Capacitor's local
  WebView asset server) and the AndroidX-generated internal broadcast permission. No camera,
  storage, location, contacts or microphone permission is declared. Photos are captured through
  the system camera / Android Photo Picker and stored as Blobs inside IndexedDB.

## 2. Data stored locally

| Category | Content | Notes |
| --- | --- | --- |
| Workstation config | production line label, inspector matricule/reference, language | Local workstation setting only; **not** an authenticated account |
| Orders | manual production order number, product reference, designation, line, optional operator code, planned quantity, date | Entered manually for the pilot; Divatex is not connected |
| Sessions | counters, occurrence counts, event snapshots, undo history, clock mode | One session per order; empty sessions contain no fabricated records |
| Events | outcome, mode, defect ids, optional location markers, optional comment, optional photo link, timestamps | Append-only; undone events remain in storage for audit |
| Journal | `inspection-recorded`, `action-undone`, `session-created`, `session-seeded` | Source for annulment handling in exports |
| Photos | optional defect photographs as binary Blobs | Local only; never uploaded |
| Preferences | sound enabled/level, garment illustration assignments | Local only |

The pilot build never creates fictional inspectors, orders, quantities, defect history or
timestamps. Demonstration fixtures exist only in `src/qc/demo/` and are activated only by
`npm run dev:demo` / `npm run build:demo` (database `alsico-qc-demo`).

## 3. Data minimisation in exports

The integration preparation layer (`src/qc/integrations/`) derives read-only exports from the
existing database. Default export policy:

| Field | Default | Rationale |
| --- | --- | --- |
| inspection outcome, mode, defect ids, sequence, timestamps | included | Needed for quality analysis |
| stable `eventId`, session id, order number, product reference, line | included | Traceability to source inspection |
| photo id / photos | excluded | Optional photographs stay separate from analytical export; `includePhotos: true` is rejected with `PHOTO_EXPORT_NOT_SUPPORTED` until an approved policy and storage mechanism exist |
| free-text comments | excluded | May contain sensitive or personal information |
| operator / inspector references | excluded | Only included when an explicit policy enables them after company approval |
| demo-seeded events | always excluded | Counted in `exclusionSummary` for transparency |
| annulled events | excluded from `events` and aggregates, listed in `annulledEvents` | An annulled event must never become a valid defect in analytical exports |

## 4. Future external connections

No network communication is implemented. Before any future connection (Kaizen Board, Study 4,
Divatex or a company server), ALSICO must approve:

1. the receiving application and endpoint/address;
2. authentication and access control (per-user or per-device credentials held in the approved
   secret store, never hardcoded);
3. the data policy: whether comments, operator/inspector references and photos may leave the
   tablet, retention period, and authorised recipients;
4. transport security and audit logging.

Until then, `getIntegrationStatus()` truthfully reports:
`Données enregistrées sur cet appareil.`, `Stockage local disponible.`,
`Synchronisation externe non configurée.`, `networkCallsEnabled: false`, `lastSuccessAt: null`.

## 5. Event integrity and backup

- Events and journal entries are append-only; undo is recorded as an `action-undone` journal entry
  and never deletes the original event or its photo.
- IndexedDB writes are atomic transactions with idempotency keys (`actionId`, `requestId`).
- Backups are complete local JSON files including the workstation configuration and optional
  photos; restore is validated, explicit and atomic (see `docs/backup-restore.md`).
- Android cloud backup is disabled (`android:allowBackup="false"`); backups are transferred only
  through explicit user action via the system share sheet or file picker.
