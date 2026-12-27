# Digital Kaizen Board — Integration Specification (future separate application)

Status: **architecture and contract only. The Kaizen Board is not developed inside ALSICO QC
and is not connected.** Adapter: `digitalKaizenBoardAdapter` in
`src/qc/integrations/integrationStatus.js` (disabled, `status: "not-configured"`).

## 1. Separation of responsibilities

| Concern | ALSICO QC (this app) | Digital Kaizen Board (separate future app) |
| --- | --- | --- |
| Inspection recording | **Owns** — session, events, defects, mode, photos, undo | Never writes inspection records |
| Source of truth | Local IndexedDB on the tablet | Owns its own improvement database |
| Evidence | Publishes read-only quality events | Consumes events as evidence |
| RCA (5 Pourquoi, Ishikawa, cause racine) | Not implemented and will not be | **Owns** |
| CAPA, responsables, échéances, PDCA, vérification | Not implemented and will not be | **Owns** |
| Prioritisation, Pareto, suivi d'actions | Not implemented | **Owns** |

ALSICO QC must not duplicate root-cause or action-plan features; the Kaizen Board must not
mutate QC events or counters.

## 2. What the Kaizen Board retrieves

Through the versioned export (`qualityExportService`) the Board can obtain:

- quality defect events (`events`): one per active inspected piece, with stable `eventId`;
- defect frequencies (`aggregates.defects`, or recomputed from `events.defectIds`);
- production-order context (`orderNumber`, `productReference`, `productDesignation`);
- product references (`productReference`) and production lines (`productionLine`);
- inspection periods (`recordedAt`, `eventLocalTime`, session `openedAt`/`updatedAt`);
- quality-rate changes (compare `aggregates` across exports or recompute from `events` by date);
- links to source inspection records (`eventId`, `sessionId`, `orderNumber`).

The Board must store the returned `eventId` / `sessionId` as references so every kaizen card can
link back to the inspection evidence. It cannot fetch photos: photos stay local unless a future
company-approved transport is defined.

## 3. Defect evidence and annulments

- Only `events` (active) are valid defect evidence.
- `annulledEvents` lists events undone by the inspector. The Board must remove them from any
  active analysis and keep them only as history if its own policy allows.
- Re-exporting is idempotent: deduplicate on `eventId`.

## 4. Required configuration before any connection

The adapter exposes `requiredConfiguration` and refuses every operation with
`INTEGRATION_NOT_CONFIGURED` until a company-approved integration exists:

1. Alsico-approved data-sharing policy (what leaves the tablet, retention, access control);
2. company-approved authentication and authorization mechanism (no fake or local-only
   authentication is presented as secure accounts);
3. company-approved transport and deposit point — **no endpoint or server address is defined or
   invented in this repository**.

## 5. Adapter interface (disabled today)

```js
digitalKaizenBoardAdapter.describe();            // metadata + requiredConfiguration
digitalKaizenBoardAdapter.isConfigured();        // false
await digitalKaizenBoardAdapter.connect();       // throws INTEGRATION_NOT_CONFIGURED
await digitalKaizenBoardAdapter.pushQualityEvents(); // throws INTEGRATION_NOT_CONFIGURED
await digitalKaizenBoardAdapter.pullChanges();   // throws INTEGRATION_NOT_CONFIGURED
```

The active provider remains the local QC repository (`localRepositoryAdapter`).
No network calls, no simulated success, no "Synchro" counter exist.
