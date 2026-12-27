import { STORES } from './schema.js';
import { openDatabase, requestAsPromise, withTransaction } from './database.js';
import {
  WORKSTATION_CONFIG_KEY,
  sanitizeWorkstationConfig,
} from '../config/workstationConfig.js';

export async function loadWorkstationConfig() {
  await openDatabase();
  return withTransaction([STORES.META], 'readonly', async (transaction) => {
    const record = await requestAsPromise(
      transaction.objectStore(STORES.META).get(WORKSTATION_CONFIG_KEY),
    );
    return sanitizeWorkstationConfig(record && record.value);
  });
}

export async function saveWorkstationConfig(input) {
  const config = sanitizeWorkstationConfig(input);
  const updatedAt = new Date().toISOString();
  await openDatabase();
  return withTransaction([STORES.META], 'readwrite', async (transaction) => {
    await requestAsPromise(
      transaction.objectStore(STORES.META).put({
        key: WORKSTATION_CONFIG_KEY,
        value: { ...config, updatedAt },
      }),
    );
    return { config, updatedAt };
  });
}
