# ALSICO QC — Integration Roadmap and Preparation Layer

## 1. Current state (V1.6)

ALSICO QC is a self-contained, offline-first inspection application. The integration
preparation layer exists in `src/qc/integrations/`:

| Module | Role |
| --- | --- |
| `integrationContracts.js` | contract versions, ownership, permissions, policy normalization, error type |
| `qualityEventSchema.js` | event DTO builder, annulment record builder, event validation |
| `qualitySessionSchema.js` | session summary builder and validation |
| `qualityExportService.js` | pure `buildQualityExport` + read-only `createQualityExport` |
| `integrationStatus.js` | truthful status, active local provider, disabled future adapters |
| `index.js` | public exports |

**Nothing is connected.** The local QC repository remains the only active provider.
`getIntegrationStatus()` reports:

- `localData.message`: `Données enregistrées sur cet appareil.`
- `storage.message`: `Stockage local disponible.`
- `externalSynchronization`: `{ configured: false, status: "not-configured", message:
  "Synchronisation externe non configurée." }`
- Kaizen and Étude 4 adapters: `not-configured`, `enabled: false`.

The UI displays the truthful chip `Données locales` with the title "Données enregistrées sur cet
appareil — synchronisation externe non configurée" and the workspace footer
`<N° OF> · Données enregistrées sur cet appareil — synchronisation externe non configurée`.
No fake "Synchro · 4" counter or simulated success exists anymore.

## 2. Architectural principles

1. ALSICO QC stays the single source of inspection evidence (local IndexedDB).
2. Exports are derived, read-only and versioned; there is no second inspection database.
3. Kaizen Board and Étude 4 are independent future applications; they consume exports and own
   RCA/CAPA/PDCA and analytics respectively.
4. No endpoint, server address, credential, API key or tracker is added before company approval.
5. Stable `eventId` + annulment records provide idempotent re-export and correction handling.
6. Optional photos and sensitive fields (comments, operator/inspector references) are excluded
   by default and require an approved data policy.

See [`architecture-diagram.md`](architecture-diagram.md) for the diagram.

## 3. Integration phases

| Phase | Scope | Prerequisites | Status |
| --- | --- | --- | --- |
| 0. Local pilot | Offline inspection on tablet, local backup/restore, local workstation config | Factory tablet check, internship pilot APK | **This release** |
| 1. Local export file | Add a user-facing "Exporter les événements qualité" action writing a JSON file via the existing file transfer helper | Company approval of export policy and destination | Not started — service ready |
| 2. Data policy sign-off | Approve whether comments / identifier references may leave the tablet; approve retention and access control | Alsico quality + IT/DPO decision | Not started |
| 3. Secure authentication & transport | Replace local workstation config with company-approved auth/session and an approved deposit point | Company IAM, network, security approval | Not started — adapter disabled |
| 4. Digital Kaizen Board | Separate application consuming `events`/`annulledEvents` for Pareto, 5 Pourquoi, Ishikawa, CAPA, PDCA | Phases 1–3 + Kaizen app development | Not started |
| 5. Étude 4 Data Exploitation | Separate application consuming versioned exports for KPIs, trends, anomaly detection, early warning | Phases 1–3 + sufficient reliable history | Not started |

No phase may claim "synced" until a real transport and a real server acknowledge data and the
company has approved the policy.

## 4. Configuration interface for a future adapter

A future approved adapter must implement the same contract surface as the disabled adapters:

```js
{
  id, label, status, enabled, configured, requiredConfiguration,
  describe(), isConfigured(),
  connect(), pushQualityEvents(), pullChanges()
}
```

`configure` must receive validated company configuration at runtime (never hardcoded). Until it
exists, calls throw `IntegrationError` with code `INTEGRATION_NOT_CONFIGURED`.

## 5. What must be decided by Alsico (not invented here)

- Final Android application identifier (`.dev` is a pilot identifier).
- Release signing keystore ownership and storage.
- Target factory tablet model and minimum Android version verification.
- Company-approved authentication service and user references.
- Data-sharing policy for comments, operator and inspector references.
- Transport, server/deposit point and retention for future consumers.
