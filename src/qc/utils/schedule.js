export const SCHEDULE_FORMAT = 'alsico-study4-schedule-export';
export const SCHEDULE_SCHEMA_VERSION = '1.0.0';
export const SCHEDULE_CONTRACT_VERSION = '1.0.0';
export const LOCAL_CARRY_OVER_VERSION = 'local-carry-over';

export const ENTRY_STATUS_LABELS = {
  upcoming: 'À venir',
  'in-progress': 'En cours',
  'target-reached': 'Objectif atteint',
  paused: 'En pause',
  completed: 'Contrôle terminé',
  'awaiting-confirmation': 'En attente de confirmation',
  'carried-over': 'Reporté',
  cancelled: 'Annulé',
  replaced: 'Remplacé',
};

export const TERMINAL_PERIOD_STATUSES = ['completed', 'carried-over', 'cancelled'];

export function isTerminalPeriodStatus(status) {
  return TERMINAL_PERIOD_STATUSES.includes(status);
}

export function normalizeLine(value) {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').toUpperCase() : '';
}

export function localDateIso(date = new Date()) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function isValidIsoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
}

export function parseIsoDateLocal(value) {
  if (!isValidIsoDate(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

export function addDaysIso(value, days) {
  const date = parseIsoDateLocal(value);
  if (!date) return value;
  date.setDate(date.getDate() + days);
  return localDateIso(date);
}

// Provisional pilot rule: Monday–Saturday are working days; Sunday is skipped.
export function nextBusinessDateIso(value) {
  let next = addDaysIso(value, 1);
  const date = parseIsoDateLocal(next);
  if (date && date.getDay() === 0) next = addDaysIso(next, 1);
  return next;
}

export function formatIsoDateFrench(value) {
  const date = parseIsoDateLocal(value);
  if (!date) return value || '—';
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);
  } catch {
    return value;
  }
}

export function formatDateTimeFrench(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return String(value);
  }
}

export function scheduleDayKey(businessDate, productionLine) {
  return `${businessDate}::${normalizeLine(productionLine)}`;
}

export function scheduleCompositeKey(entry) {
  return [
    entry.businessDate ?? '',
    normalizeLine(entry.productionLine),
    entry.orderNumber ?? '',
    entry.shift ?? '',
    entry.sequenceInDay ?? '',
  ].join('::');
}

export function entryRecordId(versionId, scheduleEntryId) {
  return `${versionId}::${scheduleEntryId}`;
}

function issue(code, message, path = '') {
  return { code, message, path };
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

export function validateSchedulePackage(input) {
  const errors = [];
  const warnings = [];
  const addError = (code, message, path) => errors.push(issue(code, message, path));

  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    addError('INVALID_PACKAGE', "Le fichier ne contient pas un objet d'export de planning.");
    return { valid: false, errors, warnings, package: null };
  }

  if (input.format !== SCHEDULE_FORMAT) {
    addError(
      'INVALID_FORMAT',
      `Format de planning non reconnu. Attendu : ${SCHEDULE_FORMAT}.`,
      'format',
    );
  }

  const semverMajor = (value) => {
    if (typeof value !== 'string' || !/^\d+\.\d+\.\d+$/.test(value)) return null;
    return Number(value.split('.')[0]);
  };
  if (semverMajor(input.schemaVersion) !== 1) {
    addError(
      'UNSUPPORTED_SCHEMA_VERSION',
      'Version de schéma du planning non prise en charge (version majeure 1 requise).',
      'schemaVersion',
    );
  }
  if (semverMajor(input.contractVersion) !== 1) {
    addError(
      'UNSUPPORTED_CONTRACT_VERSION',
      'Version du contrat de planning non prise en charge (version majeure 1 requise).',
      'contractVersion',
    );
  }
  if (!isNonEmptyString(input.exportId)) {
    addError('MISSING_EXPORT_ID', "Identifiant d'export manquant.", 'exportId');
  }
  if (!isNonEmptyString(input.exportedAt)) {
    addError('MISSING_EXPORTED_AT', "Date d'export manquante.", 'exportedAt');
  }
  if (!input.sourceApplication || typeof input.sourceApplication !== 'object') {
    addError('MISSING_SOURCE_APPLICATION', "Application source manquante.", 'sourceApplication');
  } else {
    if (!isNonEmptyString(input.sourceApplication.id)) {
      addError('MISSING_SOURCE_ID', "Identifiant de l'application source manquant.", 'sourceApplication.id');
    }
    if (!isNonEmptyString(input.sourceApplication.name)) {
      addError('MISSING_SOURCE_NAME', "Nom de l'application source manquant.", 'sourceApplication.name');
    }
    if (!isNonEmptyString(input.sourceApplication.version)) {
      addError('MISSING_SOURCE_VERSION', "Version de l'application source manquante.", 'sourceApplication.version');
    }
  }

  const version = input.scheduleVersion;
  if (!version || typeof version !== 'object') {
    addError('MISSING_SCHEDULE_VERSION', 'Version du planning manquante.', 'scheduleVersion');
  } else {
    if (!isNonEmptyString(version.versionId)) {
      addError('MISSING_VERSION_ID', 'Identifiant de version du planning manquant.', 'scheduleVersion.versionId');
    }
    if (!isNonEmptyString(version.revisionLabel)) {
      addError('MISSING_REVISION_LABEL', 'Libellé de révision manquant.', 'scheduleVersion.revisionLabel');
    }
    if (!Number.isInteger(version.sequenceNumber) || version.sequenceNumber < 1) {
      addError(
        'INVALID_SEQUENCE_NUMBER',
        'Numéro de séquence de révision invalide.',
        'scheduleVersion.sequenceNumber',
      );
    }
    if (!['published', 'superseded', 'revoked'].includes(version.status)) {
      addError('INVALID_VERSION_STATUS', 'Statut de version du planning invalide.', 'scheduleVersion.status');
    }
  }

  const provenance = input.sourceProvenance;
  if (!provenance || typeof provenance !== 'object') {
    addError('MISSING_PROVENANCE', 'Provenance du planning manquante.', 'sourceProvenance');
  } else {
    for (const key of ['sourceSystem', 'fileName', 'fileType', 'importedAt']) {
      if (!isNonEmptyString(provenance[key])) {
        addError('MISSING_PROVENANCE_FIELD', `Champ de provenance manquant : ${key}.`, `sourceProvenance.${key}`);
      }
    }
  }

  if (!input.idempotency || typeof input.idempotency !== 'object') {
    addError('MISSING_IDEMPOTENCY', "Clés d'idempotence manquantes.", 'idempotency');
  } else {
    if (!Array.isArray(input.idempotency.compositeBusinessKey)) {
      addError('MISSING_IDEMPOTENCY_KEY', "Clé métier composite manquante.", 'idempotency.compositeBusinessKey');
    }
  }

  if (!input.recordCounts || typeof input.recordCounts !== 'object') {
    addError('MISSING_RECORD_COUNTS', 'Compteurs d’enregistrements manquants.', 'recordCounts');
  }

  if (!Array.isArray(input.entries)) {
    addError('MISSING_ENTRIES', 'Liste des entrées de planning manquante.', 'entries');
  } else {
    if (input.entries.length === 0) {
      addError('EMPTY_SCHEDULE', 'Le planning ne contient aucune entrée.', 'entries');
    }
    if (input.recordCounts && Number.isInteger(input.recordCounts.entries) && input.recordCounts.entries !== input.entries.length) {
      addError(
        'RECORD_COUNT_MISMATCH',
        'Le nombre d’entrées annoncé ne correspond pas au contenu du planning.',
        'recordCounts.entries',
      );
    }

    const seenIds = new Set();
    input.entries.forEach((entry, index) => {
      const path = `entries[${index}]`;
      if (!entry || typeof entry !== 'object') {
        addError('INVALID_ENTRY', 'Entrée de planning invalide.', path);
        return;
      }
      if (entry.recordType !== 'production-schedule-entry') {
        addError('INVALID_RECORD_TYPE', 'Type d’enregistrement de planning invalide.', `${path}.recordType`);
      }
      if (!isNonEmptyString(entry.scheduleEntryId)) {
        addError('MISSING_ENTRY_ID', "Identifiant d'entrée de planning manquant.", `${path}.scheduleEntryId`);
      } else if (seenIds.has(entry.scheduleEntryId)) {
        addError('DUPLICATE_ENTRY_ID', `Identifiant d'entrée dupliqué : ${entry.scheduleEntryId}.`, `${path}.scheduleEntryId`);
      } else {
        seenIds.add(entry.scheduleEntryId);
      }
      if (entry.entryStatus !== 'active') {
        addError('INVALID_ENTRY_STATUS', 'Seules les entrées actives sont acceptées dans un planning publié.', `${path}.entryStatus`);
      }
      if (!isValidIsoDate(entry.businessDate)) {
        addError('MISSING_BUSINESS_DATE', 'Date de production manquante ou invalide (AAAA-MM-JJ).', `${path}.businessDate`);
      }
      if (!isNonEmptyString(entry.productionLine)) {
        addError('MISSING_PRODUCTION_LINE', 'Chaîne de production manquante.', `${path}.productionLine`);
      } else if (entry.productionLine.length > 60) {
        addError('PRODUCTION_LINE_TOO_LONG', 'Chaîne de production trop longue (60 caractères max).', `${path}.productionLine`);
      }
      if (!isNonEmptyString(entry.orderNumber)) {
        addError('MISSING_ORDER_NUMBER', "Numéro d'ordre de fabrication manquant.", `${path}.orderNumber`);
      } else if (entry.orderNumber.length > 40) {
        addError('ORDER_NUMBER_TOO_LONG', "Numéro d'ordre trop long (40 caractères max).", `${path}.orderNumber`);
      }
      if (entry.productReference != null && (typeof entry.productReference !== 'string' || entry.productReference.length > 60)) {
        addError('INVALID_PRODUCT_REFERENCE', 'Référence produit invalide (60 caractères max).', `${path}.productReference`);
      }
      if (entry.productDesignation != null && (typeof entry.productDesignation !== 'string' || entry.productDesignation.length > 120)) {
        addError('INVALID_PRODUCT_DESIGNATION', 'Désignation produit invalide (120 caractères max).', `${path}.productDesignation`);
      }
      if (!Number.isInteger(entry.dailyScheduledQuantity) || entry.dailyScheduledQuantity < 1 || entry.dailyScheduledQuantity > 100000) {
        addError(
          'INVALID_DAILY_QUANTITY',
          'Quantité planifiée du jour manquante ou invalide (entier de 1 à 100000).',
          `${path}.dailyScheduledQuantity`,
        );
      }
      if (
        entry.totalOrderQuantity != null &&
        (!Number.isInteger(entry.totalOrderQuantity) || entry.totalOrderQuantity < 1)
      ) {
        addError('INVALID_TOTAL_QUANTITY', 'Quantité totale de commande invalide.', `${path}.totalOrderQuantity`);
      }
      if (entry.sequenceInDay != null && (!Number.isInteger(entry.sequenceInDay) || entry.sequenceInDay < 1)) {
        addError('INVALID_SEQUENCE_IN_DAY', 'Séquence dans la journée invalide.', `${path}.sequenceInDay`);
      }
      if (entry.sourceExtras != null && (typeof entry.sourceExtras !== 'object' || Array.isArray(entry.sourceExtras))) {
        addError('INVALID_SOURCE_EXTRAS', 'Champs source supplémentaires invalides.', `${path}.sourceExtras`);
      }
    });

    if (Array.isArray(input.entries) && errors.length === 0) {
      const range = version && version.coveredDateRange;
      if (range && (range.from || range.to)) {
        const outside = input.entries.some((entry) => {
          if (range.from && entry.businessDate < range.from) return true;
          if (range.to && entry.businessDate > range.to) return true;
          return false;
        });
        if (outside) {
          warnings.push(
            issue(
              'ENTRY_OUTSIDE_RANGE',
              'Certaines entrées se trouvent hors de la plage de dates annoncée par la version.',
              'entries',
            ),
          );
        }
      }
    }
  }

  return { valid: errors.length === 0, errors, warnings, package: errors.length === 0 ? input : null };
}

export function previewSchedulePackage(input, { line, businessDate, activeSchedule = null } = {}) {
  const validation = validateSchedulePackage(input);
  const errors = [...validation.errors];
  const warnings = [...validation.warnings];

  const lineKey = normalizeLine(line);
  if (!lineKey) {
    errors.push(issue('LINE_REQUIRED', "Configurez la chaîne de production du poste avant d'importer un planning."));
  }

  if (validation.valid) {
    const entries = input.entries;
    const matchingLine = lineKey
      ? entries.filter((entry) => normalizeLine(entry.productionLine) === lineKey)
      : [];
    if (lineKey && matchingLine.length === 0) {
      errors.push(
        issue(
          'NO_ENTRIES_FOR_LINE',
          `Aucune entrée de planning ne correspond à la chaîne assignée « ${line} ».`,
        ),
      );
    }
    if (businessDate && matchingLine.length > 0) {
      const matchingDate = matchingLine.filter((entry) => entry.businessDate === businessDate);
      if (matchingDate.length === 0) {
        warnings.push(
          issue(
            'NO_ENTRY_FOR_DATE',
            `Aucune entrée pour la date sélectionnée (${formatIsoDateFrench(businessDate)}) sur cette chaîne.`,
          ),
        );
      }
    }

    const version = input.scheduleVersion;
    if (version.status !== 'published') {
      errors.push(
        issue(
          'VERSION_NOT_APPLICABLE',
          'Seule une version publiée du planning peut être appliquée (version fournie : ' +
            `${version.status}).`,
        ),
      );
    }
    if (activeSchedule) {
      if (activeSchedule.versionId === version.versionId) {
        // Idempotent re-import: reported as duplicate, never rewritten.
      } else if (version.sequenceNumber < activeSchedule.sequenceNumber) {
        errors.push(
          issue(
            'REVISION_STALE',
            `Révision plus ancienne refusée (séquence ${version.sequenceNumber} < version active ${activeSchedule.sequenceNumber}).`,
          ),
        );
      } else if (version.sequenceNumber === activeSchedule.sequenceNumber) {
        errors.push(
          issue(
            'REVISION_CONFLICT',
            `Une autre révision porte déjà la séquence ${version.sequenceNumber}.`,
          ),
        );
      }
    }
  }

  const duplicate = Boolean(
    activeSchedule &&
      validation.valid &&
      input.scheduleVersion.versionId === activeSchedule.versionId,
  );
  const lines = validation.valid
    ? Array.from(new Set(input.entries.map((entry) => entry.productionLine))).sort()
    : [];
  const dates = validation.valid
    ? Array.from(new Set(input.entries.map((entry) => entry.businessDate))).sort()
    : [];

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    duplicate,
    action: duplicate ? 'duplicate' : errors.length === 0 ? 'apply' : 'blocked',
    summary: validation.valid
      ? {
          versionId: input.scheduleVersion.versionId,
          revisionLabel: input.scheduleVersion.revisionLabel,
          sequenceNumber: input.scheduleVersion.sequenceNumber,
          status: input.scheduleVersion.status,
          exportedAt: input.exportedAt,
          sourceApplication: input.sourceApplication,
          sourceProvenance: input.sourceProvenance,
          entries: input.entries.length,
          orders: new Set(input.entries.map((entry) => entry.orderNumber)).size,
          lines,
          dates,
          matchingLineEntries: lineKey
            ? input.entries.filter((entry) => normalizeLine(entry.productionLine) === lineKey).length
            : 0,
          matchingDateEntries:
            lineKey && businessDate
              ? input.entries.filter(
                  (entry) =>
                    normalizeLine(entry.productionLine) === lineKey &&
                    entry.businessDate === businessDate,
                ).length
              : 0,
        }
      : null,
    package: validation.valid ? input : null,
  };
}

export function resolveEntryStatus(entry, period, { isActive = false, replaced = false } = {}) {
  if ((entry && entry.cancelledAt) || (period && period.status === 'cancelled')) {
    return { code: 'cancelled', label: ENTRY_STATUS_LABELS.cancelled, productionLabel: null };
  }
  if (replaced) {
    return { code: 'replaced', label: ENTRY_STATUS_LABELS.replaced, productionLabel: null };
  }
  if (!period) {
    return { code: 'upcoming', label: ENTRY_STATUS_LABELS.upcoming, productionLabel: null };
  }
  if (period.status === 'upcoming') {
    return { code: 'upcoming', label: ENTRY_STATUS_LABELS.upcoming, productionLabel: null };
  }
  if (period.status === 'completed') {
    const confirmed = period.productionCompletionStatus === 'confirmed';
    return {
      code: 'completed',
      label: ENTRY_STATUS_LABELS.completed,
      productionLabel: confirmed ? null : ENTRY_STATUS_LABELS['awaiting-confirmation'],
    };
  }
  if (period.status === 'awaiting-confirmation') {
    return {
      code: 'awaiting-confirmation',
      label: ENTRY_STATUS_LABELS['awaiting-confirmation'],
      productionLabel: ENTRY_STATUS_LABELS['awaiting-confirmation'],
    };
  }
  if (period.status === 'carried-over') {
    return { code: 'carried-over', label: ENTRY_STATUS_LABELS['carried-over'], productionLabel: null };
  }
  if (period.status === 'target-reached') {
    return { code: 'target-reached', label: ENTRY_STATUS_LABELS['target-reached'], productionLabel: null };
  }
  if (period.status === 'paused') {
    return { code: 'paused', label: ENTRY_STATUS_LABELS.paused, productionLabel: null };
  }
  return {
    code: isActive ? 'in-progress' : 'in-progress',
    label: ENTRY_STATUS_LABELS['in-progress'],
    productionLabel: null,
  };
}

export function periodCounters(period) {
  return {
    dailyScheduledQuantity: period ? period.dailyScheduledQuantity : 0,
    firstPassInspected: period ? period.firstPassInspected || 0 : 0,
    conforme: period ? period.firstPassConforme || 0 : 0,
    retouche: period ? period.firstPassRetouche || 0 : 0,
    rejete: period ? period.firstPassRejete || 0 : 0,
    reinspectionInspected: period ? period.reinspectionInspected || 0 : 0,
    reinspectionConforme: period ? period.reinspectionConforme || 0 : 0,
    reinspectionRetouche: period ? period.reinspectionRetouche || 0 : 0,
    reinspectionRejete: period ? period.reinspectionRejete || 0 : 0,
    remainingPlannedQcTarget: period
      ? Math.max(0, (period.dailyScheduledQuantity || 0) - (period.firstPassInspected || 0))
      : 0,
    overTargetCount: period ? period.overTargetCount || 0 : 0,
    actualProducedQuantity:
      period && Number.isInteger(period.actualProducedQuantity)
        ? period.actualProducedQuantity
        : null,
  };
}

export function buildDemoSchedulePackage({ businessDate, line }) {
  const date = isValidIsoDate(businessDate) ? businessDate : localDateIso();
  const productionLine = typeof line === 'string' && line.trim() ? line.trim().slice(0, 60) : 'Chaîne pilote';
  const versionId = `schv-synthetic-demo-${date}-${normalizeLine(productionLine).replace(/[^A-Z0-9]+/g, '-')}`;
  const exportedAt = new Date().toISOString();
  const entries = [
    {
      scheduleEntryId: `${versionId}-e0001`,
      orderNumber: 'SYNTH-OF-2001',
      productReference: 'SYNTH-REF-201',
      productDesignation: 'Veste synthétique A',
      dailyScheduledQuantity: 4,
      totalOrderQuantity: 20,
      sequenceInDay: 1,
    },
    {
      scheduleEntryId: `${versionId}-e0002`,
      orderNumber: 'SYNTH-OF-2002',
      productReference: 'SYNTH-REF-202',
      productDesignation: 'Pantalon synthétique B',
      dailyScheduledQuantity: 3,
      totalOrderQuantity: 15,
      sequenceInDay: 2,
    },
    {
      scheduleEntryId: `${versionId}-e0003`,
      orderNumber: 'SYNTH-OF-2003',
      productReference: 'SYNTH-REF-203',
      productDesignation: 'Blouson synthétique C',
      dailyScheduledQuantity: 3,
      totalOrderQuantity: 12,
      sequenceInDay: 3,
    },
  ].map((entry) => ({
    schemaVersion: SCHEDULE_SCHEMA_VERSION,
    recordType: 'production-schedule-entry',
    scheduleEntryId: entry.scheduleEntryId,
    businessDate: date,
    productionLine,
    productionLineRaw: productionLine,
    orderNumber: entry.orderNumber,
    productReference: entry.productReference,
    productDesignation: entry.productDesignation,
    dailyScheduledQuantity: entry.dailyScheduledQuantity,
    totalOrderQuantity: entry.totalOrderQuantity,
    sequenceInDay: entry.sequenceInDay,
    shift: null,
    entryStatus: 'active',
    sourceRowNumber: entry.sequenceInDay + 1,
    sourceExtras: null,
  }));

  return {
    _notice:
      'JEU DE DÉMONSTRATION SYNTHÉTIQUE — VALEURS FICTIVES. Présentation uniquement, aucune donnée réelle ALSICO.',
    format: SCHEDULE_FORMAT,
    schemaVersion: SCHEDULE_SCHEMA_VERSION,
    contractVersion: SCHEDULE_CONTRACT_VERSION,
    contractStatus: 'provisional-pending-alsico-signoff',
    exportId: `schexp-synthetic-${date}`,
    exportedAt,
    sourceApplication: {
      id: 'alsico-qc-synthetic-dataset',
      name: 'Jeu de démonstration synthétique — présentation uniquement',
      version: '1.0.0',
    },
    dataOwnership: {
      owner: 'Jeu fictif de démonstration',
      sourceOfTruth: 'Fichier synthétique local, sans lien avec la production ALSICO',
      rule: 'Données fictives importées volontairement par l’utilisateur pour la présentation.',
    },
    exportPermissions: {
      localExport: 'jeu synthétique local uniquement',
      externalTransfer: 'interdit — aucune donnée réelle',
      externalSynchronization: 'not-configured',
    },
    scope: { businessDate: date, productionLine, fullVersion: true },
    scheduleVersion: {
      versionId,
      revisionLabel: 'DEMO-SYNTH-R1',
      sequenceNumber: 1,
      status: 'published',
      supersedesVersionId: null,
      restoredFromVersionId: null,
      revisionReason: 'Jeu de démonstration synthétique pour présentation.',
      coveredDateRange: { from: date, to: date },
      createdAt: exportedAt,
    },
    sourceProvenance: {
      sourceSystem: 'synthetic-demo-dataset',
      sourceSystemLabel: 'Jeu de démonstration synthétique',
      fileName: 'jeu-demonstration-synthetique.json',
      fileType: 'json',
      sheetName: null,
      headerRow: 1,
      fileSha256: null,
      mappingProfileId: null,
      importedAt: exportedAt,
    },
    idempotency: {
      stableVersionKey: 'versionId',
      stableEntryKey: 'scheduleEntryId',
      compositeBusinessKey: [
        'businessDate',
        'productionLine',
        'orderNumber',
        'shift',
        'sequenceInDay',
      ],
      rule: 'Déduplication par versionId et scheduleEntryId.',
    },
    validationSummary: {
      totalSourceRows: entries.length,
      validRows: entries.length,
      rowsWithErrors: 0,
      blockingErrors: 0,
      warnings: 0,
      infos: 0,
      canPublish: true,
      qcCompatibilityCheck: 'passed',
    },
    diffSummary: {
      comparedAgainstVersionId: null,
      added: entries.length,
      modified: 0,
      unchanged: 0,
      removed: 0,
    },
    recordCounts: {
      entries: entries.length,
      distinctOrders: new Set(entries.map((entry) => entry.orderNumber)).size,
      distinctLines: 1,
    },
    quantityMappingNotice:
      'Jeu synthétique : dailyScheduledQuantity reste l’objectif quotidien provisoire, distinct de totalOrderQuantity.',
    entries,
  };
}
