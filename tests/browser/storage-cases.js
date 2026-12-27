import * as dbMod from '../../src/qc/storage/database.js';
import * as schemaMod from '../../src/qc/storage/schema.js';
import * as sessionRepo from '../../src/qc/storage/sessionRepository.js';
import * as inspectionRepo from '../../src/qc/storage/inspectionRepository.js';
import * as photoRepo from '../../src/qc/storage/photoRepository.js';
import * as garmentRepo from '../../src/qc/storage/garmentRepository.js';
import * as backupRepo from '../../src/qc/storage/backupRepository.js';
import { GARMENT_CATALOGUE, getGarmentById } from '../../src/qc/config/garmentCatalogue.js';
import { DEFAULT_GARMENT_ASSIGNMENTS, resolveGarment, sanitizeAssignments } from '../../src/qc/config/garmentAssignments.js';
import { computeStats } from '../../src/qc/utils/inspection.js';
import {
  createDemoInitialSession,
  QC_INITIAL_COUNTS,
  QC_INITIAL_OCCURRENCES,
  QC_ORDER,
  QC_OTHER_ORDERS,
} from '../../src/qc/demo/demoFixture.js';

const { STORES, SYNC_STATUS, DB_VERSION, UNDO_LIMIT } = schemaMod;
const ACTIVE_SESSION_ID = `session-${QC_ORDER.numeroOF}`;

function assert(condition, message) {
  if (!condition) throw new Error(message || 'Assertion échouée');
}
assert.equal = (actual, expected, message) => {
  if (actual !== expected) {
    throw new Error(
      `${message || 'Valeur inattendue'} — attendu ${JSON.stringify(expected)}, reçu ${JSON.stringify(actual)}`,
    );
  }
};
assert.notEqual = (actual, unexpected, message) => {
  if (actual === unexpected) {
    throw new Error(`${message || 'Valeurs identiques inattendues'} — ${JSON.stringify(actual)}`);
  }
};
assert.deepEqual = (actual, expected, message) => {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) {
    throw new Error(`${message || 'Valeur inattendue'} — attendu ${b}, reçu ${a}`);
  }
};
assert.rejectsWithCode = async (promise, expectedCode, message) => {
  let error = null;
  try {
    await promise;
  } catch (caught) {
    error = caught;
  }
  if (!error) throw new Error(`${message || 'Erreur attendue'} — aucune erreur levée`);
  if (expectedCode && error.code !== expectedCode) {
    throw new Error(
      `${message || 'Code d’erreur inattendu'} — attendu ${expectedCode}, reçu ${error.code} (${error.message})`,
    );
  }
  return error;
};

function disarmPutFailure() {
  const proto = IDBObjectStore.prototype;
  if (proto.__qcOriginalPut) proto.put = proto.__qcOriginalPut;
  delete proto.__qcOriginalPut;
  window.__qcFailNextPut = null;
}

function armPutFailure(storeName) {
  const proto = IDBObjectStore.prototype;
  if (!proto.__qcOriginalPut) proto.__qcOriginalPut = proto.put;
  proto.put = function patchedPut(...args) {
    const fail = window.__qcFailNextPut;
    if (fail && !fail.used && this.name === fail.store) {
      fail.used = true;
      throw new Error('Panne locale simulée');
    }
    return proto.__qcOriginalPut.apply(this, args);
  };
  window.__qcFailNextPut = { store: storeName, used: false };
}

async function resetDatabase() {
  disarmPutFailure();
  await dbMod.closeDatabase();
  await dbMod.deleteDatabase();
  await new Promise((resolve) => {
    const request = indexedDB.deleteDatabase('alsico-qc-migration-test');
    request.onsuccess = request.onerror = request.onblocked = () => resolve();
  });
  window.__qcFailNextPut = null;
}

async function storeCount(storeName) {
  return dbMod.withTransaction([storeName], 'readonly', async (transaction) =>
    dbMod.requestAsPromise(transaction.objectStore(storeName).count()),
  );
}

async function storeGetAll(storeName) {
  return dbMod.withTransaction([storeName], 'readonly', async (transaction) =>
    dbMod.requestAsPromise(transaction.objectStore(storeName).getAll()),
  );
}

async function getMeta(key) {
  return dbMod.withTransaction([STORES.META], 'readonly', async (transaction) => {
    const record = await dbMod.requestAsPromise(transaction.objectStore(STORES.META).get(key));
    return record || null;
  });
}

async function blobBytes(blob) {
  return Array.from(new Uint8Array(await blob.arrayBuffer()));
}

function makeBlob() {
  return new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 41, 42, 7])], {
    type: 'image/png',
  });
}

function recordPayload(overrides = {}) {
  return {
    sessionId: ACTIVE_SESSION_ID,
    mode: 'firstPass',
    outcome: 'conforme',
    defectIds: [],
    locationIds: [],
    comment: '',
    photo: null,
    ...overrides,
  };
}

function firstStats(session) {
  return computeStats(session.current.counts.firstPass, session.current.occurrences.firstPass);
}

const cases = [
  {
    name: 'Initialisation de la base et schéma versionné',
    async run() {
      await dbMod.openDatabase();
      const db = await dbMod.openDatabase();
      assert.equal(db.version, DB_VERSION, 'Version de base');
      for (const storeName of Object.values(STORES)) {
        assert(db.objectStoreNames.contains(storeName), `Magasin manquant : ${storeName}`);
      }
      const transaction = db.transaction([...Object.values(STORES)], 'readonly');
      const events = transaction.objectStore(STORES.EVENTS);
      assert(events.indexNames.contains('by_action'), 'Index by_action manquant');
      assert(events.indexNames.contains('by_sync_status'), 'Index by_sync_status manquant');
      const journal = transaction.objectStore(STORES.JOURNAL);
      assert(journal.indexNames.contains('by_request'), 'Index by_request manquant');
      const photos = transaction.objectStore(STORES.PHOTOS);
      assert(photos.indexNames.contains('by_event'), 'Index by_event manquant');
      const orders = transaction.objectStore(STORES.ORDERS);
      assert(orders.indexNames.contains('by_statut'), 'Index by_statut manquant');
      const sessions = transaction.objectStore(STORES.SESSIONS);
      assert(sessions.indexNames.contains('by_order'), 'Index by_order manquant');

      const schema = await getMeta('schema');
      assert(schema, 'Métadonnées de schéma manquantes');
      assert.equal(schema.value.version, DB_VERSION, 'Version du schéma');
      assert.deepEqual(schema.value.appliedMigrations, [1, 2], 'Migrations appliquées');
      assert(
        schemaMod.MIGRATIONS.every((migration, index) => migration.version === index + 1),
        'Migrations séquencées',
      );
      assert.equal(schemaMod.MIGRATIONS[schemaMod.MIGRATIONS.length - 1].version, DB_VERSION, 'Dernière migration = version');
    },
  },
  {
    name: 'Seed de démonstration unique au premier démarrage',
    async run() {
      const first = await sessionRepo.initializeStorage();
      assert.equal(first.seeded, true, 'Premier démarrage = seed');
      assert.equal(first.order.numeroOF, QC_ORDER.numeroOF);
      assert.equal(first.order.referenceProduit, 'BL-MEWA-240-NV');
      assert.equal(first.order.designation, 'Blouson de travail MEWA');
      assert.equal(first.order.quantitePlanifiee, 120);
      assert.equal(first.order.ligne, 'Chaîne 03');
      assert.equal(first.order.operateur, 'OP-2148');
      assert.equal(first.order.inspectrice, 'Sonia Ben Ali');
      assert.equal(first.order.sessionSequenceInitiale, 84);
      assert.equal(first.otherOrders.length, QC_OTHER_ORDERS.length);

      const expectedInitial = createDemoInitialSession();
      assert.equal(first.session.id, ACTIVE_SESSION_ID);
      assert.equal(first.session.orderId, QC_ORDER.numeroOF);
      assert.equal(first.session.current.clock, '09:42');
      assert.equal(first.session.current.sessionCount, 84);
      assert.deepEqual(first.session.current.counts, QC_INITIAL_COUNTS);
      assert.deepEqual(first.session.current.occurrences, QC_INITIAL_OCCURRENCES);
      assert.equal(first.session.current.events.length, 4);
      assert.equal(first.session.current.lastAction.id, 'seed-84');
      assert.deepEqual(first.session.past, []);
      assert.equal(first.session.revision, 0);
      assert.equal(first.session.current.events[0].id, expectedInitial.current.events[0].id);
      assert.equal(firstStats(first.session).controlled, 84);
      assert.equal(firstStats(first.session).totalOccurrences, 12);

      const seedEvents = await storeGetAll(STORES.EVENTS);
      assert.equal(seedEvents.length, 4);
      for (const event of seedEvents) {
        assert.equal(event.origin, 'demo-seed');
        assert.equal(event.syncStatus, SYNC_STATUS.NOT_APPLICABLE);
      }
      const orders = await storeGetAll(STORES.ORDERS);
      assert.equal(orders.length, 3);
      const seedMeta = await getMeta('seed');
      assert.equal(seedMeta.version, sessionRepo.SEED_VERSION);
      const journal = await storeGetAll(STORES.JOURNAL);
      assert.equal(journal.length, 1);
      assert.equal(journal[0].type, 'session-seeded');

      // Simulate a second application startup: nothing must be overwritten.
      await dbMod.closeDatabase();
      const second = await sessionRepo.initializeStorage();
      assert.equal(second.seeded, false, 'Démarrage suivant = pas de nouveau seed');
      assert.deepEqual(second.session.current.counts, QC_INITIAL_COUNTS);
      assert.equal(second.session.current.events.length, 4);
      assert.equal((await sessionRepo.listSessions()).length, 1);
      assert.equal(await storeCount(STORES.ORDERS), 3);
      assert.equal(await storeCount(STORES.EVENTS), 4);
      assert.equal(await storeCount(STORES.JOURNAL), 1);
      assert.equal((await getMeta('seed')).version, sessionRepo.SEED_VERSION);
    },
  },
  {
    name: 'Attribution des illustrations : persistance, validation et absence de mapping par défaut',
    async run() {
      const initial = await sessionRepo.initializeStorage();
      assert.deepEqual(initial.garmentAssignments, {}, 'Aucune attribution par défaut après démarrage');
      assert.deepEqual(await garmentRepo.loadGarmentAssignments(), {}, 'Aucune attribution stockée au départ');
      assert.equal(DEFAULT_GARMENT_ASSIGNMENTS[QC_ORDER.referenceProduit], undefined, 'Aucun mapping produit inventé');
      assert.equal(GARMENT_CATALOGUE.length, 5, 'Cinq illustrations dans la bibliothèque');
      for (const garment of GARMENT_CATALOGUE) {
        assert.deepEqual(garment.productReferences, [], `Références produit non confirmées : ${garment.id}`);
      }
      assert.equal(
        resolveGarment(DEFAULT_GARMENT_ASSIGNMENTS, QC_ORDER.referenceProduit),
        null,
        'Espace réservé tant qu’aucune illustration n’est choisie',
      );

      const reference = QC_ORDER.referenceProduit;
      const otherReference = QC_OTHER_ORDERS[0].referenceProduit;
      const saved = await garmentRepo.saveGarmentAssignment(reference, 'veste-face-dos-annotee');
      assert.deepEqual(saved.assignments, { [reference]: 'veste-face-dos-annotee' });
      assert.equal(typeof saved.updatedAt, 'string');
      assert.equal(getGarmentById('veste-face-dos-annotee').views.join(','), 'face,dos');

      await garmentRepo.saveGarmentAssignment(otherReference, 'salopette-bretelles');
      const expected = {
        [reference]: 'veste-face-dos-annotee',
        [otherReference]: 'salopette-bretelles',
      };
      let metaRecord = await getMeta(garmentRepo.GARMENT_ASSIGNMENTS_KEY);
      assert.deepEqual(metaRecord.value.assignments, expected, 'Attributions stockées par référence produit');
      assert.equal(typeof metaRecord.value.updatedAt, 'string');

      await assert.rejectsWithCode(
        garmentRepo.saveGarmentAssignment('   ', 'veste-longue-travail'),
        'VALIDATION_FAILED',
        'Référence produit vide refusée',
      );
      await assert.rejectsWithCode(
        garmentRepo.saveGarmentAssignment('BL-X-000', 'illustration-inconnue'),
        'VALIDATION_FAILED',
        'Illustration inconnue refusée',
      );

      // Failed meta transaction keeps the previous assignment intact.
      armPutFailure(STORES.META);
      await assert.rejectsWithCode(
        garmentRepo.saveGarmentAssignment(reference, 'veste-longue-travail'),
        'TRANSACTION_FAILED',
        'Échec d’écriture de l’attribution',
      );
      disarmPutFailure();
      assert.deepEqual(
        await garmentRepo.loadGarmentAssignments(),
        expected,
        'Attribution précédente conservée après échec',
      );

      // Close/reopen + initializeStorage restores assignments without reseeding.
      await dbMod.closeDatabase();
      const reopened = await sessionRepo.initializeStorage();
      assert.equal(reopened.seeded, false);
      assert.deepEqual(reopened.garmentAssignments, expected, 'Attributions restaurées après réouverture');

      // Clearing one reference keeps the others and returns to placeholder.
      const cleared = await garmentRepo.saveGarmentAssignment(reference, null);
      assert.deepEqual(cleared.assignments, { [otherReference]: 'salopette-bretelles' });
      assert.deepEqual(await garmentRepo.loadGarmentAssignments(), { [otherReference]: 'salopette-bretelles' });
      await dbMod.closeDatabase();
      const afterClear = await sessionRepo.initializeStorage();
      assert.deepEqual(afterClear.garmentAssignments, { [otherReference]: 'salopette-bretelles' });
      assert.equal(resolveGarment(afterClear.garmentAssignments, reference), null, 'Retour à l’espace réservé');
      assert.deepEqual(
        sanitizeAssignments({ [reference]: 'inconnu', [otherReference]: 'salopette-bretelles' }),
        { [otherReference]: 'salopette-bretelles' },
        'Entrées invalides ignorées au chargement',
      );

      // Garment configuration never touches inspection records.
      assert.equal(await storeCount(STORES.EVENTS), 4);
      assert.equal((await sessionRepo.getSession(ACTIVE_SESSION_ID)).current.sessionCount, 84);
    },
  },
  {
    name: 'Création et lecture d’un événement conforme',
    async run() {
      await sessionRepo.initializeStorage();
      const result = await inspectionRepo.recordInspection(
        recordPayload({ outcome: 'conforme', actionId: 'act-conforme-1' }),
      );
      assert.equal(result.duplicate, false);
      const session = result.session;
      assert.deepEqual(session.current.counts.firstPass, { conforme: 77, retouche: 7, rejete: 1 });
      assert.equal(firstStats(session).controlled, 85);
      assert.equal(firstStats(session).defectivePieces, 8);
      assert.equal(firstStats(session).totalOccurrences, 12);
      assert.equal(session.current.sessionCount, 85);
      assert.equal(session.current.clock, '09:43');
      assert.equal(session.current.lastAction.sequence, 85);
      assert.equal(session.current.lastAction.outcome, 'conforme');
      assert.equal(session.current.lastAction.time, '09:42');
      assert.equal(session.current.events[0].id, result.event.id);
      assert.equal(session.past.length, 1);
      assert.equal(session.past[0].sessionCount, 84);
      assert.equal(session.revision, 1);

      const stored = await sessionRepo.getSession(ACTIVE_SESSION_ID);
      assert.equal(stored.current.sessionCount, 85);
      assert.deepEqual(stored.current.counts, session.current.counts);

      const event = await inspectionRepo.getEvent(result.event.id);
      assert.equal(event.actionId, 'act-conforme-1');
      assert.equal(event.origin, 'inspector');
      assert.equal(event.syncStatus, SYNC_STATUS.PENDING);
      assert.equal(event.sequence, 85);
      assert.equal(event.time, '09:42');
      assert.equal(event.mode, 'firstPass');
      assert.equal(event.outcome, 'conforme');
      assert.deepEqual(event.defectIds, []);
      assert.equal(event.photoId, null);
      const allEvents = await inspectionRepo.listEvents(ACTIVE_SESSION_ID);
      assert.equal(allEvents.length, 5);
      assert.equal(allEvents[0].id, 'seed-81');
      assert.equal(allEvents[4].id, result.event.id);

      const journal = await inspectionRepo.listJournal(ACTIVE_SESSION_ID);
      assert.equal(journal.length, 2);
      const recordEntry = journal.find((entry) => entry.type === 'inspection-recorded');
      assert(recordEntry, 'Entrée de journal manquante');
      assert.equal(recordEntry.requestId, 'act-conforme-1');
      assert.equal(recordEntry.eventId, result.event.id);
    },
  },
  {
    name: 'Retouche multi-défauts, commentaire, localisation et photo Blob',
    async run() {
      await sessionRepo.initializeStorage();
      const blob = makeBlob();
      const result = await inspectionRepo.recordInspection(
        recordPayload({
          outcome: 'retouche',
          defectIds: ['def-ourlet', 'def-fil-non-coupe'],
          locationIds: ['ourlet', 'col'],
          comment: '  Ourlet décousu à reprendre  ',
          photo: { blob, name: 'ourlet.png' },
          actionId: 'act-retouche-1',
        }),
      );
      const session = result.session;
      assert.deepEqual(session.current.counts.firstPass, { conforme: 76, retouche: 8, rejete: 1 });
      assert.equal(firstStats(session).controlled, 85);
      assert.equal(firstStats(session).totalOccurrences, 14);
      assert.equal(session.current.occurrences.firstPass['def-ourlet'], 3);
      assert.equal(session.current.occurrences.firstPass['def-fil-non-coupe'], 5);
      assert.equal(session.current.lastAction.comment, 'Ourlet décousu à reprendre');
      assert.deepEqual(session.current.lastAction.locationIds, ['ourlet', 'col']);
      assert.deepEqual(session.current.lastAction.defectIds, ['def-ourlet', 'def-fil-non-coupe']);
      assert.equal(session.current.lastAction.photoAttached, true);
      assert.equal(typeof session.current.lastAction.photoId, 'string');
      assert.equal(session.current.lastAction.id, result.event.id);

      const storedEvent = await inspectionRepo.getEvent(result.event.id);
      assert.equal(storedEvent.photoId, session.current.lastAction.photoId);
      assert.equal(storedEvent.comment, 'Ourlet décousu à reprendre');
      assert.deepEqual(storedEvent.locationIds, ['ourlet', 'col']);
      assert.equal(storedEvent.syncStatus, SYNC_STATUS.PENDING);

      const photoRecord = await photoRepo.getPhoto(storedEvent.photoId);
      assert(photoRecord, 'Photo persistée manquante');
      assert(photoRecord.blob instanceof Blob, 'La photo doit être stockée en Blob');
      assert.equal(photoRecord.name, 'ourlet.png');
      assert.equal(photoRecord.type, 'image/png');
      assert.equal(photoRecord.size, blob.size);
      assert.equal(photoRecord.eventId, result.event.id);
      assert.equal(photoRecord.sessionId, ACTIVE_SESSION_ID);
      assert.equal(photoRecord.orderId, QC_ORDER.numeroOF);
      assert.deepEqual(await blobBytes(photoRecord.blob), await blobBytes(blob));
      assert(!('url' in photoRecord), 'Aucune URL temporaire ne doit être persistée');
      assert(!JSON.stringify(photoRecord).includes('blob:'), 'Aucune URL blob: dans la base');
      const storedBlob = await photoRepo.getPhotoBlob(storedEvent.photoId);
      assert(storedBlob instanceof Blob);
      assert.deepEqual(await blobBytes(storedBlob), await blobBytes(blob));
      const byEvent = await photoRepo.listPhotosByEvent(result.event.id);
      assert.equal(byEvent.length, 1);
      assert.equal(byEvent[0].id, storedEvent.photoId);
    },
  },
  {
    name: 'Rejet confirmé et cohérence des compteurs',
    async run() {
      await sessionRepo.initializeStorage();
      const result = await inspectionRepo.recordInspection(
        recordPayload({
          outcome: 'rejete',
          defectIds: ['def-couture-mal-faite', 'def-tache'],
          comment: 'Couture ouverte',
          actionId: 'act-rejet-1',
        }),
      );
      assert.deepEqual(result.session.current.counts.firstPass, { conforme: 76, retouche: 7, rejete: 2 });
      assert.equal(result.session.current.occurrences.firstPass['def-couture-mal-faite'], 3);
      assert.equal(result.session.current.occurrences.firstPass['def-tache'], 2);
      assert.equal(firstStats(result.session).controlled, 85);
      assert.equal(firstStats(result.session).totalOccurrences, 14);
      assert.equal(result.session.current.lastAction.outcome, 'rejete');
      assert.equal(result.session.current.sessionCount, 85);
      assert.equal(result.session.current.clock, '09:43');
      assert.equal(inspectionRepo.validateCurrentState(result.session.current), true);

      // Validation rejections never reach the database.
      const before = await inspectionRepo.getEvent('act-invalid');
      assert.equal(before, null);
      await assert.rejectsWithCode(
        inspectionRepo.recordInspection(recordPayload({ outcome: 'retouche', defectIds: [], actionId: 'bad-1' })),
        'VALIDATION_FAILED',
        'Retouche sans défaut refusée',
      );
      await assert.rejectsWithCode(
        inspectionRepo.recordInspection(recordPayload({ outcome: 'conforme', defectIds: ['def-tache'], actionId: 'bad-2' })),
        'VALIDATION_FAILED',
        'Conforme avec défaut refusé',
      );
      await assert.rejectsWithCode(
        inspectionRepo.recordInspection(recordPayload({ role: 'x', mode: 'unknown', outcome: 'conforme', actionId: 'bad-3' })),
        'VALIDATION_FAILED',
        'Mode inconnu refusé',
      );
      await assert.rejectsWithCode(
        inspectionRepo.recordInspection(recordPayload({ outcome: 'conforme', actionId: '' })),
        'VALIDATION_FAILED',
        'Action sans identifiant refusée',
      );
      await assert.rejectsWithCode(
        inspectionRepo.recordInspection(
          recordPayload({ outcome: 'retouche', defectIds: ['def-tache', 'def-tache'], actionId: 'bad-4' }),
        ),
        'VALIDATION_FAILED',
        'Défaut dupliqué refusé',
      );
      assert.equal(await storeCount(STORES.EVENTS), 5);
      assert.equal(await storeCount(STORES.JOURNAL), 2);
      assert.equal(await storeCount(STORES.PHOTOS), 0);
    },
  },
  {
    name: 'Recontrôle isolé du premier contrôle',
    async run() {
      await sessionRepo.initializeStorage();
      const retouche = await inspectionRepo.recordInspection(
        recordPayload({
          mode: 'reinspection',
          outcome: 'retouche',
          defectIds: ['def-tache'],
          comment: 'Retouche à vérifier',
          actionId: 'reinsp-1',
        }),
      );
      assert.deepEqual(retouche.session.current.counts.firstPass, QC_INITIAL_COUNTS.firstPass);
      assert.deepEqual(retouche.session.current.occurrences.firstPass, QC_INITIAL_OCCURRENCES.firstPass);
      assert.deepEqual(retouche.session.current.counts.reinspection, { conforme: 0, retouche: 1, rejete: 0 });
      assert.deepEqual(retouche.session.current.occurrences.reinspection, { 'def-tache': 1 });
      assert.equal(retouche.event.mode, 'reinspection');
      assert.equal(retouche.event.sequence, 85);
      assert.equal(firstStats(retouche.session).controlled, 84);

      const conforme = await inspectionRepo.recordInspection(
        recordPayload({ mode: 'reinspection', outcome: 'conforme', actionId: 'reinsp-2' }),
      );
      assert.deepEqual(conforme.session.current.counts.reinspection, { conforme: 1, retouche: 1, rejete: 0 });
      assert.deepEqual(conforme.session.current.counts.firstPass, QC_INITIAL_COUNTS.firstPass);
      assert.deepEqual(conforme.session.current.occurrences.reinspection, { 'def-tache': 1 });
      assert.equal(conforme.session.current.sessionCount, 86);
      assert.equal(conforme.session.current.clock, '09:44');

      const undone = await inspectionRepo.undoLastAction({ requestId: 'undo-reinsp-1' });
      assert.equal(undone.undone, true);
      assert.equal(undone.session.current.sessionCount, 85);
      assert.deepEqual(undone.session.current.counts.reinspection, { conforme: 0, retouche: 1, rejete: 0 });
      assert.deepEqual(undone.session.current.counts.firstPass, QC_INITIAL_COUNTS.firstPass);
      assert.equal(undone.session.current.lastAction.id, retouche.event.id);

      const stored = await sessionRepo.getSession(ACTIVE_SESSION_ID);
      assert.deepEqual(stored.current.counts.reinspection, { conforme: 0, retouche: 1, rejete: 0 });
      assert.deepEqual(stored.current.counts.firstPass, QC_INITIAL_COUNTS.firstPass);
    },
  },
  {
    name: 'Prévention des doublons et conservation des événements',
    async run() {
      await sessionRepo.initializeStorage();
      const payload = recordPayload({
        outcome: 'retouche',
        defectIds: ['def-ourlet'],
        comment: 'Premier enregistrement',
        actionId: 'dup-1',
      });
      const first = await inspectionRepo.recordInspection(payload);
      assert.equal(first.duplicate, false);
      assert.equal(first.session.current.sessionCount, 85);
      assert.equal(first.session.revision, 1);

      const replay = await inspectionRepo.recordInspection(payload);
      assert.equal(replay.duplicate, true, 'Rejeu du même actionId détecté');
      assert.equal(replay.event.id, first.event.id);
      assert.equal(replay.session.current.sessionCount, 85);
      assert.equal(replay.session.current.counts.firstPass.retouche, 8);
      assert.equal(replay.session.revision, 1);
      assert.equal(replay.session.past.length, 1);
      assert.equal(await storeCount(STORES.EVENTS), 5);
      assert.equal(await storeCount(STORES.JOURNAL), 2);

      // Same actionId with different data is still the same committed action.
      const replayDifferent = await inspectionRepo.recordInspection({
        ...payload,
        comment: 'Contenu modifié après coup',
        defectIds: ['def-tache'],
      });
      assert.equal(replayDifferent.duplicate, true);
      assert.equal(replayDifferent.session.current.counts.firstPass.retouche, 8);
      assert.equal((await inspectionRepo.getEvent(first.event.id)).comment, 'Premier enregistrement');

      // Concurrent submissions with the same actionId increment only once.
      const concurrentPayload = recordPayload({
        outcome: 'conforme',
        actionId: 'dup-concurrent',
      });
      const [a, b] = await Promise.all([
        inspectionRepo.recordInspection(concurrentPayload),
        inspectionRepo.recordInspection(concurrentPayload),
      ]);
      assert.equal([a.duplicate, b.duplicate].filter(Boolean).length, 1, 'Un seul doublon concurrent');
      const sessionAfterConcurrent = await sessionRepo.getSession(ACTIVE_SESSION_ID);
      assert.deepEqual(sessionAfterConcurrent.current.counts.firstPass, {
        conforme: 77,
        retouche: 8,
        rejete: 1,
      });
      assert.equal(sessionAfterConcurrent.current.sessionCount, 86);
      assert.equal(await storeCount(STORES.EVENTS), 6);

      // Undo then re-record at the same sequence: old event is kept, new one is distinct.
      await inspectionRepo.undoLastAction({ requestId: 'dup-undo-1' });
      const rerecorded = await inspectionRepo.recordInspection(
        recordPayload({ outcome: 'rejete', defectIds: ['def-tache'], actionId: 'dup-rerecord' }),
      );
      assert.equal(rerecorded.duplicate, false);
      assert.equal(rerecorded.event.sequence, 86);
      assert.notEqual(rerecorded.event.id, a.event.id);
      assert(a.event.id === b.event.id);
      const events = await inspectionRepo.listEvents(ACTIVE_SESSION_ID);
      assert.equal(events.length, 7, 'Les deux événements de séquence 86 sont conservés');
      const previousEvent = await inspectionRepo.getEvent(a.event.id);
      assert(previousEvent, 'L’événement annulé ne doit pas être supprimé');
      assert.equal(previousEvent.outcome, 'conforme');
      assert.equal(previousEvent.defectIds.length, 0);
      assert.equal(rerecorded.event.outcome, 'rejete');
      assert.deepEqual(rerecorded.session.current.counts.firstPass, { conforme: 76, retouche: 8, rejete: 2 });
    },
  },
  {
    name: 'Annulation (undo) fiable, idempotente et tracée',
    async run() {
      await sessionRepo.initializeStorage();
      const blob = makeBlob();
      const first = await inspectionRepo.recordInspection(
        recordPayload({ outcome: 'conforme', actionId: 'undo-a1' }),
      );
      const second = await inspectionRepo.recordInspection(
        recordPayload({
          outcome: 'retouche',
          defectIds: ['def-tache', 'def-ourlet'],
          comment: 'À corriger',
          photo: { blob, name: 'tache.png' },
          actionId: 'undo-a2',
        }),
      );
      const photoId = second.event.photoId;
      assert.equal(second.session.current.sessionCount, 86);
      assert.equal(second.session.current.clock, '09:44');
      assert.equal(second.session.past.length, 2);

      const undone = await inspectionRepo.undoLastAction({ requestId: 'undo-req-1' });
      assert.equal(undone.undone, true);
      assert.equal(undone.duplicate, false);
      assert.equal(undone.undoneEventId, second.event.id);
      const restored = undone.session.current;
      assert.equal(restored.sessionCount, first.session.current.sessionCount);
      assert.equal(restored.clock, first.session.current.clock);
      assert.deepEqual(restored.counts, first.session.current.counts);
      assert.deepEqual(restored.occurrences, first.session.current.occurrences);
      assert.equal(restored.lastAction.id, first.event.id);
      assert.equal(restored.events.length, 5);
      assert.equal(undone.session.past.length, 1);
      assert.equal(undone.session.revision, 3);

      // Undone event and photo stay in the append-only store.
      const keptEvent = await inspectionRepo.getEvent(second.event.id);
      assert(keptEvent, 'Événement annulé conservé dans le journal immuable');
      assert.equal(keptEvent.outcome, 'retouche');
      assert.equal(keptEvent.comment, 'À corriger');
      assert.equal(keptEvent.photoId, photoId);
      assert(await photoRepo.getPhotoBlob(photoId), 'Photo conservée pour audit');
      assert.equal(await storeCount(STORES.EVENTS), 6);

      const journal = await inspectionRepo.listJournal(ACTIVE_SESSION_ID);
      const undoEntry = journal.find((entry) => entry.type === 'action-undone');
      assert(undoEntry, 'Entrée d’annulation manquante dans le journal');
      assert.equal(undoEntry.requestId, 'undo-req-1');
      assert.equal(undoEntry.eventId, second.event.id);
      assert.equal(undoEntry.sequence, 86);
      assert.equal(undoEntry.restoredSequence, 85);

      // Retrying the same undo request does not pop a second snapshot.
      const replay = await inspectionRepo.undoLastAction({ requestId: 'undo-req-1' });
      assert.equal(replay.duplicate, true);
      assert.equal(replay.undone, false);
      assert.equal(replay.session.current.sessionCount, 85);
      assert.equal(replay.session.past.length, 1);
      assert.equal(await storeCount(STORES.JOURNAL), 4);

      const secondUndo = await inspectionRepo.undoLastAction({ requestId: 'undo-req-2' });
      assert.equal(secondUndo.undone, true);
      assert.deepEqual(secondUndo.session.current.counts, QC_INITIAL_COUNTS);
      assert.deepEqual(secondUndo.session.current.occurrences, QC_INITIAL_OCCURRENCES);
      assert.equal(secondUndo.session.current.sessionCount, 84);
      assert.equal(secondUndo.session.current.clock, '09:42');
      assert.equal(secondUndo.session.past.length, 0);

      await assert.rejectsWithCode(
        inspectionRepo.undoLastAction({ requestId: 'undo-req-3' }),
        'NOTHING_TO_UNDO',
        'Annulation impossible sans historique',
      );
      await assert.rejectsWithCode(
        inspectionRepo.undoLastAction({ requestId: '' }),
        'VALIDATION_FAILED',
        'Annulation sans identifiant refusée',
      );
      const finalSession = await sessionRepo.getSession(ACTIVE_SESSION_ID);
      assert.equal(finalSession.current.sessionCount, 84);
      assert.equal(await storeCount(STORES.EVENTS), 6, 'Aucune suppression d’événement');
    },
  },
  {
    name: 'Fermeture / réouverture de la base (récupération réelle)',
    async run() {
      await sessionRepo.initializeStorage();
      const blob = makeBlob();
      const result = await inspectionRepo.recordInspection(
        recordPayload({
          outcome: 'retouche',
          defectIds: ['def-points-casses', 'def-ourlet'],
          locationIds: ['poche'],
          comment: 'À reprendre',
          photo: { blob, name: 'reprise.png' },
          actionId: 'reopen-1',
        }),
      );
      await dbMod.closeDatabase();

      // Reopening + initializeStorage must not reseed or overwrite.
      const reloaded = await sessionRepo.initializeStorage();
      assert.equal(reloaded.seeded, false);
      assert.equal(reloaded.session.current.sessionCount, result.session.current.sessionCount);
      assert.deepEqual(reloaded.session.current.counts, result.session.current.counts);
      assert.deepEqual(reloaded.session.current.occurrences, result.session.current.occurrences);
      assert.equal(reloaded.session.current.clock, '09:43');
      assert.equal(reloaded.session.current.lastAction.id, result.event.id);
      assert.equal(reloaded.session.current.lastAction.comment, 'À reprendre');
      assert.equal(reloaded.session.past.length, 1);
      assert.equal(reloaded.session.revision, 1);

      const storedBlob = await photoRepo.getPhotoBlob(result.event.photoId);
      assert(storedBlob instanceof Blob);
      assert.deepEqual(await blobBytes(storedBlob), await blobBytes(blob));

      const undone = await inspectionRepo.undoLastAction({ requestId: 'reopen-undo-1' });
      assert.equal(undone.undone, true);
      assert.deepEqual(undone.session.current.counts, QC_INITIAL_COUNTS);
      await dbMod.closeDatabase();
      const afterUndo = await sessionRepo.getSession(ACTIVE_SESSION_ID);
      assert.equal(afterUndo.current.sessionCount, 84);
      assert.equal(afterUndo.past.length, 0);
    },
  },
  {
    name: 'Ordres et sessions persistés non écrasés au redémarrage',
    async run() {
      await sessionRepo.initializeStorage();
      // Modify a persisted order and add a recorded event, then restart.
      await dbMod.withTransaction([STORES.ORDERS], 'readwrite', async (transaction) => {
        const store = transaction.objectStore(STORES.ORDERS);
        const current = await dbMod.requestAsPromise(store.get(QC_ORDER.numeroOF));
        await dbMod.requestAsPromise(store.put({ ...current, designation: 'Blouson persisté modifié' }));
      });
      const recorded = await inspectionRepo.recordInspection(
        recordPayload({ outcome: 'conforme', actionId: 'restart-1' }),
      );
      await dbMod.closeDatabase();
      const state = await sessionRepo.initializeStorage();
      assert.equal(state.seeded, false);
      assert.equal(state.order.designation, 'Blouson persisté modifié', 'Ordre persisté non écrasé');
      assert.equal(state.session.current.sessionCount, 85);
      assert.equal(state.session.current.counts.firstPass.conforme, 77);
      assert.equal(state.session.current.lastAction.id, recorded.event.id);
      assert.equal((await sessionRepo.listSessions()).length, 1);
      assert.equal(await storeCount(STORES.ORDERS), 3);
    },
  },
  {
    name: 'Migrations versionnées et préservation des données',
    async run() {
      await dbMod.openDatabase();
      const schema = await getMeta('schema');
      assert.deepEqual(schema.value.appliedMigrations, [1, 2], 'Migrations 1 et 2 appliquées sur base neuve');

      const testDbName = 'alsico-qc-migration-test';
      await new Promise((resolve) => {
        const request = indexedDB.deleteDatabase(testDbName);
        request.onsuccess = request.onerror = request.onblocked = () => resolve();
      });

      const openRaw = (version, onUpgrade) =>
        new Promise((resolve, reject) => {
          const request = indexedDB.open(testDbName, version);
          if (onUpgrade) {
            request.onupgradeneeded = (event) => onUpgrade(request, event);
          }
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });

      const dbV1 = await openRaw(1, (request) => {
        const store = request.result.createObjectStore('legacy', { keyPath: 'id' });
        store.put({ id: 'old', value: 'conservé' });
      });
      assert.equal(dbV1.version, 1);
      dbV1.close();

      // Future migrations are additive and run through runMigrations().
      const testMigrations = [
        {
          version: 1,
          migrate(db) {
            db.createObjectStore('legacy', { keyPath: 'id' });
          },
        },
        {
          version: 2,
          migrate(db, transaction) {
            transaction.objectStore('legacy').createIndex('by_value', 'value', { unique: false });
            db.createObjectStore('audit', { keyPath: 'id' });
          },
        },
        { version: 3, description: 'not reached for a v1 → v2 upgrade', migrate() {} },
      ];
      let applied = null;
      const dbV2 = await new Promise((resolve, reject) => {
        const request = indexedDB.open(testDbName, 2);
        request.onupgradeneeded = (event) => {
          applied = schemaMod.runMigrations(
            request.result,
            event.oldVersion,
            event.newVersion,
            request.transaction,
            testMigrations,
          );
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      assert.equal(dbV2.version, 2);
      assert.deepEqual(applied, [2], 'Seule la migration 2 est appliquée sur une base v1');
      assert(dbV2.objectStoreNames.contains('audit'), 'Nouveau magasin créé');
      const verifyTx = dbV2.transaction(['legacy', 'audit'], 'readonly');
      const legacyStore = verifyTx.objectStore('legacy');
      assert(legacyStore.indexNames.contains('by_value'), 'Nouvel index créé');
      const row = await dbMod.requestAsPromise(legacyStore.get('old'));
      assert.deepEqual(row, { id: 'old', value: 'conservé' }, 'Données v1 préservées');
      // Version 3 must not be applied when opening at version 2.
      assert(!applied.includes(3));
      dbV2.close();
      await new Promise((resolve) => {
        const request = indexedDB.deleteDatabase(testDbName);
        request.onsuccess = request.onerror = request.onblocked = () => resolve();
      });

      // Core database untouched by the test migration database.
      assert.equal((await sessionRepo.listOrders()).length, 0, 'Base principale encore vide');
    },
  },
  {
    name: 'Transactions échouées : atomicité, absence de perte et reprise',
    async run() {
      await sessionRepo.initializeStorage();
      const blob = makeBlob();
      const failEventsPayload = recordPayload({
        outcome: 'retouche',
        defectIds: ['def-tache'],
        comment: 'Premier essai',
        photo: { blob, name: 'essai.png' },
        actionId: 'fail-events-1',
      });

      // 1) Failure while appending the event must roll everything back.
      armPutFailure(STORES.EVENTS);
      const errorEvents = await assert.rejectsWithCode(
        inspectionRepo.recordInspection(failEventsPayload),
        'TRANSACTION_FAILED',
        'Échec d’écriture de l’événement',
      );
      disarmPutFailure();
      assert(errorEvents instanceof dbMod.StorageError);
      let session = await sessionRepo.getSession(ACTIVE_SESSION_ID);
      assert.deepEqual(session.current.counts, QC_INITIAL_COUNTS, 'Compteurs inchangés après échec');
      assert.equal(session.current.sessionCount, 84);
      assert.equal(session.revision, 0);
      assert.equal(session.past.length, 0);
      assert.equal(await storeCount(STORES.EVENTS), 4);
      assert.equal(await storeCount(STORES.PHOTOS), 0);
      assert.equal(await storeCount(STORES.JOURNAL), 1);
      assert.equal((await inspectionRepo.listEvents(ACTIVE_SESSION_ID)).length, 4);

      // 2) Failure on the session snapshot rolls back event + photo already put.
      armPutFailure(STORES.SESSIONS);
      await assert.rejectsWithCode(
        inspectionRepo.recordInspection(failEventsPayload),
        'TRANSACTION_FAILED',
        'Échec d’écriture de la session',
      );
      disarmPutFailure();
      session = await sessionRepo.getSession(ACTIVE_SESSION_ID);
      assert.deepEqual(session.current.counts, QC_INITIAL_COUNTS);
      assert.equal(session.revision, 0);
      assert.equal(await storeCount(STORES.EVENTS), 4, 'Événement annulé avec la transaction');
      assert.equal(await storeCount(STORES.PHOTOS), 0, 'Photo annulée avec la transaction');
      assert.equal(await storeCount(STORES.JOURNAL), 1, 'Journal annulé avec la transaction');

      // 3) Retrying the same requestId after the failure records exactly once.
      const retried = await inspectionRepo.recordInspection(failEventsPayload);
      assert.equal(retried.duplicate, false);
      assert.equal(retried.session.current.sessionCount, 85);
      assert.deepEqual(retried.session.current.counts.firstPass, { conforme: 76, retouche: 8, rejete: 1 });
      assert.equal(retried.session.past.length, 1);
      assert.equal(await storeCount(STORES.EVENTS), 5);
      assert.equal(await storeCount(STORES.PHOTOS), 1);
      assert.equal(await storeCount(STORES.JOURNAL), 2);
      const storedPhoto = await photoRepo.getPhotoBlob(retried.event.photoId);
      assert.deepEqual(await blobBytes(storedPhoto), await blobBytes(blob));

      // 4) Failed undo leaves the last action and the undo stack untouched.
      armPutFailure(STORES.SESSIONS);
      await assert.rejectsWithCode(
        inspectionRepo.undoLastAction({ requestId: 'undo-fail-1' }),
        'TRANSACTION_FAILED',
        'Échec d’annulation',
      );
      disarmPutFailure();
      session = await sessionRepo.getSession(ACTIVE_SESSION_ID);
      assert.equal(session.current.sessionCount, 85);
      assert.equal(session.past.length, 1);
      assert.equal(session.revision, 1);
      assert.equal((await inspectionRepo.listJournal(ACTIVE_SESSION_ID)).length, 2);

      // 5) Retrying the same undo request succeeds once.
      const undoRetried = await inspectionRepo.undoLastAction({ requestId: 'undo-fail-1' });
      assert.equal(undoRetried.undone, true);
      assert.equal(undoRetried.duplicate, false);
      assert.deepEqual(undoRetried.session.current.counts, QC_INITIAL_COUNTS);
      assert.equal(undoRetried.session.past.length, 0);
      const journal = await inspectionRepo.listJournal(ACTIVE_SESSION_ID);
      assert.equal(journal.length, 3);
      assert.equal(journal.filter((entry) => entry.type === 'action-undone').length, 1);
    },
  },
  {
    name: 'Préparation de synchronisation sans faux service',
    async run() {
      await sessionRepo.initializeStorage();
      assert.equal((await inspectionRepo.listEventsBySyncStatus(SYNC_STATUS.PENDING)).length, 0);
      assert.equal((await inspectionRepo.listEventsBySyncStatus(SYNC_STATUS.NOT_APPLICABLE)).length, 4);
      assert.equal((await inspectionRepo.listEventsBySyncStatus(SYNC_STATUS.SYNCED)).length, 0);
      assert.equal((await inspectionRepo.listEventsBySyncStatus(SYNC_STATUS.FAILED)).length, 0);

      const recorded = await inspectionRepo.recordInspection(
        recordPayload({ outcome: 'retouche', defectIds: ['def-tache'], actionId: 'sync-1' }),
      );
      const pending = await inspectionRepo.listEventsBySyncStatus(SYNC_STATUS.PENDING);
      assert.equal(pending.length, 1);
      assert.equal(pending[0].id, recorded.event.id);
      assert.equal(pending[0].syncStatus, 'pending');
      assert.equal(pending[0].syncAttempts, 0);
      assert.equal(pending[0].syncError, null);
      assert.equal(pending[0].lastSyncAttemptAt, null);

      // Undo is local only and never marks anything as synced.
      await inspectionRepo.undoLastAction({ requestId: 'sync-undo-1' });
      assert.equal((await inspectionRepo.listEventsBySyncStatus(SYNC_STATUS.PENDING)).length, 1);
      assert.equal((await inspectionRepo.listEventsBySyncStatus(SYNC_STATUS.SYNCED)).length, 0);
      assert.equal((await inspectionRepo.getEvent(recorded.event.id)).syncStatus, 'pending');
      assert.equal(SYNC_STATUS.PENDING, 'pending');
      assert.equal(SYNC_STATUS.SYNCED, 'synced');
      assert.equal(SYNC_STATUS.FAILED, 'failed');
      assert.equal(UNDO_LIMIT, 30);
    },
  },
  {
    name: 'Sauvegarde complète : export validé avec photo, mapping et annulation',
    async run() {
      await sessionRepo.initializeStorage();
      const reference = QC_ORDER.referenceProduit;
      await garmentRepo.saveGarmentAssignment(reference, 'veste-face-dos-annotee');
      await inspectionRepo.recordInspection(recordPayload({ outcome: 'conforme', actionId: 'bkp-conforme-1' }));
      const blob = makeBlob();
      await inspectionRepo.recordInspection(
        recordPayload({
          outcome: 'retouche',
          defectIds: ['def-ourlet', 'def-tache'],
          locationIds: ['ourlet'],
          comment: '  Reprise ourlet et tache  ',
          photo: { blob, name: 'preuve.png' },
          actionId: 'bkp-retouche-2',
        }),
      );
      await inspectionRepo.recordInspection(recordPayload({ outcome: 'conforme', actionId: 'bkp-conforme-3' }));
      await inspectionRepo.undoLastAction({ requestId: 'bkp-undo-3' });

      const beforeSession = await sessionRepo.getSession(ACTIVE_SESSION_ID);
      assert.equal(beforeSession.current.sessionCount, 86);
      assert.equal(beforeSession.past.length, 2);

      const backup = await backupRepo.createBackup();
      assert.equal(backup.format, 'alsico-qc-backup');
      assert.equal(backup.version, 1);
      assert.equal(typeof backup.exportedAt, 'string');
      assert.equal(backup.database.name, schemaMod.DB_NAME);
      assert.equal(backup.database.version, schemaMod.DB_VERSION);
      assert.deepEqual(backup.summary, {
        orders: 3,
        sessions: 1,
        events: 7,
        photos: 1,
        journal: 5,
        garmentAssignments: 1,
      });
      assert.equal(backup.data.events.length, 7);
      assert.equal(backup.data.photos.length, 1);
      assert.equal(backup.data.journal.length, 5);
      assert(backup.data.photos[0].blob.startsWith('data:image/png;base64,'), 'Photo encodée en base64');
      assert(!JSON.stringify(backup).includes('blob:'), 'Aucune URL temporaire dans la sauvegarde');
      assert(backup.data.journal.some((entry) => entry.type === 'action-undone'), 'Trace d’annulation exportée');

      const serialized = JSON.stringify(backup, null, 2);
      const parsed = backupRepo.parseBackupText(serialized);
      assert.equal(parsed.format, backup.format);
      assert.equal(parsed.data.photos.length, 1);
      assert(parsed.data.photos[0].blob instanceof Blob, 'Blob reconstruit après validation');
      assert.deepEqual(await blobBytes(parsed.data.photos[0].blob), await blobBytes(blob));
      assert.equal(parsed.data.photos[0].size, blob.size);
      assert.equal(parsed.data.meta.find((record) => record.key === garmentRepo.GARMENT_ASSIGNMENTS_KEY).value.assignments[reference], 'veste-face-dos-annotee');
      const restoredEvent = parsed.data.events.find((event) => event.actionId === 'bkp-retouche-2');
      assert.equal(restoredEvent.comment, 'Reprise ourlet et tache');
      assert.deepEqual(restoredEvent.defectIds, ['def-ourlet', 'def-tache']);
      assert.equal(restoredEvent.photoId, parsed.data.photos[0].id);

      const summary = backupRepo.getBackupSummary(backup);
      assert.equal(summary.orders, 3);
      assert.equal(summary.events, 7);
      assert.equal(summary.garmentAssignments, 1);

      const storageSummary = await backupRepo.getStorageSummary();
      assert.equal(storageSummary.orders, 3);
      assert.equal(storageSummary.sessions, 1);
      assert.equal(storageSummary.events, 7);
      assert.equal(storageSummary.photos, 1);
      assert.equal(storageSummary.journal, 5);
      assert.equal(storageSummary.garmentAssignments, 1);
      assert.equal(storageSummary.activeSessionId, ACTIVE_SESSION_ID);
    },
  },
  {
    name: 'Sauvegardes invalides refusées avant toute écriture',
    async run() {
      await sessionRepo.initializeStorage();
      const blob = makeBlob();
      await inspectionRepo.recordInspection(
        recordPayload({ outcome: 'retouche', defectIds: ['def-tache'], photo: { blob, name: 'x.png' }, actionId: 'inv-1' }),
      );
      await garmentRepo.saveGarmentAssignment(QC_ORDER.referenceProduit, 'veste-face-dos-annotee');
      const backup = await backupRepo.createBackup();
      const clone = () => JSON.parse(JSON.stringify(backup));

      await assert.rejectsWithCode((async () => backupRepo.parseBackupText(''))(), 'BACKUP_INVALID', 'Fichier vide');
      await assert.rejectsWithCode((async () => backupRepo.parseBackupText('   '))(), 'BACKUP_INVALID', 'Fichier blanc');
      await assert.rejectsWithCode((async () => backupRepo.parseBackupText('{invalide'))(), 'BACKUP_INVALID', 'JSON invalide');
      await assert.rejectsWithCode((async () => backupRepo.validateBackup(null))(), 'BACKUP_INVALID', 'Valeur nulle');
      await assert.rejectsWithCode((async () => backupRepo.validateBackup([]))(), 'BACKUP_INVALID', 'Tableau refusé');
      await assert.rejectsWithCode((async () => backupRepo.validateBackup({}))(), 'BACKUP_INVALID', 'Format absent');

      let bad = clone();
      bad.format = 'autre-format';
      await assert.rejectsWithCode((async () => backupRepo.validateBackup(bad))(), 'BACKUP_INVALID', 'Format inconnu');

      bad = clone();
      bad.version = 2;
      await assert.rejectsWithCode((async () => backupRepo.validateBackup(bad))(), 'BACKUP_UNSUPPORTED_VERSION', 'Version non prise en charge');

      bad = clone();
      delete bad.data.photos;
      await assert.rejectsWithCode((async () => backupRepo.validateBackup(bad))(), 'BACKUP_INVALID', 'Section photos absente');

      bad = clone();
      bad.data.orders.push({ ...bad.data.orders[0] });
      await assert.rejectsWithCode((async () => backupRepo.validateBackup(bad))(), 'BACKUP_INVALID', 'Ordre dupliqué');

      bad = clone();
      bad.data.events.push({ ...bad.data.events[0] });
      await assert.rejectsWithCode((async () => backupRepo.validateBackup(bad))(), 'BACKUP_INVALID', 'Événement dupliqué');

      bad = clone();
      delete bad.data.sessions[0].current;
      await assert.rejectsWithCode((async () => backupRepo.validateBackup(bad))(), 'BACKUP_INVALID', 'Session sans état courant');

      bad = clone();
      bad.data.sessions[0].current.counts.firstPass.conforme = -1;
      await assert.rejectsWithCode((async () => backupRepo.validateBackup(bad))(), 'BACKUP_INVALID', 'Compteur négatif');

      bad = clone();
      bad.data.sessions[0].orderId = 'OF-INCONNU';
      await assert.rejectsWithCode((async () => backupRepo.validateBackup(bad))(), 'BACKUP_INVALID', 'Ordre absent');

      bad = clone();
      bad.data.sessions = bad.data.sessions.filter((session) => session.id !== ACTIVE_SESSION_ID);
      await assert.rejectsWithCode((async () => backupRepo.validateBackup(bad))(), 'BACKUP_INVALID', 'Session active absente');

      bad = clone();
      bad.data.meta.find((record) => record.key === garmentRepo.GARMENT_ASSIGNMENTS_KEY).value.assignments[QC_ORDER.referenceProduit] = 'illustration-inconnue';
      await assert.rejectsWithCode((async () => backupRepo.validateBackup(bad))(), 'BACKUP_INVALID', 'Mapping vers illustration inconnue');

      bad = clone();
      bad.data.photos[0].blob = 'data:image/png;base64,***';
      await assert.rejectsWithCode((async () => backupRepo.validateBackup(bad))(), 'BACKUP_INVALID', 'Base64 illisible');

      bad = clone();
      bad.data.photos[0].blob = 'https://exemple.invalid/photo.png';
      await assert.rejectsWithCode((async () => backupRepo.validateBackup(bad))(), 'BACKUP_INVALID', 'URL externe refusée');

      bad = clone();
      bad.data.photos[0].size += 1;
      await assert.rejectsWithCode((async () => backupRepo.validateBackup(bad))(), 'BACKUP_INVALID', 'Taille incohérente');

      bad = clone();
      bad.data.events.find((event) => event.photoId).photoId = 'photo-inconnue';
      await assert.rejectsWithCode((async () => backupRepo.validateBackup(bad))(), 'BACKUP_INVALID', 'Photo liée absente');

      bad = clone();
      const removedEventId = bad.data.events.find((event) => event.origin === 'demo-seed').id;
      bad.data.events = bad.data.events.filter((event) => event.id !== removedEventId);
      await assert.rejectsWithCode((async () => backupRepo.validateBackup(bad))(), 'BACKUP_INVALID', 'Événement de session absent du journal');

      bad = clone();
      bad.data.journal.push({ ...bad.data.journal[0] });
      await assert.rejectsWithCode((async () => backupRepo.validateBackup(bad))(), 'BACKUP_INVALID', 'Journal dupliqué');

      bad = clone();
      bad.data.journal[0].eventId = 'ev-absent';
      await assert.rejectsWithCode((async () => backupRepo.validateBackup(bad))(), 'BACKUP_INVALID', 'Journal lié à un événement absent');

      // Validation alone never altered the local database.
      const summary = await backupRepo.getStorageSummary();
      assert.equal(summary.events, 5);
      assert.equal(summary.photos, 1);
      assert.equal(summary.journal, 2);
      assert.equal(summary.garmentAssignments, 1);
    },
  },
  {
    name: 'Restauration : confirmation, atomicité, photo et annulation après réouverture',
    async run() {
      await sessionRepo.initializeStorage();
      const reference = QC_ORDER.referenceProduit;
      await inspectionRepo.recordInspection(recordPayload({ outcome: 'conforme', actionId: 'rest-base-1' }));
      const backupBase = await backupRepo.createBackup();

      const blob = makeBlob();
      await garmentRepo.saveGarmentAssignment(reference, 'veste-face-dos-annotee');
      const withPhoto = await inspectionRepo.recordInspection(
        recordPayload({
          outcome: 'retouche',
          defectIds: ['def-tache'],
          comment: 'Tache sur manche',
          photo: { blob, name: 'manche.png' },
          actionId: 'rest-photo-2',
        }),
      );
      const backupPhoto = await backupRepo.createBackup();
      await inspectionRepo.undoLastAction({ requestId: 'rest-undo-2' });

      // Newer local activity that must survive failed attempts and be replaced on confirmed restore.
      await inspectionRepo.recordInspection(recordPayload({ outcome: 'conforme', actionId: 'rest-newer-3' }));
      await garmentRepo.saveGarmentAssignment(reference, 'salopette-bretelles');
      const modifiedSummary = await backupRepo.getStorageSummary();
      assert.equal(modifiedSummary.events, 7);
      assert.equal(modifiedSummary.photos, 1);
      assert.equal(modifiedSummary.journal, 5);

      const snapshotState = async () => {
        const session = await sessionRepo.getSession(ACTIVE_SESSION_ID);
        return {
          sessionCount: session.current.sessionCount,
          revision: session.revision,
          past: session.past.length,
          events: (await inspectionRepo.listEvents(ACTIVE_SESSION_ID)).length,
          journal: (await inspectionRepo.listJournal(ACTIVE_SESSION_ID)).length,
          photoBytes: await blobBytes(await photoRepo.getPhotoBlob(withPhoto.event.photoId)),
          assignments: await garmentRepo.loadGarmentAssignments(),
        };
      };
      const before = await snapshotState();

      await assert.rejectsWithCode(
        backupRepo.restoreBackup(backupPhoto),
        'RESTORE_NOT_CONFIRMED',
        'Restauration sans confirmation refusée',
      );
      await assert.rejectsWithCode(
        backupRepo.restoreBackup(backupPhoto, { confirm: false }),
        'RESTORE_NOT_CONFIRMED',
        'Confirmation explicite exigée',
      );

      const badVersion = JSON.parse(JSON.stringify(backupPhoto));
      badVersion.version = 99;
      await assert.rejectsWithCode(
        backupRepo.restoreBackup(badVersion, { confirm: true }),
        'BACKUP_UNSUPPORTED_VERSION',
        'Sauvegarde de version inconnue refusée',
      );

      const badData = JSON.parse(JSON.stringify(backupPhoto));
      badData.data.photos[0].blob = 'data:image/png;base64,!!!';
      await assert.rejectsWithCode(
        backupRepo.restoreBackup(badData, { confirm: true }),
        'BACKUP_INVALID',
        'Sauvegarde corrompue refusée',
      );
      assert.deepEqual(await snapshotState(), before, 'Aucune donnée modifiée après refus');
      assert.equal(await getMeta('lastRestore'), null, 'Aucune trace de restauration après refus');

      // A failure in the middle of the restore transaction rolls everything back.
      armPutFailure(STORES.PHOTOS);
      await assert.rejectsWithCode(
        backupRepo.restoreBackup(backupPhoto, { confirm: true }),
        'TRANSACTION_FAILED',
        'Échec d’écriture pendant la restauration',
      );
      disarmPutFailure();
      assert.deepEqual(await snapshotState(), before, 'État local intact après échec transactionnel');
      assert.equal(await getMeta('lastRestore'), null, 'Pas de lastRestore après échec');

      // Confirmed restore replaces local data with the backup contents. Parsing first mirrors
      // the UI flow: the validated backup carries photo Blobs and must still be accepted.
      const parsedPhotoBackup = backupRepo.parseBackupText(JSON.stringify(backupPhoto));
      assert(parsedPhotoBackup.data.photos[0].blob instanceof Blob, 'Sauvegarde analysée avec Blob');
      assert.equal(backupRepo.validateBackup(parsedPhotoBackup).data.photos.length, 1, 'Validation idempotente');
      const restored = await backupRepo.restoreBackup(parsedPhotoBackup, { confirm: true });
      assert.equal(typeof restored.restoredAt, 'string');
      assert.deepEqual(restored.summary, {
        orders: 3,
        sessions: 1,
        events: 6,
        photos: 1,
        journal: 3,
        garmentAssignments: 1,
      });
      const session = await sessionRepo.getSession(ACTIVE_SESSION_ID);
      assert.equal(session.current.sessionCount, 86);
      assert.deepEqual(session.current.counts.firstPass, { conforme: 77, retouche: 8, rejete: 1 });
      assert.equal(session.past.length, 2);
      assert.equal((await inspectionRepo.listEvents(ACTIVE_SESSION_ID)).length, 6);
      assert.equal((await inspectionRepo.listJournal(ACTIVE_SESSION_ID)).length, 3);
      assert.deepEqual(await garmentRepo.loadGarmentAssignments(), { [reference]: 'veste-face-dos-annotee' });
      const storedEvent = await inspectionRepo.getEvent(withPhoto.event.id);
      assert.equal(storedEvent.comment, 'Tache sur manche');
      assert.deepEqual(storedEvent.defectIds, ['def-tache']);
      const restoredPhoto = await photoRepo.getPhotoBlob(withPhoto.event.photoId);
      assert(restoredPhoto instanceof Blob, 'Photographie restaurée en Blob');
      assert.deepEqual(await blobBytes(restoredPhoto), await blobBytes(blob));
      const rawPhoto = await photoRepo.getPhoto(withPhoto.event.photoId);
      assert(!('url' in rawPhoto), 'Aucune URL temporaire persistée');
      assert.equal(typeof rawPhoto.blob, 'object');
      assert(rawPhoto.blob instanceof Blob, 'Le magasin photos contient un Blob, pas une data URL');
      const lastRestore = await getMeta('lastRestore');
      assert(lastRestore && lastRestore.value && lastRestore.value.restoredAt, 'lastRestore enregistré');
      assert.equal(lastRestore.value.backupExportedAt, backupPhoto.exportedAt);

      // Full restart: restored records, photo and undo history are still usable.
      await dbMod.closeDatabase();
      const reopened = await sessionRepo.initializeStorage();
      assert.equal(reopened.seeded, false, 'Pas de nouveau seed après restauration');
      assert.deepEqual(reopened.garmentAssignments, { [reference]: 'veste-face-dos-annotee' });
      assert.equal(reopened.session.current.sessionCount, 86);
      assert.equal(reopened.session.past.length, 2);
      assert.deepEqual(await blobBytes(await photoRepo.getPhotoBlob(withPhoto.event.photoId)), await blobBytes(blob));

      const undone = await inspectionRepo.undoLastAction({ requestId: 'rest-undo-after-restart' });
      assert.equal(undone.undone, true);
      assert.equal(undone.session.current.sessionCount, 85);
      assert.deepEqual(undone.session.current.counts.firstPass, { conforme: 77, retouche: 7, rejete: 1 });
      assert.equal(undone.session.past.length, 1);
      assert.equal((await inspectionRepo.listEvents(ACTIVE_SESSION_ID)).length, 6, 'Événement annulé conservé');
      assert.equal((await inspectionRepo.listJournal(ACTIVE_SESSION_ID)).length, 4);
      assert.deepEqual(await blobBytes(await photoRepo.getPhotoBlob(withPhoto.event.photoId)), await blobBytes(blob));

      // Restoring the earlier backup clears stores absent from that backup (no photo, no assignment).
      const baseRestored = await backupRepo.restoreBackup(backupBase, { confirm: true });
      assert.deepEqual(baseRestored.summary, {
        orders: 3,
        sessions: 1,
        events: 5,
        photos: 0,
        journal: 2,
        garmentAssignments: 0,
      });
      const baseSession = await sessionRepo.getSession(ACTIVE_SESSION_ID);
      assert.equal(baseSession.current.sessionCount, 85);
      assert.equal(baseSession.past.length, 1);
      assert.equal(await photoRepo.getPhoto(withPhoto.event.photoId), null, 'Ancienne photo retirée');
      assert.deepEqual(await garmentRepo.loadGarmentAssignments(), {});
      assert.equal((await sessionRepo.listSessions()).length, 1);
    },
  },
];

export const caseNames = cases.map((item) => item.name);

export async function runCase(name) {
  const item = cases.find((entry) => entry.name === name);
  if (!item) return { ok: false, error: `Cas inconnu : ${name}` };
  try {
    await resetDatabase();
    await item.run({ assert });
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error.message || String(error), stack: error.stack || '' };
  } finally {
    disarmPutFailure();
  }
}
