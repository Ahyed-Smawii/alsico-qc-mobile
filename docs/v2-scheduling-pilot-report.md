# ALSICO QC — V2 Daily Scheduling Pilot Report

**Internship presentation milestone — daily production scheduling & automatic order workflow**
Date: 2026-12-27 · Version: `1.6.0` (unchanged) · Channel: `internship-pilot`
Pre-V2 backup: `C:\Users\Agust\Desktop\ALSICO\app\backups\AlsicoQCDesign-v1.6.0-pre-v2-schedule-backup.tar.gz`

This milestone adds a local daily-planning layer and a controlled automatic order workflow on top of
the existing ALSICO QC inspection application. It preserves the existing inspection workflow,
database contents, visual identity and all earlier automated tests. All scheduling rules are
**provisional pilot assumptions** documented with open ALSICO questions in
[`docs/v2-daily-scheduling-pilot.md`](v2-daily-scheduling-pilot.md); none is presented as an official
ALSICO procedure.

---

## 1. Deliverables

| # | Deliverable | Location / result |
| --- | --- | --- |
| 1 | Daily schedule interface (« Planning du Jour ») | `src/qc/screens/PlanningView.jsx`, reachable from the « Planning » tab |
| 2 | Schedule import (preview, validation, idempotent apply) | `src/qc/screens/ScheduleImportModal.jsx`, `src/qc/utils/schedule.js`, `src/qc/storage/scheduleRepository.js` |
| 3 | Versioned schedule storage (offline snapshots) | IndexedDB `DB_VERSION = 2`, stores `scheduleSnapshots`, `scheduleDays`, `scheduleEntries`, `inspectionPeriods`, `orderTransitions` (`src/qc/storage/schema.js`) |
| 4 | Automatic first-order selection & start confirmation | `resolveAutomaticSelection`, `src/qc/screens/ReadyToStartView.jsx` |
| 5 | Target-reached workflow | `InspectionWorkspace.jsx` target panel + `inspectionRepository.js` target/over-target logic |
| 6 | Over-target handling (motivated, audited) | `WorkflowModals.jsx`, `continueOverTarget`, journal/event `auditFlags: ['over-target']` |
| 7 | Next-order transition & audited switching | `startPeriod` with `confirmSwitch`, `switch-order-modal`, transitions `order-switched-away` / `order-switched` / `period-resumed` |
| 8 | Carry-over of remaining planned QC target | `carryOverPeriod`, carry-over modal/notice, next-working-day planning entry |
| 9 | Reinspection separation | separate `reinspection*` period counters, separate mode, never counted in first-pass progress/target |
| 10 | Backup/restore extension | `src/qc/storage/backupRepository.js` covers all 11 stores; format `alsico-qc-backup` v1 and six-key `summary` kept; `docs/backup-restore.md` §7 |
| 11 | Updated schema documentation | `docs/database-schema.md` §7 |
| 12 | Full pilot assumptions documentation | `docs/v2-daily-scheduling-pilot.md` (13 provisional rules + questions for ALSICO) |
| 13 | Automated tests | **106/106 passing** — 18 new scheduling cases (13 repository/domain + 5 UI) and all 88 existing cases — see §5 |
| 14 | Updated Android-compatible debug build | `android/app/build/outputs/apk/debug/app-debug.apk` — 9,328,424 bytes, SHA-256 `bc19fa6975769fd598b519f91b5d49716574b6bdb75925d53080324d6f11ff00`, `versionCode 3`, `versionName "1.6.0"`, package `com.alsico.qc.dev` (**.dev identifier, debug-signed only**) — see §6 |
| 15 | Screenshots | `screenshots/alsico-qc-v2-scheduling/` — 17 captures, regenerated after final UI copy pass |
| 16 | Android deployment report update | `docs/android-deployment-report.md` §0.1 |
| 17 | Reproducible screenshot script | `scripts/capture-v2-scheduling-screenshots.mjs` (pilot-mode server + synthetic dataset) |
| 18 | This report | `docs/v2-scheduling-pilot-report.md` |

---

## 2. Functional summary

- **Concepts**: `ProductionOrder` (existing `orders`), `ScheduleDay` (`scheduleDays`),
  `ScheduleEntry` (`scheduleEntries`), `InspectionPeriod` (`inspectionPeriods`, one per schedule
  entry, stable id `per-<entryRecordId>`, own session `session-per-…`), `OrderTransition`
  (`orderTransitions`), `ScheduleSnapshot` (`scheduleSnapshots`). One order may appear in several
  daily entries (different dates, revisions, carry-overs); events stay attached to their period and
  are never rewritten or duplicated.
- **First launch without a schedule**: clean screen « Aucun ordre en cours » with
  « Aucun planning disponible. » and an import action. Zero orders/sessions/events/snapshots in the
  database. Demonstration orders are never loaded automatically.
- **Synthetic presentation dataset**: `buildDemoSchedulePackage()` creates a clearly labelled
  synthetic package (orders `SYNTH-OF-2001/2002/2003`, source `synthetic-demo-dataset`, file
  `jeu-demonstration-synthetique.json`, revision `DEMO-SYNTH-R1`), loaded only by explicit user
  action in the import modal and labelled « JEU DE DÉMONSTRATION SYNTHÉTIQUE — VALEURS FICTIVES.
  Présentation uniquement, aucune donnée réelle ALSICO. »
- **Import**: local Study 4 JSON package (`alsico-study4-schedule-export` v1.0.0, contract status
  `provisional-pending-alsico-signoff`); validation, preview, explicit apply, idempotent duplicate
  detection, refusal of revoked/stale/conflicting/duplicate-export versions; snapshots stored
  offline with provenance and revision metadata.
- **Planning du Jour**: business date, assigned line, source, revision, last import, order count,
  ordered queue; position, N° OF, référence, désignation, provisional daily target, total order
  quantity, QC progress, status badge (`À venir`, `En cours`, `En pause`, `Objectif atteint`,
  `Contrôle terminé`, `En attente de confirmation`, `Reporté`, `Annulé`, `Remplacé`), distinct
  production confirmation label (« Production : En attente de confirmation »), carry-over tag,
  illustration slot when mapped, contextual actions. Preserved schedule versions list included.
- **Automatic selection**: workstation line → business date → active period (resume) → first
  eligible entry (upcoming or paused) shown with its queue position and an explicit start/resume
  confirmation. No automatic write before confirmation.
- **Quantities**: `totalOrderQuantity`, `dailyScheduledQuantity` (provisional first-pass QC
  target), first-pass and reinspection counters, `overTargetCount`, `actualProducedQuantity: null`,
  derived `remainingPlannedQcTarget` labelled as planning quantity. Actual production is never
  derived from QC events; uninspected is never labelled unproduced.
- **Target reached**: panel with summary and next planned order; further first-pass recording
  blocked without an explicit motivated over-target authorisation; actions to complete, authorise
  over-target, switch to reinspection, carry over, or move to the next order. Target reached ≠
  official production completion.
- **Over-target**: mandatory reason; authorisation and each over-target event/audit journal entry
  flagged `over-target`; history retained, undo restores target-reached state and keeps the
  annulled event.
- **Reinspection**: separate mode and counters, never increments first-pass progress or target;
  order/period-level scope in the pilot, extensible model.
- **Closing and transitions**: `Terminer le contrôle` closes the QC period (session closed, active
  pointers cleared) while production remains « en attente de confirmation »; partial completion
  allowed; next eligible entry proposed and ready. `Annuler` cancels an upcoming/paused entry while
  keeping its record and history. Switching orders requires confirmation, pauses the previous
  session, never erases events, and is recorded in transitions and journal. `Reporter le reliquat`
  creates a linked entry on the next working day (provisional Monday–Saturday rule; Sunday skipped)
  with the remaining target labelled as planning quantity, closing the source period as
  `carried-over` while preserving its events/session.
- **Revisions**: new revision never rewrites prior entries/periods/events; active period keeps its
  original quantity/target; revision notice + banner when an active order is affected; cancellation
  history and superseded snapshots retained.
- **Atomicity**: schedule import/application, start/switch/resume, inspection recording/undo,
  over-target, completion, cancellation, carry-over and restore each run in one IndexedDB
  transaction; failure-injection tests verify no partial writes.

---

## 3. What was preserved

- Existing inspection workflow (Conforme, Retouche multi-défauts/localisation/photo, Rejeté with
  confirmation, Recontrôle, undo, history, sounds, garment illustrations/assignments, manual orders,
  workstation configuration, quality export, integration stubs).
- Existing visual identity and shell; the planning views reuse the existing palette, typography and
  components. A same-day UI copy/density pass keeps the existing layout and labels concise
  (including truthful wording « Repères indicatifs (non positionnés sur ce dessin). »).
- Demonstration mode remains isolated: `mode: 'demo'` / `alsico-qc-demo` keeps legacy demo data for
  internal reference; production build uses the no-op seed stub and `alsico-qc`.
- Version string `1.6.0` in app metadata, `package.json` and `versionName`; only the Android
  `versionCode` moved from 2 to 3 to distinguish the V2 debug artifact.
- Existing backup envelope `alsico-qc-backup` v1 and six-key summary; older V1.6 backups (without
  scheduling sections) remain valid and restore to an empty planning state.
- No network communication, no Divatex connection, no Study 4 database access, no invented
  endpoint, no fake synchronisation, no production completion claim, no supervisor authentication,
  no invented identities or production quantities.

---

## 4. Provisional rules (summary)

Thirteen provisional rules are listed with their open questions in
`docs/v2-daily-scheduling-pilot.md` §11, including: `dailyScheduledQuantity` as provisional
first-pass QC target; motivated over-target authorisation; Monday–Saturday working-day rule for
default carry-over date; carry-over quantity formula and creation of a local planning entry;
multi-order ordering and tie-breaks; closing partial periods; one active period per line;
reinspection at period/order level; increasing-sequence-only revision policy; provisional Study 4
contract; `.dev` package id/debug-only status; production completion left unconfirmed pending an
authorised source.

---

## 5. Automated tests

Command: `node tests/run-tests.mjs` (headless Chrome + CDP harness, local Vite servers; not an
Android runtime).

| Suite | Result |
| --- | --- |
| Stockage local (IndexedDB) | 17/17 |
| Illustrations de vêtements et attributions | 7/7 |
| Interactions UI (avec stockage local) | 10/10 |
| Persistance, rechargement et reprise sur erreur | 12/12 |
| Mise en page et lisibilité (3 formats) | 18/18 |
| Retour sonore, paramètres et accessibilité | 15/15 |
| Productisation pilote, intégrations et build de production | 9/9 |
| Planning quotidien & workflow automatique (new) | 18/18 |
| **Total** | **106/106 passing, 0 failure** |

New suite `tests/suites/schedule.test.mjs` starts a dedicated `mode: 'pilot'` server (no demo seed)
and runs 13 repository/domain browser cases (`tests/browser/schedule-cases.js`) plus 5 UI cases
covering:

- Study 4 package validation (schema, provenance, quantities, warnings);
- idempotent import, duplicate export collision, revoked/refused version;
- automatic first-order selection, queue position, explicit start;
- multiple orders per day: single active period, pause/resume, audited switch;
- target reached, blocked first-pass, motivated audited over-target, separated reinspection, undo;
- period completion with production still unconfirmed, partial completion, next-order proposal;
- carry-over (Saturday → Monday) with linked entry/period, planning-quantity label, intact history;
- schedule revisions: stale/conflict refusal, revision notice, active period retention, non-rewrite
  of history, cancelled entry history;
- first launch with no schedule, separate synthetic dataset;
- offline availability (`fetch` stubbed to fail, zero calls) and close/reopen recovery;
- transaction failure atomicity (no partial schedule/period/session/event state);
- backup/restore of snapshots, active revision, periods, transitions and events;
- UI flows: empty first launch; synthetic import preview/apply/idempotent re-preview and day queue;
  target → over-target modal → reinspection → completion → next order; audited switch/resume/
  carry-over and next-day planning; invalid JSON/schema import without writes and revision
  notice/banner/stale refusal.

Reliability notes: the first-load wait in `tests/lib/app.mjs` was raised from 8 s to 20 s to avoid
cold Vite transform timeouts; two assertions in `tests/suites/garments.test.mjs` were aligned with
the final truthful location-hint copy « non positionnés sur ce dessin ». No test was removed.

---

## 6. Build and Android artifact status

- **Web production build**: `npm run build` succeeded (6.92 s) → `dist/index.html`,
  `dist/assets/index-DI6sIiGS.js` (397.05 kB, gzip 114.83 kB), `dist/assets/index-D3BZui9n.css`
  (107.09 kB, gzip 18.19 kB), 6 WAV sounds, 5 garment illustration files, 3 helper chunks. The
  release suite scans the production build and finds no demo fixture strings or tracker hosts.
- **Android sync & build**: `npx cap sync android` copied the current `dist` into
  `android/app/src/main/assets/public/`; Gradle `assembleDebug` (JDK 21 `E:/Java/jdk-21.0.13.1+2`,
  SDK `E:/Android/Sdk`) reported `BUILD SUCCESSFUL` (incremental 35 s; 219 tasks).
- **Artifact**: `android/app/build/outputs/apk/debug/app-debug.apk`, 9,328,424 bytes, timestamp
  2026-12-27 15:08, SHA-256
  `bc19fa6975769fd598b519f91b5d49716574b6bdb75925d53080324d6f11ff00`.
- **Package / version**: `com.alsico.qc.dev` (the `.dev` identifier; Alsico must approve/replace it
  before any company distribution), `versionCode 3`, `versionName "1.6.0"`, minSdk 24,
  compile/target SDK 36 (unchanged; factory tablet still unknown), label `ALSICO QC`, activity
  `com.alsico.qc.dev.MainActivity`, ABIs arm64-v8a / armeabi-v7a / x86 / x86_64, permissions
  `INTERNET` (pre-existing) and AndroidX internal dynamic-receiver permission.
- **Signing**: debug keystore only — **not production-signed**; no production signing credentials
  were created or committed.
- **Runtime validation**: no Android emulator and no physical/company tablet test was performed
  (no emulator image, no connected device, factory tablet unavailable). Automated tests ran in
  headless Chrome, not inside an Android WebView. Camera/gallery, Share/file-picker backup transfer,
  hardware back button, rotation and install on the target tablet remain to be verified on device.
- **Not done**: no network integration, no Divatex/Study 4 connection, no production deployment.

---

## 7. Screenshots

`screenshots/alsico-qc-v2-scheduling/` (1280×900, pilot mode, synthetic dataset, no JS errors):

1. `01-first-launch-no-planning.png` — clean first launch with « Aucun planning disponible. »
2. `02-import-preview-synthetic.png` — import modal preview of the synthetic dataset
3. `03-ready-to-start.png` — automatic first-order proposal awaiting confirmation
4. `04-planning-du-jour.png` — Planning du Jour queue with synthetic source/revision metadata
5. `05-workspace-scheduled.png` — scheduled workspace with QC period bar
6. `06-target-reached.png` — « Objectif quotidien atteint » panel and next order
7. `07-overtarget-modal.png` — over-target reason modal
8. `08-target-overtarget-authorized.png` — authorised over-target state
9. `09-complete-period-modal.png` — period completion confirmation
10. `10-next-order-proposed.png` — completion notice with next order proposed
11. `11-planning-completed-awaiting-confirmation.png` — completed row with production unconfirmed
12. `12-workspace-second-order.png` — second scheduled order
13. `13-switch-order-modal.png` — audited order switch confirmation
14. `14-carryover-modal.png` — carry-over modal (next working date)
15. `15-carryover-notice.png` — carry-over notice with planning-quantity wording
16. `16-planning-next-day-carryover.png` — next-day planning entry tagged « Report de reliquat »
17. `17-revision-notice.png` — revision notice with active-order change and retained versions

Regenerate with `node scripts/capture-v2-scheduling-screenshots.mjs`.

---

## 8. Main created / modified files

Created:
- `src/qc/utils/schedule.js` — contract constants, validation/preview, status labels, provisional
  working-day rule, counter derivation, synthetic demo package builder.
- `src/qc/storage/scheduleRepository.js` — snapshot import/application, planning day/overview,
  automatic selection, period lifecycle (start, switch, resume, over-target, complete, cancel,
  carry-over), revision notice acknowledgement, queries for periods/transitions.
- `src/qc/screens/PlanningView.jsx`, `ReadyToStartView.jsx`, `ScheduleImportModal.jsx`,
  `WorkflowModals.jsx` — V2 UI.
- `tests/suites/schedule.test.mjs`, `tests/browser/schedule-cases.js` — scheduling tests.
- `scripts/capture-v2-scheduling-screenshots.mjs` — reproducible screenshot capture.
- `docs/v2-daily-scheduling-pilot.md`, `docs/v2-scheduling-pilot-report.md`.

Modified:
- `src/qc/storage/schema.js` (DB_VERSION 2 + migration v2), `inspectionRepository.js` (period
  counters, target/over-target, reinspection isolation), `orderRepository.js`,
  `sessionRepository.js`, `backupRepository.js` (11-store backup/restore and validation).
- `src/qc/AlsicoQCApp.jsx` (planning navigation, automatic selection flow, notices, handlers),
  `src/qc/screens/FirstLaunchView.jsx`, `InspectionWorkspace.jsx`, `TopNav.jsx`,
  components `InspectionCounters.jsx`, `OrderHeader.jsx`, `OutcomeActions.jsx`,
  `DefectSelectionModal.jsx`, `RejectConfirmModal.jsx`, `src/qc/qc.css`, `src/qc/utils/backButton.js`,
  `storageFeedback.js`.
- `tests/run-tests.mjs`, `tests/browser/storage-cases.js`, `tests/lib/app.mjs`,
  `tests/suites/garments.test.mjs`, `tests/suites/layout.test.mjs`.
- `android/app/build.gradle` (`versionCode 3`), generated `android/app/src/main/assets/public/`
  via `npx cap sync android`, rebuilt debug APK.
- `docs/database-schema.md`, `docs/backup-restore.md`, `docs/android-deployment-report.md`.

---

## 9. Remaining ALSICO decisions before real use

1. Confirm or replace each provisional rule in `docs/v2-daily-scheduling-pilot.md` §11 (target
   semantics, over-target authority, working calendar, carry-over governance, completion source of
   truth, shift/line model, reinspection traceability).
2. Validate the Study 4 export contract fields and governance (revisions, voids, cancellations) with
   the Study 4 team; the contract remains provisional pending sign-off.
3. Approve final Android application id (currently `com.alsico.qc.dev`), release signing process
   and version metadata.
4. Verify the target factory tablet and perform physical-device testing (WebView, camera/gallery,
   Share/file picker, back button, rotation, install/update).
5. Define the authorised source for official production completion if it should ever be displayed
   beyond « En attente de confirmation ».
