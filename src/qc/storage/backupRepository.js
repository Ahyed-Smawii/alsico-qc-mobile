import { DB_NAME, DB_VERSION, STORES } from './schema.js';
import { StorageError, openDatabase, requestAsPromise, withTransaction } from './database.js';
import { validateCurrentState } from './inspectionRepository.js';
import { isKnownGarmentId } from '../config/garmentCatalogue.js';
import { GARMENT_ASSIGNMENTS_KEY } from './garmentRepository.js';
import { SOUND_PREFERENCES_KEY, SOUND_LEVELS } from '../config/soundPreferences.js';
import {
  WORKSTATION_CONFIG_KEY,
  SUPPORTED_LANGUAGES,
} from '../config/workstationConfig.js';

export const BACKUP_FORMAT = 'alsico-qc-backup';
export const BACKUP_VERSION = 1;

const BACKUP_STORES = [
  STORES.META,
  STORES.ORDERS,
  STORES.SESSIONS,
  STORES.EVENTS,
  STORES.PHOTOS,
  STORES.JOURNAL,
];

const REQUIRED_BACKUP_STORES = BACKUP_STORES;

const OPTIONAL_SCHEDULE_STORES = [
  STORES.SCHEDULE_SNAPSHOTS,
  STORES.SCHEDULE_DAYS,
  STORES.SCHEDULE_ENTRIES,
  STORES.INSPECTION_PERIODS,
  STORES.ORDER_TRANSITIONS,
];

const ALL_BACKUP_STORES = [...BACKUP_STORES, ...OPTIONAL_SCHEDULE_STORES];

const VALID_MODES = ['firstPass', 'reinspection'];
const VALID_OUTCOMES = ['conforme', 'retouche', 'rejete'];

function invalid(message) {
  return new StorageError('BACKUP_INVALID', message);
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function nonEmptyString(value) {
  return typeof value === 'string' && value.length > 0;
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    if (typeof FileReader === 'undefined') {
      reject(new StorageError('BACKUP_FAILED', 'Lecture de la photographie impossible.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () =>
      reject(new StorageError('BACKUP_FAILED', 'Lecture de la photographie impossible.'));
    reader.readAsDataURL(blob);
  });
}

function dataUrlToBlob(dataUrl) {
  if (typeof dataUrl !== 'string') throw invalid('Photographie de sauvegarde invalide.');
  const match = /^data:([^;,]*)?(;base64)?,([\s\S]*)$/.exec(dataUrl);
  if (!match || !match[2]) throw invalid('Photographie de sauvegarde non encodée en base64.');
  const type = match[1] || 'application/octet-stream';
  let bytes;
  try {
    const binary = atob(match[3]);
    bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
  } catch {
    throw invalid('Photographie de sauvegarde illisible.');
  }
  if (bytes.length === 0) throw invalid('Photographie de sauvegarde vide.');
  return new Blob([bytes], { type });
}

async function readAllStores() {
  await openDatabase();
  return withTransaction(ALL_BACKUP_STORES, 'readonly', async (transaction) => {
    const data = {};
    for (const storeName of ALL_BACKUP_STORES) {
      data[storeName] = (await requestAsPromise(transaction.objectStore(storeName).getAll())) || [];
    }
    return data;
  });
}

function summarizeData(data) {
  const assignmentsRecord = data.meta.find((record) => record.key === GARMENT_ASSIGNMENTS_KEY);
  const assignments = assignmentsRecord && assignmentsRecord.value && assignmentsRecord.value.assignments;
  return {
    orders: data.orders.length,
    sessions: data.sessions.length,
    events: data.events.length,
    photos: data.photos.length,
    journal: data.journal.length,
    garmentAssignments: assignments ? Object.keys(assignments).length : 0,
  };
}

/**
 * Exports every local store into a self-contained JSON-serialisable object.
 * Photographs are embedded as base64 data URLs so the backup stays a single file.
 */
export async function createBackup() {
  const raw = await readAllStores();
  const photos = [];
  for (const record of raw[STORES.PHOTOS]) {
    if (!record || !(record.blob instanceof Blob)) {
      throw new StorageError('BACKUP_FAILED', 'Une photographie locale est illisible.');
    }
    photos.push({ ...record, blob: await blobToDataUrl(record.blob) });
  }
  const data = {
    meta: raw[STORES.META],
    orders: raw[STORES.ORDERS],
    sessions: raw[STORES.SESSIONS],
    events: raw[STORES.EVENTS],
    photos,
    journal: raw[STORES.JOURNAL],
    scheduleSnapshots: raw[STORES.SCHEDULE_SNAPSHOTS],
    scheduleDays: raw[STORES.SCHEDULE_DAYS],
    scheduleEntries: raw[STORES.SCHEDULE_ENTRIES],
    inspectionPeriods: raw[STORES.INSPECTION_PERIODS],
    orderTransitions: raw[STORES.ORDER_TRANSITIONS],
  };
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    database: { name: DB_NAME, version: DB_VERSION },
    summary: summarizeData(data),
    data,
  };
}

function readActiveSessionId(meta) {
  const record = meta.find((entry) => entry && entry.key === 'activeSessionId');
  return record && nonEmptyString(record.value) ? record.value : null;
}

function validateMeta(meta) {
  const keys = new Set();
  for (const record of meta) {
    if (!isPlainObject(record) || !nonEmptyString(record.key)) {
      throw invalid('Métadonnées de sauvegarde invalides.');
    }
    if (keys.has(record.key)) throw invalid(`Clé de métadonnées dupliquée : ${record.key}.`);
    keys.add(record.key);
    if (record.key === 'activeSessionId' && record.value != null && !nonEmptyString(record.value)) {
      throw invalid('Session active invalide dans les métadonnées de sauvegarde.');
    }
    if (record.key === WORKSTATION_CONFIG_KEY) {
      const value = record.value;
      if (
        !isPlainObject(value) ||
        (value.ligne != null && typeof value.ligne !== 'string') ||
        (value.inspecteurRef != null && typeof value.inspecteurRef !== 'string') ||
        (value.langue != null && !SUPPORTED_LANGUAGES.some((item) => item.id === value.langue))
      ) {
        throw invalid('Configuration du poste de travail invalide dans la sauvegarde.');
      }
    }
    if (record.key === GARMENT_ASSIGNMENTS_KEY) {
      const value = record.value;
      if (!isPlainObject(value) || !isPlainObject(value.assignments)) {
        throw invalid("Mapping d'illustrations invalide dans la sauvegarde.");
      }
      for (const [reference, garmentId] of Object.entries(value.assignments)) {
        if (!nonEmptyString(reference) || typeof garmentId !== 'string' || !isKnownGarmentId(garmentId)) {
          throw invalid(`Association produit/illustration invalide : ${reference || '(vide)'}.`);
        }
      }
    }
    if (record.key === SOUND_PREFERENCES_KEY) {
      const value = record.value;
      if (
        !isPlainObject(value) ||
        typeof value.enabled !== 'boolean' ||
        !SOUND_LEVELS.includes(value.level)
      ) {
        throw invalid('Préférences sonores invalides dans la sauvegarde.');
      }
    }
  }
}

function validateOrders(orders) {
  const ids = new Set();
  for (const order of orders) {
    if (!isPlainObject(order) || !nonEmptyString(order.numeroOF)) {
      throw invalid('Ordre de fabrication invalide dans la sauvegarde.');
    }
    if (ids.has(order.numeroOF)) throw invalid(`Ordre dupliqué : ${order.numeroOF}.`);
    ids.add(order.numeroOF);
  }
  return ids;
}

function validateSessionState(state, label) {
  try {
    validateCurrentState(state);
  } catch (error) {
    throw invalid(`Session invalide (${label}) : ${error.message}`);
  }
  if (!Array.isArray(state.events)) {
    throw invalid(`Événements de session manquants (${label}).`);
  }
  for (const event of state.events) {
    if (!isPlainObject(event) || !nonEmptyString(event.id) || !Number.isInteger(event.sequence)) {
      throw invalid(`Événement de session invalide (${label}).`);
    }
    if (!VALID_MODES.includes(event.mode) || !VALID_OUTCOMES.includes(event.outcome)) {
      throw invalid(`Décision de session invalide (${label}).`);
    }
    if (!Array.isArray(event.defectIds)) {
      throw invalid(`Défauts de session invalides (${label}).`);
    }
  }
}

function validateSessions(sessions, orderIds, activeSessionId) {
  const ids = new Set();
  for (const session of sessions) {
    if (!isPlainObject(session) || !nonEmptyString(session.id) || !nonEmptyString(session.orderId)) {
      throw invalid('Session de sauvegarde invalide.');
    }
    if (ids.has(session.id)) throw invalid(`Session dupliquée : ${session.id}.`);
    ids.add(session.id);
    if (!orderIds.has(session.orderId)) {
      throw invalid(`Session ${session.id} rattachée à un ordre absent de la sauvegarde.`);
    }
    if (!Array.isArray(session.past)) throw invalid(`Historique d'annulation invalide (${session.id}).`);
    validateSessionState(session.current, session.id);
    session.past.forEach((state, index) => validateSessionState(state, `${session.id}#${index + 1}`));
  }
  if (activeSessionId) {
    if (!ids.has(activeSessionId)) {
      throw invalid(`Session active (${activeSessionId}) absente de la sauvegarde.`);
    }
  } else if (sessions.length > 0 && sessions.some((session) => !session.status || session.status === 'active')) {
    throw invalid('Session active absente des métadonnées de la sauvegarde.');
  }
  return ids;
}

function validateEvents(events, sessionIds) {
  const ids = new Set();
  const actionIds = new Set();
  for (const event of events) {
    if (!isPlainObject(event) || !nonEmptyString(event.id)) throw invalid('Événement de sauvegarde invalide.');
    if (ids.has(event.id)) throw invalid(`Événement dupliqué : ${event.id}.`);
    ids.add(event.id);
    if (!nonEmptyString(event.actionId)) throw invalid(`Identifiant d'action manquant (${event.id}).`);
    if (actionIds.has(event.actionId)) throw invalid(`Action dupliquée : ${event.actionId}.`);
    actionIds.add(event.actionId);
    if (!sessionIds.has(event.sessionId)) throw invalid(`Événement ${event.id} sans session valide.`);
    if (!Number.isInteger(event.sequence) || event.sequence < 0) {
      throw invalid(`Séquence d'événement invalide (${event.id}).`);
    }
    if (!VALID_MODES.includes(event.mode) || !VALID_OUTCOMES.includes(event.outcome)) {
      throw invalid(`Décision d'événement invalide (${event.id}).`);
    }
    if (!Array.isArray(event.defectIds)) throw invalid(`Défauts d'événement invalides (${event.id}).`);
  }
  return ids;
}

function validatePhotos(photos, sessionIds, eventIds) {
  const ids = new Set();
  const normalized = [];
  for (const photo of photos) {
    if (!isPlainObject(photo) || !nonEmptyString(photo.id) || !nonEmptyString(photo.eventId)) {
      throw invalid('Photographie de sauvegarde invalide.');
    }
    if (ids.has(photo.id)) throw invalid(`Photographie dupliquée : ${photo.id}.`);
    ids.add(photo.id);
    if (!sessionIds.has(photo.sessionId)) throw invalid(`Photographie ${photo.id} sans session valide.`);
    if (!eventIds.has(photo.eventId)) throw invalid(`Photographie ${photo.id} rattachée à un événement absent.`);
    let blob;
    if (photo.blob instanceof Blob) {
      // Already-normalised backup (e.g. parseBackupText output passed back to restoreBackup).
      if (photo.blob.size === 0) throw invalid('Photographie de sauvegarde vide.');
      blob = photo.blob;
    } else {
      blob = dataUrlToBlob(photo.blob);
    }
    if (Number.isInteger(photo.size) && photo.size >= 0 && photo.size !== blob.size) {
      throw invalid(`Taille de photographie incohérente (${photo.id}).`);
    }
    normalized.push({
      ...photo,
      type: typeof photo.type === 'string' && photo.type ? photo.type : blob.type,
      size: blob.size,
      blob,
    });
  }
  return { ids, normalized };
}

function validateJournal(journal, sessionIds, eventIds) {
  const ids = new Set();
  const requestIds = new Set();
  for (const entry of journal) {
    if (!isPlainObject(entry) || !nonEmptyString(entry.id)) throw invalid('Journal de sauvegarde invalide.');
    if (ids.has(entry.id)) throw invalid(`Entrée de journal dupliquée : ${entry.id}.`);
    ids.add(entry.id);
    if (!sessionIds.has(entry.sessionId)) throw invalid(`Entrée de journal ${entry.id} sans session valide.`);
    if (!nonEmptyString(entry.type)) throw invalid(`Type d'entrée de journal manquant (${entry.id}).`);
    if (entry.requestId != null) {
      if (!nonEmptyString(entry.requestId)) throw invalid(`Requête de journal invalide (${entry.id}).`);
      if (requestIds.has(entry.requestId)) throw invalid(`Requête de journal dupliquée : ${entry.requestId}.`);
      requestIds.add(entry.requestId);
    }
    if (entry.eventId != null && !eventIds.has(entry.eventId)) {
      throw invalid(`Entrée de journal ${entry.id} liée à un événement absent.`);
    }
  }
}

function readOptionalSection(data, key) {
  if (data[key] == null) return [];
  if (!Array.isArray(data[key])) {
    throw invalid(`Section de sauvegarde invalide : ${key}.`);
  }
  return data[key];
}

function validateScheduleData({
  scheduleSnapshots,
  scheduleDays,
  scheduleEntries,
  inspectionPeriods,
  orderTransitions,
}) {
  const snapshotIds = new Set();
  for (const snapshot of scheduleSnapshots) {
    if (!isPlainObject(snapshot) || !nonEmptyString(snapshot.versionId)) {
      throw invalid('Instantané de planning invalide dans la sauvegarde.');
    }
    if (snapshotIds.has(snapshot.versionId)) {
      throw invalid(`Instantané de planning dupliqué : ${snapshot.versionId}.`);
    }
    snapshotIds.add(snapshot.versionId);
    if (!isPlainObject(snapshot.package)) {
      throw invalid(`Contenu de version de planning absent (${snapshot.versionId}).`);
    }
    if (!nonEmptyString(snapshot.exportId)) {
      throw invalid(`Identifiant d’export de planning manquant (${snapshot.versionId}).`);
    }
  }

  const dayIds = new Set();
  for (const day of scheduleDays) {
    if (!isPlainObject(day) || !nonEmptyString(day.id)) {
      throw invalid('Journée de planning invalide dans la sauvegarde.');
    }
    if (dayIds.has(day.id)) throw invalid(`Journée de planning dupliquée : ${day.id}.`);
    dayIds.add(day.id);
  }

  const entryIds = new Set();
  for (const entry of scheduleEntries) {
    if (!isPlainObject(entry) || !nonEmptyString(entry.id) || !nonEmptyString(entry.orderNumber)) {
      throw invalid('Entrée de planning invalide dans la sauvegarde.');
    }
    if (entryIds.has(entry.id)) throw invalid(`Entrée de planning dupliquée : ${entry.id}.`);
    entryIds.add(entry.id);
    if (!nonEmptyString(entry.scheduleEntryId)) {
      throw invalid(`Identifiant d’entrée de planning manquant (${entry.id}).`);
    }
    if (!Number.isInteger(entry.dailyScheduledQuantity) || entry.dailyScheduledQuantity < 0) {
      throw invalid(`Quantité quotidienne de planning invalide (${entry.id}).`);
    }
    if (
      entry.origin !== 'local-carry-over' &&
      snapshotIds.size > 0 &&
      entry.versionId &&
      !snapshotIds.has(entry.versionId)
    ) {
      throw invalid(`Version de planning absente pour l’entrée ${entry.id}.`);
    }
  }

  const periodIds = new Set();
  for (const period of inspectionPeriods) {
    if (!isPlainObject(period) || !nonEmptyString(period.id) || !nonEmptyString(period.orderNumber)) {
      throw invalid('Période de contrôle invalide dans la sauvegarde.');
    }
    if (periodIds.has(period.id)) throw invalid(`Période de contrôle dupliquée : ${period.id}.`);
    periodIds.add(period.id);
    if (!nonEmptyString(period.status)) {
      throw invalid(`Statut de période de contrôle manquant (${period.id}).`);
    }
    if (!Number.isInteger(period.dailyScheduledQuantity) || period.dailyScheduledQuantity < 0) {
      throw invalid(`Objectif quotidien de contrôle invalide (${period.id}).`);
    }
    if (!entryIds.has(period.scheduleEntryRecordId)) {
      throw invalid(`Période ${period.id} rattachée à une entrée de planning absente.`);
    }
  }

  const transitionIds = new Set();
  for (const transition of orderTransitions) {
    if (!isPlainObject(transition) || !nonEmptyString(transition.id) || !nonEmptyString(transition.type)) {
      throw invalid('Transition de commande invalide dans la sauvegarde.');
    }
    if (transitionIds.has(transition.id)) {
      throw invalid(`Transition de commande dupliquée : ${transition.id}.`);
    }
    transitionIds.add(transition.id);
  }
}

/**
 * Validates an untrusted backup object and returns a normalised copy with photo
 * blobs restored. Throws a StorageError (code BACKUP_INVALID / BACKUP_UNSUPPORTED_VERSION).
 */
export function validateBackup(input) {
  if (!isPlainObject(input)) throw invalid('Format de sauvegarde invalide.');
  if (input.format !== BACKUP_FORMAT) throw invalid("Ce fichier n'est pas une sauvegarde ALSICO QC.");
  if (input.version !== BACKUP_VERSION) {
    throw new StorageError(
      'BACKUP_UNSUPPORTED_VERSION',
      `Version de sauvegarde non prise en charge (${String(input.version)}). Version attendue : ${BACKUP_VERSION}.`,
    );
  }
  if (input.exportedAt != null && typeof input.exportedAt !== 'string') {
    throw invalid("Date d'export invalide.");
  }
  if (!isPlainObject(input.data)) throw invalid('Données de sauvegarde manquantes.');
  for (const storeName of REQUIRED_BACKUP_STORES) {
    if (!Array.isArray(input.data[storeName])) {
      throw invalid(`Section de sauvegarde manquante ou invalide : ${storeName}.`);
    }
  }

  const { meta, orders, sessions, events, photos, journal } = input.data;
  const scheduleSnapshots = readOptionalSection(input.data, STORES.SCHEDULE_SNAPSHOTS);
  const scheduleDays = readOptionalSection(input.data, STORES.SCHEDULE_DAYS);
  const scheduleEntries = readOptionalSection(input.data, STORES.SCHEDULE_ENTRIES);
  const inspectionPeriods = readOptionalSection(input.data, STORES.INSPECTION_PERIODS);
  const orderTransitions = readOptionalSection(input.data, STORES.ORDER_TRANSITIONS);
  validateMeta(meta);
  const orderIds = validateOrders(orders);
  const sessionIds = validateSessions(sessions, orderIds, readActiveSessionId(meta));
  const eventIds = validateEvents(events, sessionIds);
  const photoResult = validatePhotos(photos, sessionIds, eventIds);

  const photoById = new Map(photoResult.normalized.map((photo) => [photo.id, photo]));
  for (const event of events) {
    if (event.photoId != null) {
      const photo = photoById.get(event.photoId);
      if (!photo || photo.eventId !== event.id) {
        throw invalid(`Photographie ${event.photoId} incohérente avec l'événement ${event.id}.`);
      }
    }
  }
  for (const session of sessions) {
    for (const actionEvent of [...session.current.events, ...session.past.flatMap((state) => state.events)]) {
      if (!eventIds.has(actionEvent.id)) {
        throw invalid(`Événement de session ${actionEvent.id} absent du journal append-only.`);
      }
    }
  }
  validateJournal(journal, sessionIds, eventIds);
  validateScheduleData({
    scheduleSnapshots,
    scheduleDays,
    scheduleEntries,
    inspectionPeriods,
    orderTransitions,
  });

  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: input.exportedAt || null,
    data: {
      meta: meta.map((record) => ({ ...record })),
      orders: orders.map((record) => ({ ...record })),
      sessions: sessions.map((record) => ({ ...record })),
      events: events.map((record) => ({ ...record })),
      photos: photoResult.normalized,
      journal: journal.map((record) => ({ ...record })),
      scheduleSnapshots: scheduleSnapshots.map((record) => ({ ...record })),
      scheduleDays: scheduleDays.map((record) => ({ ...record })),
      scheduleEntries: scheduleEntries.map((record) => ({ ...record })),
      inspectionPeriods: inspectionPeriods.map((record) => ({ ...record })),
      orderTransitions: orderTransitions.map((record) => ({ ...record })),
    },
  };
}

export function parseBackupText(text) {
  if (typeof text !== 'string' || text.trim().length === 0) {
    throw invalid('Fichier de sauvegarde vide.');
  }
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw invalid('Fichier de sauvegarde illisible (JSON invalide).');
  }
  return validateBackup(parsed);
}

export function getBackupSummary(backup) {
  const data = backup && backup.data;
  if (!data) throw invalid('Sauvegarde invalide.');
  return {
    format: backup.format,
    version: backup.version,
    exportedAt: backup.exportedAt || null,
    ...summarizeData(data),
  };
}

export async function getStorageSummary() {
  const data = await readAllStores();
  return { ...summarizeData(data), activeSessionId: readActiveSessionId(data.meta) };
}

/**
 * Replaces every local store with a validated backup in a single atomic
 * transaction. Requires `confirm: true` so existing records are never
 * overwritten silently; on any failure the previous data remains intact.
 */
export async function restoreBackup(input, { confirm = false } = {}) {
  if (confirm !== true) {
    throw new StorageError(
      'RESTORE_NOT_CONFIRMED',
      "La restauration doit être confirmée explicitement. Les données locales n'ont pas été modifiées.",
    );
  }
  const backup = validateBackup(input);
  const restoredAt = new Date().toISOString();
  const summary = summarizeData(backup.data);
  const { data } = backup;

  await openDatabase();
  await withTransaction(ALL_BACKUP_STORES, 'readwrite', async (transaction) => {
    for (const storeName of ALL_BACKUP_STORES) {
      await requestAsPromise(transaction.objectStore(storeName).clear());
    }
    for (const storeName of ALL_BACKUP_STORES) {
      const store = transaction.objectStore(storeName);
      for (const record of data[storeName] || []) {
        await requestAsPromise(store.put(record));
      }
    }
    const metaStore = transaction.objectStore(STORES.META);
    await requestAsPromise(
      metaStore.put({
        key: 'lastRestore',
        value: { restoredAt, backupExportedAt: backup.exportedAt, summary },
      }),
    );
  });

  return { restoredAt, summary };
}
