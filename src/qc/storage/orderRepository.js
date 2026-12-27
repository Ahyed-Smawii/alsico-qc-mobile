import { STORES } from './schema.js';
import {
  StorageError,
  createId,
  openDatabase,
  requestAsPromise,
  withTransaction,
} from './database.js';
import { createEmptySessionState, formatClock } from '../utils/inspection.js';
import { loadWorkstationConfig } from './workstationRepository.js';

function trimmed(value, maxLength) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function formatFrenchDate(date) {
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);
  } catch {
    const pad = (value) => String(value).padStart(2, '0');
    return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
  }
}

export function sessionIdForOrder(numeroOF) {
  return `session-${numeroOF}`;
}

/**
 * Creates a production order from manual local entry for controlled pilot use.
 * No external source is contacted and no value is pre-filled from a server.
 */
export async function createManualOrder(input = {}) {
  const date = new Date();
  const now = date.toISOString();
  const workstation = await loadWorkstationConfig();

  const numeroOF = trimmed(input.numeroOF, 40);
  const referenceProduit = trimmed(input.referenceProduit, 60);
  const designation = trimmed(input.designation, 120);
  const ligne = trimmed(input.ligne, 60) || workstation.ligne;
  const operateur = trimmed(input.operateur, 60);
  const quantite = Number(
    typeof input.quantitePlanifiee === 'string'
      ? input.quantitePlanifiee.trim()
      : input.quantitePlanifiee,
  );

  if (!numeroOF) {
    throw new StorageError('VALIDATION_FAILED', "Le numéro d'ordre de fabrication est obligatoire.");
  }
  if (!referenceProduit) {
    throw new StorageError('VALIDATION_FAILED', 'La référence produit est obligatoire.');
  }
  if (!designation) {
    throw new StorageError('VALIDATION_FAILED', "La désignation de l'ordre est obligatoire.");
  }
  if (!ligne) {
    throw new StorageError('VALIDATION_FAILED', 'La chaîne de production est obligatoire.');
  }
  if (!Number.isInteger(quantite) || quantite <= 0) {
    throw new StorageError(
      'VALIDATION_FAILED',
      'La quantité planifiée doit être un nombre entier supérieur à 0.',
    );
  }
  if (quantite > 100000) {
    throw new StorageError('VALIDATION_FAILED', 'La quantité planifiée est trop élevée.');
  }

  const sessionId = sessionIdForOrder(numeroOF);
  await openDatabase();
  return withTransaction(
    [STORES.META, STORES.ORDERS, STORES.SESSIONS, STORES.JOURNAL],
    'readwrite',
    async (transaction) => {
      const ordersStore = transaction.objectStore(STORES.ORDERS);
      const sessionsStore = transaction.objectStore(STORES.SESSIONS);
      const existingOrder = await requestAsPromise(ordersStore.get(numeroOF));
      if (existingOrder) {
        throw new StorageError(
          'ORDER_EXISTS',
          "Un ordre de fabrication avec ce numéro existe déjà sur cet appareil.",
        );
      }
      const existingSession = await requestAsPromise(sessionsStore.get(sessionId));
      if (existingSession) {
        throw new StorageError(
          'ORDER_EXISTS',
          "Une session locale existe déjà pour ce numéro d'ordre.",
        );
      }

      const emptyState = createEmptySessionState({ clock: formatClock(date) });
      const order = {
        numeroOF,
        referenceProduit,
        designation,
        ligne,
        operateur: operateur || '—',
        inspectrice: workstation.inspecteurRef || '',
        dateInspection: formatFrenchDate(date),
        quantitePlanifiee: quantite,
        statut: 'Actif',
        createdAt: now,
        updatedAt: now,
        origin: 'local-manual',
      };
      const session = {
        id: sessionId,
        orderId: numeroOF,
        status: 'active',
        createdAt: now,
        updatedAt: now,
        revision: 0,
        current: emptyState.current,
        past: emptyState.past,
        origin: 'local-manual',
        clockMode: 'realtime',
        schemaVersion: 1,
      };

      await requestAsPromise(ordersStore.put(order));
      await requestAsPromise(sessionsStore.put(session));
      await requestAsPromise(
        transaction.objectStore(STORES.JOURNAL).put({
          id: createId('jnl'),
          type: 'session-created',
          sessionId,
          eventId: null,
          at: now,
          origin: 'local-manual',
        }),
      );
      await requestAsPromise(
        transaction.objectStore(STORES.META).put({ key: 'activeSessionId', value: sessionId }),
      );
      await requestAsPromise(
        transaction.objectStore(STORES.META).put({ key: 'activePeriodId', value: null }),
      );
      return { order, session, sessionId };
    },
  );
}

/**
 * Switches the active inspection session to another locally stored order,
 * creating an empty session for it when none exists yet.
 */
export async function activateOrder(numeroOF) {
  const numero = trimmed(numeroOF, 40);
  if (!numero) {
    throw new StorageError('VALIDATION_FAILED', "Numéro d'ordre de fabrication manquant.");
  }
  const sessionId = sessionIdForOrder(numero);
  await openDatabase();
  return withTransaction(
    [STORES.META, STORES.ORDERS, STORES.SESSIONS, STORES.JOURNAL],
    'readwrite',
    async (transaction) => {
      const ordersStore = transaction.objectStore(STORES.ORDERS);
      const sessionsStore = transaction.objectStore(STORES.SESSIONS);
      const order = await requestAsPromise(ordersStore.get(numero));
      if (!order) {
        throw new StorageError('ORDER_NOT_FOUND', 'Ordre de fabrication local introuvable.');
      }
      let session = await requestAsPromise(sessionsStore.get(sessionId));
      const now = new Date().toISOString();
      if (!session) {
        const demoOrigin = order.origin === 'demo-seed';
        const emptyState = createEmptySessionState({ clock: formatClock(new Date()) });
        session = {
          id: sessionId,
          orderId: numero,
          status: 'active',
          createdAt: now,
          updatedAt: now,
          revision: 0,
          current: emptyState.current,
          past: emptyState.past,
          origin: demoOrigin ? 'demo-seed' : 'local-manual',
          clockMode: demoOrigin ? 'demo' : 'realtime',
          schemaVersion: 1,
        };
        await requestAsPromise(sessionsStore.put(session));
        await requestAsPromise(
          transaction.objectStore(STORES.JOURNAL).put({
            id: createId('jnl'),
            type: 'session-created',
            sessionId,
            eventId: null,
            at: now,
            origin: demoOrigin ? 'demo-seed' : 'local-manual',
          }),
        );
      }
      await requestAsPromise(
        transaction.objectStore(STORES.META).put({ key: 'activeSessionId', value: sessionId }),
      );
      await requestAsPromise(
        transaction.objectStore(STORES.META).put({ key: 'activePeriodId', value: null }),
      );
      return { order, session, sessionId };
    },
  );
}
