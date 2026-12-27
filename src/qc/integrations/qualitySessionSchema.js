import {
  QUALITY_SESSION_CONTRACT,
  QUALITY_SESSION_RECORD_TYPE,
  buildSourceApplication,
} from './integrationContracts.js';

const MODES = ['firstPass', 'reinspection'];
const OUTCOMES = ['conforme', 'retouche', 'rejete'];

function emptyOutcomeCounts() {
  return { conforme: 0, retouche: 0, rejete: 0 };
}

function readModeCounts(current, mode) {
  const source = (current && current.counts && current.counts[mode]) || {};
  const counts = emptyOutcomeCounts();
  for (const outcome of OUTCOMES) {
    const value = source[outcome];
    counts[outcome] = Number.isInteger(value) && value >= 0 ? value : 0;
  }
  return { ...counts, inspected: counts.conforme + counts.retouche + counts.rejete };
}

function readOccurrences(current, mode) {
  const source = (current && current.occurrences && current.occurrences[mode]) || {};
  const result = {};
  for (const key of Object.keys(source).sort()) {
    const value = source[key];
    if (Number.isInteger(value) && value > 0) result[key] = value;
  }
  return result;
}

export function buildQualitySession({ session, order, activeEventIds = [], annulledEventIds = [] }) {
  const firstPass = readModeCounts(session.current, 'firstPass');
  const reinspection = readModeCounts(session.current, 'reinspection');
  return {
    schemaVersion: QUALITY_SESSION_CONTRACT.version,
    recordType: QUALITY_SESSION_RECORD_TYPE,
    sourceApplication: buildSourceApplication(),
    sessionId: session.id,
    orderNumber: session.orderId || null,
    productReference: order && order.referenceProduit ? order.referenceProduit : null,
    productDesignation: order && order.designation ? order.designation : null,
    productionLine: order && order.ligne ? order.ligne : null,
    orderOrigin: order && order.origin ? order.origin : 'local-manual',
    sessionOrigin: session.origin || 'local-manual',
    openedAt: session.createdAt || null,
    updatedAt: session.updatedAt || null,
    revision: Number.isInteger(session.revision) ? session.revision : 0,
    firstPass,
    reinspection,
    totalInspected: firstPass.inspected + reinspection.inspected,
    defectOccurrences: {
      firstPass: readOccurrences(session.current, 'firstPass'),
      reinspection: readOccurrences(session.current, 'reinspection'),
    },
    activeEventIds: [...activeEventIds],
    annulledEventIds: [...annulledEventIds],
  };
}

export function validateQualitySession(record) {
  const errors = [];
  if (!record || typeof record !== 'object') return ['Enregistrement absent'];
  if (record.recordType !== QUALITY_SESSION_RECORD_TYPE) errors.push('recordType invalide');
  if (!record.sourceApplication || record.sourceApplication.id !== 'alsico-qc') {
    errors.push('sourceApplication invalide');
  }
  if (typeof record.sessionId !== 'string' || !record.sessionId) errors.push('sessionId manquant');
  for (const mode of MODES) {
    const counts = record[mode];
    if (!counts || typeof counts !== 'object') errors.push(`${mode} manquant`);
    else if (counts.inspected !== counts.conforme + counts.retouche + counts.rejete) {
      errors.push(`${mode}.inspected incohérent`);
    }
  }
  if (!Array.isArray(record.activeEventIds) || !Array.isArray(record.annulledEventIds)) {
    errors.push('listes d’événements invalides');
  }
  return errors;
}
