/**
 * Demonstration fixture — loaded only in demo/test mode through the
 * @qc-demo-seed alias. It is never bundled by the production build.
 * Fictional values only: no real production or Divatex data.
 */

export const QC_USER = {
  name: 'Sonia Ben Ali',
  initials: 'SB',
  roleLine: 'Inspectrice · Chaîne 03',
};

export const QC_ORDER = {
  numeroOF: 'OF-2026-45821',
  referenceProduit: 'BL-MEWA-240-NV',
  designation: 'Blouson de travail MEWA',
  ligne: 'Chaîne 03',
  operateur: 'OP-2148',
  inspectrice: 'Sonia Ben Ali',
  dateInspection: '12 mai 2026',
  quantitePlanifiee: 120,
  statut: 'Actif',
  sessionSequenceInitiale: 84,
  initialClock: '09:42',
};

export const QC_OTHER_ORDERS = [
  {
    numeroOF: 'OF-2026-45834',
    referenceProduit: 'PA-SCAN-118-GR',
    designation: 'Pantalon technique Scania',
    ligne: 'Chaîne 03',
    operateur: 'OP-2093',
    dateInspection: '12 mai 2026',
    quantitePlanifiee: 250,
    statut: 'Planifié',
  },
  {
    numeroOF: 'OF-2026-45850',
    referenceProduit: 'VE-ALS-305-BL',
    designation: 'Veste haute visibilité',
    ligne: 'Chaîne 03',
    operateur: '—',
    dateInspection: '13 mai 2026',
    quantitePlanifiee: 80,
    statut: 'Planifié',
  },
];

/**
 * Presentation-only grouping of the preliminary paper-report defects.
 * The official defect wording is never renamed here: labels come from PRELIMINARY_DEFECTS.
 */
export const QC_DEFECT_ZONES = [
  {
    id: 'coutures',
    label: 'Coutures',
    defectIds: [
      'def-points-casses',
      'def-points-sautes',
      'def-arret',
      'def-couture-mal-faite',
      'def-fourrure-couture',
    ],
  },
  { id: 'aspect', label: 'Aspect', defectIds: ['def-tache', 'def-trace-aiguille'] },
  { id: 'ourlet', label: 'Ourlet', defectIds: ['def-ourlet'] },
  { id: 'finitions', label: 'Finitions', defectIds: ['def-fil-non-coupe'] },
  { id: 'divers', label: 'Divers', defectIds: ['def-autre'] },
];

/**
 * Zone tag and indicative marker position on the garment diagram.
 * Positions are visual guides only (repères indicatifs, non contractuels).
 */
export const QC_DEFECT_META = {
  'def-points-casses': { zoneId: 'coutures', zoneLabel: 'Coutures', pin: [140, 64] },
  'def-points-sautes': { zoneId: 'coutures', zoneLabel: 'Coutures', pin: [140, 92] },
  'def-arret': { zoneId: 'coutures', zoneLabel: 'Coutures', pin: [140, 120] },
  'def-ourlet': { zoneId: 'ourlet', zoneLabel: 'Ourlet', pin: [140, 214] },
  'def-couture-mal-faite': { zoneId: 'coutures', zoneLabel: 'Coutures', pin: [140, 148] },
  'def-fourrure-couture': { zoneId: 'coutures', zoneLabel: 'Coutures', pin: [140, 176] },
  'def-tache': { zoneId: 'aspect', zoneLabel: 'Aspect', pin: [160, 100] },
  'def-trace-aiguille': { zoneId: 'aspect', zoneLabel: 'Aspect', pin: [120, 100] },
  'def-fil-non-coupe': { zoneId: 'finitions', zoneLabel: 'Finitions', pin: [166, 168] },
  'def-autre': { zoneId: 'divers', zoneLabel: 'Divers', pin: [140, 136] },
};

/**
 * Demonstration figures from the reference:
 * 84 contrôlées = 76 conformes + 7 retouches + 1 rejet.
 * 12 occurrences de défauts sur 8 pièces défectueuses (7 retouches + 1 rejet).
 * Recontrôle is stored separately and starts empty.
 */
export const QC_INITIAL_COUNTS = {
  firstPass: { conforme: 76, retouche: 7, rejete: 1 },
  reinspection: { conforme: 0, retouche: 0, rejete: 0 },
};

export const QC_INITIAL_OCCURRENCES = {
  firstPass: {
    'def-fil-non-coupe': 4,
    'def-points-casses': 3,
    'def-ourlet': 2,
    'def-couture-mal-faite': 2,
    'def-tache': 1,
  },
  reinspection: {},
};

const seedEvent = (sequence, time, outcome, defectIds = []) => ({
  id: `seed-${sequence}`,
  sequence,
  time,
  mode: 'firstPass',
  outcome,
  defectIds,
  comment: '',
  photoAttached: false,
});

export const QC_INITIAL_EVENTS = [
  seedEvent(84, '09:41', 'conforme'),
  seedEvent(83, '09:38', 'retouche', ['def-ourlet', 'def-fil-non-coupe']),
  seedEvent(82, '09:35', 'rejete', ['def-tache']),
  seedEvent(81, '09:33', 'conforme'),
];

export const QC_INITIAL_LAST_ACTION = QC_INITIAL_EVENTS[0];


export function createDemoInitialSession() {
  return {
    current: {
      clock: QC_ORDER.initialClock,
      sessionCount: QC_ORDER.sessionSequenceInitiale,
      counts: QC_INITIAL_COUNTS,
      occurrences: QC_INITIAL_OCCURRENCES,
      events: QC_INITIAL_EVENTS,
      lastAction: QC_INITIAL_LAST_ACTION,
    },
    past: [],
  };
}
