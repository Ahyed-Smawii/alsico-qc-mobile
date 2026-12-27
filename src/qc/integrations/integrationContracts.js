import { APP_NAME, APP_SOURCE_ID, APP_VERSION } from '../config/appMetadata.js';

export class IntegrationError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'IntegrationError';
    this.code = code;
  }
}

export const INTEGRATION_CONTRACT_VERSION = '1.0.0';
export const QUALITY_EXPORT_FORMAT = 'alsico-qc-quality-export';
export const QUALITY_EXPORT_SCHEMA_VERSION = '1.0.0';
export const QUALITY_EVENT_RECORD_TYPE = 'quality-inspection-event';
export const QUALITY_SESSION_RECORD_TYPE = 'quality-inspection-session';

export function buildSourceApplication() {
  return {
    id: APP_SOURCE_ID,
    name: APP_NAME,
    version: APP_VERSION,
  };
}

export const SOURCE_APPLICATION = Object.freeze({
  id: APP_SOURCE_ID,
  name: APP_NAME,
});

export const QUALITY_EVENT_CONTRACT = Object.freeze({
  contractId: 'alsico-qc.quality-event',
  version: INTEGRATION_CONTRACT_VERSION,
  recordType: QUALITY_EVENT_RECORD_TYPE,
  sourceApplication: APP_SOURCE_ID,
  stableIdentifier: 'eventId',
  idempotency: {
    key: 'eventId',
    rule: 'Un événement annulé ou réimporté conserve le même eventId : un consommateur ne doit jamais le compter deux fois ni le réactiver.',
  },
  correctionField: 'correctionStatus',
  correctionValues: ['active', 'annulled'],
  annulmentsSection: 'annulledEvents',
  requiredFields: [
    'schemaVersion',
    'recordType',
    'sourceApplication',
    'eventId',
    'sessionId',
    'orderNumber',
    'sequence',
    'mode',
    'outcome',
    'recordedAt',
    'correctionStatus',
  ],
  optionalFields: [
    'productReference',
    'productDesignation',
    'productionLine',
    'locationIds',
    'comment',
    'operatorReference',
    'inspectorReference',
    'eventLocalTime',
    'photoAttached',
  ],
  versionCompatibility: {
    current: INTEGRATION_CONTRACT_VERSION,
    strategy: 'additive-minor',
    rules: [
      'Les champs existants ne sont ni renommés ni supprimés dans une même version majeure.',
      'Tout ajout de champ est optionnel et accompagné d’une montée de version mineure.',
      'Un changement de sens, de type ou de suppression impose une nouvelle version majeure et une période de compatibilité documentée.',
      'Un consommateur doit ignorer les champs inconnus et vérifier schemaVersion avant ingestion.',
    ],
  },
});

export const QUALITY_SESSION_CONTRACT = Object.freeze({
  contractId: 'alsico-qc.quality-session',
  version: INTEGRATION_CONTRACT_VERSION,
  recordType: QUALITY_SESSION_RECORD_TYPE,
  sourceApplication: APP_SOURCE_ID,
  stableIdentifier: 'sessionId',
  summaryType: 'derived-summary',
  authoritativeCounts: 'ALSICO QC session snapshot (current), reconstructive check possible from active events',
});

export const DATA_OWNERSHIP = Object.freeze({
  owner: 'Alsico — Contrôle Qualité Fin de Chaîne',
  sourceOfTruth: 'Base locale ALSICO QC (IndexedDB) sur la tablette d’inspection',
  sourceApplication: APP_SOURCE_ID,
  rule: 'La base locale ALSICO QC reste la seule source des enregistrements d’inspection. Les exports sont des copies dérivées en lecture seule, sans écriture retour vers l’application.',
  retention: 'Conservation locale sur l’appareil jusqu’à suppression explicite, sauvegarde ou réinitialisation par l’entreprise.',
});

export const EXPORT_PERMISSIONS = Object.freeze({
  localExport: 'autorisé sur l’appareil par un utilisateur du poste',
  externalTransfer: 'nécessite une politique de données et des contrôles d’accès approuvés par Alsico',
  photographs: 'exclues de l’export analytique ; transportées uniquement par la sauvegarde locale complète',
  employeeIdentifiers: 'exclues par défaut ; inclusion uniquement après politique approuvée par l’entreprise',
  freeTextComments: 'exclus par défaut ; inclusion uniquement après politique approuvée par l’entreprise',
  externalSynchronization: 'non configurée — aucune communication réseau dans cette version',
});

export const DEFAULT_EXPORT_POLICY = Object.freeze({
  includePhotos: false,
  includeComments: false,
  includeOperatorReference: false,
  includeInspectorReference: false,
});

export function normalizeExportPolicy(input = {}) {
  if (!input || typeof input !== 'object') {
    throw new IntegrationError('EXPORT_POLICY_INVALID', 'Politique d’export invalide.');
  }
  if (input.includePhotos === true) {
    throw new IntegrationError(
      'PHOTO_EXPORT_NOT_SUPPORTED',
      'Les photographies sont exclues de l’export analytique par défaut. Utilisez la sauvegarde locale pour les transférer.',
    );
  }
  return {
    includePhotos: false,
    includeComments: input.includeComments === true,
    includeOperatorReference: input.includeOperatorReference === true,
    includeInspectorReference: input.includeInspectorReference === true,
  };
}
