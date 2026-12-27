import * as dbMod from '../../src/qc/storage/database.js';
import * as schemaMod from '../../src/qc/storage/schema.js';
import * as scheduleRepo from '../../src/qc/storage/scheduleRepository.js';
import * as inspectionRepo from '../../src/qc/storage/inspectionRepository.js';
import * as sessionRepo from '../../src/qc/storage/sessionRepository.js';
import * as backupRepo from '../../src/qc/storage/backupRepository.js';
import {
  ENTRY_STATUS_LABELS,
  SCHEDULE_CONTRACT_VERSION,
  SCHEDULE_FORMAT,
  SCHEDULE_SCHEMA_VERSION,
  buildDemoSchedulePackage,
  nextBusinessDateIso,
  periodCounters,
  previewSchedulePackage,
  validateSchedulePackage,
} from '../../src/qc/utils/schedule.js';

const { STORES } = schemaMod;
const LINE = 'Chaîne 03';
const DATE = '2026-06-15';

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
assert.deepEqual = (actual, expected, message) => {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) {
    throw new Error(`${message || 'Valeur inattendue'} — attendu ${b}, reçu ${a}`);
  }
};
assert.notEqual = (actual, expected, message) => {
  if (actual === expected) {
    throw new Error(`${message || 'Valeurs identiques'} — valeur interdite ${JSON.stringify(expected)}`);
  }
};
assert.includes = (text, fragment, message) => {
  if (typeof text !== 'string' || !text.includes(fragment)) {
    throw new Error(
      `${message || 'Fragment absent'} — attendu « ${fragment} » dans ${JSON.stringify(text)}`,
    );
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
    return record ? record.value : null;
  });
}

function makeEntry({
  id,
  orderNumber,
  reference = 'REF-TEST',
  designation = 'Produit de test',
  qty = 3,
  total = 12,
  seq = 1,
  date = DATE,
  line = LINE,
  shift = null,
  status = 'active',
}) {
  return {
    schemaVersion: SCHEDULE_SCHEMA_VERSION,
    recordType: 'production-schedule-entry',
    scheduleEntryId: id,
    businessDate: date,
    productionLine: line,
    productionLineRaw: line,
    orderNumber,
    productReference: reference,
    productDesignation: designation,
    dailyScheduledQuantity: qty,
    totalOrderQuantity: total,
    sequenceInDay: seq,
    shift,
    entryStatus: status,
    sourceRowNumber: seq + 1,
    sourceExtras: null,
  };
}

function makePackage({
  versionId = 'schv-test-r1',
  revisionLabel = 'TEST-R1',
  sequenceNumber = 1,
  status = 'published',
  exportId = 'sexp-test-1',
  entries = null,
  date = DATE,
  line = LINE,
  coveredDateRange = null,
} = {}) {
  const finalEntries =
    entries ||
    [
      makeEntry({ id: 'entry-a', orderNumber: 'OF-PLAN-001', reference: 'REF-001', designation: 'Veste test', qty: 3, total: 12, seq: 1, date, line }),
      makeEntry({ id: 'entry-b', orderNumber: 'OF-PLAN-002', reference: 'REF-002', designation: 'Pantalon test', qty: 2, total: 8, seq: 2, date, line }),
      makeEntry({ id: 'entry-c', orderNumber: 'OF-PLAN-003', reference: 'REF-003', designation: 'Blouson test', qty: 4, total: 16, seq: 3, date, line }),
    ];
  return {
    format: SCHEDULE_FORMAT,
    schemaVersion: SCHEDULE_SCHEMA_VERSION,
    contractVersion: SCHEDULE_CONTRACT_VERSION,
    contractStatus: 'provisional-pending-alsico-signoff',
    exportId,
    exportedAt: '2026-06-14T10:00:00.000Z',
    sourceApplication: {
      id: 'study4-pilot-test-export',
      name: 'Study 4 — export de test',
      version: '1.0.0',
    },
    scheduleVersion: {
      versionId,
      revisionLabel,
      sequenceNumber,
      status,
      supersedesVersionId: null,
      restoredFromVersionId: null,
      revisionReason: 'Jeu de test automatisé',
      coveredDateRange,
      createdAt: '2026-06-14T09:55:00.000Z',
    },
    sourceProvenance: {
      sourceSystem: 'study4-pilot-test',
      sourceSystemLabel: 'Study 4 (test)',
      fileName: 'planning-test.json',
      fileType: 'json',
      sheetName: null,
      headerRow: 1,
      fileSha256: null,
      mappingProfileId: null,
      importedAt: '2026-06-14T09:50:00.000Z',
    },
    idempotency: {
      stableVersionKey: 'versionId',
      stableEntryKey: 'scheduleEntryId',
      compositeBusinessKey: ['businessDate', 'productionLine', 'orderNumber', 'shift', 'sequenceInDay'],
      rule: 'Déduplication par versionId et scheduleEntryId.',
    },
    recordCounts: { entries: finalEntries.length },
    entries: finalEntries,
  };
}

function firstRecord(sessionId, actionId, overrides = {}) {
  return {
    sessionId,
    mode: 'firstPass',
    outcome: 'conforme',
    defectIds: [],
    locationIds: [],
    comment: '',
    photo: null,
    actionId,
    ...overrides,
  };
}

const cases = [
  {
    name: 'Validation du package Study 4 : schéma, provenance, quantités et avertissements',
    async run() {
      const valid = makePackage();
      const ok = validateSchedulePackage(valid);
      assert.equal(ok.valid, true, 'Package de test valide');
      assert.equal(ok.errors.length, 0);
      assert.equal(ok.warnings.length, 0);

      const invalid = (mutate, code) => {
        const copy = JSON.parse(JSON.stringify(valid));
        mutate(copy);
        const result = validateSchedulePackage(copy);
        assert.equal(result.valid, false, `Refus attendu : ${code}`);
        assert(
          result.errors.some((item) => item.code === code),
          `Code d'erreur ${code} attendu, reçu ${result.errors.map((item) => item.code).join(',')}`,
        );
      };
      invalid((pkg) => { pkg.format = 'autre-format'; }, 'INVALID_FORMAT');
      invalid((pkg) => { pkg.schemaVersion = '2.0.0'; }, 'UNSUPPORTED_SCHEMA_VERSION');
      invalid((pkg) => { pkg.contractVersion = '2.0.0'; }, 'UNSUPPORTED_CONTRACT_VERSION');
      invalid((pkg) => { pkg.exportId = ''; }, 'MISSING_EXPORT_ID');
      invalid((pkg) => { pkg.exportedAt = ''; }, 'MISSING_EXPORTED_AT');
      invalid((pkg) => { pkg.sourceApplication = null; }, 'MISSING_SOURCE_APPLICATION');
      invalid((pkg) => { pkg.sourceApplication.id = ''; }, 'MISSING_SOURCE_ID');
      invalid((pkg) => { pkg.scheduleVersion.versionId = ''; }, 'MISSING_VERSION_ID');
      invalid((pkg) => { pkg.scheduleVersion.revisionLabel = ''; }, 'MISSING_REVISION_LABEL');
      invalid((pkg) => { pkg.scheduleVersion.sequenceNumber = 0; }, 'INVALID_SEQUENCE_NUMBER');
      invalid((pkg) => { pkg.scheduleVersion.status = 'draft'; }, 'INVALID_VERSION_STATUS');
      invalid((pkg) => { pkg.sourceProvenance = null; }, 'MISSING_PROVENANCE');
      invalid((pkg) => { pkg.sourceProvenance.fileName = ''; }, 'MISSING_PROVENANCE_FIELD');
      invalid((pkg) => { pkg.idempotency = null; }, 'MISSING_IDEMPOTENCY');
      invalid((pkg) => { pkg.recordCounts = null; }, 'MISSING_RECORD_COUNTS');
      invalid((pkg) => { pkg.recordCounts.entries = 99; }, 'RECORD_COUNT_MISMATCH');
      invalid((pkg) => { pkg.entries = []; }, 'EMPTY_SCHEDULE');
      invalid((pkg) => { pkg.entries[1].scheduleEntryId = pkg.entries[0].scheduleEntryId; }, 'DUPLICATE_ENTRY_ID');
      invalid((pkg) => { pkg.entries[0].recordType = 'autre'; }, 'INVALID_RECORD_TYPE');
      invalid((pkg) => { pkg.entries[0].entryStatus = 'cancelled'; }, 'INVALID_ENTRY_STATUS');
      invalid((pkg) => { pkg.entries[0].businessDate = '15/06/2026'; }, 'MISSING_BUSINESS_DATE');
      invalid((pkg) => { pkg.entries[0].productionLine = ''; }, 'MISSING_PRODUCTION_LINE');
      invalid((pkg) => { pkg.entries[0].orderNumber = ''; }, 'MISSING_ORDER_NUMBER');
      invalid((pkg) => { pkg.entries[0].dailyScheduledQuantity = 0; }, 'INVALID_DAILY_QUANTITY');
      invalid((pkg) => { pkg.entries[0].dailyScheduledQuantity = 3.5; }, 'INVALID_DAILY_QUANTITY');
      invalid((pkg) => { pkg.entries[0].totalOrderQuantity = 0; }, 'INVALID_TOTAL_QUANTITY');
      invalid((pkg) => { pkg.entries[0].sequenceInDay = 0; }, 'INVALID_SEQUENCE_IN_DAY');
      invalid((pkg) => { pkg.entries[0].sourceExtras = []; }, 'INVALID_SOURCE_EXTRAS');
      assert.equal(validateSchedulePackage(null).valid, false);
      assert.equal(validateSchedulePackage([]).valid, false);

      const outsideRange = makePackage({
        coveredDateRange: { from: '2026-06-16', to: '2026-06-20' },
      });
      const warned = validateSchedulePackage(outsideRange);
      assert.equal(warned.valid, true, 'Hors plage reste un avertissement non bloquant');
      assert(
        warned.warnings.some((item) => item.code === 'ENTRY_OUTSIDE_RANGE'),
        'Avertissement de plage attendu',
      );

      const lineRequired = previewSchedulePackage(valid, { line: '', businessDate: DATE });
      assert.equal(lineRequired.action, 'blocked');
      assert(lineRequired.errors.some((item) => item.code === 'LINE_REQUIRED'));

      const wrongLine = previewSchedulePackage(valid, { line: 'Chaîne 99', businessDate: DATE });
      assert.equal(wrongLine.action, 'blocked');
      assert(wrongLine.errors.some((item) => item.code === 'NO_ENTRIES_FOR_LINE'));

      const otherDate = previewSchedulePackage(valid, { line: LINE, businessDate: '2026-06-16' });
      assert.equal(otherDate.action, 'apply', 'Aucune entrée pour la date = avertissement');
      assert(otherDate.warnings.some((item) => item.code === 'NO_ENTRY_FOR_DATE'));

      const superseded = makePackage({ status: 'superseded' });
      const notApplicable = previewSchedulePackage(superseded, { line: LINE, businessDate: DATE });
      assert.equal(notApplicable.action, 'blocked');
      assert(notApplicable.errors.some((item) => item.code === 'VERSION_NOT_APPLICABLE'));

      const preview = previewSchedulePackage(valid, { line: LINE, businessDate: DATE });
      assert.equal(preview.action, 'apply');
      assert.equal(preview.duplicate, false);
      assert.equal(preview.summary.entries, 3);
      assert.equal(preview.summary.orders, 3);
      assert.equal(preview.summary.matchingLineEntries, 3);
      assert.equal(preview.summary.matchingDateEntries, 3);
      assert.equal(preview.summary.revisionLabel, 'TEST-R1');
    },
  },
  {
    name: 'Import de planning idempotent : doublons, collisions d’export et conservation du snapshot',
    async run() {
      await dbMod.openDatabase();
      const pkg = makePackage();
      const first = await scheduleRepo.applySchedulePackage(pkg, { line: LINE, businessDate: DATE });
      assert.equal(first.duplicate, false);
      assert.equal(first.entriesCreated, 3);
      assert.equal(first.periodsCreated, 3);
      assert.equal(first.snapshot.active, true);
      assert.equal(first.activeSchedule.versionId, 'schv-test-r1');
      assert.equal(first.activeSchedule.sourceProvenance.fileName, 'planning-test.json');
      assert.equal(await storeCount(STORES.SCHEDULE_SNAPSHOTS), 1);
      assert.equal(await storeCount(STORES.SCHEDULE_ENTRIES), 3);
      assert.equal(await storeCount(STORES.SCHEDULE_DAYS), 1);
      assert.equal(await storeCount(STORES.INSPECTION_PERIODS), 3);
      assert.equal(await storeCount(STORES.ORDERS), 3);
      assert.equal(await storeCount(STORES.ORDER_TRANSITIONS), 1);
      const snapshot = (await storeGetAll(STORES.SCHEDULE_SNAPSHOTS))[0];
      assert.equal(snapshot.package.exportId, pkg.exportId, 'Package source complet conservé hors ligne');
      assert.equal(snapshot.sequenceNumber, 1);

      const replay = await scheduleRepo.applySchedulePackage(pkg, { line: LINE, businessDate: DATE });
      assert.equal(replay.duplicate, true, 'Rejeu idempotent');
      assert.equal(replay.entriesCreated, 0);
      assert.equal(replay.periodsCreated, 0);
      assert.equal(replay.notice, null);
      assert.equal(await storeCount(STORES.SCHEDULE_SNAPSHOTS), 1);
      assert.equal(await storeCount(STORES.SCHEDULE_ENTRIES), 3);
      assert.equal(await storeCount(STORES.INSPECTION_PERIODS), 3);
      assert.equal(await storeCount(STORES.ORDERS), 3);
      assert.equal(await storeCount(STORES.ORDER_TRANSITIONS), 1, 'Aucune transition dupliquée');

      const preview = await scheduleRepo.previewScheduleForWorkstation(pkg, { line: LINE, businessDate: DATE });
      assert.equal(preview.action, 'duplicate');
      assert.equal(preview.duplicate, true);

      const collision = makePackage({
        versionId: 'schv-test-r2-collision',
        revisionLabel: 'TEST-R2',
        sequenceNumber: 2,
        exportId: pkg.exportId,
      });
      await assert.rejectsWithCode(
        scheduleRepo.applySchedulePackage(collision, { line: LINE, businessDate: DATE }),
        'DUPLICATE_EXPORT',
        'Même exportId pour une autre version refusé',
      );
      assert.equal(await storeCount(STORES.SCHEDULE_SNAPSHOTS), 1);
      assert.equal((await scheduleRepo.getActiveSchedule()).versionId, 'schv-test-r1');

      await assert.rejectsWithCode(
        scheduleRepo.applySchedulePackage(
          makePackage({
            versionId: 'schv-test-r3-revoked',
            revisionLabel: 'TEST-R3',
            sequenceNumber: 3,
            exportId: 'sexp-test-revoked',
            status: 'revoked',
          }),
          { line: LINE, businessDate: DATE },
        ),
        'VERSION_NOT_APPLICABLE',
        'Version non publiée refusée',
      );
      await assert.rejectsWithCode(
        scheduleRepo.applySchedulePackage(pkg, { line: '', businessDate: DATE }),
        'LINE_REQUIRED',
        'Chaîne requise pour appliquer un planning',
      );
    },
  },
  {
    name: 'Sélection automatique de la première commande, ordre de séquence et démarrage explicite',
    async run() {
      await dbMod.openDatabase();
      const pkg = makePackage({
        entries: [
          makeEntry({ id: 'entry-seq2', orderNumber: 'OF-PLAN-002', qty: 2, seq: 2, date: DATE, line: LINE }),
          makeEntry({ id: 'entry-seq1', orderNumber: 'OF-PLAN-001', qty: 3, seq: 1, date: DATE, line: LINE }),
          makeEntry({ id: 'entry-other-line', orderNumber: 'OF-PLAN-900', qty: 5, seq: 1, date: DATE, line: 'Chaîne 09' }),
          makeEntry({ id: 'entry-other-date', orderNumber: 'OF-PLAN-800', qty: 4, seq: 1, date: '2026-06-16', line: LINE }),
        ],
      });
      assert.equal(validateSchedulePackage(pkg).valid, true);
      await scheduleRepo.applySchedulePackage(pkg, { line: LINE, businessDate: DATE });

      const planning = await scheduleRepo.getPlanningDay({ businessDate: DATE, line: LINE });
      assert.equal(planning.entries.length, 2, 'Seules les entrées de la chaîne et de la date sont listées');
      assert.deepEqual(
        planning.entries.map((row) => [row.position, row.orderNumber, row.status.code]),
        [
          [1, 'OF-PLAN-001', 'upcoming'],
          [2, 'OF-PLAN-002', 'upcoming'],
        ],
        'File ordonnée par séquence, statut À venir',
      );
      assert.equal(planning.activePeriod, null, 'Aucune commande active au démarrage');
      assert.equal(planning.entries[0].status.label, ENTRY_STATUS_LABELS.upcoming);

      const selection = await scheduleRepo.resolveAutomaticSelection({ line: LINE, businessDate: DATE });
      assert.equal(selection.action, 'ready');
      assert.equal(selection.entry.orderNumber, 'OF-PLAN-001', 'Première commande éligible proposée');
      assert.equal(selection.entry.position, 1);
      assert.equal(selection.period.status, 'upcoming');
      assert.equal(selection.session, null);
      assert.equal(selection.order.numeroOF, 'OF-PLAN-001');
      assert.equal(selection.activeSchedule.versionId, 'schv-test-r1');
      assert.equal(await getMeta(scheduleRepo.ACTIVE_PERIOD_KEY), null, 'La sélection ne démarre rien');
      assert.equal(await storeCount(STORES.SESSIONS), 0, 'Aucune session créée avant confirmation');

      const noLine = await scheduleRepo.resolveAutomaticSelection({ line: '', businessDate: DATE });
      assert.equal(noLine.action, 'none');
      assert.equal(noLine.reason, 'LINE_REQUIRED');
      const otherLine = await scheduleRepo.resolveAutomaticSelection({ line: 'Chaîne 09', businessDate: DATE });
      assert.equal(otherLine.action, 'ready');
      assert.equal(otherLine.entry.orderNumber, 'OF-PLAN-900');
      const noDate = await scheduleRepo.resolveAutomaticSelection({ line: LINE, businessDate: '2026-06-17' });
      assert.equal(noDate.action, 'none');
      assert.equal(noDate.reason, 'NO_ELIGIBLE_ENTRY');

      const started = await scheduleRepo.startPeriod(selection.period.id, { line: LINE });
      assert.equal(started.period.status, 'in-progress');
      assert.equal(started.period.scheduleEntryRecordId, selection.entry.recordId);
      assert.equal(started.session.id, `session-${selection.period.id}`);
      assert.equal(started.session.periodId, selection.period.id);
      assert.equal(started.session.businessDate, DATE);
      assert.equal(started.order.numeroOF, 'OF-PLAN-001');
      assert.equal(started.switchedFrom, null);
      assert.equal(await getMeta(scheduleRepo.ACTIVE_PERIOD_KEY), selection.period.id);
      assert.equal(await getMeta(scheduleRepo.ACTIVE_SESSION_KEY), started.session.id);

      const resumed = await scheduleRepo.resolveAutomaticSelection({ line: LINE, businessDate: DATE });
      assert.equal(resumed.action, 'resume', 'La période active est proposée à la reprise');
      assert.equal(resumed.period.id, selection.period.id);
      assert.equal(resumed.session.id, started.session.id);

      const loaded = await sessionRepo.loadInspectionState();
      assert.equal(loaded.period.id, selection.period.id);
      assert.equal(loaded.scheduleEntry.scheduleEntryId, 'entry-seq1');
      assert.equal(loaded.order.numeroOF, 'OF-PLAN-001');

      const secondPeriodId = `per-${planning.entries[1].recordId}`;
      const other = await scheduleRepo.startPeriod(secondPeriodId, { line: LINE, confirmSwitch: true });
      assert.equal(other.period.orderNumber, 'OF-PLAN-002');
      assert.equal(other.switchedFrom.orderNumber, 'OF-PLAN-001', 'Changement tracé');
      assert.equal(other.session.current.sessionCount, 0, 'La nouvelle commande démarre vide');
      await assert.rejectsWithCode(
        scheduleRepo.startPeriod(selection.period.id, { line: LINE }),
        'ACTIVE_PERIOD_EXISTS',
        'Retour sans confirmation refusé',
      );
      const back = await scheduleRepo.resumePeriod(selection.period.id);
      assert.equal(back.period.id, selection.period.id);
      assert.equal(back.period.status, 'in-progress');
    },
  },
  {
    name: 'Plusieurs commandes le même jour : un seul actif, pause, reprise et changement tracé',
    async run() {
      await dbMod.openDatabase();
      const pkg = makePackage();
      await scheduleRepo.applySchedulePackage(pkg, { line: LINE, businessDate: DATE });
      const planning = await scheduleRepo.getPlanningDay({ businessDate: DATE, line: LINE });
      const periodA = planning.entries[0].period.id;
      const periodB = planning.entries[1].period.id;

      const startedA = await scheduleRepo.startPeriod(periodA, { line: LINE });
      const recordedA = await inspectionRepo.recordInspection(firstRecord(startedA.session.id, 'multi-a-1'));
      assert.equal(recordedA.period.firstPassInspected, 1);
      assert.equal(recordedA.period.status, 'in-progress');

      await assert.rejectsWithCode(
        scheduleRepo.startPeriod(periodB, { line: LINE }),
        'ACTIVE_PERIOD_EXISTS',
        'Changement sans confirmation explicite refusé',
      );

      const startedB = await scheduleRepo.startPeriod(periodB, { line: LINE, confirmSwitch: true });
      assert.equal(startedB.period.status, 'in-progress');
      assert.equal(startedB.period.orderNumber, 'OF-PLAN-002');
      assert.equal(startedB.switchedFrom.id, periodA);
      assert.equal(startedB.switchedFrom.status, 'paused', 'Commande A mise en pause, non effacée');
      assert.equal(await getMeta(scheduleRepo.ACTIVE_PERIOD_KEY), periodB);

      const pastA = await scheduleRepo.getPeriodContext(periodA);
      assert.equal(pastA.period.status, 'paused');
      assert.equal(pastA.period.firstPassInspected, 1, 'Compteurs de A conservés');
      const sessionA = await sessionRepo.getSession(startedA.session.id);
      assert.equal(sessionA.status, 'paused');
      assert.equal(sessionA.current.sessionCount, 1, 'Événements de A conservés');
      assert.equal((await inspectionRepo.listEvents(startedA.session.id)).length, 1);

      await assert.rejectsWithCode(
        inspectionRepo.recordInspection(firstRecord(startedA.session.id, 'multi-a-2')),
        'PERIOD_PAUSED',
        'Aucun enregistrement sur une période en pause',
      );

      const day = await scheduleRepo.getPlanningDay({ businessDate: DATE, line: LINE });
      const rowA = day.entries.find((row) => row.orderNumber === 'OF-PLAN-001');
      const rowB = day.entries.find((row) => row.orderNumber === 'OF-PLAN-002');
      assert.equal(rowA.status.code, 'paused');
      assert.equal(rowA.isActive, false);
      assert.equal(rowB.status.code, 'in-progress');
      assert.equal(rowB.isActive, true);
      assert.equal(rowB.position, 2);

      const backToA = await scheduleRepo.resumePeriod(periodA);
      assert.equal(backToA.period.status, 'in-progress');
      assert.equal(backToA.switchedFrom.id, periodB);
      assert.equal(backToA.session.current.sessionCount, 1, 'Aucun événement perdu lors du retour');
      const resumedA = await inspectionRepo.recordInspection(firstRecord(startedA.session.id, 'multi-a-2'));
      assert.equal(resumedA.period.firstPassInspected, 2);

      const transitions = await scheduleRepo.listOrderTransitions();
      const types = transitions.map((item) => item.type);
      assert(types.includes('order-switched-away'), 'Transition de sortie tracée');
      assert(types.includes('order-switched-to'), 'Transition d’entrée tracée');
      assert.equal(types.filter((type) => type === 'order-switched-to').length, 2);
      const events = await storeGetAll(STORES.EVENTS);
      assert.equal(events.length, 2, 'Événements des deux sessions conservés');
    },
  },
  {
    name: 'Objectif atteint : blocage hors objectif, dépassement motivé audité et recontrôle isolé',
    async run() {
      await dbMod.openDatabase();
      const pkg = makePackage({
        entries: [
          makeEntry({ id: 'entry-q2', orderNumber: 'OF-TARGET-001', qty: 2, total: 10, seq: 1 }),
          makeEntry({ id: 'entry-next', orderNumber: 'OF-TARGET-002', qty: 3, total: 9, seq: 2 }),
        ],
      });
      await scheduleRepo.applySchedulePackage(pkg, { line: LINE, businessDate: DATE });
      const selection = await scheduleRepo.resolveAutomaticSelection({ line: LINE, businessDate: DATE });
      const started = await scheduleRepo.startPeriod(selection.period.id, { line: LINE });
      const sessionId = started.session.id;

      const r1 = await inspectionRepo.recordInspection(firstRecord(sessionId, 'tgt-1'));
      assert.equal(r1.targetReached, false);
      assert.equal(r1.period.firstPassInspected, 1);
      const r2 = await inspectionRepo.recordInspection(
        firstRecord(sessionId, 'tgt-2', { outcome: 'retouche', defectIds: ['def-tache'] }),
      );
      assert.equal(r2.targetReached, true);
      assert.equal(r2.period.status, 'target-reached');
      assert.equal(r2.period.firstPassInspected, 2);
      assert.equal(r2.period.firstPassConforme, 1);
      assert.equal(r2.period.firstPassRetouche, 1);
      assert.equal(periodCounters(r2.period).remainingPlannedQcTarget, 0);
      assert.equal(periodCounters(r2.period).overTargetCount, 0);
      assert.equal(periodCounters(r2.period).actualProducedQuantity, null, 'Aucune production réelle inventée');

      await assert.rejectsWithCode(
        inspectionRepo.recordInspection(firstRecord(sessionId, 'tgt-3-refused')),
        'TARGET_REACHED',
        'Enregistrement 1er contrôle refusé au-delà de l’objectif non autorisé',
      );
      assert.equal(await inspectionRepo.getEvent('tgt-3-refused').then((value) => value), null);
      await assert.rejectsWithCode(
        inspectionRepo.recordInspection(firstRecord(sessionId, 'tgt-3-noreason', { allowOverTarget: true })),
        'VALIDATION_FAILED',
        'Dépassement sans motif refusé',
      );
      await assert.rejectsWithCode(
        scheduleRepo.continueOverTarget({ periodId: started.period.id, reason: '   ' }),
        'VALIDATION_FAILED',
        'Autorisation sans motif refusée',
      );

      const authorized = await scheduleRepo.continueOverTarget({
        periodId: started.period.id,
        reason: 'Pièces supplémentaires présentées par la production',
      });
      assert.equal(authorized.period.overTargetAuthorized, true);
      assert.equal(authorized.period.overTargetReason, 'Pièces supplémentaires présentées par la production');
      assert.equal(authorized.period.status, 'target-reached');
      const transitions = await scheduleRepo.listOrderTransitions({ periodId: started.period.id });
      assert(transitions.some((item) => item.type === 'target-reached'));
      assert(
        transitions.some(
          (item) =>
            item.type === 'over-target-authorized' &&
            item.reason === 'Pièces supplémentaires présentées par la production',
        ),
        'Autorisation de dépassement tracée',
      );

      const r3 = await inspectionRepo.recordInspection(firstRecord(sessionId, 'tgt-3-authorized'));
      assert.equal(r3.period.firstPassInspected, 3);
      assert.equal(r3.period.overTargetCount, 1);
      assert.equal(r3.period.overTargetHistory.length, 1);
      assert.equal(r3.period.overTargetHistory[0].reason, 'Pièces supplémentaires présentées par la production');
      assert.equal(r3.event.overTarget, true, 'Événement hors objectif signalé');
      assert.equal(r3.event.overTargetReason, 'Pièces supplémentaires présentées par la production');
      assert.deepEqual(r3.event.auditFlags, ['over-target']);
      const journalEntries = await storeGetAll(STORES.JOURNAL);
      const flaggedJournal = journalEntries.find((entry) => entry.eventId === r3.event.id);
      assert(flaggedJournal, 'Entrée de journal présente');
      assert.equal(flaggedJournal.overTarget, true);
      assert.equal(flaggedJournal.overTargetReason, 'Pièces supplémentaires présentées par la production');
      assert.deepEqual(flaggedJournal.auditFlags, ['over-target']);
      assert(
        (await scheduleRepo.listOrderTransitions({ periodId: started.period.id })).some(
          (item) => item.type === 'over-target-continued' && item.reason.startsWith('Pièces supplémentaires'),
        ),
        'Transition de dépassement tracée',
      );

      const undone = await inspectionRepo.undoLastAction({ sessionId, requestId: 'tgt-undo-3' });
      assert.equal(undone.undone, true);
      assert.equal(undone.period.firstPassInspected, 2);
      assert.equal(undone.period.status, 'target-reached');
      assert.equal(undone.period.overTargetCount, 0);
      assert.equal(undone.period.overTargetAuthorized, false, 'Autorisation retirée si plus aucun dépassement');
      assert.equal((await inspectionRepo.getEvent(r3.event.id)).overTarget, true, 'Événement annulé conservé');

      const reinsp = await inspectionRepo.recordInspection(
        firstRecord(sessionId, 'tgt-reinsp-1', { mode: 'reinspection' }),
      );
      assert.equal(reinsp.period.firstPassInspected, 2, 'Le recontrôle ne touche pas le 1er contrôle');
      assert.equal(reinsp.period.reinspectionInspected, 1);
      assert.equal(reinsp.period.status, 'target-reached');
      assert.equal(reinsp.event.mode, 'reinspection');
      assert.equal(reinsp.period.overTargetCount, 0);

      const reinspRet = await inspectionRepo.recordInspection(
        firstRecord(sessionId, 'tgt-reinsp-2', {
          mode: 'reinspection',
          outcome: 'retouche',
          defectIds: ['def-ourlet'],
        }),
      );
      assert.equal(reinspRet.period.firstPassInspected, 2);
      assert.equal(reinspRet.period.reinspectionInspected, 2);
      assert.equal(reinspRet.period.reinspectionRetouche, 1);
      const persisted = await scheduleRepo.getPeriodContext(started.period.id);
      assert.equal(persisted.period.firstPassInspected, 2);
      assert.equal(persisted.period.reinspectionInspected, 2);
      assert.equal(persisted.period.status, 'target-reached', 'Le recontrôle n’augmente pas l’objectif');

      const directOver = await inspectionRepo.recordInspection(
        firstRecord(sessionId, 'tgt-direct-over', {
          allowOverTarget: true,
          overTargetReason: 'Contrôle complémentaire demandé',
        }),
      );
      assert.equal(directOver.period.firstPassInspected, 3);
      assert.equal(directOver.period.overTargetCount, 1);
      assert.equal(directOver.event.overTarget, true);
      assert.equal(directOver.event.overTargetReason, 'Contrôle complémentaire demandé');
      assert.equal(directOver.period.reinspectionInspected, 2, 'Recontrôles toujours séparés');

      const planning = await scheduleRepo.getPlanningDay({ businessDate: DATE, line: LINE });
      const row = planning.entries.find((item) => item.orderNumber === 'OF-TARGET-001');
      assert.equal(row.status.code, 'target-reached');
      assert.equal(row.counters.firstPassInspected, 3);
      assert.equal(row.counters.overTargetCount, 1);
      assert.equal(row.counters.reinspectionInspected, 2);
      assert.equal(row.counters.actualProducedQuantity, null);
    },
  },
  {
    name: 'Clôture de période : production non confirmée, arrêt des saisies et passage à la commande suivante',
    async run() {
      await dbMod.openDatabase();
      const pkg = makePackage({
        entries: [
          makeEntry({ id: 'entry-complete-a', orderNumber: 'OF-COMPLETE-001', qty: 2, total: 10, seq: 1 }),
          makeEntry({ id: 'entry-complete-b', orderNumber: 'OF-COMPLETE-002', qty: 3, total: 12, seq: 2 }),
        ],
      });
      await scheduleRepo.applySchedulePackage(pkg, { line: LINE, businessDate: DATE });
      const selection = await scheduleRepo.resolveAutomaticSelection({ line: LINE, businessDate: DATE });
      const startedA = await scheduleRepo.startPeriod(selection.period.id, { line: LINE });
      await inspectionRepo.recordInspection(firstRecord(startedA.session.id, 'cmp-a-1'));
      const second = await inspectionRepo.recordInspection(firstRecord(startedA.session.id, 'cmp-a-2'));
      assert.equal(second.targetReached, true);

      const completed = await scheduleRepo.completePeriod(startedA.period.id, { reason: 'Fin de contrôle' });
      assert.equal(completed.period.status, 'completed');
      assert.equal(completed.period.productionCompletionStatus, 'unconfirmed');
      assert.equal(completed.period.completionReason, 'Fin de contrôle');
      assert.equal(completed.period.closedAt != null, true);
      assert.equal(completed.period.productionCompletedAt, undefined, 'Aucune confirmation de production inventée');
      assert.equal(completed.nextEligible.entry.orderNumber, 'OF-COMPLETE-002');
      assert.equal(completed.nextEligible.period.status, 'upcoming');
      assert.equal(completed.nextEligible.period.dailyScheduledQuantity, 3);

      const closedSession = await sessionRepo.getSession(startedA.session.id);
      assert.equal(closedSession.status, 'closed');
      assert.equal(closedSession.current.sessionCount, 2, 'Événements préservés après clôture');
      await assert.rejectsWithCode(
        inspectionRepo.recordInspection(firstRecord(startedA.session.id, 'cmp-a-3')),
        'PERIOD_CLOSED',
        'Aucune saisie après clôture',
      );
      await assert.rejectsWithCode(
        inspectionRepo.undoLastAction({ sessionId: startedA.session.id, requestId: 'cmp-undo-closed' }),
        'PERIOD_CLOSED',
        'Aucune annulation après clôture',
      );
      await assert.rejectsWithCode(
        scheduleRepo.completePeriod(startedA.period.id),
        'PERIOD_CLOSED',
        'Double clôture refusée',
      );
      await assert.rejectsWithCode(
        scheduleRepo.startPeriod(startedA.period.id, { line: LINE, confirmSwitch: true }),
        'PERIOD_CLOSED',
        'Période clôturée non reprenable',
      );
      assert.equal(await getMeta(scheduleRepo.ACTIVE_PERIOD_KEY), null, 'Aucune période active après clôture');

      const planning = await scheduleRepo.getPlanningDay({ businessDate: DATE, line: LINE });
      const rowA = planning.entries.find((row) => row.orderNumber === 'OF-COMPLETE-001');
      const rowB = planning.entries.find((row) => row.orderNumber === 'OF-COMPLETE-002');
      assert.equal(rowA.status.code, 'completed');
      assert.equal(rowA.status.label, ENTRY_STATUS_LABELS.completed);
      assert.equal(rowA.status.productionLabel, 'En attente de confirmation');
      assert.equal(rowB.status.code, 'upcoming');

      const nextSelection = await scheduleRepo.resolveAutomaticSelection({ line: LINE, businessDate: DATE });
      assert.equal(nextSelection.action, 'ready');
      assert.equal(nextSelection.entry.orderNumber, 'OF-COMPLETE-002');

      const startedB = await scheduleRepo.startPeriod(nextSelection.period.id, { line: LINE });
      const partial = await inspectionRepo.recordInspection(firstRecord(startedB.session.id, 'cmp-b-1'));
      assert.equal(partial.period.firstPassInspected, 1);
      const completedPartial = await scheduleRepo.completePeriod(startedB.period.id, { reason: 'Arrêt anticipé' });
      assert.equal(completedPartial.period.status, 'completed');
      assert.equal(completedPartial.period.firstPassInspected, 1);
      assert.equal(completedPartial.period.dailyScheduledQuantity, 3);
      assert.equal(completedPartial.period.productionCompletionStatus, 'unconfirmed');
      assert.equal(completedPartial.nextEligible, null, 'Aucune commande suivante inventée');
      assert.equal((await inspectionRepo.listEvents(startedB.session.id)).length, 1);

      const noMore = await scheduleRepo.resolveAutomaticSelection({ line: LINE, businessDate: DATE });
      assert.equal(noMore.action, 'none');
      assert.equal(noMore.reason, 'NO_ELIGIBLE_ENTRY');

      const periodsA = await scheduleRepo.listInspectionPeriods({ orderNumber: 'OF-COMPLETE-001' });
      assert.equal(periodsA.length, 1);
      assert.equal(periodsA[0].status, 'completed');
      assert.equal((await scheduleRepo.listInspectionPeriods()).length, 2);
      const transitionTypes = (await scheduleRepo.listOrderTransitions()).map((item) => item.type);
      assert.equal(transitionTypes.filter((type) => type === 'period-completed').length, 2);
    },
  },
  {
    name: 'Report du reliquat au jour ouvré suivant : nouvelle entrée liée et historique intact',
    async run() {
      assert.equal(nextBusinessDateIso('2026-06-19'), '2026-06-20', 'Vendredi → samedi ouvré');
      assert.equal(nextBusinessDateIso('2026-06-20'), '2026-06-22', 'Samedi → lundi, dimanche exclu');

      await dbMod.openDatabase();
      const saturday = '2026-06-20';
      const monday = '2026-06-22';
      const pkg = makePackage({
        date: saturday,
        entries: [
          makeEntry({ id: 'entry-carry-1', orderNumber: 'OF-CARRY-001', qty: 5, total: 20, seq: 1, date: saturday }),
          makeEntry({ id: 'entry-carry-2', orderNumber: 'OF-CARRY-002', qty: 2, total: 6, seq: 2, date: saturday }),
        ],
      });
      await scheduleRepo.applySchedulePackage(pkg, { line: LINE, businessDate: saturday });
      const selection = await scheduleRepo.resolveAutomaticSelection({ line: LINE, businessDate: saturday });
      assert.equal(selection.entry.orderNumber, 'OF-CARRY-001');
      const started = await scheduleRepo.startPeriod(selection.period.id, { line: LINE });
      await inspectionRepo.recordInspection(firstRecord(started.session.id, 'carry-1'));
      await inspectionRepo.recordInspection(
        firstRecord(started.session.id, 'carry-2', { outcome: 'rejete', defectIds: ['def-tache'] }),
      );

      const carried = await scheduleRepo.carryOverPeriod(started.period.id, {
        reason: 'Fin de poste',
        businessDate: monday,
      });
      assert.equal(carried.period.status, 'carried-over');
      assert.equal(carried.period.remainingPlannedQcTarget, 3);
      assert.equal(carried.period.carriedToBusinessDate, monday);
      assert.equal(carried.period.productionCompletionStatus, 'unconfirmed');
      assert.equal(carried.nextEntry.orderNumber, 'OF-CARRY-001');
      assert.equal(carried.nextEntry.businessDate, monday);
      assert.equal(carried.nextEntry.dailyScheduledQuantity, 3, 'Reliquat de l’objectif QC, pas production réelle');
      assert.equal(carried.nextEntry.origin, 'local-carry-over');
      assert.equal(carried.nextEntry.carriedFromBusinessDate, saturday);
      assert.equal(carried.nextEntry.carriedFromEntryId, 'entry-carry-1');
      assert.equal(carried.nextEntry.scheduleEntryId, 'carry-entry-carry-1-2026-06-22');
      assert.includes(carried.nextEntry.planningQuantityLabel, 'non issue de la production réelle');
      assert.equal(carried.nextPeriod.status, 'upcoming');
      assert.equal(carried.nextPeriod.dailyScheduledQuantity, 3);
      assert.equal(carried.nextPeriod.carriedFromPeriodId, started.period.id);
      assert.includes(carried.nextPeriod.planningQuantityLabel, 'Reliquat de l’objectif QC quotidien');

      const oldSession = await sessionRepo.getSession(started.session.id);
      assert.equal(oldSession.status, 'closed');
      assert.equal(oldSession.current.sessionCount, 2, 'Événements du jour d’origine conservés');
      assert.equal((await inspectionRepo.listEvents(started.session.id)).length, 2);
      assert.equal(await getMeta(scheduleRepo.ACTIVE_PERIOD_KEY), null);

      const saturdayPlanning = await scheduleRepo.getPlanningDay({ businessDate: saturday, line: LINE });
      const rowCarried = saturdayPlanning.entries.find((row) => row.orderNumber === 'OF-CARRY-001');
      assert.equal(rowCarried.status.code, 'carried-over');
      assert.equal(rowCarried.counters.firstPassInspected, 2);
      const saturdaySelection = await scheduleRepo.resolveAutomaticSelection({ line: LINE, businessDate: saturday });
      assert.equal(saturdaySelection.action, 'ready');
      assert.equal(saturdaySelection.entry.orderNumber, 'OF-CARRY-002', 'La commande reportée n’est plus en file');

      const mondayPlanning = await scheduleRepo.getPlanningDay({ businessDate: monday, line: LINE });
      assert.equal(mondayPlanning.entries.length, 1);
      assert.equal(mondayPlanning.entries[0].origin, 'local-carry-over');
      assert.equal(mondayPlanning.entries[0].status.code, 'upcoming');
      assert.equal(mondayPlanning.entries[0].status.label, ENTRY_STATUS_LABELS.upcoming);
      assert.equal(mondayPlanning.entries[0].dailyScheduledQuantity, 3);
      assert.equal(mondayPlanning.activeSchedule.versionId, 'schv-test-r1', 'Même planning actif conservé');
      const mondaySelection = await scheduleRepo.resolveAutomaticSelection({ line: LINE, businessDate: monday });
      assert.equal(mondaySelection.action, 'ready');
      assert.equal(mondaySelection.entry.orderNumber, 'OF-CARRY-001');
      assert.equal(mondaySelection.entry.dailyScheduledQuantity, 3);

      const startedMonday = await scheduleRepo.startPeriod(mondaySelection.period.id, { line: LINE });
      const mondayRecord = await inspectionRepo.recordInspection(firstRecord(startedMonday.session.id, 'carry-3'));
      assert.equal(mondayRecord.period.firstPassInspected, 1);
      assert.equal(mondayRecord.period.dailyScheduledQuantity, 3);
      assert.equal(periodCounters(mondayRecord.period).remainingPlannedQcTarget, 2);
      assert.notEqual(startedMonday.session.id, started.session.id, 'Nouvelle session dédiée au jour suivant');

      const allPeriodsForOrder = await scheduleRepo.listInspectionPeriods({ orderNumber: 'OF-CARRY-001' });
      assert.equal(allPeriodsForOrder.length, 2, 'Historique de la commande conservé sur deux jours');
      const byDay = allPeriodsForOrder.slice().sort((a, b) => a.businessDate.localeCompare(b.businessDate));
      assert.equal(byDay[0].businessDate, saturday);
      assert.equal(byDay[0].status, 'carried-over');
      assert.equal(byDay[0].carriedToPeriodId, byDay[1].id);
      assert.equal(byDay[0].firstPassInspected, 2);
      assert.equal(byDay[1].businessDate, monday);
      assert.equal(byDay[1].carriedFromPeriodId, byDay[0].id);
      assert.equal(byDay[1].firstPassInspected, 1);

      const events = await storeGetAll(STORES.EVENTS);
      assert.equal(events.length, 3, 'Aucun événement dupliqué ni effacé');
      await assert.rejectsWithCode(
        scheduleRepo.carryOverPeriod(started.period.id, { reason: 'Doublon', businessDate: monday }),
        'PERIOD_CLOSED',
        'Report impossible depuis une période déjà reportée',
      );
    },
  },
  {
    name: 'Révisions de planning : refus des versions obsolètes, notice active et historique non réécrit',
    async run() {
      await dbMod.openDatabase();
      const r1 = makePackage({ versionId: 'schv-rev-r1', revisionLabel: 'REV-1', sequenceNumber: 1, exportId: 'sexp-rev-1' });
      const applied1 = await scheduleRepo.applySchedulePackage(r1, { line: LINE, businessDate: DATE });
      assert.equal(applied1.notice, null, 'Aucune notice sans commande active');
      const selection = await scheduleRepo.resolveAutomaticSelection({ line: LINE, businessDate: DATE });
      const started = await scheduleRepo.startPeriod(selection.period.id, { line: LINE });
      const recorded = await inspectionRepo.recordInspection(firstRecord(started.session.id, 'rev-1'));
      assert.equal(recorded.event.id != null, true);
      const oldEventId = recorded.event.id;

      const r2 = makePackage({
        versionId: 'schv-rev-r2',
        revisionLabel: 'REV-2',
        sequenceNumber: 2,
        exportId: 'sexp-rev-2',
        entries: [
          makeEntry({ id: 'entry-a', orderNumber: 'OF-PLAN-001', reference: 'REF-001', designation: 'Veste test modifiée', qty: 4, total: 12, seq: 1 }),
          makeEntry({ id: 'entry-d', orderNumber: 'OF-PLAN-004', reference: 'REF-004', designation: 'Nouvelle commande', qty: 5, total: 15, seq: 2 }),
        ],
      });
      const applied2 = await scheduleRepo.applySchedulePackage(r2, { line: LINE, businessDate: DATE });
      assert.equal(applied2.duplicate, false);
      assert.equal(applied2.entriesCreated, 2);
      assert.equal(applied2.activeSchedule.versionId, 'schv-rev-r2');
      assert.equal(applied2.activeSchedule.revisionLabel, 'REV-2');
      assert.equal(applied2.activeSchedule.sequenceNumber, 2);
      assert.equal(applied2.activeSchedule.sourceProvenance.fileName, 'planning-test.json');
      assert(applied2.notice, 'Notice de révision attendue');
      assert.equal(applied2.notice.activeOrderChanged, true);
      assert.equal(applied2.notice.activeOrderNumber, 'OF-PLAN-001');
      assert.equal(applied2.notice.versionId, 'schv-rev-r2');
      assert.includes(applied2.notice.message, 'REV-2');
      assert.includes(applied2.notice.message, 'OF-PLAN-001');
      assert.includes(applied2.notice.message, '3');
      assert.includes(applied2.notice.message, '4');

      const snapshots = await scheduleRepo.listScheduleSnapshots();
      assert.equal(snapshots.length, 2, 'Ancienne version conservée');
      assert.equal(snapshots.find((item) => item.versionId === 'schv-rev-r1').active, false);
      assert.equal(snapshots.find((item) => item.versionId === 'schv-rev-r1').supersededByVersionId, 'schv-rev-r2');
      assert.equal(snapshots.find((item) => item.versionId === 'schv-rev-r2').active, true);
      assert.equal(snapshots.find((item) => item.versionId === 'schv-rev-r1').package.exportId, 'sexp-rev-1');

      const oldPeriod = await scheduleRepo.getPeriodContext(started.period.id);
      assert.equal(oldPeriod.period.status, 'in-progress', 'Période active non réécrite');
      assert.equal(oldPeriod.period.dailyScheduledQuantity, 3, 'Objectif d’origine conservé');
      assert.equal(oldPeriod.period.firstPassInspected, 1);
      assert.equal((await inspectionRepo.getEvent(oldEventId)).outcome, 'conforme', 'Événement historique conservé');
      const oldEntries = (await storeGetAll(STORES.SCHEDULE_ENTRIES)).filter((entry) => entry.versionId === 'schv-rev-r1');
      assert.equal(oldEntries.length, 3, 'Entrées de la révision antérieure conservées');

      const dayAfterRevision = await scheduleRepo.getPlanningDay({ businessDate: DATE, line: LINE });
      assert.deepEqual(
        dayAfterRevision.entries.map((row) => row.orderNumber),
        ['OF-PLAN-001', 'OF-PLAN-004'],
        'La file affiche uniquement la révision active',
      );
      assert.equal(dayAfterRevision.entries[0].dailyScheduledQuantity, 4);
      assert.equal(dayAfterRevision.activeEntry.orderNumber, 'OF-PLAN-001', 'Commande active conservée hors file');
      assert.equal(dayAfterRevision.activeEntry.counters.firstPassInspected, 1);
      assert.equal(dayAfterRevision.revisionNotice.versionId, 'schv-rev-r2');

      const selectionAfterRevision = await scheduleRepo.resolveAutomaticSelection({ line: LINE, businessDate: DATE });
      assert.equal(selectionAfterRevision.action, 'resume', 'La révision n’interrompt pas le contrôle actif');
      assert.equal(selectionAfterRevision.period.id, started.period.id);

      const acknowledged = await scheduleRepo.acknowledgeRevisionNotice('schv-rev-r2');
      assert.equal(typeof acknowledged.acknowledgedAt, 'string');
      assert.equal((await scheduleRepo.getRevisionNotice()).acknowledgedAt, acknowledged.acknowledgedAt);

      const duplicateRevision = await scheduleRepo.applySchedulePackage(r2, { line: LINE, businessDate: DATE });
      assert.equal(duplicateRevision.duplicate, true);
      assert.equal(duplicateRevision.entriesCreated, 0);
      assert.equal(await storeCount(STORES.SCHEDULE_SNAPSHOTS), 2);

      await assert.rejectsWithCode(
        scheduleRepo.applySchedulePackage(r1, { line: LINE, businessDate: DATE }),
        'REVISION_STALE',
        'Révision plus ancienne refusée',
      );
      const stalePreview = await scheduleRepo.previewScheduleForWorkstation(r1, { line: LINE, businessDate: DATE });
      assert.equal(stalePreview.action, 'blocked');
      assert(stalePreview.errors.some((item) => item.code === 'REVISION_STALE'));

      const conflict = makePackage({
        versionId: 'schv-rev-r2-bis',
        revisionLabel: 'REV-2B',
        sequenceNumber: 2,
        exportId: 'sexp-rev-2-bis',
      });
      await assert.rejectsWithCode(
        scheduleRepo.applySchedulePackage(conflict, { line: LINE, businessDate: DATE }),
        'REVISION_CONFLICT',
        'Même séquence avec une autre révision refusée',
      );

      const cancelled = await scheduleRepo.cancelEntry(`per-${dayAfterRevision.entries[1].recordId}`, {
        reason: 'Retirée après révision',
      });
      assert.equal(cancelled.period.status, 'cancelled');
      const r3 = makePackage({
        versionId: 'schv-rev-r3',
        revisionLabel: 'REV-3',
        sequenceNumber: 3,
        exportId: 'sexp-rev-3',
        entries: [makeEntry({ id: 'entry-a', orderNumber: 'OF-PLAN-001', qty: 4, total: 12, seq: 1 })],
      });
      await scheduleRepo.applySchedulePackage(r3, { line: LINE, businessDate: DATE });
      const finalDay = await scheduleRepo.getPlanningDay({ businessDate: DATE, line: LINE });
      assert.deepEqual(finalDay.entries.map((row) => row.orderNumber), ['OF-PLAN-001']);
      const storedEntries = await storeGetAll(STORES.SCHEDULE_ENTRIES);
      const cancelledEntry = storedEntries.find(
        (entry) => entry.versionId === 'schv-rev-r2' && entry.orderNumber === 'OF-PLAN-004',
      );
      assert.equal(cancelledEntry.entryStatus, 'cancelled', 'Entrée annulée conservée dans l’historique');
      assert.equal(cancelledEntry.cancelReason, 'Retirée après révision');
      assert.equal(storedEntries.filter((entry) => entry.versionId === 'schv-rev-r1').length, 3);
      assert.equal((await inspectionRepo.getEvent(oldEventId)).overTarget, undefined);
      assert.equal((await scheduleRepo.getPeriodContext(started.period.id)).period.status, 'in-progress');
    },
  },
  {
    name: 'Annulation d’une commande planifiée : statut conservé, idempotence et événements préservés',
    async run() {
      await dbMod.openDatabase();
      const pkg = makePackage();
      await scheduleRepo.applySchedulePackage(pkg, { line: LINE, businessDate: DATE });
      const planning = await scheduleRepo.getPlanningDay({ businessDate: DATE, line: LINE });

      const started = await scheduleRepo.startPeriod(planning.entries[0].period.id, { line: LINE });
      await inspectionRepo.recordInspection(firstRecord(started.session.id, 'cancel-1'));

      const cancelled = await scheduleRepo.cancelEntry(planning.entries[0].recordId, { reason: 'Retirée du planning' });
      assert.equal(cancelled.duplicate, false);
      assert.equal(cancelled.entry.entryStatus, 'cancelled');
      assert.equal(cancelled.entry.cancelReason, 'Retirée du planning');
      assert.equal(cancelled.period.status, 'cancelled');
      assert.equal(cancelled.period.productionCompletionStatus, 'unconfirmed');
      assert.equal(await getMeta(scheduleRepo.ACTIVE_PERIOD_KEY), null);
      const closedSession = await sessionRepo.getSession(started.session.id);
      assert.equal(closedSession.status, 'closed');
      assert.equal(closedSession.current.sessionCount, 1, 'Événement conservé');
      assert.equal((await storeGetAll(STORES.EVENTS)).length, 1, 'Aucune suppression d’événement');

      const duplicate = await scheduleRepo.cancelEntry(planning.entries[0].recordId);
      assert.equal(duplicate.duplicate, true, 'Annulation idempotente');
      assert.equal(duplicate.entry.cancelReason, 'Retirée du planning');

      await assert.rejectsWithCode(
        scheduleRepo.startPeriod(planning.entries[0].period.id, { line: LINE, confirmSwitch: true }),
        'PERIOD_CLOSED',
        'Entrée annulée non démarrable',
      );
      await assert.rejectsWithCode(
        inspectionRepo.recordInspection(firstRecord(started.session.id, 'cancel-2')),
        'PERIOD_CLOSED',
        'Aucune saisie sur une entrée annulée',
      );

      const day = await scheduleRepo.getPlanningDay({ businessDate: DATE, line: LINE });
      const rowA = day.entries.find((row) => row.orderNumber === 'OF-PLAN-001');
      assert.equal(day.entries.length, 3, 'L’entrée annulée reste visible dans l’historique du jour');
      assert.equal(rowA.status.code, 'cancelled');
      assert.equal(rowA.status.label, ENTRY_STATUS_LABELS.cancelled);
      assert.equal(rowA.position, 1);

      const selection = await scheduleRepo.resolveAutomaticSelection({ line: LINE, businessDate: DATE });
      assert.equal(selection.action, 'ready');
      assert.equal(selection.entry.orderNumber, 'OF-PLAN-002', 'Première commande non annulée proposée');

      const secondPeriod = day.entries[1].period.id;
      const startedB = await scheduleRepo.startPeriod(secondPeriod, { line: LINE });
      await inspectionRepo.recordInspection(firstRecord(startedB.session.id, 'cancel-3'));
      await scheduleRepo.completePeriod(secondPeriod);
      await assert.rejectsWithCode(
        scheduleRepo.cancelEntry(secondPeriod, { reason: 'Trop tard' }),
        'PERIOD_CLOSED',
        'Annulation impossible après clôture du contrôle',
      );
      const completedEntry = (await storeGetAll(STORES.SCHEDULE_ENTRIES)).find(
        (entry) => entry.orderNumber === 'OF-PLAN-002',
      );
      assert.equal(completedEntry.entryStatus, 'active', 'Entrée clôturée non annulée');
      const transitions = (await scheduleRepo.listOrderTransitions()).map((item) => item.type);
      assert(transitions.includes('entry-cancelled'));
    },
  },
  {
    name: 'Premier démarrage sans planning : aucune commande fictive, jeu synthétique explicite et séparé',
    async run() {
      await dbMod.openDatabase();
      assert.equal(await scheduleRepo.getActiveSchedule(), null);
      assert.deepEqual(await scheduleRepo.listScheduleSnapshots(), []);
      assert.equal(await storeCount(STORES.ORDERS), 0, 'Aucune commande automatiquement créée');
      assert.equal(await storeCount(STORES.SESSIONS), 0);
      assert.equal(await storeCount(STORES.EVENTS), 0);
      assert.equal(await storeCount(STORES.SCHEDULE_ENTRIES), 0);

      const selection = await scheduleRepo.resolveAutomaticSelection({ line: LINE, businessDate: DATE });
      assert.equal(selection.action, 'none');
      assert.equal(selection.reason, 'NO_SCHEDULE');
      assert.equal(selection.entry, null);
      assert.equal(selection.period, null);
      assert.equal(selection.order, null);
      assert.equal(selection.planning.entries.length, 0);
      assert.equal(selection.planning.activeSchedule, null);
      const overview = await scheduleRepo.getScheduleOverview({ line: LINE, businessDate: DATE });
      assert.equal(overview.activeSchedule, null);
      assert.equal(overview.snapshots.length, 0);
      assert.equal(overview.planning.entries.length, 0);

      const demo = buildDemoSchedulePackage({ businessDate: DATE, line: LINE });
      assert.equal(validateSchedulePackage(demo).valid, true, 'Package synthétique valide');
      assert.equal(demo.sourceApplication.id, 'alsico-qc-synthetic-dataset');
      assert.includes(demo.sourceApplication.name, 'Jeu de démonstration synthétique');
      assert.includes(demo._notice, 'FICTIVES');
      assert.includes(demo._notice, 'Présentation uniquement');
      assert.equal(demo.scheduleVersion.revisionLabel, 'DEMO-SYNTH-R1');
      assert(demo.entries.every((entry) => entry.orderNumber.startsWith('SYNTH-OF-')));
      assert.equal(await scheduleRepo.getActiveSchedule(), null, 'Le jeu synthétique n’est pas auto-appliqué');

      const applied = await scheduleRepo.applySchedulePackage(demo, { line: LINE, businessDate: DATE });
      assert.equal(applied.duplicate, false);
      assert.equal(applied.snapshot.sourceApplication.id, 'alsico-qc-synthetic-dataset');
      assert.equal(applied.activeSchedule.sourceApplication.id, 'alsico-qc-synthetic-dataset');
      const demoPlanning = await scheduleRepo.getPlanningDay({ businessDate: DATE, line: LINE });
      assert.deepEqual(
        demoPlanning.entries.map((row) => [row.orderNumber, row.dailyScheduledQuantity, row.status.code]),
        [
          ['SYNTH-OF-2001', 4, 'upcoming'],
          ['SYNTH-OF-2002', 3, 'upcoming'],
          ['SYNTH-OF-2003', 3, 'upcoming'],
        ],
      );
      assert.equal(demoPlanning.snapshot.sourceProvenance.sourceSystem, 'synthetic-demo-dataset');
    },
  },
  {
    name: 'Disponibilité hors ligne et récupération après fermeture / réouverture de la base',
    async run() {
      await dbMod.openDatabase();
      const originalFetch = window.fetch;
      let fetchCalls = 0;
      window.fetch = () => {
        fetchCalls += 1;
        return Promise.reject(new Error('Réseau indisponible'));
      };
      try {
        await scheduleRepo.applySchedulePackage(makePackage(), { line: LINE, businessDate: DATE });
        const selection = await scheduleRepo.resolveAutomaticSelection({ line: LINE, businessDate: DATE });
        const started = await scheduleRepo.startPeriod(selection.period.id, { line: LINE });
        await inspectionRepo.recordInspection(firstRecord(started.session.id, 'offline-1'));
        await inspectionRepo.recordInspection(firstRecord(started.session.id, 'offline-2'));
        const preview = await scheduleRepo.previewScheduleForWorkstation(makePackage(), {
          line: LINE,
          businessDate: DATE,
        });
        assert.equal(preview.action, 'duplicate');
        assert.equal(fetchCalls, 0, 'Aucune requête réseau pendant le workflow de planning');
      } finally {
        window.fetch = originalFetch;
      }

      await dbMod.closeDatabase();
      const active = await scheduleRepo.getActiveSchedule();
      assert.equal(active.versionId, 'schv-test-r1');
      assert.equal(active.sourceProvenance.fileName, 'planning-test.json');
      const resumed = await scheduleRepo.resolveAutomaticSelection({ line: LINE, businessDate: DATE });
      assert.equal(resumed.action, 'resume');
      assert.equal(resumed.session.id, resumed.period.sessionId);
      assert.equal(resumed.session.current.sessionCount, 2);
      const overview = await scheduleRepo.getScheduleOverview({ line: LINE, businessDate: DATE });
      assert.equal(overview.planning.entries.length, 3);
      const row = overview.planning.entries.find((item) => item.orderNumber === 'OF-PLAN-001');
      assert.equal(row.status.code, 'in-progress');
      assert.equal(row.counters.firstPassInspected, 2);
      assert.equal(await storeCount(STORES.EVENTS), 2);
      assert.equal(await storeCount(STORES.INSPECTION_PERIODS), 3);
    },
  },
  {
    name: 'Atomicité : échec d’import ou de démarrage sans écriture partielle ni perte',
    async run() {
      await dbMod.openDatabase();
      const pkg = makePackage();
      armPutFailure(STORES.SCHEDULE_ENTRIES);
      await assert.rejectsWithCode(
        scheduleRepo.applySchedulePackage(pkg, { line: LINE, businessDate: DATE }),
        'TRANSACTION_FAILED',
        'Échec d’écriture des entrées de planning',
      );
      disarmPutFailure();
      assert.equal(await storeCount(STORES.SCHEDULE_SNAPSHOTS), 0, 'Snapshot annulé avec la transaction');
      assert.equal(await storeCount(STORES.SCHEDULE_DAYS), 0);
      assert.equal(await storeCount(STORES.SCHEDULE_ENTRIES), 0);
      assert.equal(await storeCount(STORES.INSPECTION_PERIODS), 0);
      assert.equal(await storeCount(STORES.ORDERS), 0);
      assert.equal(await storeCount(STORES.ORDER_TRANSITIONS), 0);
      assert.equal(await getMeta(scheduleRepo.ACTIVE_SCHEDULE_KEY), null);

      const applied = await scheduleRepo.applySchedulePackage(pkg, { line: LINE, businessDate: DATE });
      assert.equal(applied.duplicate, false);
      const planning = await scheduleRepo.getPlanningDay({ businessDate: DATE, line: LINE });
      const targetPeriodId = planning.entries[0].period.id;

      armPutFailure(STORES.ORDER_TRANSITIONS);
      await assert.rejectsWithCode(
        scheduleRepo.startPeriod(targetPeriodId, { line: LINE }),
        'TRANSACTION_FAILED',
        'Échec d’écriture de la transition de démarrage',
      );
      disarmPutFailure();
      const unchanged = await scheduleRepo.getPeriodContext(targetPeriodId);
      assert.equal(unchanged.period.status, 'upcoming', 'Période restée À venir');
      assert.equal(unchanged.period.startedAt, null);
      assert.equal(await getMeta(scheduleRepo.ACTIVE_PERIOD_KEY), null);
      assert.equal(await storeCount(STORES.SESSIONS), 0, 'Session annulée avec la transaction');
      assert.equal(await storeCount(STORES.JOURNAL), 0);

      const started = await scheduleRepo.startPeriod(targetPeriodId, { line: LINE });
      await inspectionRepo.recordInspection(firstRecord(started.session.id, 'atomic-1'));
      armPutFailure(STORES.INSPECTION_PERIODS);
      await assert.rejectsWithCode(
        inspectionRepo.recordInspection(firstRecord(started.session.id, 'atomic-2')),
        'TRANSACTION_FAILED',
        'Échec d’écriture de la période',
      );
      disarmPutFailure();
      const afterFailure = await scheduleRepo.getPeriodContext(targetPeriodId);
      assert.equal(afterFailure.period.firstPassInspected, 1, 'Compteurs inchangés après échec');
      const sessionAfter = await sessionRepo.getSession(started.session.id);
      assert.equal(sessionAfter.current.sessionCount, 1);
      assert.equal(sessionAfter.past.length, 1, 'Historique de session inchangé après échec');
      assert.equal((await storeGetAll(STORES.EVENTS)).length, 1, 'Événement annulé avec la transaction');

      const retried = await inspectionRepo.recordInspection(firstRecord(started.session.id, 'atomic-2'));
      assert.equal(retried.duplicate, false);
      assert.equal(retried.period.firstPassInspected, 2);
      assert.equal((await storeGetAll(STORES.EVENTS)).length, 2);
      assert.equal(
        (await scheduleRepo.getPlanningDay({ businessDate: DATE, line: LINE })).entries.length,
        3,
        'Import réussi une seule fois',
      );
    },
  },
  {
    name: 'Sauvegarde et restauration : snapshots, révisions appliquées, périodes, transitions et événements',
    async run() {
      await dbMod.openDatabase();
      const saturday = '2026-06-20';
      const monday = '2026-06-22';
      const pkg = makePackage({
        versionId: 'schv-bkp-r1',
        exportId: 'sexp-bkp-1',
        date: saturday,
        entries: [
          makeEntry({ id: 'entry-bkp-1', orderNumber: 'OF-BKP-001', qty: 2, total: 10, seq: 1, date: saturday }),
          makeEntry({ id: 'entry-bkp-2', orderNumber: 'OF-BKP-002', qty: 3, total: 12, seq: 2, date: saturday }),
        ],
      });
      await scheduleRepo.applySchedulePackage(pkg, { line: LINE, businessDate: saturday });
      const planning = await scheduleRepo.getPlanningDay({ businessDate: saturday, line: LINE });
      const period1 = planning.entries[0].period.id;
      const period2 = planning.entries[1].period.id;
      const started1 = await scheduleRepo.startPeriod(period1, { line: LINE });
      await inspectionRepo.recordInspection(firstRecord(started1.session.id, 'bkp-1'));
      await inspectionRepo.recordInspection(
        firstRecord(started1.session.id, 'bkp-2', { outcome: 'retouche', defectIds: ['def-tache'] }),
      );
      const done1 = await scheduleRepo.completePeriod(period1, { reason: 'Contrôle terminé' });
      assert.equal(done1.period.status, 'completed');
      const started2 = await scheduleRepo.startPeriod(period2, { line: LINE });
      await inspectionRepo.recordInspection(firstRecord(started2.session.id, 'bkp-3'));
      const carried = await scheduleRepo.carryOverPeriod(period2, { reason: 'Reliquat de fin de poste', businessDate: monday });
      assert.equal(carried.nextEntry.dailyScheduledQuantity, 2);

      const backup = await backupRepo.createBackup();
      assert.equal(backup.format, 'alsico-qc-backup');
      assert.equal(backup.version, 1);
      assert.deepEqual(
        Object.keys(backup.summary).sort(),
        ['events', 'garmentAssignments', 'journal', 'orders', 'photos', 'sessions'],
        'Résumé de sauvegarde à six clés conservé',
      );
      assert.equal(backup.summary.events, 3);
      assert.equal(backup.summary.sessions, 2);
      assert.equal(backup.data.scheduleSnapshots.length, 1);
      assert.equal(backup.data.scheduleSnapshots[0].versionId, 'schv-bkp-r1');
      assert.equal(backup.data.scheduleSnapshots[0].package.exportId, 'sexp-bkp-1');
      assert.equal(backup.data.scheduleEntries.length, 3, 'Deux entrées + une entrée de report');
      assert.equal(backup.data.inspectionPeriods.length, 3);
      assert.equal(backup.data.orderTransitions.length >= 6, true, 'Transitions de commande exportées');
      assert(backup.data.scheduleDays.length >= 2, 'Jours de planning exportés');
      const beforeSummary = await backupRepo.getStorageSummary();
      assert.deepEqual(backup.summary, {
        orders: beforeSummary.orders,
        sessions: beforeSummary.sessions,
        events: beforeSummary.events,
        photos: beforeSummary.photos,
        journal: beforeSummary.journal,
        garmentAssignments: beforeSummary.garmentAssignments,
      });

      const serialized = JSON.stringify(backup, null, 2);
      const parsed = backupRepo.parseBackupText(serialized);
      assert.equal(parsed.data.scheduleSnapshots.length, 1);
      assert.equal(parsed.data.inspectionPeriods.length, 3);
      assert.equal(parsed.data.orderTransitions.length, backup.data.orderTransitions.length);
      assert.equal(parsed.data.scheduleEntries.length, 3);

      const revision = makePackage({
        versionId: 'schv-bkp-r2',
        revisionLabel: 'BKP-R2',
        sequenceNumber: 2,
        exportId: 'sexp-bkp-2',
        date: saturday,
        entries: [makeEntry({ id: 'entry-bkp-9', orderNumber: 'OF-BKP-009', qty: 9, total: 9, seq: 1, date: saturday })],
      });
      await scheduleRepo.applySchedulePackage(revision, { line: LINE, businessDate: saturday });
      const mutated = await scheduleRepo.getPlanningDay({ businessDate: saturday, line: LINE });
      assert.deepEqual(mutated.entries.map((row) => row.orderNumber), ['OF-BKP-009']);
      assert.equal((await scheduleRepo.listScheduleSnapshots()).length, 2);

      await assert.rejectsWithCode(
        backupRepo.restoreBackup(backup),
        'RESTORE_NOT_CONFIRMED',
        'Restauration sans confirmation refusée',
      );
      assert.equal((await scheduleRepo.getActiveSchedule()).versionId, 'schv-bkp-r2', 'Refus sans modification');

      const restored = await backupRepo.restoreBackup(parsed, { confirm: true });
      assert.deepEqual(restored.summary, backup.summary);
      assert.equal(typeof restored.restoredAt, 'string');
      const active = await scheduleRepo.getActiveSchedule();
      assert.equal(active.versionId, 'schv-bkp-r1', 'Révision active restaurée');
      assert.equal(active.sourceProvenance.fileName, 'planning-test.json');
      const snapshots = await scheduleRepo.listScheduleSnapshots();
      assert.equal(snapshots.length, 1);
      assert.equal(snapshots[0].active, true);
      assert.equal(await scheduleRepo.getRevisionNotice(), null);

      const restoredDay = await scheduleRepo.getPlanningDay({ businessDate: saturday, line: LINE });
      assert.deepEqual(
        restoredDay.entries.map((row) => [row.orderNumber, row.status.code]),
        [
          ['OF-BKP-001', 'completed'],
          ['OF-BKP-002', 'carried-over'],
        ],
      );
      assert.equal(restoredDay.entries[0].status.productionLabel, 'En attente de confirmation');
      assert.equal(restoredDay.entries[0].counters.firstPassInspected, 2);
      assert.equal(restoredDay.entries[1].counters.remainingPlannedQcTarget, 2);
      const restoredMonday = await scheduleRepo.getPlanningDay({ businessDate: monday, line: LINE });
      assert.equal(restoredMonday.entries.length, 1);
      assert.equal(restoredMonday.entries[0].origin, 'local-carry-over');
      assert.equal(restoredMonday.entries[0].orderNumber, 'OF-BKP-002');
      assert.equal(restoredMonday.entries[0].dailyScheduledQuantity, 2);
      assert.equal(restoredMonday.entries[0].status.code, 'upcoming');

      assert.equal((await inspectionRepo.listEvents(started1.session.id)).length, 2);
      assert.equal((await inspectionRepo.listEvents(started2.session.id)).length, 1);
      assert.equal((await scheduleRepo.listOrderTransitions()).some((item) => item.type === 'carry-over-created'), true);
      const restoredCarried = await scheduleRepo.getPeriodContext(carried.nextPeriod.id);
      assert.equal(restoredCarried.period.status, 'upcoming');
      assert.equal(restoredCarried.period.carriedFromPeriodId, period2);

      const restoredSelection = await scheduleRepo.resolveAutomaticSelection({ line: LINE, businessDate: monday });
      assert.equal(restoredSelection.action, 'ready');
      assert.equal(restoredSelection.entry.orderNumber, 'OF-BKP-002');
      assert.equal(restoredSelection.entry.dailyScheduledQuantity, 2);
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
