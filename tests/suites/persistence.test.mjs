import assert from 'node:assert/strict';
import { launchBrowser, sleep } from '../lib/cdp.mjs';
import { runCases } from '../lib/runner.mjs';
import {
  DB_MODULE,
  waitAppReady,
  gotoApp,
  reloadApp,
  getDomState,
  getDraftState,
  getHistory,
  getHistorySummary,
  getStoredState,
  getStoredPhotos,
  click,
  clickDefectCard,
  clickAriaLabel,
  setComment,
  attachPhoto,
  clickConforme,
  clickRetouche,
  clickRejete,
  clickValidate,
  clickUndo,
  clickHistoryLink,
  clickBack,
  clickConfirmReject,
  clickRetry,
  clickMode,
  clickNavTab,
  waitForFeedback,
  waitForHistory,
  waitForModalGone,
  waitForModalError,
  waitForWorkspaceError,
  installSavingObserver,
  getSavingObserved,
  armStorageFailure,
  disarmStorageFailure,
  getFailureUsed,
  installUrlLifecycleTracker,
  getUrlLifecycle,
  doubleClick,
} from '../lib/app.mjs';

const BASELINE_COUNTERS = {
  controlled: 84,
  formula: '= 76 + 7 + 1',
  conforme: 76,
  retouche: 7,
  rejete: 1,
  occ: '12 sur 8 pièces',
  rate: '90.5 %',
  clock: '09:42',
  sessionCurrent: '85e pièce contrôlée',
  pieceNumber: 'N°85',
  undoDisabled: true,
  modeChip: false,
  alert: null,
  modal: null,
  progressValue: '84 / 120',
  progressFoot: '36 pièces restantes à produire',
};

const BOOT_ERROR_MESSAGE =
  "Impossible de charger les données locales. Vérifiez que le stockage du navigateur est disponible, puis réessayez.";
const SAVE_ERROR_MESSAGE =
  "L'enregistrement local a échoué. La pièce n'a pas été enregistrée et votre saisie est conservée. Réessayez.";
const UNDO_ERROR_MESSAGE =
  "L'annulation n'a pas pu être enregistrée. La dernière action est conservée. Réessayez.";

function expectFields(dom, expected, label = 'État') {
  for (const [key, value] of Object.entries(expected)) {
    assert.deepEqual(dom[key], value, `${label} — ${key}`);
  }
}

function expectNoPrematureSuccess(observed, label, forbidden = 'n° 85') {
  for (const entry of observed) {
    assert.ok(
      !entry.feedback.includes(forbidden) && !entry.feedback.includes('Action annulée'),
      `${label} : aucune confirmation de succès pendant l’enregistrement (${entry.feedback})`,
    );
  }
}

async function waitStoredPhotoLoaded(page) {
  await page.waitFor(
    "(() => { const img = document.querySelector('.qc-history-photo'); return Boolean(img && img.complete && img.naturalWidth > 0); })()",
    { message: 'Miniature de la photo stockée non chargée' },
  );
}

export async function runPersistenceSuite({ base }) {
  const page = await launchBrowser({ width: 1280, height: 800 });
  const fresh = () => gotoApp(page, base);

  try {
    const cases = [
      {
        name: 'Conforme : récupération réelle après rechargement, annulation puis nouveau rechargement',
        async run() {
          await fresh();
          await clickConforme(page);
          await waitForFeedback(page, 'n° 85');
          let dom = await getDomState(page);
          expectFields(dom, {
            controlled: 85,
            formula: '= 77 + 7 + 1',
            clock: '09:43',
            sessionCurrent: '86e pièce contrôlée',
            undoDisabled: false,
          });

          await reloadApp(page);
          dom = await getDomState(page);
          expectFields(dom, {
            controlled: 85,
            formula: '= 77 + 7 + 1',
            conforme: 77,
            retouche: 7,
            rejete: 1,
            occ: '12 sur 8 pièces',
            rate: '90.6 %',
            clock: '09:43',
            sessionCurrent: '86e pièce contrôlée',
            pieceNumber: 'N°86',
            feedback:
              'Session restaurée — dernière action : pièce de session n° 85 — conforme, 09:42 · 1er contrôle',
            feedbackTone: 'neutral',
            undoDisabled: false,
            alert: null,
            modal: null,
            progressValue: '85 / 120',
            progressFoot: '35 pièces restantes à produire',
          });
          let stored = await getStoredState(page);
          assert.equal(stored.sessionCount, 85);
          assert.equal(stored.eventsCount, 5);
          assert.equal(stored.pastLength, 1);
          assert.equal(stored.revision, 1);
          assert.equal(stored.pendingSync, 1);

          await clickUndo(page);
          await waitForFeedback(page, 'Action annulée');
          dom = await getDomState(page);
          expectFields(
            dom,
            {
              ...BASELINE_COUNTERS,
              feedback:
                'Action annulée — dernier événement : pièce de session n° 84 — conforme, 09:41 · 1er contrôle',
              feedbackTone: 'neutral',
            },
            'Annulation après rechargement',
          );
          stored = await getStoredState(page);
          assert.equal(stored.sessionCount, 84);
          assert.equal(stored.pastLength, 0);
          assert.equal(stored.eventsCount, 5, 'Événement conservé dans le journal');
          assert.equal(stored.revision, 2);

          await reloadApp(page);
          dom = await getDomState(page);
          expectFields(
            dom,
            {
              ...BASELINE_COUNTERS,
              feedback:
                'Session restaurée — dernière action : pièce de session n° 84 — conforme, 09:41 · 1er contrôle',
              feedbackTone: 'neutral',
            },
            'Rechargement après annulation',
          );
          stored = await getStoredState(page);
          assert.equal(stored.sessionCount, 84);
          assert.equal(stored.eventsCount, 5, 'Seed non rejoué, journal conservé');
          assert.equal(stored.pastLength, 0);
        },
      },
      {
        name: 'Retouche, commentaire et photo : récupération réelle, miniature Blob et révocation des URL',
        async run() {
          await fresh();
          await installUrlLifecycleTracker(page);
          await clickRetouche(page);
          await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
          await clickDefectCard(page, 'Points cassés');
          await clickDefectCard(page, 'Tache');
          await clickAriaLabel(page, 'Ajouter le repère Ourlet');
          await setComment(page, 'Fermeture à reprendre');
          await attachPhoto(page);
          await page.waitFor("Boolean(document.querySelector('.qc-photo-preview img'))");
          await clickValidate(page);
          await waitForFeedback(page, 'n° 85');
          await waitForModalGone(page);
          expectFields(await getDomState(page), {
            controlled: 85,
            formula: '= 76 + 8 + 1',
            retouche: 8,
            occ: '14 sur 9 pièces',
            rate: '89.4 %',
            clock: '09:43',
            feedback:
              'Dernière action : pièce de session n° 85 — retouche (2 défauts), 09:42 · 1er contrôle',
            feedbackTone: 'retouche',
          });

          // L’aperçu local est révoqué après validation ; le Blob est conservé en base
          await page.waitFor("window.__qcUrlLifecycle.revoked === 1", {
            message: 'URL d’aperçu non révoquée après enregistrement',
          });
          let lifecycle = await getUrlLifecycle(page);
          assert.equal(lifecycle.created, 1);
          assert.equal(lifecycle.revoked, 1);
          let storedPhotos = await getStoredPhotos(page);
          assert.equal(storedPhotos.length, 1);
          assert.equal(storedPhotos[0].isBlob, true);
          assert.equal(storedPhotos[0].name, 'defaut.png');
          assert.equal(storedPhotos[0].type, 'image/png');
          assert.ok(storedPhotos[0].size > 0);

          const localStorageInfo = await page.evaluate(`(() => {
            const keys = [];
            for (let index = 0; index < localStorage.length; index += 1) keys.push(localStorage.key(index));
            return { keys, sessionEntries: keys.filter((key) => /session|event|photo|inspection|alsico/i.test(key)) };
          })()`);
          assert.deepEqual(localStorageInfo.sessionEntries, [], 'Aucune donnée d’inspection dans localStorage');

          await reloadApp(page);
          let dom = await getDomState(page);
          expectFields(
            dom,
            {
              controlled: 85,
              formula: '= 76 + 8 + 1',
              conforme: 76,
              retouche: 8,
              rejete: 1,
              occ: '14 sur 9 pièces',
              rate: '89.4 %',
              clock: '09:43',
              sessionCurrent: '86e pièce contrôlée',
              feedback:
                'Session restaurée — dernière action : pièce de session n° 85 — retouche (2 défauts), 09:42 · 1er contrôle',
              feedbackTone: 'neutral',
              undoDisabled: false,
            },
            'Retouche restaurée',
          );
          let stored = await getStoredState(page);
          assert.equal(stored.eventsCount, 5);
          assert.equal(stored.pendingSync, 1);
          assert.deepEqual(stored.lastEvent.defectIds, ['def-points-casses', 'def-tache']);
          assert.deepEqual(stored.lastEvent.locationIds, ['ourlet']);
          assert.equal(stored.lastEvent.comment, 'Fermeture à reprendre');
          assert.equal(stored.lastEvent.photoAttached, true);
          assert.ok(stored.lastEvent.photoId);

          // Nouvelle URL blob générée pour l’affichage, puis révoquée à la sortie de l’historique
          await installUrlLifecycleTracker(page);
          await clickHistoryLink(page);
          await waitForHistory(page);
          await waitStoredPhotoLoaded(page);
          const summary = await getHistorySummary(page);
          assert.equal(
            summary.sub,
            '5 événements enregistrés · recontrôles conservés séparément des premiers contrôles',
          );
          let rows = await getHistory(page);
          assert.equal(rows.length, 5);
          assert.equal(rows[0].sequence, 'N° 85');
          assert.equal(rows[0].outcome, 'Retouche');
          assert.equal(
            rows[0].detail,
            'Points cassés, Tache · Commentaire : Fermeture à reprendre · Photo jointe',
          );
          assert.equal(rows[0].hasPhoto, true);
          assert.match(rows[0].photoSrc, /^blob:/);
          assert.ok(rows[0].photoWidth > 0);
          assert.equal(rows[0].photoAlt, 'Photo jointe — pièce n° 85');
          lifecycle = await getUrlLifecycle(page);
          assert.equal(lifecycle.created, 1, 'Nouvelle URL blob créée pour la photo stockée');
          assert.equal(lifecycle.revoked, 0, 'URL encore active pendant l’affichage');
          const firstUrl = lifecycle.createdList[0];

          await clickBack(page);
          await page.waitFor("Boolean(document.querySelector('.qc-workspace'))");
          await page.waitFor("window.__qcUrlLifecycle.revoked === 1", {
            message: 'URL blob non révoquée après fermeture de l’historique',
          });
          lifecycle = await getUrlLifecycle(page);
          assert.equal(lifecycle.created, 1);
          assert.equal(lifecycle.revokedList[0], firstUrl);

          await clickHistoryLink(page);
          await waitForHistory(page);
          await waitStoredPhotoLoaded(page);
          await page.waitFor("window.__qcUrlLifecycle.created === 2", {
            message: 'Nouvelle URL blob non générée à la réouverture',
          });
          lifecycle = await getUrlLifecycle(page);
          assert.notEqual(lifecycle.createdList[1], firstUrl, 'Nouvelle URL générée, jamais réutilisée');
          await clickBack(page);
          await page.waitFor("window.__qcUrlLifecycle.revoked === 2", {
            message: 'Seconde URL blob non révoquée',
          });
          lifecycle = await getUrlLifecycle(page);
          assert.deepEqual(lifecycle.revokedList, lifecycle.createdList);

          // Annulation de la retouche après rechargement : l’événement et la photo restent stockés
          await clickUndo(page);
          await waitForFeedback(page, 'Action annulée');
          dom = await getDomState(page);
          expectFields(
            dom,
            {
              ...BASELINE_COUNTERS,
              feedback:
                'Action annulée — dernier événement : pièce de session n° 84 — conforme, 09:41 · 1er contrôle',
              feedbackTone: 'neutral',
            },
            'Annulation de la retouche restaurée',
          );
          stored = await getStoredState(page);
          assert.equal(stored.sessionCount, 84);
          assert.equal(stored.eventsCount, 5);
          assert.equal(stored.pastLength, 0);
          storedPhotos = await getStoredPhotos(page);
          assert.equal(storedPhotos.length, 1, 'Photo conservée après annulation');

          await reloadApp(page);
          await clickHistoryLink(page);
          await waitForHistory(page);
          rows = await getHistory(page);
          assert.equal(rows.length, 4, 'Historique courant restauré sans l’action annulée');
          assert.equal(rows.some((row) => row.hasPhoto), false);
        },
      },
      {
        name: 'Rejet confirmé : récupération réelle après rechargement et annulation',
        async run() {
          await fresh();
          await clickRejete(page);
          await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
          await clickDefectCard(page, 'Couture mal faite / mal achevée');
          await clickDefectCard(page, 'Tache');
          await setComment(page, 'Rejet constaté');
          await attachPhoto(page);
          await page.waitFor("Boolean(document.querySelector('.qc-photo-preview img'))");
          await clickValidate(page);
          await page.waitFor("Boolean(document.querySelector('.qc-reject-modal'))");
          await clickConfirmReject(page);
          await waitForFeedback(page, 'n° 85');
          await waitForModalGone(page);
          expectFields(
            await getDomState(page),
            {
              controlled: 85,
              formula: '= 76 + 7 + 2',
              conforme: 76,
              retouche: 7,
              rejete: 2,
              occ: '14 sur 9 pièces',
              rate: '89.4 %',
              clock: '09:43',
              feedback:
                'Dernière action : pièce de session n° 85 — rejeté (2 défauts), 09:42 · 1er contrôle',
              feedbackTone: 'rejete',
              undoDisabled: false,
            },
            'Rejet enregistré',
          );

          await reloadApp(page);
          let dom = await getDomState(page);
          expectFields(
            dom,
            {
              controlled: 85,
              formula: '= 76 + 7 + 2',
              conforme: 76,
              retouche: 7,
              rejete: 2,
              occ: '14 sur 9 pièces',
              rate: '89.4 %',
              clock: '09:43',
              sessionCurrent: '86e pièce contrôlée',
              feedback:
                'Session restaurée — dernière action : pièce de session n° 85 — rejeté (2 défauts), 09:42 · 1er contrôle',
              feedbackTone: 'neutral',
              undoDisabled: false,
            },
            'Rejet restauré',
          );
          let stored = await getStoredState(page);
          assert.equal(stored.eventsCount, 5);
          assert.equal(stored.lastEvent.outcome, 'rejete');
          assert.equal(stored.lastEvent.comment, 'Rejet constaté');
          assert.equal(stored.lastEvent.photoAttached, true);
          assert.equal(stored.pendingSync, 1);

          await clickHistoryLink(page);
          await waitForHistory(page);
          await waitStoredPhotoLoaded(page);
          const rows = await getHistory(page);
          assert.equal(rows.length, 5);
          assert.equal(rows[0].sequence, 'N° 85');
          assert.equal(rows[0].outcome, 'Rejeté');
          assert.equal(
            rows[0].detail,
            'Couture mal faite / mal achevée, Tache · Commentaire : Rejet constaté · Photo jointe',
          );
          assert.equal(rows[0].hasPhoto, true);
          assert.match(rows[0].photoSrc, /^blob:/);
          await clickBack(page);
          await page.waitFor("Boolean(document.querySelector('.qc-workspace'))");

          await clickUndo(page);
          await waitForFeedback(page, 'Action annulée');
          expectFields(
            await getDomState(page),
            {
              ...BASELINE_COUNTERS,
              feedback:
                'Action annulée — dernier événement : pièce de session n° 84 — conforme, 09:41 · 1er contrôle',
              feedbackTone: 'neutral',
            },
            'Annulation du rejet',
          );
          stored = await getStoredState(page);
          assert.equal(stored.sessionCount, 84);
          assert.equal(stored.eventsCount, 5);
          assert.equal(stored.pastLength, 0);

          await reloadApp(page);
          expectFields(
            await getDomState(page),
            {
              ...BASELINE_COUNTERS,
              feedback:
                'Session restaurée — dernière action : pièce de session n° 84 — conforme, 09:41 · 1er contrôle',
              feedbackTone: 'neutral',
            },
            'Rechargement après annulation du rejet',
          );
        },
      },
      {
        name: 'Recontrôle : persistance isolée après rechargements successifs et annulation',
        async run() {
          await fresh();
          await clickMode(page, 'Recontrôle');
          await clickConforme(page);
          await waitForFeedback(page, 'n° 85');
          expectFields(
            await getDomState(page),
            {
              controlled: 1,
              formula: '= 1 + 0 + 0',
              occ: '0 sur 0 pièce',
              rate: '100.0 %',
              clock: '09:43',
              feedback:
                'Dernière action : pièce de session n° 85 — conforme, 09:42 · Recontrôle',
              feedbackTone: 'conforme',
              undoDisabled: false,
              modeChip: true,
            },
            'Conforme en recontrôle',
          );

          // Après rechargement : mode visuel par défaut = 1er contrôle, compteurs premier contrôle intacts
          await reloadApp(page);
          let dom = await getDomState(page);
          expectFields(
            dom,
            {
              controlled: 84,
              formula: '= 76 + 7 + 1',
              conforme: 76,
              retouche: 7,
              rejete: 1,
              occ: '12 sur 8 pièces',
              rate: '90.5 %',
              clock: '09:43',
              sessionCurrent: '86e pièce contrôlée',
              pieceNumber: 'N°86',
              feedback:
                'Session restaurée — dernière action : pièce de session n° 85 — conforme, 09:42 · Recontrôle',
              feedbackTone: 'neutral',
              undoDisabled: false,
              modeChip: false,
              progressValue: '84 / 120',
              progressFoot: '36 pièces restantes à produire',
            },
            'Premier contrôle après rechargement',
          );
          let stored = await getStoredState(page);
          assert.deepEqual(stored.counts.firstPass, { conforme: 76, retouche: 7, rejete: 1 });
          assert.deepEqual(stored.counts.reinspection, { conforme: 1, retouche: 0, rejete: 0 });
          assert.equal(stored.occurrences.firstPass['def-points-casses'], 3);
          assert.deepEqual(stored.occurrences.reinspection, {});

          await clickMode(page, 'Recontrôle');
          dom = await getDomState(page);
          expectFields(
            dom,
            {
              controlled: 1,
              formula: '= 1 + 0 + 0',
              occ: '0 sur 0 pièce',
              rate: '100.0 %',
              clock: '09:43',
              modeChip: true,
              undoDisabled: false,
              progressValue: '84 / 120',
              progressFoot: '36 pièces restantes à produire',
            },
            'Recontrôle restauré',
          );

          // Deuxième événement de recontrôle : retouche multi-défauts
          await clickRetouche(page);
          await page.waitFor("Boolean(document.querySelector('.qc-reject-modal, .qc-defect-modal'))");
          await clickDefectCard(page, 'Points sautés');
          await clickDefectCard(page, 'Tache');
          await clickValidate(page);
          await waitForFeedback(page, 'n° 86');
          await waitForModalGone(page);
          expectFields(
            await getDomState(page),
            {
              controlled: 2,
              formula: '= 1 + 1 + 0',
              conforme: 1,
              retouche: 1,
              rejete: 0,
              occ: '2 sur 1 pièce',
              rate: '50.0 %',
              clock: '09:44',
              sessionCurrent: '87e pièce contrôlée',
              pieceNumber: 'N°87',
              feedback:
                'Dernière action : pièce de session n° 86 — retouche (2 défauts), 09:43 · Recontrôle',
              feedbackTone: 'retouche',
              undoDisabled: false,
              modeChip: true,
            },
            'Retouche en recontrôle',
          );
          stored = await getStoredState(page);
          assert.deepEqual(stored.counts.firstPass, { conforme: 76, retouche: 7, rejete: 1 });
          assert.deepEqual(stored.counts.reinspection, { conforme: 1, retouche: 1, rejete: 0 });
          assert.deepEqual(stored.occurrences.reinspection, { 'def-points-sautes': 1, 'def-tache': 1 });
          assert.equal(stored.occurrences.firstPass['def-points-sautes'], undefined);
          assert.equal(stored.occurrences.firstPass['def-tache'], 1);
          assert.equal(stored.eventsCount, 6);
          assert.equal(stored.pendingSync, 2);

          await reloadApp(page);
          dom = await getDomState(page);
          expectFields(
            dom,
            {
              controlled: 84,
              formula: '= 76 + 7 + 1',
              occ: '12 sur 8 pièces',
              clock: '09:44',
              sessionCurrent: '87e pièce contrôlée',
              feedback:
                'Session restaurée — dernière action : pièce de session n° 86 — retouche (2 défauts), 09:43 · Recontrôle',
              feedbackTone: 'neutral',
              undoDisabled: false,
              modeChip: false,
            },
            'Premier contrôle après recontrôle',
          );
          await clickMode(page, 'Recontrôle');
          dom = await getDomState(page);
          expectFields(
            dom,
            {
              controlled: 2,
              formula: '= 1 + 1 + 0',
              conforme: 1,
              retouche: 1,
              rejete: 0,
              occ: '2 sur 1 pièce',
              rate: '50.0 %',
              clock: '09:44',
              sessionCurrent: '87e pièce contrôlée',
              pieceNumber: 'N°87',
              modeChip: true,
              undoDisabled: false,
              progressValue: '84 / 120',
              progressFoot: '36 pièces restantes à produire',
            },
            'Deux événements de recontrôle restaurés',
          );

          await clickHistoryLink(page);
          await waitForHistory(page);
          let rows = await getHistory(page);
          assert.equal(rows.length, 6);
          assert.deepEqual([rows[0].sequence, rows[0].mode, rows[0].outcome, rows[0].detail], [
            'N° 86',
            'Recontrôle',
            'Retouche',
            'Points sautés, Tache',
          ]);
          assert.deepEqual([rows[1].sequence, rows[1].mode, rows[1].outcome, rows[1].detail], [
            'N° 85',
            'Recontrôle',
            'Conforme',
            '—',
          ]);
          assert.deepEqual([rows[2].sequence, rows[2].mode, rows[2].outcome], ['N° 84', '1er contrôle', 'Conforme']);
          await clickBack(page);
          await page.waitFor("Boolean(document.querySelector('.qc-workspace'))");

          // Annulation après rechargement : seule la dernière action de recontrôle est annulée
          await clickUndo(page);
          await waitForFeedback(page, 'Action annulée');
          dom = await getDomState(page);
          expectFields(
            dom,
            {
              controlled: 1,
              formula: '= 1 + 0 + 0',
              conforme: 1,
              retouche: 0,
              rejete: 0,
              occ: '0 sur 0 pièce',
              rate: '100.0 %',
              clock: '09:43',
              sessionCurrent: '86e pièce contrôlée',
              feedback:
                'Action annulée — dernier événement : pièce de session n° 85 — conforme, 09:42 · Recontrôle',
              feedbackTone: 'neutral',
              undoDisabled: false,
              modeChip: true,
            },
            'Annulation du recontrôle',
          );
          await clickMode(page, '1er contrôle');
          dom = await getDomState(page);
          expectFields(
            dom,
            {
              controlled: 84,
              formula: '= 76 + 7 + 1',
              occ: '12 sur 8 pièces',
              rate: '90.5 %',
              clock: '09:43',
              modeChip: false,
              progressValue: '84 / 120',
              progressFoot: '36 pièces restantes à produire',
            },
            'Premier contrôle intact',
          );
          stored = await getStoredState(page);
          assert.deepEqual(stored.counts.firstPass, { conforme: 76, retouche: 7, rejete: 1 });
          assert.deepEqual(stored.counts.reinspection, { conforme: 1, retouche: 0, rejete: 0 });
          assert.deepEqual(stored.occurrences.reinspection, {});
          assert.equal(stored.eventsCount, 6, 'Événements de recontrôle conservés');

          await reloadApp(page);
          dom = await getDomState(page);
          expectFields(
            dom,
            {
              controlled: 84,
              formula: '= 76 + 7 + 1',
              occ: '12 sur 8 pièces',
              clock: '09:43',
              feedback:
                'Session restaurée — dernière action : pièce de session n° 85 — conforme, 09:42 · Recontrôle',
              feedbackTone: 'neutral',
              undoDisabled: false,
              modeChip: false,
            },
            'Rechargement après annulation du recontrôle',
          );
          await clickMode(page, 'Recontrôle');
          expectFields(
            await getDomState(page),
            {
              controlled: 1,
              formula: '= 1 + 0 + 0',
              occ: '0 sur 0 pièce',
              rate: '100.0 %',
              modeChip: true,
              undoDisabled: false,
              progressValue: '84 / 120',
            },
            'Recontrôle persistant',
          );
        },
      },
      {
        name: 'Échec Conforme : transaction annulée, aucun succès, nouvelle tentative réussie',
        async run() {
          await fresh();
          await installSavingObserver(page);
          await armStorageFailure(page, 'sessions');
          assert.equal(await getFailureUsed(page), false);
          await clickConforme(page);
          await waitForWorkspaceError(page);
          assert.equal(await getFailureUsed(page), true);

          let dom = await getDomState(page);
          expectFields(dom, {
            controlled: 84,
            formula: '= 76 + 7 + 1',
            conforme: 76,
            retouche: 7,
            rejete: 1,
            occ: '12 sur 8 pièces',
            rate: '90.5 %',
            clock: '09:42',
            sessionCurrent: '85e pièce contrôlée',
            pieceNumber: 'N°85',
            feedback: 'Dernière action : pièce de session n° 84 — conforme, 09:41 · 1er contrôle',
            feedbackTone: 'conforme',
            undoDisabled: true,
            alert: SAVE_ERROR_MESSAGE,
            modal: null,
          });
          const retryLabel = await page.evaluate(
            "document.querySelector('.qc-workspace .qc-btn-retry')?.textContent.replace(/\\s+/g, ' ').trim() || null",
          );
          assert.equal(retryLabel, 'Réessayer');
          const observed = await getSavingObserved(page);
          assert.ok(observed.length > 0, 'Indicateur d’enregistrement observé');
          expectNoPrematureSuccess(observed, 'Échec Conforme');

          let stored = await getStoredState(page);
          assert.equal(stored.sessionCount, 84);
          assert.equal(stored.clock, '09:42');
          assert.equal(stored.eventsCount, 4, 'Aucun événement fantôme après échec');
          assert.equal(stored.pendingSync, 0);
          assert.equal(stored.pastLength, 0);
          assert.equal(stored.revision, 0);

          // La panne injectée est consommée : la nouvelle tentative aboutit
          await clickRetry(page);
          await waitForFeedback(page, 'n° 85');
          dom = await getDomState(page);
          expectFields(dom, {
            controlled: 85,
            formula: '= 77 + 7 + 1',
            conforme: 77,
            retouche: 7,
            rejete: 1,
            occ: '12 sur 8 pièces',
            rate: '90.6 %',
            clock: '09:43',
            sessionCurrent: '86e pièce contrôlée',
            feedback: 'Dernière action : pièce de session n° 85 — conforme, 09:42 · 1er contrôle',
            feedbackTone: 'conforme',
            undoDisabled: false,
            alert: null,
            modal: null,
            progressValue: '85 / 120',
            progressFoot: '35 pièces restantes à produire',
          });
          stored = await getStoredState(page);
          assert.equal(stored.sessionCount, 85);
          assert.equal(stored.eventsCount, 5);
          assert.equal(stored.pastLength, 1);
          assert.equal(stored.revision, 1);
          assert.equal(stored.pendingSync, 1);
          await disarmStorageFailure(page);

          await reloadApp(page);
          dom = await getDomState(page);
          expectFields(
            dom,
            {
              controlled: 85,
              formula: '= 77 + 7 + 1',
              clock: '09:43',
              feedback:
                'Session restaurée — dernière action : pièce de session n° 85 — conforme, 09:42 · 1er contrôle',
              feedbackTone: 'neutral',
              undoDisabled: false,
              alert: null,
            },
            'Nouvelle tentative persistée',
          );
        },
      },
      {
        name: 'Échec Retouche : brouillon complet conservé, photo non persistée, nouvelle tentative réussie',
        async run() {
          await fresh();
          await clickRetouche(page);
          await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
          await clickDefectCard(page, 'Points cassés');
          await clickDefectCard(page, 'Tache');
          await clickAriaLabel(page, 'Ajouter le repère Col');
          await setComment(page, 'À reprendre');
          await attachPhoto(page);
          await page.waitFor("Boolean(document.querySelector('.qc-photo-preview img'))");
          await installSavingObserver(page);
          await armStorageFailure(page, 'sessions');

          await clickValidate(page);
          await waitForModalError(page);
          assert.equal(await getFailureUsed(page), true);

          let draft = await getDraftState(page);
          assert.equal(draft.modal, 'defects');
          assert.match(draft.defectModalClass, /retouche/);
          assert.deepEqual(draft.selectedCards, ['Points cassés', 'Tache']);
          assert.deepEqual(draft.chips, ['Points cassés', 'Tache']);
          assert.deepEqual(draft.locationChips, ['Retirer le repère Col']);
          assert.equal(draft.pins, 0, 'Aucun repère dessiné sans coordonnées vérifiées');
          assert.equal(draft.comment, 'À reprendre');
          assert.equal(draft.photoPreview, true);
          assert.match(draft.photoPreviewSrc, /^blob:/);
          assert.equal(draft.photoName, 'defaut.png');
          assert.equal(draft.validateLabel, 'Valider la retouche');
          assert.equal(draft.validateDisabled, false);
          assert.equal(draft.error, SAVE_ERROR_MESSAGE);
          assert.equal(draft.saving, false);
          const retryLabel = await page.evaluate(
            "document.querySelector('.qc-defect-modal .qc-btn-retry')?.textContent.replace(/\\s+/g, ' ').trim() || null",
          );
          assert.equal(retryLabel, 'Réessayer');

          let dom = await getDomState(page);
          expectFields(
            dom,
            {
              controlled: 84,
              formula: '= 76 + 7 + 1',
              clock: '09:42',
              feedback: 'Dernière action : pièce de session n° 84 — conforme, 09:41 · 1er contrôle',
              feedbackTone: 'conforme',
              undoDisabled: true,
              alert: null,
              modal: 'defects',
            },
            'État après échec de la retouche',
          );
          const observed = await getSavingObserved(page);
          assert.ok(observed.length > 0, 'Indicateur d’enregistrement observé');
          assert.match(observed.map((entry) => entry.hits).join('|'), /modal-busy|validate-saving/);
          expectNoPrematureSuccess(observed, 'Échec Retouche');

          let stored = await getStoredState(page);
          assert.equal(stored.sessionCount, 84);
          assert.equal(stored.eventsCount, 4, 'Événement annulé avec la transaction');
          assert.equal(stored.pastLength, 0);
          assert.equal(stored.revision, 0);
          assert.equal(stored.pendingSync, 0);
          assert.equal((await getStoredPhotos(page)).length, 0, 'Photo annulée avec la transaction');

          await disarmStorageFailure(page);
          await clickRetry(page);
          await waitForFeedback(page, 'n° 85');
          await waitForModalGone(page);
          dom = await getDomState(page);
          expectFields(dom, {
            controlled: 85,
            formula: '= 76 + 8 + 1',
            conforme: 76,
            retouche: 8,
            rejete: 1,
            occ: '14 sur 9 pièces',
            rate: '89.4 %',
            clock: '09:43',
            sessionCurrent: '86e pièce contrôlée',
            feedback:
              'Dernière action : pièce de session n° 85 — retouche (2 défauts), 09:42 · 1er contrôle',
            feedbackTone: 'retouche',
            undoDisabled: false,
            alert: null,
            modal: null,
          });
          stored = await getStoredState(page);
          assert.equal(stored.sessionCount, 85);
          assert.equal(stored.eventsCount, 5);
          assert.equal(stored.pastLength, 1);
          assert.equal(stored.revision, 1);
          assert.equal(stored.pendingSync, 1);
          assert.deepEqual(stored.lastEvent.defectIds, ['def-points-casses', 'def-tache']);
          assert.deepEqual(stored.lastEvent.locationIds, ['col']);
          assert.equal(stored.lastEvent.comment, 'À reprendre');
          assert.equal(stored.lastEvent.photoAttached, true);
          const photos = await getStoredPhotos(page);
          assert.equal(photos.length, 1);
          assert.equal(photos[0].isBlob, true);

          await reloadApp(page);
          dom = await getDomState(page);
          expectFields(
            dom,
            {
              controlled: 85,
              formula: '= 76 + 8 + 1',
              conforme: 76,
              retouche: 8,
              rejete: 1,
              occ: '14 sur 9 pièces',
              rate: '89.4 %',
              clock: '09:43',
              sessionCurrent: '86e pièce contrôlée',
              feedback:
                'Session restaurée — dernière action : pièce de session n° 85 — retouche (2 défauts), 09:42 · 1er contrôle',
              feedbackTone: 'neutral',
              undoDisabled: false,
              alert: null,
            },
            'Retouche réessayée puis rechargée',
          );
          await clickHistoryLink(page);
          await waitForHistory(page);
          await waitStoredPhotoLoaded(page);
          const rows = await getHistory(page);
          assert.equal(rows.length, 5);
          assert.equal(rows[0].sequence, 'N° 85');
          assert.equal(rows[0].outcome, 'Retouche');
          assert.equal(
            rows[0].detail,
            'Points cassés, Tache · Commentaire : À reprendre · Photo jointe',
          );
          assert.equal(rows[0].hasPhoto, true);
          assert.match(rows[0].photoSrc, /^blob:/);
          assert.ok(rows[0].photoWidth > 0);
        },
      },
      {
        name: 'Échec Annulation : dernière action conservée, erreur compréhensible, nouvelle tentative',
        async run() {
          await fresh();
          await clickConforme(page);
          await waitForFeedback(page, 'n° 85');
          await armStorageFailure(page, 'sessions');
          await installSavingObserver(page);

          await clickUndo(page);
          await waitForWorkspaceError(page);
          assert.equal(await getFailureUsed(page), true);
          let dom = await getDomState(page);
          expectFields(
            dom,
            {
              controlled: 85,
              formula: '= 77 + 7 + 1',
              conforme: 77,
              retouche: 7,
              rejete: 1,
              occ: '12 sur 8 pièces',
              rate: '90.6 %',
              clock: '09:43',
              sessionCurrent: '86e pièce contrôlée',
              feedback: 'Dernière action : pièce de session n° 85 — conforme, 09:42 · 1er contrôle',
              feedbackTone: 'conforme',
              undoDisabled: false,
              alert: UNDO_ERROR_MESSAGE,
              modal: null,
            },
            'État après échec d’annulation',
          );
          const retryLabel = await page.evaluate(
            "document.querySelector('.qc-workspace .qc-btn-retry')?.textContent.replace(/\\s+/g, ' ').trim() || null",
          );
          assert.equal(retryLabel, 'Réessayer');
          const observed = await getSavingObserved(page);
          assert.ok(observed.length > 0, 'Indicateur d’annulation observé');
          assert.ok(
            observed.every((entry) => !entry.feedback.includes('Action annulée')),
            'Aucune confirmation d’annulation pendant la transaction',
          );

          let stored = await getStoredState(page);
          assert.equal(stored.sessionCount, 85);
          assert.equal(stored.pastLength, 1, 'Action et snapshot d’annulation conservés');
          assert.equal(stored.revision, 1);
          assert.equal(stored.eventsCount, 5);

          await disarmStorageFailure(page);
          await clickRetry(page);
          await waitForFeedback(page, 'Action annulée');
          dom = await getDomState(page);
          expectFields(
            dom,
            {
              ...BASELINE_COUNTERS,
              feedback:
                'Action annulée — dernier événement : pièce de session n° 84 — conforme, 09:41 · 1er contrôle',
              feedbackTone: 'neutral',
            },
            'Annulation réessayée',
          );
          stored = await getStoredState(page);
          assert.equal(stored.sessionCount, 84);
          assert.equal(stored.pastLength, 0);
          assert.equal(stored.revision, 2);
          assert.equal(stored.eventsCount, 5);

          await reloadApp(page);
          expectFields(
            await getDomState(page),
            {
              ...BASELINE_COUNTERS,
              feedback:
                'Session restaurée — dernière action : pièce de session n° 84 — conforme, 09:41 · 1er contrôle',
              feedbackTone: 'neutral',
            },
            'Annulation réessayée puis rechargée',
          );
        },
      },
      {
        name: 'Échec du rejet confirmé : confirmation conservée, compteurs intacts, nouvelle tentative',
        async run() {
          await fresh();
          await clickRejete(page);
          await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
          await clickDefectCard(page, 'Tache');
          await clickValidate(page);
          await page.waitFor("Boolean(document.querySelector('.qc-reject-modal'))");
          await armStorageFailure(page, 'sessions');
          await installSavingObserver(page);

          await clickConfirmReject(page);
          await waitForModalError(page);
          assert.equal(await getFailureUsed(page), true);
          let draft = await getDraftState(page);
          assert.equal(draft.modal, 'reject');
          assert.deepEqual(draft.rejectItems, ['Tache']);
          assert.equal(draft.confirmLabel, 'Confirmer le rejet définitif');
          assert.equal(draft.confirmDisabled, false);
          assert.equal(draft.error, SAVE_ERROR_MESSAGE);
          assert.equal(draft.saving, false);
          const retryLabel = await page.evaluate(
            "document.querySelector('.qc-reject-modal .qc-btn-retry')?.textContent.replace(/\\s+/g, ' ').trim() || null",
          );
          assert.equal(retryLabel, 'Réessayer');

          let dom = await getDomState(page);
          expectFields(
            dom,
            {
              ...BASELINE_COUNTERS,
              feedback: 'Dernière action : pièce de session n° 84 — conforme, 09:41 · 1er contrôle',
              feedbackTone: 'conforme',
              modal: 'reject',
            },
            'État après échec du rejet',
          );
          const observed = await getSavingObserved(page);
          assert.ok(observed.length > 0, 'Indicateur d’enregistrement observé');
          assert.match(observed.map((entry) => entry.hits).join('|'), /confirm-saving|modal-busy/);
          expectNoPrematureSuccess(observed, 'Échec Rejet');

          let stored = await getStoredState(page);
          assert.equal(stored.sessionCount, 84);
          assert.equal(stored.eventsCount, 4);
          assert.equal(stored.pastLength, 0);
          assert.equal(stored.revision, 0);
          assert.equal(stored.pendingSync, 0);

          await disarmStorageFailure(page);
          await clickRetry(page);
          await waitForFeedback(page, 'n° 85');
          await waitForModalGone(page);
          dom = await getDomState(page);
          expectFields(dom, {
            controlled: 85,
            formula: '= 76 + 7 + 2',
            conforme: 76,
            retouche: 7,
            rejete: 2,
            occ: '13 sur 9 pièces',
            rate: '89.4 %',
            clock: '09:43',
            sessionCurrent: '86e pièce contrôlée',
            feedback:
              'Dernière action : pièce de session n° 85 — rejeté (1 défaut), 09:42 · 1er contrôle',
            feedbackTone: 'rejete',
            undoDisabled: false,
            alert: null,
            modal: null,
          });
          stored = await getStoredState(page);
          assert.equal(stored.sessionCount, 85);
          assert.equal(stored.eventsCount, 5);
          assert.equal(stored.lastEvent.outcome, 'rejete');
          assert.deepEqual(stored.lastEvent.defectIds, ['def-tache']);
          assert.equal(stored.pendingSync, 1);

          await reloadApp(page);
          expectFields(
            await getDomState(page),
            {
              controlled: 85,
              formula: '= 76 + 7 + 2',
              rejete: 2,
              occ: '13 sur 9 pièces',
              rate: '89.4 %',
              clock: '09:43',
              feedback:
                'Session restaurée — dernière action : pièce de session n° 85 — rejeté (1 défaut), 09:42 · 1er contrôle',
              feedbackTone: 'neutral',
              undoDisabled: false,
            },
            'Rejet réessayé puis rechargé',
          );
        },
      },
      {
        name: 'Écran d’erreur de stockage : message compréhensible et nouvelle tentative réussie',
        async run() {
          const preloadScript = `(() => {
            window.__qcFailOpen = true;
            const originalOpen = IDBFactory.prototype.open;
            IDBFactory.prototype.open = function patchedOpen(...args) {
              if (window.__qcFailOpen) throw new Error('IndexedDB indisponible (test)');
              return originalOpen.apply(this, args);
            };
          })();`;
          const bootPage = await launchBrowser({ width: 1280, height: 800, preloadScript });
          try {
            await bootPage.navigate(`${base}/`);
            await bootPage.waitFor("Boolean(document.querySelector('.qc-boot-card.error'))", {
              message: 'Écran d’erreur de stockage non affiché',
            });
            const info = await bootPage.evaluate(`(() => ({
              appClass: document.querySelector('.qc-app')?.className,
              cardClass: document.querySelector('.qc-boot-card')?.className,
              role: document.querySelector('.qc-boot-card')?.getAttribute('role'),
              eyebrow: document.querySelector('.qc-boot-eyebrow')?.textContent.replace(/\\s+/g, ' ').trim(),
              brand: document.querySelector('.qc-boot-brand')?.textContent.replace(/\\s+/g, ' ').trim(),
              text: document.querySelector('.qc-boot-text')?.textContent.trim(),
              retry: document.querySelector('.qc-boot-retry')?.textContent.replace(/\\s+/g, ' ').trim(),
              topnav: Boolean(document.querySelector('.qc-topnav')),
              spinner: Boolean(document.querySelector('.qc-boot-spinner')),
            }))()`);
            assert.equal(info.appClass, 'qc-app qc-boot');
            assert.match(info.cardClass, /qc-boot-card error/);
            assert.equal(info.role, 'alert');
            assert.match(info.eyebrow, /STOCKAGE LOCAL INDISPONIBLE/);
            assert.equal(info.brand, 'ALSICO QC');
            assert.equal(info.text, BOOT_ERROR_MESSAGE);
            assert.equal(info.retry, 'Réessayer');
            assert.equal(info.topnav, false);
            assert.equal(info.spinner, false);

            await bootPage.evaluate('window.__qcFailOpen = false, true');
            await bootPage.evaluate("document.querySelector('.qc-boot-retry').click(), true");
            await waitAppReady(bootPage);
            const dom = await getDomState(bootPage);
            expectFields(dom, {
              controlled: 84,
              formula: '= 76 + 7 + 1',
              feedback: 'Dernière action : pièce de session n° 84 — conforme, 09:41 · 1er contrôle',
              feedbackTone: 'conforme',
              alert: null,
              modal: null,
            });
            const stored = await getStoredState(bootPage);
            assert.equal(stored.sessionCount, 84);
            assert.equal(stored.eventsCount, 4);
            assert.equal(stored.pendingSync, 0);
            assert.deepEqual(bootPage.errors, [], 'Aucune erreur JS non gérée');
          } finally {
            await bootPage.close();
          }
        },
      },
      {
        name: 'Écran de chargement local : affiché tant que la base n’est pas prête',
        async run() {
          const preloadScript = `(() => {
            IDBFactory.prototype.open = function pendingOpen() { return {}; };
          })();`;
          const loadingPage = await launchBrowser({ width: 1280, height: 800, preloadScript });
          try {
            await loadingPage.navigate(`${base}/`);
            await loadingPage.waitFor("Boolean(document.querySelector('.qc-boot-spinner'))", {
              message: 'Écran de chargement non affiché',
            });
            const info = await loadingPage.evaluate(`(() => ({
              appClass: document.querySelector('.qc-app')?.className,
              role: document.querySelector('.qc-boot-card')?.getAttribute('role'),
              brand: document.querySelector('.qc-boot-brand')?.textContent.replace(/\\s+/g, ' ').trim(),
              text: document.querySelector('.qc-boot-text')?.textContent.trim(),
              spinner: Boolean(document.querySelector('.qc-boot-spinner')),
              topnav: Boolean(document.querySelector('.qc-topnav')),
            }))()`);
            assert.equal(info.appClass, 'qc-app qc-boot');
            assert.equal(info.role, 'status');
            assert.equal(info.brand, 'ALSICO QC');
            assert.equal(info.text, 'Chargement des données locales…');
            assert.equal(info.spinner, true);
            assert.equal(info.topnav, false);
            await sleep(300);
            assert.equal(
              await loadingPage.evaluate("Boolean(document.querySelector('.qc-topnav'))"),
              false,
              'L’application ne s’affiche pas avant la fin du chargement local',
            );
          } finally {
            await loadingPage.close();
          }
        },
      },
      {
        name: 'Double soumission : un seul événement enregistré par action (idempotence UI)',
        async run() {
          await fresh();
          await doubleClick(page, '.qc-btn-conforme');
          await waitForFeedback(page, 'n° 85');
          let dom = await getDomState(page);
          expectFields(
            dom,
            {
              controlled: 85,
              formula: '= 77 + 7 + 1',
              clock: '09:43',
              sessionCurrent: '86e pièce contrôlée',
              feedback: 'Dernière action : pièce de session n° 85 — conforme, 09:42 · 1er contrôle',
              undoDisabled: false,
            },
            'Double clic Conforme',
          );
          let stored = await getStoredState(page);
          assert.equal(stored.sessionCount, 85);
          assert.equal(stored.eventsCount, 5, 'Un seul événement pour un double clic');
          assert.equal(stored.pastLength, 1);
          assert.equal(stored.pendingSync, 1);

          await clickRetouche(page);
          await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
          await clickDefectCard(page, 'Tache');
          await doubleClick(page, '.qc-foot-right .qc-btn-validate');
          await waitForFeedback(page, 'n° 86');
          await waitForModalGone(page);
          dom = await getDomState(page);
          expectFields(
            dom,
            {
              controlled: 86,
              formula: '= 77 + 8 + 1',
              conforme: 77,
              retouche: 8,
              rejete: 1,
              occ: '13 sur 9 pièces',
              rate: '89.5 %',
              clock: '09:44',
              sessionCurrent: '87e pièce contrôlée',
              feedback:
                'Dernière action : pièce de session n° 86 — retouche (1 défaut), 09:43 · 1er contrôle',
              feedbackTone: 'retouche',
              undoDisabled: false,
              alert: null,
            },
            'Double clic Valider',
          );
          stored = await getStoredState(page);
          assert.equal(stored.sessionCount, 86);
          assert.equal(stored.eventsCount, 6, 'Un seul événement pour un double clic');
          assert.equal(stored.pastLength, 2);
          assert.equal(stored.pendingSync, 2);
          assert.equal(stored.occurrences.firstPass['def-tache'], 2);
          assert.equal(stored.lastEvent.sequence, 86);

          // Double clic Annuler : une seule étape d’annulation appliquée
          await doubleClick(page, '.qc-btn-undo');
          await waitForFeedback(page, 'Action annulée');
          dom = await getDomState(page);
          expectFields(
            dom,
            {
              controlled: 85,
              formula: '= 77 + 7 + 1',
              conforme: 77,
              retouche: 7,
              rejete: 1,
              occ: '12 sur 8 pièces',
              rate: '90.6 %',
              clock: '09:43',
              sessionCurrent: '86e pièce contrôlée',
              pieceNumber: 'N°86',
              feedback:
                'Action annulée — dernier événement : pièce de session n° 85 — conforme, 09:42 · 1er contrôle',
              feedbackTone: 'neutral',
              undoDisabled: false,
              alert: null,
            },
            'Double clic Annuler',
          );
          stored = await getStoredState(page);
          assert.equal(stored.sessionCount, 85, 'Une seule annulation appliquée');
          assert.equal(stored.pastLength, 1);
          assert.equal(stored.eventsCount, 6, 'Événements conservés dans le journal');
          assert.equal(stored.pendingSync, 2);
        },
      },
      {
        name: 'Interface de sauvegarde : export, fichier refusé, confirmation et restauration après rechargement',
        async run() {
          await fresh();
          await clickRetouche(page);
          await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
          await clickDefectCard(page, 'Tache');
          await setComment(page, 'Contrôle sauvegarde');
          await attachPhoto(page);
          await page.waitFor("Boolean(document.querySelector('.qc-photo-preview img'))");
          await clickValidate(page);
          await waitForFeedback(page, 'n° 85');
          await waitForModalGone(page);

          const readBackupCounts = () =>
            page.evaluate(
              "Array.from(document.querySelectorAll('.qc-backup-counts strong')).map((el) => Number(el.textContent.trim()))",
            );
          const chooseBackupFile = (name, content) =>
            page.evaluate(`(() => {
              const input = document.querySelector('.qc-backup-file-input');
              if (!input) throw new Error('Champ de sauvegarde introuvable');
              const transfer = new DataTransfer();
              transfer.items.add(new File([${JSON.stringify(content)}], ${JSON.stringify(name)}, { type: 'application/json' }));
              input.files = transfer.files;
              input.dispatchEvent(new Event('change', { bubbles: true }));
              return true;
            })()`);

          await clickNavTab(page, 'Ordres');
          await page.waitFor("Boolean(document.querySelector('.qc-orders-list'))");
          await click(page, '.qc-btn-backup');
          await page.waitFor("Boolean(document.querySelector('[data-testid=\"backup-modal\"]'))");
          await page.waitFor("Boolean(document.querySelector('.qc-backup-counts'))");
          assert.deepEqual(await readBackupCounts(), [3, 1, 5, 1, 2, 0], 'Résumé local initial');

          // Export réel depuis l'interface (téléchargement navigateur)
          await click(page, '.qc-backup-export');
          await page.waitFor("Boolean(document.querySelector('[data-testid=\"backup-notice\"].success'))", {
            message: 'Confirmation d’export absente',
          });
          const exportNotice = await page.evaluate(
            "document.querySelector('[data-testid=\"backup-notice\"]').textContent.replace(/\\s+/g, ' ').trim()",
          );
          assert.match(exportNotice, /Sauvegarde téléchargée : alsico-qc-sauvegarde-\d{8}-\d{6}\.json\./);

          // Capture d'une sauvegarde valide de l'état courant pour l'import UI
          await page.evaluate(`(async () => {
            const mod = await import('/src/qc/storage/backupRepository.js');
            window.__qcBackupText = JSON.stringify(await mod.createBackup());
            return true;
          })()`);
          const backupText = await page.evaluate('window.__qcBackupText');
          assert.ok(backupText && backupText.includes('alsico-qc-backup'), 'Sauvegarde de test générée');

          // État local plus récent : doit rester intact tant que la restauration n'est pas confirmée.
          await click(page, '.qc-backup-close');
          await page.waitFor("!document.querySelector('[data-testid=\"backup-modal\"]')");
          await clickNavTab(page, 'Inspection');
          await page.waitFor("Boolean(document.querySelector('.qc-workspace'))");
          await clickConforme(page);
          await waitForFeedback(page, 'n° 86');

          await clickNavTab(page, 'Ordres');
          await page.waitFor("Boolean(document.querySelector('.qc-orders-list'))");
          await click(page, '.qc-btn-backup');
          await page.waitFor("Boolean(document.querySelector('.qc-backup-counts'))");
          assert.deepEqual(await readBackupCounts(), [3, 1, 6, 1, 3, 0], 'Résumé local après action plus récente');

          // Fichier invalide : refus explicite, aucune donnée modifiée.
          await chooseBackupFile('corrompu.json', '{ceci n’est pas une sauvegarde');
          await page.waitFor("Boolean(document.querySelector('[data-testid=\"backup-notice\"].error'))", {
            message: 'Erreur d’import non affichée',
          });
          let notice = await page.evaluate(
            "document.querySelector('[data-testid=\"backup-notice\"]').textContent.replace(/\\s+/g, ' ').trim()",
          );
          assert.match(notice, /Sauvegarde refusée/);
          assert.match(notice, /JSON invalide/);
          assert.match(notice, /données locales n'ont pas été modifiées/);
          assert.equal(
            await page.evaluate("Boolean(document.querySelector('[data-testid=\"backup-confirm\"]'))"),
            false,
            'Aucune confirmation pour un fichier refusé',
          );
          assert.deepEqual(await readBackupCounts(), [3, 1, 6, 1, 3, 0], 'Compteurs inchangés après refus');

          // Fichier valide : confirmation obligatoire, annulation sans écriture.
          await chooseBackupFile('sauvegarde-test.json', backupText);
          await page.waitFor("Boolean(document.querySelector('[data-testid=\"backup-confirm\"]'))", {
            message: 'Panneau de confirmation absent',
          });
          await page.waitFor("Boolean(document.querySelector('.qc-backup-file-input:not([disabled])'))");
          const confirmText = await page.evaluate(
            "document.querySelector('[data-testid=\"backup-confirm\"]').textContent.replace(/\\s+/g, ' ').trim()",
          );
          assert.match(confirmText, /Fichier : sauvegarde-test\.json/);
          assert.match(confirmText, /5 événements · 1 photo · 2 entrées de journal/);
          assert.match(confirmText, /\(6 événements, 1 photo\)/);
          assert.match(confirmText, /remplacées par le contenu de cette sauvegarde/);
          assert.match(confirmText, /irréversible/);
          await click(page, '.qc-backup-cancel-restore');
          await page.waitFor("!document.querySelector('[data-testid=\"backup-confirm\"]')");
          assert.deepEqual(await readBackupCounts(), [3, 1, 6, 1, 3, 0], 'Annulation : données inchangées');
          let storedBefore = await getStoredState(page);
          assert.equal(storedBefore.sessionCount, 86, 'Session locale toujours à 86');
          assert.equal(storedBefore.eventsCount, 6, 'Événements locaux inchangés');

          // Confirmation explicite : restauration puis rechargement complet de l'application.
          await chooseBackupFile('sauvegarde-test.json', backupText);
          await page.waitFor("Boolean(document.querySelector('[data-testid=\"backup-confirm\"]'))");
          await page.waitFor("Boolean(document.querySelector('.qc-backup-file-input:not([disabled])'))");
          await page.evaluate("window.__qcBeforeRestoreMarker = 'present'");
          await click(page, '.qc-backup-confirm-btn');
          await page.waitFor("typeof window.__qcBeforeRestoreMarker === 'undefined'", {
            timeout: 12000,
            message: 'Rechargement après restauration non déclenché',
          });
          await waitAppReady(page);

          const dom = await getDomState(page);
          expectFields(
            dom,
            {
              controlled: 85,
              formula: '= 76 + 8 + 1',
              conforme: 76,
              retouche: 8,
              rejete: 1,
              occ: '13 sur 9 pièces',
              rate: '89.4 %',
              clock: '09:43',
              pieceNumber: 'N°86',
              sessionCurrent: '86e pièce contrôlée',
              undoDisabled: false,
            },
            'État restauré après rechargement',
          );
          let stored = await getStoredState(page);
          assert.equal(stored.sessionCount, 85);
          assert.equal(stored.eventsCount, 5);
          assert.equal(stored.pastLength, 1);
          assert.equal(stored.lastEvent.comment, 'Contrôle sauvegarde');
          assert.equal(stored.lastEvent.photoAttached, true);
          assert.ok(stored.lastEvent.photoId);
          let storedPhotos = await getStoredPhotos(page);
          assert.equal(storedPhotos.length, 1);
          assert.equal(storedPhotos[0].isBlob, true);
          assert.equal(storedPhotos[0].name, 'defaut.png');

          // La photo restaurée reste visible dans l'historique.
          await clickHistoryLink(page);
          await waitForHistory(page);
          await waitStoredPhotoLoaded(page);
          const rows = await getHistory(page);
          assert.equal(rows.length, 5);
          assert.equal(rows[0].sequence, 'N° 85');
          assert.equal(rows[0].hasPhoto, true);
          assert.match(rows[0].photoSrc, /^blob:/);
          assert.match(rows[0].detail, /Commentaire : Contrôle sauvegarde/);
        },
      },
    ];

    const summary = await runCases('Persistance, rechargement et reprise sur erreur', cases, { base });
    return summary;
  } finally {
    await page.close();
  }
}
