/**
 * Preliminary, configurable defect-category grouping and illustrative garment locations.
 * Not an official ALSICO quality classification or company procedure.
 *
 * Edit this file to adapt:
 * - examinationZones: reminder pills shown on the main workspace;
 * - categories + defectCategory: left-hand filtering in the defect modal;
 * - locations: optional, manually selected location identifiers.
 *
 * Visual pin coordinates are NOT defined here: they depend on the assigned
 * garment illustration and live in garmentCatalogue.js as verified
 * per-garment `locationPins`. Unverified drawings carry no pins.
 */
export const QC_ZONE_CONFIG = {
  examinationZones: ['Fermeture', 'Poches', 'Poche poitrine', 'Ourlet'],

  categories: [
    { id: 'coutures', label: 'Coutures' },
    { id: 'aspect', label: 'Aspect' },
    { id: 'ourlet', label: 'Ourlet' },
    { id: 'finitions', label: 'Finitions' },
    { id: 'divers', label: 'Divers' },
  ],

  // Category assignment is used for filtering and tag display only — never as a garment location.
  defectCategory: {
    'def-points-casses': 'coutures',
    'def-points-sautes': 'coutures',
    'def-arret': 'coutures',
    'def-couture-mal-faite': 'coutures',
    'def-fourrure-couture': 'coutures',
    'def-tache': 'aspect',
    'def-trace-aiguille': 'aspect',
    'def-ourlet': 'ourlet',
    'def-fil-non-coupe': 'finitions',
    'def-autre': 'divers',
  },

  // Optional manual markers; no location is derived automatically from a selected defect.
  locations: [
    { id: 'col', label: 'Col' },
    { id: 'manche-gauche', label: 'Manche gauche', shortLabel: 'Manche G.' },
    { id: 'manche-droite', label: 'Manche droite', shortLabel: 'Manche D.' },
    { id: 'devant', label: 'Devant' },
    { id: 'poche', label: 'Poche' },
    { id: 'ourlet', label: 'Ourlet' },
  ],
};
