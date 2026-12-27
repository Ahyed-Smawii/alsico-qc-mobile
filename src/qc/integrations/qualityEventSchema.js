import {
  QUALITY_EVENT_CONTRACT,
  QUALITY_EVENT_RECORD_TYPE,
  buildSourceApplication,
} from './integrationContracts.js';

export const VALID_EVENT_MODES = Object.freeze(['firstPass', 'reinspection']);
export const VALID_EVENT_OUTCOMES = Object.freeze(['conforme', 'retouche', 'rejete']);
export const VALID_CORRECTION_STATUSES = Object.freeze(['active', 'annulled']);

export function buildQualityEvent({ event, order, policy }) {
  const defects = Array.isArray(event.defectIds) ? [...event.defectIds] : [];
  const locations = Array.isArray(event.locationIds) ? [...event.locationIds] : [];
  const record = {
    schemaVersion: QUALITY_EVENT_CONTRACT.version,
    recordType: QUALITY_EVENT_RECORD_TYPE,
    sourceApplication: buildSourceApplication(),
    eventId: event.id,
    sessionId: event.sessionId,
    orderNumber: event.orderId || null,
    productReference: order && order.referenceProduit ? order.referenceProduit : null,
    productDesignation: order && order.designation ? order.designation : null,
    productionLine: order && order.ligne ? order.ligne : null,
    sequence: event.sequence,
    mode: event.mode,
    isReinspection: event.mode === 'reinspection',
    outcome: event.outcome,
    defectIds: defects,
    locationIds: locations,
    correctionStatus: 'active',
    recordedAt: event.recordedAt || null,
    eventLocalTime: event.time || null,
    photoAttached: Boolean(event.photoAttached || event.photoId),
  };

  if (policy.includeComments && typeof event.comment === 'string' && event.comment.trim()) {
    record.comment = event.comment;
  }
  if (
    policy.includeOperatorReference &&
    order &&
    typeof order.operateur === 'string' &&
    order.operateur.trim() &&
    order.operateur !== '—'
  ) {
    record.operatorReference = order.operateur;
  }
  if (
    policy.includeInspectorReference &&
    order &&
    typeof order.inspectrice === 'string' &&
    order.inspectrice.trim()
  ) {
    record.inspectorReference = order.inspectrice;
  }
  return record;
}

export function buildAnnulmentRecord({ journalEntry, event }) {
  return {
    schemaVersion: QUALITY_EVENT_CONTRACT.version,
    recordType: 'quality-inspection-annulment',
    sourceApplication: buildSourceApplication(),
    annulmentReference: journalEntry.id,
    eventId: journalEntry.eventId,
    sessionId: journalEntry.sessionId,
    orderNumber: event && event.orderId ? event.orderId : null,
    sequence: Number.isInteger(journalEntry.sequence) ? journalEntry.sequence : null,
    annulledAt: journalEntry.at || null,
    reason: 'undo',
    rule: 'Un événement annulé reste hors des événements actifs et des agrégats ; il ne doit jamais être réactivé par un consommateur.',
  };
}

export function validateQualityEvent(record) {
  const errors = [];
  if (!record || typeof record !== 'object') return ['Enregistrement absent'];
  if (record.recordType !== QUALITY_EVENT_RECORD_TYPE) errors.push('recordType invalide');
  if (typeof record.schemaVersion !== 'string' || !record.schemaVersion) errors.push('schemaVersion manquant');
  if (!record.sourceApplication || record.sourceApplication.id !== 'alsico-qc') {
    errors.push('sourceApplication invalide');
  }
  if (typeof record.eventId !== 'string' || !record.eventId) errors.push('eventId manquant');
  if (typeof record.sessionId !== 'string' || !record.sessionId) errors.push('sessionId manquant');
  if (!VALID_EVENT_MODES.includes(record.mode)) errors.push('mode invalide');
  if (!VALID_EVENT_OUTCOMES.includes(record.outcome)) errors.push('outcome invalide');
  if (!VALID_CORRECTION_STATUSES.includes(record.correctionStatus)) errors.push('correctionStatus invalide');
  if (!Array.isArray(record.defectIds)) errors.push('defectIds invalide');
  if (!Array.isArray(record.locationIds)) errors.push('locationIds invalide');
  if (typeof record.recordedAt !== 'string' || Number.isNaN(Date.parse(record.recordedAt))) {
    errors.push('recordedAt invalide');
  }
  if (record.correctionStatus === 'annulled') errors.push('un événement annulé ne doit pas figurer dans events');
  if (record.outcome === 'conforme' && record.defectIds.length > 0) errors.push('conforme avec défauts');
  if ('photoBlob' in record || 'photoDataUrl' in record || 'photo' in record) {
    errors.push('photographie incorporée interdite');
  }
  return errors;
}
