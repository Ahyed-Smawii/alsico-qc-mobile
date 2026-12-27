import { STORES } from './schema.js';
import { StorageError, openDatabase, requestAsPromise, withTransaction } from './database.js';
import { getGarmentById, isKnownGarmentId } from '../config/garmentCatalogue.js';
import { sanitizeAssignments } from '../config/garmentAssignments.js';

export const GARMENT_ASSIGNMENTS_KEY = 'garmentAssignments';

export async function loadGarmentAssignments() {
  await openDatabase();
  return withTransaction([STORES.META], 'readonly', async (transaction) => {
    const record = await requestAsPromise(
      transaction.objectStore(STORES.META).get(GARMENT_ASSIGNMENTS_KEY),
    );
    return sanitizeAssignments(record && record.value && record.value.assignments);
  });
}

/**
 * Persists the manual garment illustration choice for one product reference.
 * `garmentId = null` clears the assignment (the UI then shows the placeholder).
 * The write commits in a single meta transaction before resolving.
 */
export async function saveGarmentAssignment(productReference, garmentId) {
  if (typeof productReference !== 'string' || !productReference.trim()) {
    throw new StorageError('VALIDATION_FAILED', 'Référence produit manquante.');
  }
  if (garmentId !== null && garmentId !== undefined && garmentId !== '') {
    if (!isKnownGarmentId(garmentId)) {
      throw new StorageError('VALIDATION_FAILED', 'Illustration de vêtement inconnue.');
    }
  }
  const reference = productReference.trim();
  const normalizedId = garmentId && getGarmentById(garmentId) ? garmentId : null;

  await openDatabase();
  return withTransaction([STORES.META], 'readwrite', async (transaction) => {
    const store = transaction.objectStore(STORES.META);
    const existing = await requestAsPromise(store.get(GARMENT_ASSIGNMENTS_KEY));
    const assignments = sanitizeAssignments(
      existing && existing.value && existing.value.assignments,
    );
    if (normalizedId) {
      assignments[reference] = normalizedId;
    } else {
      delete assignments[reference];
    }
    const updatedAt = new Date().toISOString();
    await requestAsPromise(
      store.put({
        key: GARMENT_ASSIGNMENTS_KEY,
        value: { assignments, updatedAt },
      }),
    );
    return { assignments, updatedAt };
  });
}
