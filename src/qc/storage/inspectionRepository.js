import { STORES, SYNC_STATUS, UNDO_LIMIT } from './schema.js';
import { StorageError, createId, openDatabase, requestAsPromise, withTransaction } from './database.js';
import { buildPhotoRecord, putPhotoInTransaction } from './photoRepository.js';
import { applyAction, formatClock } from '../utils/inspection.js';
import { getActiveSessionId } from './sessionRepository.js';
import { isTerminalPeriodStatus } from '../utils/schedule.js';

function transitionRecord(data) {
  const now = data.at || new Date().toISOString();
  return {
    id: createId('tr'),
    at: now,
    actor: 'local-workstation',
    type: data.type,
    periodId: data.periodId || null,
    orderNumber: data.orderNumber || null,
    sessionId: data.sessionId || null,
    scheduleEntryId: data.scheduleEntryId || null,
    dayKey: data.dayKey || null,
    businessDate: data.businessDate || null,
    lineKey: data.lineKey || null,
    fromStatus: data.fromStatus || null,
    toStatus: data.toStatus || null,
    reason: data.reason ? String(data.reason).trim() : null,
    details: data.details || null,
  };
}

function periodFromState(period, state) {
  const firstPass = state.counts.firstPass;
  const reinspection = state.counts.reinspection;
  const firstPassInspected = firstPass.conforme + firstPass.retouche + firstPass.rejete;
  const reinspectionInspected =
    reinspection.conforme + reinspection.retouche + reinspection.rejete;
  return {
    firstPassConforme: firstPass.conforme,
    firstPassRetouche: firstPass.retouche,
    firstPassRejete: firstPass.rejete,
    firstPassInspected,
    reinspectionConforme: reinspection.conforme,
    reinspectionRetouche: reinspection.retouche,
    reinspectionRejete: reinspection.rejete,
    reinspectionInspected,
  };
}

async function resolveSessionId(sessionId) {
  if (typeof sessionId === 'string' && sessionId.length > 0) return sessionId;
  const activeId = await getActiveSessionId();
  if (!activeId) {
    throw new StorageError('SESSION_NOT_FOUND', 'Aucune session active sur cet appareil.');
  }
  return activeId;
}

const VALID_MODES = ['firstPass', 'reinspection'];
const VALID_OUTCOMES = ['conforme', 'retouche', 'rejete'];

function normalizePhoto(photo) {
  if (!photo) return null;
  if (photo instanceof Blob) return { blob: photo, name: photo.name || 'Photo jointe' };
  if (photo.blob instanceof Blob) return { blob: photo.blob, name: photo.name || 'Photo jointe' };
  throw new StorageError('VALIDATION_FAILED', 'Photographie invalide.');
}

function validateInspectionPayload(payload) {
  if (!payload || typeof payload !== 'object') {
    throw new StorageError('VALIDATION_FAILED', "Données d'inspection manquantes.");
  }
  const { mode, outcome, defectIds = [], locationIds = [], comment = '', actionId } = payload;
  if (!VALID_MODES.includes(mode)) {
    throw new StorageError('VALIDATION_FAILED', "Mode d'inspection invalide.");
  }
  if (!VALID_OUTCOMES.includes(outcome)) {
    throw new StorageError('VALIDATION_FAILED', 'Décision de contrôle invalide.');
  }
  if (typeof actionId !== 'string' || actionId.length === 0) {
    throw new StorageError('VALIDATION_FAILED', "Identifiant d'action manquant.");
  }
  if (!Array.isArray(defectIds) || defectIds.some((id) => typeof id !== 'string' || !id)) {
    throw new StorageError('VALIDATION_FAILED', 'Liste de défauts invalide.');
  }
  if (new Set(defectIds).size !== defectIds.length) {
    throw new StorageError('VALIDATION_FAILED', 'Défaut présent plusieurs fois sur la même pièce.');
  }
  if (outcome === 'conforme' && defectIds.length > 0) {
    throw new StorageError('VALIDATION_FAILED', 'Une pièce conforme ne porte pas de défaut.');
  }
  if (outcome !== 'conforme' && defectIds.length === 0) {
    throw new StorageError('VALIDATION_FAILED', 'Au moins un défaut est requis.');
  }
  if (!Array.isArray(locationIds) || locationIds.some((id) => typeof id !== 'string' || !id)) {
    throw new StorageError('VALIDATION_FAILED', 'Localisation indicative invalide.');
  }
  if (comment != null && typeof comment !== 'string') {
    throw new StorageError('VALIDATION_FAILED', 'Commentaire invalide.');
  }
}

export function validateCurrentState(current) {
  if (!current || typeof current !== 'object') {
    throw new StorageError('INTEGRITY_ERROR', 'État de session local invalide.');
  }
  if (!Number.isInteger(current.sessionCount) || current.sessionCount < 0) {
    throw new StorageError('INTEGRITY_ERROR', 'Séquence de session locale invalide.');
  }
  if (typeof current.clock !== 'string' || !/^\d{2}:\d{2}$/.test(current.clock)) {
    throw new StorageError('INTEGRITY_ERROR', 'Horloge de session locale invalide.');
  }
  for (const mode of VALID_MODES) {
    const counts = current.counts && current.counts[mode];
    if (!counts) {
      throw new StorageError('INTEGRITY_ERROR', `Compteurs locaux manquants (${mode}).`);
    }
    for (const outcome of VALID_OUTCOMES) {
      if (!Number.isInteger(counts[outcome]) || counts[outcome] < 0) {
        throw new StorageError('INTEGRITY_ERROR', `Compteur local invalide (${mode}.${outcome}).`);
      }
    }
    const occurrences = (current.occurrences && current.occurrences[mode]) || {};
    for (const [defectId, value] of Object.entries(occurrences)) {
      if (!Number.isInteger(value) || value < 0) {
        throw new StorageError('INTEGRITY_ERROR', `Occurrence locale invalide (${defectId}).`);
      }
    }
  }
  if (current.lastAction == null) {
    if (current.sessionCount !== 0) {
      throw new StorageError('INTEGRITY_ERROR', 'Dernière action locale incohérente.');
    }
  } else if (current.lastAction.sequence !== current.sessionCount) {
    throw new StorageError('INTEGRITY_ERROR', 'Dernière action locale incohérente.');
  }
  return true;
}

/**
 * Atomically records one validated inspection action: the event log entry,
 * the optional photograph blob, the session snapshot + undo stack and the
 * journal entry are committed in the same IndexedDB transaction.
 */
export async function recordInspection(payload = {}) {
  validateInspectionPayload(payload);
  const photo = normalizePhoto(payload.photo);
  const {
    sessionId: requestedSessionId,
    mode,
    outcome,
    defectIds = [],
    locationIds = [],
    comment = '',
    actionId,
  } = payload;
  const trimmedComment = typeof comment === 'string' ? comment.trim() : '';
  const sessionId = await resolveSessionId(requestedSessionId);

  await openDatabase();
  return withTransaction(
    [
      STORES.SESSIONS,
      STORES.EVENTS,
      STORES.PHOTOS,
      STORES.JOURNAL,
      STORES.INSPECTION_PERIODS,
      STORES.ORDER_TRANSITIONS,
    ],
    'readwrite',
    async (transaction) => {
      const sessionsStore = transaction.objectStore(STORES.SESSIONS);
      const eventsStore = transaction.objectStore(STORES.EVENTS);
      const journalStore = transaction.objectStore(STORES.JOURNAL);
      const periodsStore = transaction.objectStore(STORES.INSPECTION_PERIODS);
      const transitionsStore = transaction.objectStore(STORES.ORDER_TRANSITIONS);

      const existingEvent = await requestAsPromise(eventsStore.index('by_action').get(actionId));
      const session = await requestAsPromise(sessionsStore.get(sessionId));
      if (!session) {
        throw new StorageError('SESSION_NOT_FOUND', 'Session locale introuvable.');
      }
      if (existingEvent) {
        return { session, event: existingEvent, duplicate: true };
      }

      validateCurrentState(session.current);

      let period = null;
      if (session.periodId) {
        period = await requestAsPromise(periodsStore.get(session.periodId));
        if (!period) {
          throw new StorageError('PERIOD_NOT_FOUND', 'Période de contrôle locale introuvable.');
        }
        if (isTerminalPeriodStatus(period.status)) {
          throw new StorageError(
            'PERIOD_CLOSED',
            'Période de contrôle clôturée : aucun nouvel enregistrement n’est autorisé.',
          );
        }
        if (period.status === 'paused') {
          throw new StorageError(
            'PERIOD_PAUSED',
            'Cette période de contrôle est en pause. Reprenez-la explicitement avant d’enregistrer.',
          );
        }
      }

      let overTargetAudit = false;
      let overTargetReason = null;
      if (period && mode === 'firstPass') {
        const before = session.current.counts.firstPass;
        const controlledBefore = before.conforme + before.retouche + before.rejete;
        if (controlledBefore >= period.dailyScheduledQuantity) {
          const allowed = payload.allowOverTarget === true || period.overTargetAuthorized === true;
          if (!allowed) {
            throw new StorageError(
              'TARGET_REACHED',
              'Objectif quotidien atteint : confirmez explicitement un dépassement avec motif, ou clôturez la période de contrôle.',
            );
          }
          overTargetReason =
            (typeof payload.overTargetReason === 'string' ? payload.overTargetReason.trim() : '') ||
            (period.overTargetReason ? String(period.overTargetReason).trim() : '');
          if (!overTargetReason) {
            throw new StorageError(
              'VALIDATION_FAILED',
              'Un motif est obligatoire pour continuer le contrôle au-delà de l’objectif quotidien.',
            );
          }
          overTargetAudit = true;
        }
      }

      const now = new Date().toISOString();
      const eventId = createId('ev');
      const photoRecord = photo
        ? buildPhotoRecord({
            blob: photo.blob,
            name: photo.name,
            orderId: session.orderId,
            sessionId: session.id,
            eventId,
            createdAt: now,
          })
        : null;

      const nextCurrent = applyAction(session.current, {
        mode,
        outcome,
        defectIds: [...defectIds],
        locationIds: [...locationIds],
        comment: trimmedComment,
        photoAttached: Boolean(photoRecord),
        photoId: photoRecord ? photoRecord.id : null,
        actionId,
        eventId,
        time: session.clockMode === 'demo' ? null : formatClock(new Date(now)),
      });

      const eventRecord = {
        ...nextCurrent.events[0],
        sessionId: session.id,
        orderId: session.orderId,
        recordedAt: now,
        origin: 'inspector',
        syncStatus: SYNC_STATUS.PENDING,
        syncAttempts: 0,
        syncError: null,
        lastSyncAttemptAt: null,
      };
      if (period) {
        eventRecord.periodId = period.id;
        eventRecord.scheduleEntryId = period.scheduleEntryId;
        eventRecord.businessDate = period.businessDate;
        if (overTargetAudit) {
          eventRecord.overTarget = true;
          eventRecord.overTargetReason = overTargetReason;
          eventRecord.auditFlags = ['over-target'];
        }
      }

      let nextPeriod = null;
      let targetReached = false;
      let reachedTargetNow = false;
      if (period) {
        const counters = periodFromState(period, nextCurrent);
        targetReached = counters.firstPassInspected >= period.dailyScheduledQuantity;
        reachedTargetNow =
          targetReached &&
          (period.firstPassInspected < period.dailyScheduledQuantity ||
            period.status !== 'target-reached');
        const overTargetCount = Math.max(0, counters.firstPassInspected - period.dailyScheduledQuantity);
        const overTargetHistory = [...(period.overTargetHistory || [])];
        if (overTargetAudit) {
          overTargetHistory.push({
            reason: overTargetReason,
            at: now,
            actionId,
            sequence: eventRecord.sequence,
            mode: 'firstPass',
          });
        }
        let nextStatus = period.status;
        if (targetReached) nextStatus = 'target-reached';
        else if (nextStatus === 'target-reached' || nextStatus === 'upcoming') nextStatus = 'in-progress';
        nextPeriod = {
          ...period,
          ...counters,
          status: nextStatus,
          startedAt: period.startedAt || now,
          overTargetCount,
          overTargetAuthorized: overTargetCount > 0 ? Boolean(period.overTargetAuthorized || overTargetAudit) : false,
          overTargetReason:
            overTargetCount > 0 ? (overTargetAudit ? overTargetReason : period.overTargetReason || null) : null,
          overTargetAuthorizedAt: overTargetAudit ? period.overTargetAuthorizedAt || now : period.overTargetAuthorizedAt || null,
          overTargetHistory,
          updatedAt: now,
        };
      }

      if (photoRecord) {
        await putPhotoInTransaction(transaction, photoRecord);
      }
      await requestAsPromise(eventsStore.put(eventRecord));

      const nextSession = {
        ...session,
        current: nextCurrent,
        past: [...session.past, session.current].slice(-UNDO_LIMIT),
        revision: (session.revision || 0) + 1,
        updatedAt: now,
        lastMutation: {
          type: 'inspection-recorded',
          actionId,
          eventId,
          sequence: eventRecord.sequence,
          at: now,
        },
      };
      validateCurrentState(nextSession.current);
      await requestAsPromise(sessionsStore.put(nextSession));

      if (nextPeriod) {
        await requestAsPromise(periodsStore.put(nextPeriod));
        if (reachedTargetNow) {
          await requestAsPromise(
            transitionsStore.put(
              transitionRecord({
                type: 'target-reached',
                at: now,
                periodId: period.id,
                orderNumber: period.orderNumber,
                sessionId: session.id,
                scheduleEntryId: period.scheduleEntryId,
                dayKey: period.dayKey,
                businessDate: period.businessDate,
                lineKey: period.lineKey,
                fromStatus: period.status,
                toStatus: 'target-reached',
                details: {
                  target: period.dailyScheduledQuantity,
                  firstPassInspected: nextPeriod.firstPassInspected,
                  productionCompletionStatus: 'unconfirmed',
                },
              }),
            ),
          );
        }
        if (overTargetAudit) {
          if (!period.overTargetAuthorized) {
            await requestAsPromise(
              transitionsStore.put(
                transitionRecord({
                  type: 'over-target-authorized',
                  at: now,
                  periodId: period.id,
                  orderNumber: period.orderNumber,
                  sessionId: session.id,
                  scheduleEntryId: period.scheduleEntryId,
                  dayKey: period.dayKey,
                  businessDate: period.businessDate,
                  lineKey: period.lineKey,
                  fromStatus: period.status,
                  toStatus: 'target-reached',
                  reason: overTargetReason,
                  details: {
                    target: period.dailyScheduledQuantity,
                    firstPassInspectedBefore: period.firstPassInspected,
                    actionId,
                  },
                }),
              ),
            );
          }
          await requestAsPromise(
            transitionsStore.put(
              transitionRecord({
                type: 'over-target-continued',
                at: now,
                periodId: period.id,
                orderNumber: period.orderNumber,
                sessionId: session.id,
                scheduleEntryId: period.scheduleEntryId,
                dayKey: period.dayKey,
                businessDate: period.businessDate,
                lineKey: period.lineKey,
                fromStatus: period.status,
                toStatus: 'target-reached',
                reason: overTargetReason,
                details: {
                  target: period.dailyScheduledQuantity,
                  firstPassInspected: nextPeriod.firstPassInspected,
                  overTargetCount: nextPeriod.overTargetCount,
                  actionId,
                  auditFlag: 'over-target',
                },
              }),
            ),
          );
        }
      }

      const journalRecord = {
        id: createId('jnl'),
        type: 'inspection-recorded',
        sessionId: session.id,
        requestId: actionId,
        eventId,
        sequence: eventRecord.sequence,
        mode,
        outcome,
        at: now,
      };
      if (period) {
        journalRecord.periodId = period.id;
        journalRecord.orderNumber = period.orderNumber;
        journalRecord.scheduleEntryId = period.scheduleEntryId;
        journalRecord.businessDate = period.businessDate;
      }
      if (overTargetAudit) {
        journalRecord.overTarget = true;
        journalRecord.overTargetReason = overTargetReason;
        journalRecord.auditFlags = ['over-target'];
      }
      await requestAsPromise(journalStore.put(journalRecord));

      return {
        session: nextSession,
        event: eventRecord,
        duplicate: false,
        period: nextPeriod,
        targetReached,
      };
    },
  );
}

/**
 * Restores the last session snapshot (snapshot-based undo). The undone event
 * stays in the append-only `events` store; an `action-undone` journal entry is
 * appended. The whole switch commits in one transaction.
 */
export async function undoLastAction({ sessionId: requestedSessionId, requestId } = {}) {
  if (typeof requestId !== 'string' || requestId.length === 0) {
    throw new StorageError('VALIDATION_FAILED', "Identifiant de correction manquant.");
  }
  const sessionId = await resolveSessionId(requestedSessionId);
  await openDatabase();
  return withTransaction(
    [
      STORES.SESSIONS,
      STORES.JOURNAL,
      STORES.INSPECTION_PERIODS,
      STORES.ORDER_TRANSITIONS,
    ],
    'readwrite',
    async (transaction) => {
      const sessionsStore = transaction.objectStore(STORES.SESSIONS);
      const journalStore = transaction.objectStore(STORES.JOURNAL);
      const periodsStore = transaction.objectStore(STORES.INSPECTION_PERIODS);
      const transitionsStore = transaction.objectStore(STORES.ORDER_TRANSITIONS);

      const existingJournal = await requestAsPromise(journalStore.index('by_request').get(requestId));
      const session = await requestAsPromise(sessionsStore.get(sessionId));
      if (!session) {
        throw new StorageError('SESSION_NOT_FOUND', 'Session locale introuvable.');
      }
      if (existingJournal) {
        return { session, undone: false, duplicate: true, undoneEventId: existingJournal.eventId || null };
      }
      if (!Array.isArray(session.past) || session.past.length === 0) {
        throw new StorageError('NOTHING_TO_UNDO', "Aucune action à annuler dans l'historique local.");
      }

      let period = null;
      if (session.periodId) {
        period = await requestAsPromise(periodsStore.get(session.periodId));
        if (!period) {
          throw new StorageError('PERIOD_NOT_FOUND', 'Période de contrôle locale introuvable.');
        }
        if (isTerminalPeriodStatus(period.status)) {
          throw new StorageError(
            'PERIOD_CLOSED',
            'Période de contrôle clôturée : l’historique ne peut plus être modifié par annulation.',
          );
        }
        if (period.status === 'paused') {
          throw new StorageError(
            'PERIOD_PAUSED',
            'Cette période de contrôle est en pause. Reprenez-la explicitement avant toute correction.',
          );
        }
      }

      const restored = session.past[session.past.length - 1];
      validateCurrentState(restored);

      const now = new Date().toISOString();
      const undoneEventId = (session.current.lastAction && session.current.lastAction.id) || null;
      const undoneSequence = session.current.sessionCount;
      let nextPeriod = null;
      let reopenedTarget = false;
      if (period) {
        const counters = periodFromState(period, restored);
        const target = period.dailyScheduledQuantity;
        const targetReached = counters.firstPassInspected >= target;
        const overTargetCount = Math.max(0, counters.firstPassInspected - target);
        let nextStatus = period.status;
        if (targetReached) nextStatus = 'target-reached';
        else if (nextStatus === 'target-reached') {
          nextStatus = 'in-progress';
          reopenedTarget = true;
        }
        nextPeriod = {
          ...period,
          ...counters,
          status: nextStatus,
          overTargetCount,
          overTargetAuthorized:
            targetReached && overTargetCount > 0 ? Boolean(period.overTargetAuthorized) : false,
          overTargetReason:
            targetReached && overTargetCount > 0 ? period.overTargetReason || null : null,
          updatedAt: now,
        };
      }
      const nextSession = {
        ...session,
        current: restored,
        past: session.past.slice(0, -1),
        revision: (session.revision || 0) + 1,
        updatedAt: now,
        lastMutation: {
          type: 'action-undone',
          requestId,
          undoneEventId,
          restoredSequence: restored.sessionCount,
          at: now,
        },
      };

      await requestAsPromise(sessionsStore.put(nextSession));
      if (nextPeriod) {
        await requestAsPromise(periodsStore.put(nextPeriod));
        if (reopenedTarget) {
          await requestAsPromise(
            transitionsStore.put(
              transitionRecord({
                type: 'target-reopened',
                at: now,
                periodId: period.id,
                orderNumber: period.orderNumber,
                sessionId: session.id,
                scheduleEntryId: period.scheduleEntryId,
                dayKey: period.dayKey,
                businessDate: period.businessDate,
                lineKey: period.lineKey,
                fromStatus: period.status,
                toStatus: nextPeriod.status,
                details: {
                  target,
                  firstPassInspected: nextPeriod.firstPassInspected,
                  restoredSequence: restored.sessionCount,
                },
              }),
            ),
          );
        }
        await requestAsPromise(
          transitionsStore.put(
            transitionRecord({
              type: 'action-undone',
              at: now,
              periodId: period.id,
              orderNumber: period.orderNumber,
              sessionId: session.id,
              scheduleEntryId: period.scheduleEntryId,
              dayKey: period.dayKey,
              businessDate: period.businessDate,
              lineKey: period.lineKey,
              fromStatus: period.status,
              toStatus: nextPeriod.status,
              details: {
                requestId,
                undoneEventId,
                undoneSequence,
                restoredSequence: restored.sessionCount,
              },
            }),
          ),
        );
      }
      const journalRecord = {
        id: createId('jnl'),
        type: 'action-undone',
        sessionId: session.id,
        requestId,
        eventId: undoneEventId,
        sequence: undoneSequence,
        restoredSequence: restored.sessionCount,
        at: now,
      };
      if (period) {
        journalRecord.periodId = period.id;
        journalRecord.orderNumber = period.orderNumber;
        journalRecord.scheduleEntryId = period.scheduleEntryId;
        journalRecord.businessDate = period.businessDate;
      }
      await requestAsPromise(journalStore.put(journalRecord));

      return { session: nextSession, undone: true, duplicate: false, undoneEventId, period: nextPeriod };
    },
  );
}

export async function listEvents(sessionId = null) {
  const targetId = sessionId || (await getActiveSessionId());
  if (!targetId) return [];
  await openDatabase();
  return withTransaction([STORES.EVENTS], 'readonly', async (transaction) => {
    const events = await requestAsPromise(
      transaction.objectStore(STORES.EVENTS).index('by_session').getAll(targetId),
    );
    return (events || []).slice().sort((a, b) => a.sequence - b.sequence);
  });
}

export async function getEvent(eventId) {
  await openDatabase();
  return withTransaction([STORES.EVENTS], 'readonly', async (transaction) => {
    const event = await requestAsPromise(transaction.objectStore(STORES.EVENTS).get(eventId));
    return event || null;
  });
}

export async function listEventsBySyncStatus(status) {
  await openDatabase();
  return withTransaction([STORES.EVENTS], 'readonly', async (transaction) => {
    const events = await requestAsPromise(
      transaction.objectStore(STORES.EVENTS).index('by_sync_status').getAll(status),
    );
    return events || [];
  });
}

export async function listJournal(sessionId = null) {
  const targetId = sessionId || (await getActiveSessionId());
  if (!targetId) return [];
  await openDatabase();
  return withTransaction([STORES.JOURNAL], 'readonly', async (transaction) => {
    const entries = await requestAsPromise(
      transaction.objectStore(STORES.JOURNAL).index('by_session').getAll(targetId),
    );
    return (entries || []).slice().sort((a, b) => String(a.at).localeCompare(String(b.at)));
  });
}
