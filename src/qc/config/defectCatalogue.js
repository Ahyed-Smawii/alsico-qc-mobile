/**
 * Preliminary defect categories extracted from the existing paper report.
 * IMPORTANT: No official defect codes are invented here.
 * All wording remains preliminary until verified against the final validated paper form.
 */
export const PRELIMINARY_DEFECTS = [
  { id: 'def-points-casses', label: 'Points cassés', category: 'Couture' },
  { id: 'def-points-sautes', label: 'Points sautés', category: 'Couture' },
  { id: 'def-arret', label: 'Arrêt', category: 'Couture' },
  { id: 'def-ourlet', label: 'Ourlet', category: 'Finition' },
  { id: 'def-couture-mal-faite', label: 'Couture mal faite / mal achevée', category: 'Couture' },
  {
    id: 'def-fourrure-couture',
    label: 'Fourrure sur la couture',
    category: 'À vérifier',
    wordingToVerify: true,
    note: 'Libellé préliminaire à vérifier sur la fiche papier',
  },
  { id: 'def-tache', label: 'Tache', category: 'Tissu / Aspect' },
  { id: 'def-trace-aiguille', label: "Trace d'aiguille", category: 'Tissu / Aspect' },
  { id: 'def-fil-non-coupe', label: 'Fil non coupé', category: 'Finition' },
  { id: 'def-autre', label: 'Autre', category: 'Divers' },
];
