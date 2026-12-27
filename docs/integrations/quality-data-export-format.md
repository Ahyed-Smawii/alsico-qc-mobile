# ALSICO QC — Quality Data Export Format (v1.0.0)

Implementation: `src/qc/integrations/qualityExportService.js`:
`buildQualityExport({ orders, sessions, events, journal, policy, scope, exportedAt, exportId })`
is pure; `createQualityExport(options)` reads the existing IndexedDB stores
(`orders`, `sessions`, `events`, `journal`) in one **read-only** transaction and calls the builder.

A fully labelled non-production sample is in
[`examples/quality-export.example.json`](examples/quality-export.example.json). Every value in it
is fictional and its `_notice` field says so.

## 1. Top-level format

| Field | Content |
| --- | --- |
| `format` | `alsico-qc-quality-export` |
| `schemaVersion` | `1.0.0` |
| `contractVersion` | `1.0.0` |
| `exportId` | unique id for this export run (`exp-…`) |
| `exportedAt` | ISO 8601 UTC timestamp of generation |
| `sourceApplication` | `{ id: "alsico-qc", name: "ALSICO QC", version, channel }` |
| `dataOwnership` | owner, source of truth, no-write-back rule, retention |
| `exportPermissions` | local export, external transfer, photo/identifier/comment policy, sync status |
| `policy` | normalized flags actually applied to the payload |
| `scope` | `orderNumbers` filter or `null` for all local orders; period note |
| `idempotency` | stable key `eventId`, duplicate rule, `exportId` |
| `exclusionSummary` | demo excluded flag/counts, out-of-scope events, excluded categories |
| `recordCounts` | orders, sessions, active events, annulled events, raw events considered |
| `events` | active quality-inspection events (raw events, see quality-event-contract.md) |
| `annulledEvents` | annulment records derived from the journal (never in `events`/aggregates) |
| `sessions` | derived session summaries (full local session snapshot) |
| `aggregates` | derived statistics computed only from `events` |

## 2. Raw events vs aggregated statistics

- **`events`** are raw inspection records: one row per validated piece action. They are the
  reference for any downstream computation.
- **`sessions`** are summaries derived from the local session snapshot and included/annulled
  event ids. They are marked `recordType: "quality-inspection-session"`.
- **`aggregates`** are explicitly labeled `derived: true`, `derivedFrom: "events actifs
  uniquement …"`. They are a convenience snapshot; a consumer that changes filters or wants
  historical recomputation must recompute from `events`.
- `aggregates.qualityRate.overall = conforme / totalInspected` (rounded to 4 decimals) and
  `qualityRate.firstPass` is computed on `firstPass` events only. Rates are `null` when the
  denominator is zero (not 0, not invented).
- Defect occurrences count each selected defect once per piece; `pieces` counts distinct events
  carrying that defect. `byMode` separates `firstPass` and `reinspection`.
- `byProductionLine`, `byProduct` and `byOrder` give counts, `qualityRate`, and first-pass
  inspected/conforme/rate for each group. Groups come only from fields present in the stored
  records (order line, product reference, order number).

## 3. Filtering and exclusions

- **Demo origin:** any event `origin === "demo-seed"`, or attached to a `demo-seed` session or
  order, is excluded and counted in `exclusionSummary.demoEventsExcluded`. Demo fixtures use a
  separate test database (`alsico-qc-demo`) and are never present in the production build.
- **Order scope:** `scope: { orderNumbers: ["OF-…"] }` limits sessions/events to those orders;
  events outside are counted as `outOfScopeEvents`.
- **Photos:** never included. `photoAttached` is boolean metadata only.
- **Comments / operator / inspector references:** omitted unless the caller explicitly asks with
  `policy.includeComments`, `policy.includeOperatorReference`,
  `policy.includeInspectorReference` (default `false`). These identifiers are personal or
  sensitive data and require a company-approved policy before inclusion.
- **Annulments:** events with an `action-undone` journal entry are excluded from `events`,
  `aggregates` and `sessions.activeEventIds`, and appear in `annulledEvents` and
  `sessions.annulledEventIds`.

## 4. Example call

```js
import { createQualityExport } from '../src/qc/integrations/qualityExportService.js';

// Local, read-only, on-device generation — no network call.
const exportPayload = await createQualityExport();
// Authorized policy variant (requires company approval before any external transfer):
const withComments = await createQualityExport({ policy: { includeComments: true } });
```

No UI button triggers external transfer; the service is ready for a future company-approved
adapter.

## 5. Guarantees and limits

- No writes, no second copy of the inspection database, no modification of events.
- Stable event ids allow duplicate exports to be deduplicated; annulments are authoritative.
- No invented quantities, machine data, theoretical times, operator names or Divatex fields.
- No photographs, no secrets, no credentials, no endpoints.
