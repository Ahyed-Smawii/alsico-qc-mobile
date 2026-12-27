/**
 * Mock production orders structured to mirror future Divatex feed.
 * UI prototype only — no real Divatex integration.
 */
export const MOCK_PRODUCTION_ORDERS = [
  {
    id: 'of-45821',
    numeroOF: 'OF-2026-45821',
    referenceProduit: 'BL-MEWA-240-NV',
    designation: 'Blouson de travail MEWA manches longues — Marine',
    ligne: 'Chaîne 03',
    client: 'MEWA',
    matriculeOperatrice: 'OP-2148 (poste assemblage)',
    dateInspection: '24/12/2026',
    quantiteProduction: 320,
    dejaControleSessionPrecedente: 84,
    statut: 'En cours',
    sourceDonnees: 'Maquette Divatex',
  },
  {
    id: 'of-45834',
    numeroOF: 'OF-2026-45834',
    referenceProduit: 'PA-SCAN-118-GR',
    designation: 'Pantalon technique Scania poches zippées — Gris',
    ligne: 'Chaîne 03',
    client: 'SCANIA',
    matriculeOperatrice: 'OP-2093',
    dateInspection: '24/12/2026',
    quantiteProduction: 250,
    dejaControleSessionPrecedente: 0,
    statut: 'Planifié',
    sourceDonnees: 'Maquette Divatex',
  },
  {
    id: 'of-45850',
    numeroOF: 'OF-2026-45850',
    referenceProduit: 'VE-ALS-305-BL',
    designation: 'Veste haute visibilité bandes rétro — Bleu',
    ligne: 'Chaîne 03',
    client: 'ALSICO PRO',
    matriculeOperatrice: null,
    dateInspection: '25/12/2026',
    quantiteProduction: null,
    dejaControleSessionPrecedente: 0,
    statut: 'Planifié',
    sourceDonnees: 'Maquette Divatex',
  },
];
