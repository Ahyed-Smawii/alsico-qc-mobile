# ALSICO QC V2 — Daily Production Scheduling & Automatic Order Workflow (Pilot)

This document describes the **internship pilot** implementation of daily production scheduling in
ALSICO QC. Every rule marked « provisoire » below is a configurable working assumption chosen for
the pilot demonstration. None of these rules is an official ALSICO procedure and nothing in this
document should be presented as validated factory policy. Each provisional rule is listed with the
question that ALSICO must answer before production use (section 11).

The existing inspection workflow (1er contrôle, Retouche, Rejeté, Recontrôle, annulation, historique,
sauvegarde/restauration, son, illustrations) is preserved. V2 adds a local planning layer on top of it.

---

## 1. Scope and non-goals

Implemented in the pilot:

- Local import of a published schedule package exported by Study 4 (JSON), previewed and applied
  offline on the tablet.
- Versioned schedule snapshots stored in IndexedDB (`DB_VERSION = 2`).
- A « Planning du Jour » screen (date, assigned line, source, revision, last import, order count,
  ordered queue with QC progress and status).
- Automatic selection of the first eligible order for the configured workstation line and business
  date, with an explicit start confirmation.
- Provisional daily QC target handling, target-reached panel, motivated over-target continuation,
  separated reinspection, period closure, remaining quantity carry-over to the next working day.
- Order transitions and revision notices, all traced in the local journal/transitions stores.
- Extended backup/restore covering schedule snapshots, applied revision metadata, periods and
  transitions.

Explicit non-goals (unchanged):

- No network communication, no Divatex connection, no Study 4 browser database access, no invented
  endpoint or server address, no fake synchronisation status.
- No official production completion confirmation: QC closure never marks an order as officially
  produced/completed.
- No garment-level traceability for reinspection in the pilot (period/order level only).
- No automatic loading of demonstration orders in production builds.
- No redesigned application shell; the existing visual identity is kept.

---

## 2. Domain concepts

| Concept | Meaning in the pilot | Storage |
| --- | --- | --- |
| `ProductionOrder` | Existing local order (`orders` store) reconciled from schedule entries (`ensureOrderForEntry`) or created manually. | `orders` |
| `ScheduleDay` | One line/date of a given schedule revision, listing its entry records. | `scheduleDays` |
| `ScheduleEntry` | One scheduled order on one line/date/sequence. Stable record id `${versionId}::${scheduleEntryId}`. An order can appear in several entries (several days, revisions, carry-overs). | `scheduleEntries` |
| `InspectionPeriod` | QC work period attached to exactly one schedule entry (`per-${entryRecordId}`), with its own session id `session-${period.id}`. | `inspectionPeriods` |
| `OrderTransition` | Append-only trace of lifecycle transitions (import, start, pause, switch, resume, target reached/over-target, complete, cancel, carry-over). | `orderTransitions` |
| `ScheduleSnapshot` | Full applied package + metadata for one revision (keyPath `versionId`, `active` flag, supersession link). | `scheduleSnapshots` |

Sessions carry `periodId`, `businessDate`, `scheduleEntryId`, `scheduleEntryRecordId`, `lineKey` so
that inspection events remain tied to their period across days. Switching, pausing, closing or
carrying over never deletes previous events or sessions.

---

## 3. Quantities — explicit separation

The UI and records keep the following quantities distinct:

| Field | Meaning | Source |
| --- | --- | --- |
| `totalOrderQuantity` | Total quantity of the production order as declared in the schedule package. | Schedule entry (optional) |
| `dailyScheduledQuantity` | **Provisional first-pass QC target for the day** (working assumption: `dailyScheduledQuantity` is used as the QC objective; it is not an official production count). | Schedule entry; carry-over planning quantity |
| `firstPassInspected` (1er contrôle) | Pieces recorded in 1er contrôle for the period. | Inspection events |
| `conforme`, `retouche`, `rejete` | First-pass outcomes. | Inspection events |
| `reinspectionInspected` (+ conforme/retouche/rejete) | Reinspection outcomes, counted separately; never included in `firstPassInspected` nor in the target. | Inspection events (mode `reinspection`) |
| `overTargetCount` | First-pass pieces recorded after target reached under explicit authorised over-target. | Inspection events |
| `actualProducedQuantity` | Available actual production quantity if a source provides it. | `null` in the pilot — never derived from QC events |
| `remainingPlannedQcTarget` | `max(0, dailyScheduledQuantity − firstPassInspected)` — a **planning** quantity. | Derived |

Rules enforced:

- Actual production is never derived from QC events.
- Uninspected pieces are never labelled « non produites »: wording always says « quantité de
  planification QC (non issue de la production réelle) ».
- No accepted-quantity formula (e.g. FPY, yield) is invented; only recorded outcomes and explicit
  differences are displayed.
- The period displays « Production officielle : en attente de confirmation » until an authorised
  source confirms it. No such source exists in the pilot.

---

## 4. Schedule import (Study 4 contract)

The pilot reuses the existing provisional Study 4 export contract:

- `format`: `alsico-study4-schedule-export`
- `schemaVersion`: `1.0.0`, `contractVersion`: `1.0.0`
- `contractStatus`: `provisional-pending-alsico-signoff`
- `sourceApplication`, `scheduleVersion` (`versionId`, `revisionLabel`, `sequenceNumber`, `status`,
  `supersedesVersionId`, `coveredDateRange`), `sourceProvenance`, `idempotency`, `recordCounts`,
  `entries[]`.
- The contract remains provisional pending ALSICO/Study 4 sign-off; no endpoint is assumed and the
  Study 4 browser database is never accessed. The file is selected locally on the tablet.

Flow: choose JSON file (or voluntarily load the separate synthetic presentation dataset) → local
validation of schema/provenance/quantities → preview (line filter, date, entry count, revision
state, warnings) → explicit apply → snapshot persisted offline.

Import rules:

- Duplicate import of the **currently active** `versionId` is idempotent (`duplicate: true`, nothing
  rewritten, no new periods/events).
- Same `exportId` used by another version is refused (`DUPLICATE_EXPORT`).
- A version that is not `published` is refused (`VERSION_NOT_APPLICABLE`).
- A **lower sequence number** than the active revision is refused (`REVISION_STALE`), including a
  re-import of a superseded historical snapshot.
- Same sequence number with a different version is refused (`REVISION_CONFLICT`).
- Entries for other lines/dates are stored in the snapshot but the day queue and selection only use
  entries matching the workstation line and business date (plus explicit local carry-over entries).
- A new revision never rewrites prior entries, periods, events or snapshots. If a period is active
  when a newer revision is applied, the active period keeps its original quantity/target and its
  events; a revision notice is stored and displayed (banner outside Planning, notice card in
  Planning). Active-order changes are explicitly named in the notice message.
- Cancelled entries remain stored in their revision for history with `entryStatus: 'cancelled'`.
- A missing schedule is never replaced by fake orders; the empty state says « Aucun planning
  disponible. » and offers the import action.

Validation error codes are emitted by `validateSchedulePackage` / `previewSchedulePackage` / repository
(`INVALID_PACKAGE`, `INVALID_FORMAT`, `UNSUPPORTED_SCHEMA_VERSION`, `UNSUPPORTED_CONTRACT_VERSION`,
`MISSING_*`, `INVALID_*`, `DUPLICATE_ENTRY_ID`, `EMPTY_SCHEDULE`, `RECORD_COUNT_MISMATCH`,
`LINE_REQUIRED`, `NO_ENTRIES_FOR_LINE`, `VERSION_NOT_APPLICABLE`, `REVISION_STALE`,
`REVISION_CONFLICT`, `DUPLICATE_EXPORT`, `TRANSACTION_FAILED`, …). Warnings (`NO_ENTRY_FOR_DATE`,
`ENTRY_OUTSIDE_RANGE`) do not block an explicitly confirmed import.

---

## 5. Planning du Jour screen

Route: navigation tab « Planning ».

Header: « Planning du Jour », subtitle « Planning local importé depuis un package Study 4 · aucune
synchronisation externe ». Toolbar shows business date picker, assigned line, source system + file
name, revision label + sequence, last import timestamp, number of planned orders.

For each row: queue position (▶ for the active entry), order number, reference, designation,
provisional daily objective, total order quantity when provided, QC progress bar and counters
(1er contrôle, Conforme/Retouche/Rejeté, Recontrôles hors objectif, Dépassement when > 0), status
badge, production confirmation badge (only when relevant), carry-over tag and note, illustration
when mapped (existing garment assignment logic, no invented mapping), and contextual actions
(Démarrer / Reprendre / Ouvrir le contrôle, Annuler for upcoming/paused).

Statuses (`ENTRY_STATUS_LABELS`): `À venir`, `En cours`, `En pause`, `Objectif atteint`,
`Contrôle terminé`, `En attente de confirmation`, `Reporté`, `Annulé`, `Remplacé` (prior-revision
non-active entries when still displayed through a preserved active entry). A completed period shows
both « Contrôle terminé » (QC status) **and** « Production : En attente de confirmation »
(production status) — schedule/QC status is always distinct from official production completion.

A `<details>` block lists all retained schedule versions with revision label, sequence, active or
replaced status and source file. When the active period belongs to another date/revision, an
« COMMANDE ACTIVE CONSERVÉE » card shows it without mixing it into the displayed day's queue.

Screenshots: `screenshots/alsico-qc-v2-scheduling/` (generated by
`scripts/capture-v2-scheduling-screenshots.mjs` on a pilot-mode build with the synthetic dataset).

---

## 6. Automatic selection and multi-order workflow

Selection (`resolveAutomaticSelection`, recalculated at boot and after lifecycle actions):

1. If the workstation line is not configured → `action: 'none', reason: 'LINE_REQUIRED'`.
2. If an active period exists for this line (status non-terminal: in progress, paused, target
   reached) → `action: 'resume'` with the period, session and order.
3. If no active schedule exists → `action: 'none', reason: 'NO_SCHEDULE'`.
4. Otherwise scan active entries for the line/business date in order (`sequenceInDay`, source row,
   date, order, id), ignoring cancelled and terminal entries; the first entry whose period is
   `upcoming` or `paused` → `action: 'ready'` with its queue position, period and order.
5. Otherwise → `action: 'none', reason: 'NO_ELIGIBLE_ENTRY'`.

The ready view shows the selected order, provisional target, already inspected count, total order
quantity and mapped illustration. Nothing is written before the explicit button confirmation
(« Démarrer le contrôle » / « Reprendre le contrôle »).

Multiple orders on the same day/line:

- Only one period is active at a time (`activePeriodId` / `activeSessionId` meta). Starting another
  order without confirmation raises `ACTIVE_PERIOD_EXISTS`; the UI always asks via a switch modal.
- Confirming a switch pauses the previous period and its session (events preserved), logs
  `order-switched-away` then `order-switched-to` transitions and journal entries, and opens/creates
  the target period/session. Recording or undoing on a paused session is refused (`PERIOD_PAUSED`).
- A paused order can be resumed from the planning row or from the ready view; this uses the same
  audited switch logic and preserves the original session and events.
- `Passer à la prochaine commande` (workspace) and `Prochaine commande planifiée` (target panel)
  propose the next entry whose status is `upcoming` or `paused`; switching never erases the previous
  session. Going back to an active order from Planning opens it directly.

---

## 7. Provisional target, over-target and reinspection

Provisional rule (to confirm with ALSICO): `dailyScheduledQuantity` is the first-pass QC target for
the schedule entry; reaching it is a **QC objective**, not official production completion.

- While `firstPassInspected < dailyScheduledQuantity`, normal recording proceeds; remaining target
  is shown as a planning quantity, never as unproduced pieces.
- When `firstPassInspected >= dailyScheduledQuantity`:
  - period status becomes `target-reached` (transition `target-reached`);
  - a notification panel « Objectif quotidien atteint » shows the summary and the next planned
    order;
  - additional **first-pass** recordings are blocked (`TARGET_REACHED`; UI disables outcomes and
    explains why);
  - available actions: « Terminer le contrôle », « Continuer le contrôle avec dépassement »,
    « Effectuer un recontrôle », « Reporter le reliquat » (if remaining > 0, which cannot occur at
    target unless overridden), « Passer à la prochaine commande ».
- Over-target continuation: requires a non-empty reason. `continueOverTarget` stores
  `overTargetAuthorized`, `overTargetReason`, timestamp, logs `over-target-authorized` transition
  and journal entry. Each additional first-pass event records `overTarget: true`,
  `overTargetReason`, `auditFlags: ['over-target']`, increments `overTargetCount`, appends to
  `overTargetHistory`, logs `over-target-continued`, and flags the journal entry. Undoing the last
  over-target action restores target-reached state and clears the authorisation when count returns
  to 0; the undone event remains in history.
- Reinspection (Recontrôle) is a separate mode with separate counters
  (`reinspectionInspected`/Conforme/Retouche/Rejeté). It never increments `firstPassInspected`, never
  counts toward the target, and is displayed as « Recontrôles séparés : N (hors objectif
  quotidien) ». Defects/results are preserved. Pilot scope is order/period-level reinspection only;
  no garment-level traceability is invented. The data model keeps event `periodId`,
  `scheduleEntryId`, `businessDate` so a future garment linkage can be added without rewriting
  events.

---

## 8. Closing a period, cancelling, carrying over

Closing (`Terminer le contrôle`):

- Allowed with an optional note; sets period `completed`, `closedAt`, `completionReason`,
  `productionCompletionStatus: 'unconfirmed'`, closes the session, clears active meta, logs
  `period-completed`.
- Partial completion is allowed: `firstPassInspected` may be below the daily target. The remaining
  quantity is shown as a planning quantity, not as unproduced production.
- After closure, recording/undoing/restarting on that period is refused (`PERIOD_CLOSED`). Prior
  session and events are preserved and remain visible in counters/history.
- The completion notice explicitly states « Production officielle : en attente de confirmation »
  and proposes the next eligible entry; the app then shows the ready view for that entry.

Cancelling a planned entry (`Annuler` in Planning, upcoming/paused only):

- Marks the entry `entryStatus: 'cancelled'` with timestamp/reason, closes its period as `cancelled`
  (if any), preserves session/events, clears active meta, logs `entry-cancelled`.
- Repeating cancellation is idempotent (`duplicate: true`); the entry stays in the day history with
  its cancelled status and events. Starting or recording on it is refused (`ENTRY_CANCELLED` /
  `PERIOD_CLOSED`).

Carry-over of remaining target (`Reporter le reliquat`):

- The remaining quantity is `max(0, dailyScheduledQuantity − firstPassInspected)` — explicitly
  labelled as a planning quantity, not actual production.
- Target date defaults to the **next working day** using a provisional pilot rule: Monday–Saturday
  are working days, Sunday is skipped (`nextBusinessDateIso`). Example in tests: Saturday →
  Monday. This rule is fixed in the pilot and flagged for ALSICO confirmation/configurability.
  Users can choose a later date in the modal; a date must be later than the period date.
- Creates a new entry on the chosen date with deterministic id
  `carry-${sourceScheduleEntryId}-${nextDate}`, `origin: 'local-carry-over'`, quantity = remaining,
  `carriedFrom*` links and the planning-quantity label. Links the new upcoming period to the old
  period (`carriedFromPeriodId` / `carriedToPeriodId`), closes the old period as `carried-over`
  (`productionCompletionStatus: 'unconfirmed'`), keeps the old session and events untouched, and
  logs `period-carried-over` + `carry-over-created`.
- The original day's planning still shows the original entry as « Reporté »; the new day's planning
  shows only that day's entries, including the carry-over row with tag « Report de reliquat » and
  the note « quantité de planification (non issue de la production réelle) ». Day history and order
  period history (`listInspectionPeriods`) keep both days linked.
- Repeating carry-over on the same period is refused (`PERIOD_CLOSED`); an existing carry entry for
  the same source/date is refused (`CARRY_OVER_EXISTS`).

---

## 9. Persistence, atomicity, backup and restore

- IndexedDB `DB_VERSION = 2`, with versioned migration adding `scheduleSnapshots`, `scheduleDays`,
  `scheduleEntries`, `inspectionPeriods`, `orderTransitions` (see `docs/database-schema.md`).
- Atomic transactions are used for schedule import/application, period start/switch/resume, complete,
  over-target, cancel, carry-over, inspection recording and undo. Failure injection tests verify no
  partial writes and no loss.
- The schedule snapshot stores the complete package offline (`scheduleSnapshots.package`) and applied
  revision metadata in `meta.activeSchedule`; selection/planning reads only local data. Offline test
  stubs `window.fetch` and asserts zero calls during preview/apply/select/start/record.
- Backup format `alsico-qc-backup` version 1 remains; its `data` now also carries
  `scheduleSnapshots`, `scheduleDays`, `scheduleEntries`, `inspectionPeriods`, `orderTransitions`
  (in addition to meta/orders/sessions/events/photos/journal). The `summary` object keeps its exact
  six keys `{ orders, sessions, events, photos, journal, garmentAssignments }`. Restore remains
  atomic across all eleven stores and restores schedule snapshots, active revision, revision notices
  context, periods and transitions. See `docs/backup-restore.md`.

---

## 10. Synthetic demonstration dataset (presentation only)

- `buildDemoSchedulePackage({ businessDate, line })` produces a separately identifiable synthetic
  package: `_notice` « JEU DE DÉMONSTRATION SYNTHÉTIQUE — VALEURS FICTIVES. Présentation uniquement,
  aucune donnée réelle ALSICO. », `sourceApplication.id = 'alsico-qc-synthetic-dataset'`, name « Jeu
  de démonstration synthétique — présentation uniquement », revision `DEMO-SYNTH-R1`, provenance
  `sourceSystem: 'synthetic-demo-dataset'`, orders `SYNTH-OF-2001/2002/2003` with fictitious
  references/designations and quantities 4/3/3 (totals 20/15/12).
- It is **never loaded automatically**: it is only loaded when the user presses « Prévisualiser le
  jeu synthétique de présentation » in the import modal. It is clearly labelled in the preview, the
  applied notice, the planning source/provenance fields and the snapshot.
- First launch without a schedule shows the clean empty state « Aucun planning disponible. » with an
  import action and zero orders/sessions/events/snapshots in the database (verified by tests).
- Production build contains no legacy demonstration data (`Sonia Ben Ali`, old OF numbers, `MEWA`,
  `alsico-qc-demo`, mock data) — verified by the release suite.

---

## 11. Provisional assumptions to confirm with ALSICO

| # | Pilot assumption | Status | Question for ALSICO / Study 4 |
| --- | --- | --- | --- |
| 1 | `dailyScheduledQuantity` is used as the provisional daily first-pass QC target. | Provisional | Is the Study 4 daily quantity the QC objective, or only a production plan to split by QC rules? |
| 2 | Target reached blocks first-pass recording until an explicit motivated over-target authorisation. | Provisional | Who is allowed to authorise over-target, and should it be recorded as a supervisor action rather than an inspector self-authorisation? (No fake supervisor auth is implemented.) |
| 3 | Working days are Monday–Saturday; Sunday is skipped for default carry-over date. | Provisional | What is the real factory calendar (holidays, Sundays, shifts)? |
| 4 | Carry-over remaining target = `max(0, dailyScheduledQuantity − firstPassInspected)` and creates a local planning entry on the next day. | Provisional | Should carry-over be decided by planning supervision instead of the QC tablet? Should it create a new planning revision? |
| 5 | Multiple orders per line/day are ordered by `sequenceInDay`, then source row, date, order number, id. | Provisional | Confirm tie-breaking and whether shifts should split queues. |
| 6 | Only `upcoming`/`paused` periods are proposed automatically; `target-reached` is resumed only if it is the active period. | Provisional | Should a target-reached inactive order be proposed before later upcoming orders? |
| 7 | A period can be closed even if the daily target is not reached (partial completion); no production completion is confirmed. | Provisional | Is partial QC closure acceptable, and which authorised source may later confirm official production completion? |
| 8 | One active period per workstation line; switching pauses the previous one. | Provisional | Can a line have parallel orders or counters/operators? |
| 9 | Reinspection is tracked at period/order level only, with separate counters. | Provisional | Should reinspection later be linked to garment identifiers or defect types? |
| 10 | Schedule revisions are accepted only with increasing sequence numbers; stale/conflict refused; active period keeps its original target. | Provisional | What is the official revision/void/cancel governance in Study 4? |
| 11 | The Study 4 JSON contract (`study4-schedule-export` v1.0.0) remains `provisional-pending-alsico-signoff`. | Provisional | Validate field names (especially `dailyScheduledQuantity`, entry status, provenance) with Study 4. |
| 12 | Android package remains `com.alsico.qc.dev` debug-only; no production signing. | Pilot | Approve final application id, signing process and hardware validation on the target tablet. |
| 13 | Official production completion remains « En attente de confirmation » throughout the pilot. | Pilot | Define the authorised source of truth that confirms production completion. |

---

## 12. Automated coverage

`tests/suites/schedule.test.mjs` starts a dedicated pilot-mode Vite server (no demo seed) and runs:

- **Repository/domain browser cases** (`tests/browser/schedule-cases.js`, 13 cases on
  `tests/harness.html`): Study 4 validation/schema/provenance/quantities/warnings; idempotent import,
  duplicate export collision, revoked version refusal; automatic first-order selection and explicit
  start; multiple orders/day with pause/resume/audited switch; target reached, first-pass block,
  motivated over-target audited events, separated reinspection and undo; period completion with
  production still unconfirmed, partial completion, next-order proposal; business-day carry-over
  (Saturday → Monday), linked entries/periods, preserved history; schedule revisions (stale/conflict
  refusal, notice, active retention, history non-rewrite, cancellation history); cancelled entry
  history; first launch without schedule and separate synthetic dataset; offline availability and
  close/reopen recovery; transaction failure atomicity; backup/restore of snapshots, revisions,
  periods, transitions and events.
- **UI interface cases** (5 cases on the pilot app): first launch empty state; synthetic import
  preview/apply/idempotent re-preview and day queue; full workflow target → over-target modal →
  reinspection → completion → next order; audited switch, resume, carry-over and next-day planning;
  invalid JSON/schema import without writes and revision notice/banner/stale refusal.

Existing suites (`storage`, `garments`, `interaction`, `persistence`, `layout`, `sound`, `release`)
continue to pass: `node tests/run-tests.mjs` reports **106/106 passing** (88 existing + 18
scheduling). Screenshots are reproducible with `node scripts/capture-v2-scheduling-screenshots.mjs`,
and the Android build is a debug-only artifact (never production-signed); see
`docs/v2-scheduling-pilot-report.md`.
