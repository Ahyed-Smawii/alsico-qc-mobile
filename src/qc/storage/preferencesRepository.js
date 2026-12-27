import { STORES } from './schema.js';
import { openDatabase, requestAsPromise, withTransaction } from './database.js';
import {
  SOUND_PREFERENCES_KEY,
  sanitizeSoundPreferences,
} from '../config/soundPreferences.js';

export async function loadSoundPreferences() {
  await openDatabase();
  return withTransaction([STORES.META], 'readonly', async (transaction) => {
    const record = await requestAsPromise(
      transaction.objectStore(STORES.META).get(SOUND_PREFERENCES_KEY),
    );
    return sanitizeSoundPreferences(record && record.value);
  });
}

export async function saveSoundPreferences(input) {
  const preferences = sanitizeSoundPreferences(input);
  const updatedAt = new Date().toISOString();
  await openDatabase();
  return withTransaction([STORES.META], 'readwrite', async (transaction) => {
    await requestAsPromise(
      transaction.objectStore(STORES.META).put({
        key: SOUND_PREFERENCES_KEY,
        value: { ...preferences, updatedAt },
      }),
    );
    return { preferences, updatedAt };
  });
}
