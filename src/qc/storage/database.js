import { DB_NAME, DB_VERSION, MIGRATIONS, STORES, runMigrations } from './schema.js';

export class StorageError extends Error {
  constructor(code, message, options = {}) {
    super(message);
    this.name = 'StorageError';
    this.code = code;
    if (options.cause !== undefined) this.cause = options.cause;
  }
}

export function isIndexedDbAvailable() {
  return typeof indexedDB !== 'undefined';
}

export function createId(prefix = 'id') {
  const cryptoApi = globalThis.crypto;
  const uuid =
    cryptoApi && typeof cryptoApi.randomUUID === 'function'
      ? cryptoApi.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${uuid}`;
}

function normalizeError(error, fallbackCode, fallbackMessage) {
  if (error instanceof StorageError) return error;
  if (error && error.name === 'QuotaExceededError') {
    return new StorageError('QUOTA_EXCEEDED', 'Espace de stockage local insuffisant.', { cause: error });
  }
  if (error && error.name === 'ConstraintError') {
    return new StorageError('CONSTRAINT_VIOLATION', 'Doublon refusé par la base locale.', { cause: error });
  }
  if (error && error.name === 'InvalidStateError') {
    return new StorageError('TRANSACTION_INACTIVE', 'Transaction locale inactive.', { cause: error });
  }
  const detail = error && error.message ? error.message : '';
  return new StorageError(fallbackCode, detail ? `${fallbackMessage} (${detail})` : fallbackMessage, { cause: error });
}

export function requestAsPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(new StorageError('REQUEST_FAILED', 'Opération locale impossible.', { cause: request.error }));
  });
}

let dbPromise = null;
let dbInstance = null;

export function openDatabase() {
  if (dbPromise) return dbPromise;
  if (!isIndexedDbAvailable()) {
    return Promise.reject(
      new StorageError('DB_UNAVAILABLE', "IndexedDB n'est pas disponible dans cet environnement."),
    );
  }

  dbPromise = new Promise((resolve, reject) => {
    let upgradeError = null;
    let request;
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (error) {
      reject(new StorageError('DB_UNAVAILABLE', "Impossible d'ouvrir la base locale.", { cause: error }));
      return;
    }

    request.onupgradeneeded = (event) => {
      const db = request.result;
      const transaction = request.transaction;
      try {
        const applied = runMigrations(db, event.oldVersion, event.newVersion, transaction, MIGRATIONS);
        if (db.objectStoreNames.contains(STORES.META)) {
          transaction.objectStore(STORES.META).put({
            key: 'schema',
            value: {
              version: event.newVersion == null ? DB_VERSION : event.newVersion,
              appliedMigrations: applied,
              upgradedAt: new Date().toISOString(),
            },
          });
        }
      } catch (error) {
        upgradeError = error;
        try {
          transaction.abort();
        } catch {
          /* transaction already aborting */
        }
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        try {
          db.close();
        } catch {
          /* already closed */
        }
        if (dbInstance === db) dbInstance = null;
        dbPromise = null;
      };
      db.onclose = () => {
        if (dbInstance === db) dbInstance = null;
        dbPromise = null;
      };
      dbInstance = db;
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(
        normalizeError(
          upgradeError || request.error,
          'DB_OPEN_FAILED',
          "Impossible d'ouvrir la base locale.",
        ),
      );
    };

    request.onblocked = () => {
      dbPromise = null;
      reject(new StorageError('DB_BLOCKED', 'La base locale est bloquée par une autre fenêtre.'));
    };
  });

  dbPromise.catch(() => {
    dbPromise = null;
  });
  return dbPromise;
}

export async function closeDatabase() {
  const db = dbInstance;
  dbInstance = null;
  dbPromise = null;
  if (db) {
    try {
      db.close();
    } catch {
      /* already closed */
    }
  }
}

export async function deleteDatabase(name = DB_NAME) {
  await closeDatabase();
  if (!isIndexedDbAvailable()) return false;
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = () => resolve(true);
    request.onerror = () =>
      reject(new StorageError('DB_DELETE_FAILED', 'Suppression de la base locale impossible.', { cause: request.error }));
    request.onblocked = () =>
      reject(new StorageError('DB_BLOCKED', 'Suppression de la base locale bloquée.'));
  });
}

/**
 * Runs `work(tx)` inside a single IndexedDB transaction. The returned promise
 * resolves only once the transaction has committed (`oncomplete`), and is
 * rejected (with the transaction aborted) on any thrown error or request error.
 */
export async function withTransaction(storeNames, mode, work) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    let transaction;
    try {
      transaction = db.transaction(storeNames, mode);
    } catch (error) {
      reject(normalizeError(error, 'TRANSACTION_FAILED', 'Impossible de démarrer la transaction locale.'));
      return;
    }

    let result;
    let failure = null;
    let settled = false;

    const rejectOnce = (error) => {
      if (settled) return;
      settled = true;
      reject(error);
    };
    const resolveOnce = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };

    transaction.oncomplete = () => resolveOnce(result);
    transaction.onabort = () =>
      rejectOnce(
        failure ||
          normalizeError(transaction.error, 'TRANSACTION_ABORTED', 'La transaction locale a été annulée.'),
      );
    transaction.onerror = () => {
      if (!failure) {
        failure = normalizeError(transaction.error, 'TRANSACTION_FAILED', 'La transaction locale a échoué.');
      }
    };

    Promise.resolve()
      .then(() => work(transaction))
      .then(
        (value) => {
          result = value;
        },
        (error) => {
          failure = normalizeError(error, 'TRANSACTION_FAILED', "L'opération locale a échoué.");
          try {
            transaction.abort();
          } catch {
            rejectOnce(failure);
          }
        },
      );
  });
}
