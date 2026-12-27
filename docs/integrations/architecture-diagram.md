# ALSICO QC — Integration Architecture Diagram

```mermaid
flowchart LR
  subgraph TABLET["Tablette d'inspection (hors ligne)"]
    UI["ALSICO QC — interface React\nInspection, Ordres, Historique, Paramètres"]
    WS["Configuration locale du poste\nchaîne · référence inspecteur · langue\n(pas un compte authentifié)"]
    subgraph STORE["IndexedDB locale — source de vérité unique"]
      META["meta\nactiveSessionId, config poste, préférences"]
      ORD["orders"]
      SESS["sessions\nexport/restauration locale\n(compteurs, snapshots undo)"]
      EVT["events\njournal append-only + annulations"]
      PHOTO["photos\nBlob local uniquement"]
      JNL["journal\ninspection-recorded / action-undone"]
    end
    EXP["qualityExportService\nlecture seule, sans écriture\nbuildQualityExport / createQualityExport"]
    BACKUP["Sauvegarde locale complète\nJSON + photos (fichier)"]
    CONTRACTS["src/qc/integrations\ncontrats versionnés 1.0.0"]
  end

  UI --> META
  UI --> ORD
  UI --> SESS
  UI --> EVT
  UI --> PHOTO
  UI --> JNL
  WS --> META

  EVT --> EXP
  SESS --> EXP
  ORD --> EXP
  JNL --> EXP
  CONTRACTS -.schémas.-> EXP

  META --> BACKUP
  ORD --> BACKUP
  SESS --> BACKUP
  EVT --> BACKUP
  PHOTO --> BACKUP
  JNL --> BACKUP

  subgraph FUTURE["Applications séparées futures — NON DÉVELOPPÉES, NON CONNECTÉES"]
    KAIZEN["Digital Kaizen Board\nPareto, 5 Pourquoi, Ishikawa,\nCAPA, PDCA, vérification"]
    STUDY4["Étude 4 — Exploitation des données\nKPIs, tendances, comparaison,\nanomalies, aide à la décision"]
  end

  EXP -. "contrat d'export versionné\n(aucun transport implementé)" .-> GATE
  GATE(("Adaptateurs désactivés\nstatus: not-configured\nSynchronisation externe non configurée"))
  GATE -. "après politique, auth et transport approuvés par Alsico" .-> KAIZEN
  GATE -. "après politique, auth et transport approuvés par Alsico" .-> STUDY4

  LOCAL["Fournisseur actif :\nlocal-qc-repository\n(IndexedDB)"]
  LOCAL --> STORE
```

## Flow summary

1. The inspector records pieces in ALSICO QC; events, session snapshots, photos and the
   append-only journal are written atomically to local IndexedDB.
2. `qualityExportService` reads `orders`, `sessions`, `events` and `journal` in a single
   read-only transaction. It never writes, never touches the network, and excludes `demo-seed`
   records and annulled events from active data.
3. Photos remain in local storage and in the local full backup; they are not part of the
   analytical export.
4. Future consumers (Kaizen Board, Étude 4) are separate applications. Their adapters are
   disabled and throw `INTEGRATION_NOT_CONFIGURED`. No endpoint, server address or credential
   exists in this repository.
5. Any future connection requires Alsico approval of data policy, authentication and transport.

## Trust boundaries

- The tablet is the only place inspection records are created.
- No external tracker, cloud storage, remote image hosting or third-party API is used.
- Local workstation configuration is **not** company authentication.
