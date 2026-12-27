# ALSICO QC — Bibliothèque locale d'illustrations de vêtements

This document describes the local garment reference library added in V1.3, its product-reference
assignment mechanism and the optional future defect-location overlay. The catalogue and its
assets are deliberately independent from the UI components.

## 1. Bundled illustrations

Source files are kept byte-for-byte in `src/assets/garments/` (four JPEG files and one PNG file).
The original attachments were not modified. Vite imports each file from
`src/qc/config/garmentCatalogue.js`, so the production build emits all five assets under
`dist/assets/` and the application makes no external image request.

| Internal ID | Descriptive name (catalogue `name`) | Picker label (`shortName`) | Type | Local file | Actual format | Intrinsic size | Views | Measurements |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `veste-empiecement-contraste` | Veste de travail à empiècement contrasté | Veste empiècement contrasté | `veste` | `veste-empiecement-contraste.jpg` | JPEG | 460 × 401 | `face` | no |
| `veste-face-dos-annotee` | Veste de travail face et dos avec mesures | Veste face/dos annotée | `veste` | `veste-face-dos-annotee.png` | **PNG** | 1625 × 752 | `face`, `dos` | yes |
| `veste-poches-devant` | Veste de travail à quatre poches devant | Veste quatre poches | `veste` | `veste-poches-devant.jpg` | JPEG | 460 × 396 | `face` | no |
| `salopette-bretelles` | Salopette de travail à bretelles | Salopette à bretelles | `salopette` | `salopette-bretelles.jpg` | JPEG | 401 × 981 | `face` | no |
| `veste-longue-travail` | Veste longue de travail | Veste longue | `veste-longue` | `veste-longue-travail.jpg` | JPEG | 825 × 980 | `face` | no |

### Source attachments → local assets

| Original attachment (visual identification) | Bundled copy | SHA-256 (identical to attachment) |
| --- | --- | --- |
| `ca222c23-…--07e80d1a-…jpg` — jacket with contrasting purple upper yoke and pockets | `veste-empiecement-contraste.jpg` | `879090f78011c4b1be3f2b37f51073d52bfb77f5440e92f9c2315017ebdfc012` |
| `cddf8028-…--c7ecfa71-…png` — jacket front/back with measurement annotations | `veste-face-dos-annotee.png` | `94e71d18b30c980a35a7222dc6ca4e3d8dfce55c9f43c38ab21039d6cb33cfda` |
| `91345dd7-…--a28e02a3-…jpg` — plain jacket with four front pockets | `veste-poches-devant.jpg` | `a69d1451584c46a0c6739276d56688b5b9e4a8e21cf92f7fbd6bb62de5b41522` |
| `8fb655c7-…--16c3c7f4-…jpg` — workwear bib overalls | `salopette-bretelles.jpg` | `d93b97df8b3a38a5340f9a6893be99d22f8dacd0c4c4714ee4c61d2e14f31f6c` |
| `02a757a9-…--dccaf71b-…jpg` — long workwear coat | `veste-longue-travail.jpg` | `4900623d3d20794ce4dd05b162ccc4f6d3250252ac78d065568f71cb0d207e4b` |

Note: the front/back annotated attachment is really a PNG (1625 × 752, signature `89 50 4E 47`),
even though the brief described five JPEGs. It was kept as `.png` without conversion, so both
views and all measurement annotations remain untouched.

## 2. Catalogue module

`src/qc/config/garmentCatalogue.js` is the single source of truth for the library and exports:

- `GARMENT_CATALOGUE` — ordered array of five entries. Each entry contains:
  - `id` — unique internal identifier;
  - `name` / `shortName` — descriptive and compact display names;
  - `type` — `veste`, `salopette` or `veste-longue` (labels in `GARMENT_TYPE_LABELS`);
  - `image` — Vite-imported local asset URL;
  - `format`, `fileName` — preserved original format and file name;
  - `width`, `height` — intrinsic pixel dimensions;
  - `views` — `['face']` or `['face', 'dos']`;
  - `hasMeasurementAnnotations` — true only for `veste-face-dos-annotee`;
  - `productReferences` — always `[]` for now (no confirmed product association);
  - `locationPins` — per-garment verified visual pin coordinates; empty for all five
    unverified drawings.
- `getGarmentById(id)`, `isKnownGarmentId(id)`;
- `describeGarmentViews(garment)` — e.g. `Vues face et dos · Mesures` or
  `Vue devant · Dessin technique`;
- `buildGarmentAlt(garment)` — accessible description, including both views and measurement
  annotations where applicable.

`src/qc/config/garmentAssignments.js` keeps the product-reference mapping separate:

- `DEFAULT_GARMENT_ASSIGNMENTS` — frozen `{}`: **no product reference is mapped by default**;
- `resolveGarmentId(assignments, productReference)` / `resolveGarment(...)` — return `null` when
  no valid assignment exists, which makes the UI render the neutral placeholder;
- `sanitizeAssignments(raw)` — drops invalid keys/garment IDs when loading stored data.

## 3. Display integration

`src/qc/components/GarmentDiagram.jsx` replaces the former generic jacket SVG with:

- the real local drawing (`<img class="qc-garment-img">`, `object-fit: contain`, max-width/height
  100 % so proportions are never stretched, distorted or cropped); or
- a neutral placeholder (`data-testid="garment-placeholder"`, label `Aucune illustration`,
  hint `Sélectionnez un dessin technique`) when no illustration is assigned.

The same component is used consistently in:

1. **Main inspection workspace** — left garment panel of `InspectionWorkspace.jsx`, with the
   view description (`Vues face et dos · Mesures` / `Vue devant · Dessin technique`) and the
   manual `Illustration` selector (`#qc-garment-select`).
2. **Defect-selection interface** — `DefectSelectionModal.jsx` in the optional `Localisation`
   panel (`.qc-affected-garment`).
3. **Rejection confirmation** — compact header thumbnail in `RejectConfirmModal.jsx`
   (`.qc-reject-garment`).

The front/back annotated drawing is displayed whole in every context: both views and every
measurement annotation remain inside the image box (`object-fit: contain`).

## 4. Product-reference association and persistence

No Divatex product reference has been confirmed yet, so no mapping is invented:

| Production order | Product reference | Default illustration | Confirmed association |
| --- | --- | --- | --- |
| `OF-2026-45821` (active demo) | `BL-MEWA-240-NV` | neutral placeholder | none |
| `OF-2026-45834` | `PA-SCAN-118-GR` | neutral placeholder | none |
| `OF-2026-45850` | `VE-ALS-305-BL` | neutral placeholder | none |

### Manual selection (demonstration)

The `Illustration` picker in the workspace lists `Aucune — espace réservé` and the five catalogue
labels. Selecting an entry stores the mapping for the active order's product reference; selecting
`Aucune — espace réservé` removes it and restores the placeholder. The full descriptive name is
kept in the catalogue, alt text and selector `title`.

### Storage

Assignments use the existing V1.2 IndexedDB architecture without changing the schema version:
`src/qc/storage/garmentRepository.js` reads/writes a single record in the key-value `meta` store:

```js
// meta key: 'garmentAssignments'
{
  key: 'garmentAssignments',
  value: {
    assignments: { 'BL-MEWA-240-NV': 'veste-face-dos-annotee' },
    updatedAt: '2026-12-25T…Z'
  }
}
```

- `loadGarmentAssignments()` sanitizes stored assignments; `initializeStorage()` returns them as
  `garmentAssignments` alongside the booted order/session.
- `saveGarmentAssignment(productReference, garmentId)` validates the reference and known garment
  ID, merges the change, and resolves only after the `meta` readwrite transaction commits.
- The UI applies the new illustration only after commit. If the transaction fails, the previous
  selection stays displayed, an understandable alert (`L'illustration n'a pas pu être
  enregistrée. La sélection précédente est conservée. Réessayez.`) appears with `Réessayer`,
  and retrying applies the pending choice. A reload keeps the last committed assignment.
- Assignments are per product reference; clearing one reference leaves the others untouched.
- No inspection event, counter, undo snapshot or photo is modified by an assignment change.

To preconfigure a confirmed mapping in code, edit `DEFAULT_GARMENT_ASSIGNMENTS` in
`src/qc/config/garmentAssignments.js` (for example `{ 'BL-MEWA-240-NV': 'veste-poches-devant' }`)
only when the association is officially confirmed; persisted manual choices override defaults.

## 5. Optional defect-location overlay (future-ready)

- The optional location chips (`col`, `manche-gauche`, `manche-droite`, `devant`, `poche`,
  `ourlet`) remain unchanged and are still never assigned automatically by defect selection.
- Generic coordinates from the former SVG were removed from `src/qc/config/zoneConfig.js`.
  Visual coordinates now live per garment in `GARMENT_CATALOGUE[*].locationPins`.
- All five entries currently have `locationPins: {}` because no coordinate has been verified on
  these drawings. No pin is drawn, the optional location panel still records the chosen
  `locationIds`, and the hint states `repérage visuel non configuré pour ce dessin`.
- Location identification is not a prerequisite: defects can be validated and rejected without
  any location, and zone buttons are not clickable hotspots on the drawing.
- `GarmentDiagram` renders the pin overlay in an SVG whose `viewBox` is the drawing's intrinsic
  `width × height` with `preserveAspectRatio="xMidYMid meet"` — the same fit as the `<img>`
  `object-fit: contain`. Coordinates are percentages of the drawing's own width/height, so a
  verified pin lands on the same garment point at every viewport and container shape.
- To enable a visual marker later, verify its position on that specific drawing and add e.g.
  `locationPins: { col: [50, 14] }` (`[xPercent, yPercent]`, 0–100) to the corresponding
  catalogue entry. Do not copy coordinates between drawings or add official-sounding QC
  categories: the existing location identifiers are illustrative, non-official markers.

## 6. Verification

- `tests/suites/garments.test.mjs` (7 cases): library metadata and preserved source bytes/local
  loading, intrinsic dimensions and proportions, cross-screen consistency (workspace, defect
  modal, rejection confirmation), real reload persistence and clearing, injected save failure
  with previous selection retained and retry, optional locations without invented pins, and an
  end-to-end conforme/retouche-with-photo/history/undo flow with an illustration selected.
- `tests/browser/storage-cases.js` adds a repository case for default emptiness, validation,
  failure atomicity, reopen restoration and per-reference clearing.
- `tests/suites/layout.test.mjs` adds `Illustrations intégrées (poste, modales, erreur)` for
  1280×800, 1024×768 and 800×1280 (overflow, touch targets, text size, image fit/proportions).
- `tests/capture-v1.3-screenshots.mjs` reproduces the captures in
  `screenshots/alsico-qc-v1.3/`.
