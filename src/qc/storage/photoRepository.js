import { STORES } from './schema.js';
import { StorageError, createId, requestAsPromise, withTransaction } from './database.js';

export function buildPhotoRecord({ blob, name, sessionId, eventId, orderId, createdAt }) {
  return {
    id: createId('photo'),
    name: name || 'Photo jointe',
    type: blob.type || 'application/octet-stream',
    size: typeof blob.size === 'number' ? blob.size : 0,
    blob,
    sessionId,
    eventId,
    orderId,
    createdAt,
  };
}

export function putPhotoInTransaction(transaction, record) {
  return requestAsPromise(transaction.objectStore(STORES.PHOTOS).put(record));
}

export async function getPhoto(photoId) {
  if (!photoId) return null;
  return withTransaction([STORES.PHOTOS], 'readonly', async (transaction) => {
    const record = await requestAsPromise(transaction.objectStore(STORES.PHOTOS).get(photoId));
    return record || null;
  });
}

export async function getPhotoBlob(photoId) {
  const record = await getPhoto(photoId);
  if (!record || !(record.blob instanceof Blob)) {
    throw new StorageError('PHOTO_NOT_FOUND', 'Photo locale introuvable.');
  }
  return record.blob;
}

export async function listPhotosByEvent(eventId) {
  return withTransaction([STORES.PHOTOS], 'readonly', async (transaction) => {
    const records = await requestAsPromise(
      transaction.objectStore(STORES.PHOTOS).index('by_event').getAll(eventId),
    );
    return records || [];
  });
}
