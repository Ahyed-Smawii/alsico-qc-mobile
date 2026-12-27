import vesteEmpiecementContraste from '../../assets/garments/veste-empiecement-contraste.jpg';
import vesteFaceDosAnnotee from '../../assets/garments/veste-face-dos-annotee.png';
import vestePochesDevant from '../../assets/garments/veste-poches-devant.jpg';
import salopetteBretelles from '../../assets/garments/salopette-bretelles.jpg';
import vesteLongueTravail from '../../assets/garments/veste-longue-travail.jpg';

/**
 * Reusable local library of garment technical flats bundled with the app.
 * Source files are kept byte-for-byte in src/assets/garments (four JPEG, one PNG).
 * No product reference is mapped here until the association is confirmed.
 */
export const GARMENT_CATALOGUE = [
  {
    id: 'veste-empiecement-contraste',
    name: 'Veste de travail à empiècement contrasté',
    shortName: 'Veste empiècement contrasté',
    type: 'veste',
    image: vesteEmpiecementContraste,
    format: 'jpeg',
    fileName: 'veste-empiecement-contraste.jpg',
    width: 460,
    height: 401,
    views: ['face'],
    hasMeasurementAnnotations: false,
    productReferences: [],
    locationPins: {},
  },
  {
    id: 'veste-face-dos-annotee',
    name: 'Veste de travail face et dos avec mesures',
    shortName: 'Veste face/dos annotée',
    type: 'veste',
    image: vesteFaceDosAnnotee,
    format: 'png',
    fileName: 'veste-face-dos-annotee.png',
    width: 1625,
    height: 752,
    views: ['face', 'dos'],
    hasMeasurementAnnotations: true,
    productReferences: [],
    locationPins: {},
  },
  {
    id: 'veste-poches-devant',
    name: 'Veste de travail à quatre poches devant',
    shortName: 'Veste quatre poches',
    type: 'veste',
    image: vestePochesDevant,
    format: 'jpeg',
    fileName: 'veste-poches-devant.jpg',
    width: 460,
    height: 396,
    views: ['face'],
    hasMeasurementAnnotations: false,
    productReferences: [],
    locationPins: {},
  },
  {
    id: 'salopette-bretelles',
    name: 'Salopette de travail à bretelles',
    shortName: 'Salopette à bretelles',
    type: 'salopette',
    image: salopetteBretelles,
    format: 'jpeg',
    fileName: 'salopette-bretelles.jpg',
    width: 401,
    height: 981,
    views: ['face'],
    hasMeasurementAnnotations: false,
    productReferences: [],
    locationPins: {},
  },
  {
    id: 'veste-longue-travail',
    name: 'Veste longue de travail',
    shortName: 'Veste longue',
    type: 'veste-longue',
    image: vesteLongueTravail,
    format: 'jpeg',
    fileName: 'veste-longue-travail.jpg',
    width: 825,
    height: 980,
    views: ['face'],
    hasMeasurementAnnotations: false,
    productReferences: [],
    locationPins: {},
  },
];

export const GARMENT_TYPE_LABELS = {
  veste: 'Veste de travail',
  salopette: 'Salopette de travail',
  'veste-longue': 'Veste longue de travail',
};

const GARMENT_BY_ID = Object.fromEntries(GARMENT_CATALOGUE.map((garment) => [garment.id, garment]));

export function getGarmentById(garmentId) {
  if (!garmentId || typeof garmentId !== 'string') return null;
  return GARMENT_BY_ID[garmentId] || null;
}

export function isKnownGarmentId(garmentId) {
  return Boolean(getGarmentById(garmentId));
}

export function describeGarmentViews(garment) {
  if (!garment) return null;
  if (garment.views.includes('dos')) {
    return garment.hasMeasurementAnnotations ? 'Vues face et dos · Mesures' : 'Vues face et dos';
  }
  return 'Vue devant · Dessin technique';
}

export function buildGarmentAlt(garment) {
  if (!garment) return 'Aucune illustration de vêtement associée';
  const viewLabel = garment.views.includes('dos')
    ? 'vues face et dos avec annotations de mesures'
    : 'vue devant';
  return `Dessin technique à plat — ${garment.name} (${viewLabel})`;
}
