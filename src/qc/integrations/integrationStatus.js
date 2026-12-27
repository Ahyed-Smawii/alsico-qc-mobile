import { APP_NAME, APP_SOURCE_ID, APP_VERSION } from '../config/appMetadata.js';
import { IntegrationError, buildSourceApplication } from './integrationContracts.js';
import { createQualityExport } from './qualityExportService.js';

export const LOCAL_DATA_MESSAGE = 'Données enregistrées sur cet appareil.';
export const LOCAL_STORAGE_MESSAGE = 'Stockage local disponible.';
export const EXTERNAL_SYNC_MESSAGE = 'Synchronisation externe non configurée.';

export const EXTERNAL_SYNCHRONIZATION = Object.freeze({
  configured: false,
  status: 'not-configured',
  message: EXTERNAL_SYNC_MESSAGE,
  lastAttemptAt: null,
  lastSuccessAt: null,
  networkCallsEnabled: false,
});

export const INTEGRATION_TARGETS = Object.freeze({
  local: Object.freeze({
    id: 'local-qc-repository',
    label: 'Base locale ALSICO QC',
    status: 'active',
    configured: true,
    enabled: true,
    requiredConfiguration: [],
    note: 'Fournisseur actuel : la base IndexedDB locale reste la source de vérité.',
  }),
  kaizen: Object.freeze({
    id: 'digital-kaizen-board',
    label: 'Digital Kaizen Board (application séparée à venir)',
    status: 'not-configured',
    configured: false,
    enabled: false,
    requiredConfiguration: [
      'approbation de la politique de partage des données par Alsico',
      'mécanisme d’authentification et d’autorisation approuvé par l’entreprise',
      'transport et point de dépôt approuvés par l’entreprise (aucune adresse définie dans cette version)',
    ],
    note: 'Le Kaizen Board consommera les événements qualité comme preuves ; RCA, 5 Pourquoi, Ishikawa et CAPA restent hors ALSICO QC.',
  }),
  study4: Object.freeze({
    id: 'study-4-data-exploitation',
    label: 'Exploitation des données — Étude 4 (application séparée à venir)',
    status: 'not-configured',
    configured: false,
    enabled: false,
    requiredConfiguration: [
      'approbation de la politique de partage des données par Alsico',
      'mécanisme d’authentification et d’autorisation approuvé par l’entreprise',
      'transport et point de dépôt approuvés par l’entreprise (aucune adresse définie dans cette version)',
    ],
    note: 'L’application Étude 4 consommera l’export versionné (événements bruts, sessions et agrégats dérivés).',
  }),
});

function createDisabledAdapter(target) {
  const fail = (operation) => {
    throw new IntegrationError(
      'INTEGRATION_NOT_CONFIGURED',
      `${target.label} : synchronisation externe non configurée. Aucune communication réseau n’est effectuée.`,
    );
  };
  return Object.freeze({
    id: target.id,
    label: target.label,
    status: target.status,
    enabled: false,
    configured: false,
    requiredConfiguration: [...target.requiredConfiguration],
    describe() {
      return { ...target };
    },
    isConfigured() {
      return false;
    },
    async connect() {
      return fail('connect');
    },
    async pushQualityEvents() {
      return fail('pushQualityEvents');
    },
    async pullChanges() {
      return fail('pullChanges');
    },
  });
}

export const localRepositoryAdapter = Object.freeze({
  id: INTEGRATION_TARGETS.local.id,
  label: INTEGRATION_TARGETS.local.label,
  status: 'active',
  enabled: true,
  configured: true,
  requiredConfiguration: [],
  describe() {
    return { ...INTEGRATION_TARGETS.local };
  },
  isConfigured() {
    return true;
  },
  async getQualityExport(options = {}) {
    return createQualityExport(options);
  },
});

export const digitalKaizenBoardAdapter = createDisabledAdapter(INTEGRATION_TARGETS.kaizen);
export const study4DataExploitationAdapter = createDisabledAdapter(INTEGRATION_TARGETS.study4);

export function getIntegrationStatus() {
  return {
    sourceApplication: {
      id: APP_SOURCE_ID,
      name: APP_NAME,
      version: APP_VERSION,
    },
    localData: {
      provider: INTEGRATION_TARGETS.local.id,
      status: 'active',
      persistedOnDevice: true,
      message: LOCAL_DATA_MESSAGE,
    },
    storage: {
      localOnly: true,
      message: LOCAL_STORAGE_MESSAGE,
    },
    externalSynchronization: EXTERNAL_SYNCHRONIZATION,
    targets: {
      local: INTEGRATION_TARGETS.local,
      kaizen: INTEGRATION_TARGETS.kaizen,
      study4: INTEGRATION_TARGETS.study4,
    },
    adapters: {
      local: 'active',
      kaizen: 'not-configured',
      study4: 'not-configured',
    },
  };
}

export function assertLocalOnlyProvider() {
  return {
    provider: 'local-qc-repository',
    sourceApplication: buildSourceApplication(),
    externalSynchronizationConfigured: false,
    message: EXTERNAL_SYNC_MESSAGE,
  };
}
