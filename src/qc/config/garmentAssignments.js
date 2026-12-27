import { getGarmentById } from './garmentCatalogue';

/**
 * Local product-reference → illustration configuration.
 * Deliberately empty: no Divatex product reference has a confirmed drawing yet.
 * Persisted manual selections are stored in the local database (meta store)
 * and merged over these defaults by product reference.
 */
export const DEFAULT_GARMENT_ASSIGNMENTS = Object.freeze({});

export function resolveGarmentId(assignments, productReference) {
  if (!productReference || !assignments) return null;
  const garmentId = assignments[productReference];
  return getGarmentById(garmentId) ? garmentId : null;
}

export function resolveGarment(assignments, productReference) {
  return getGarmentById(resolveGarmentId(assignments, productReference));
}

export function sanitizeAssignments(rawAssignments) {
  if (!rawAssignments || typeof rawAssignments !== 'object') return {};
  const clean = {};
  for (const [reference, garmentId] of Object.entries(rawAssignments)) {
    if (typeof reference === 'string' && reference && getGarmentById(garmentId)) {
      clean[reference] = garmentId;
    }
  }
  return clean;
}
