import assert from 'node:assert/strict';
import { launchBrowser } from '../lib/cdp.mjs';
import { runCases } from '../lib/runner.mjs';
import {
  gotoApp,
  getDomState,
  getDraftState,
  getHistory,
  getHistorySummary,
  getStoredState,
  getStoredPhotos,
  click,
  clickText,
  clickAriaLabel,
  clickDefectCard,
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
  clickRejectBack,
  clickMode,
  clickNavTab,
  waitForFeedback,
  waitForHistory,
  waitForModalGone,
  installSavingObserver,
  getSavingObserved,
  pressEscape,
} from '../lib/app.mjs';

const BASELINE = {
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
  modeChip: false,
  alert: null,
  modal: null,
  progressValue: '84 / 120',
  progressFoot: '36 pièces restantes à produire',
};

function expectBaseline(dom, overrides = {}) {
  for (const [key, value] of Object.entries({ ...BASELINE, ...overrides })) {
    assert.deepEqual(dom[key], value, `État de base — ${key}`);
  }
}

const UNDO_FEEDBACK =
  'Action annulée — dernier événement : pièce de session n° 84 — conforme, 09:41 · 1er contrôle';

function expectFirstPassUnchanged(dom) {
  assert.equal(dom.controlled, 84);
  assert.equal(dom.formula, '= 76 + 7 + 1');
  assert.equal(dom.occ, '12 sur 8 pièces');
  assert.equal(dom.rate, '90.5 %');
  assert.equal(dom.modeChip, false);
  assert.equal(dom.progressValue, '84 / 120');
  assert.equal(dom.progressFoot, '36 pièces restantes à produire');
  assert.equal(dom.clock, '09:43');
  assert.equal(dom.sessionCurrent, '86e pièce contrôlée');
}

function expectSavingBeforeSuccess(observed, label) {
  assert.ok(observed.length > 0, `${label} : état d'enregistrement observé`);
  const hits = observed.map((entry) => entry.hits).join('|');
  assert.match(hits, /saving|busy|disabled/, `${label} : indicateur d'enregistrement visible`);
  for (const entry of observed) {
    assert.ok(
      !entry.feedback.includes('n° 85'),
      `${label} : aucune confirmation de succès pendant l'enregistrement (${entry.feedback})`,
    );
  }
}

export async function runInteractionSuite({ base }) {
  const page = await launchBrowser({ width: 1280, height: 800 });
  const fresh = () => gotoApp(page, base);

  try {
    const cases = [
      {
        name: 'Démarrage : données de démonstration et contexte de l’ordre',
        async run() {
          await fresh();
          const dom = await getDomState(page);
          expectBaseline(dom);
          assert.equal(dom.counterCount, 1);
          assert.equal(dom.modeActive, '1er contrôle');
          assert.equal(dom.progressNow, '84');
          assert.equal(dom.progressMax, '120');
          assert.equal(dom.syncLabel, 'Données locales');
          assert.match(dom.syncTitle, /Données enregistrées sur cet appareil/);
          assert.match(dom.syncTitle, /synchronisation externe non configurée/);
          assert.match(dom.syncAria, /synchronisation externe non configurée/);
          assert.match(dom.footer, /OF-2026-45821 · Données enregistrées sur cet appareil — synchronisation externe non configurée/);
          assert.match(dom.footer, /Version 1\.6\.0 · hors ligne/);

          const header = await page.evaluate(`(() => ({
            title: document.querySelector('.qc-order-title')?.textContent.trim(),
            sub: document.querySelector('.qc-order-sub')?.textContent.replace(/\\s+/g, ' ').trim(),
            metas: Array.from(document.querySelectorAll('.qc-meta-value')).map((el) => el.textContent.trim()),
            zones: Array.from(document.querySelectorAll('.qc-zone-pill')).map((el) => el.textContent.trim()),
          }))()`);
          assert.equal(header.title, 'Blouson de travail MEWA');
          assert.match(header.sub, /BL-MEWA-240-NV/);
          assert.match(header.sub, /120 pièces planifiées/);
          assert.deepEqual(header.metas, [
            'OF-2026-45821',
            'Chaîne 03',
            'OP-2148',
            'Sonia Ben Ali',
            '12 mai 2026',
          ]);
          assert.deepEqual(header.zones, ['Fermeture', 'Poches', 'Poche poitrine', 'Ourlet']);

          const stored = await getStoredState(page);
          assert.equal(stored.sessionCount, 84);
          assert.equal(stored.eventsCount, 4);
          assert.equal(stored.pendingSync, 0);
          assert.equal(stored.pastLength, 0);
          assert.ok(stored.eventSync.every((event) => event.syncStatus === 'not-applicable'));
        },
      },
      {
        name: 'Conforme : enregistrement après transaction, feedback puis annulation',
        async run() {
          await fresh();
          await installSavingObserver(page);
          await clickConforme(page);
          await waitForFeedback(page, 'n° 85');

          const dom = await getDomState(page);
          assert.equal(dom.controlled, 85);
          assert.equal(dom.formula, '= 77 + 7 + 1');
          assert.equal(dom.conforme, 77);
          assert.equal(dom.retouche, 7);
          assert.equal(dom.rejete, 1);
          assert.equal(dom.occ, '12 sur 8 pièces');
          assert.equal(dom.rate, '90.6 %');
          assert.equal(dom.clock, '09:43');
          assert.equal(dom.sessionCurrent, '86e pièce contrôlée');
          assert.equal(dom.pieceNumber, 'N°86');
          assert.equal(
            dom.feedback,
            'Dernière action : pièce de session n° 85 — conforme, 09:42 · 1er contrôle',
          );
          assert.equal(dom.feedbackTone, 'conforme');
          assert.equal(dom.undoDisabled, false);
          assert.equal(dom.progressValue, '85 / 120');
          assert.equal(dom.progressFoot, '35 pièces restantes à produire');
          assert.equal(dom.alert, null);

          const observed = await getSavingObserved(page);
          assert.ok(observed.length > 0, 'État d’enregistrement observé');
          assert.match(
            observed.map((entry) => entry.hits).join('|'),
            /conforme-saving|actions-disabled/,
          );
          for (const entry of observed) {
            assert.ok(
              !entry.feedback.includes('n° 85'),
              'Aucune confirmation de succès avant la fin de la transaction',
            );
          }

          const stored = await getStoredState(page);
          assert.equal(stored.sessionCount, 85);
          assert.equal(stored.eventsCount, 5);
          assert.equal(stored.pendingSync, 1);
          assert.equal(stored.pastLength, 1);
          assert.equal(stored.revision, 1);
          assert.deepEqual(stored.lastEvent.defectIds, []);
          assert.equal(stored.lastEvent.outcome, 'conforme');
          assert.equal(stored.lastEvent.time, '09:42');
          assert.equal(stored.lastEvent.syncStatus, 'pending');
          assert.equal(stored.lastEvent.origin, 'inspector');

          await clickUndo(page);
          await waitForFeedback(page, 'Action annulée');
          const undone = await getDomState(page);
          expectBaseline(undone, { feedback: UNDO_FEEDBACK, feedbackTone: 'neutral' });
          assert.equal(undone.undoDisabled, true);

          const storedAfterUndo = await getStoredState(page);
          assert.equal(storedAfterUndo.sessionCount, 84);
          assert.equal(storedAfterUndo.clock, '09:42');
          assert.equal(storedAfterUndo.pastLength, 0);
          assert.equal(storedAfterUndo.eventsCount, 5, 'Événement conservé (journal append-only)');
          assert.deepEqual(storedAfterUndo.eventIds, stored.eventIds);
          assert.equal(storedAfterUndo.revision, 2);
        },
      },
      {
        name: 'Retouche : multi-défauts, localisation optionnelle, commentaire, photo et annulation',
        async run() {
          await fresh();
          await clickRetouche(page);
          await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
          let draft = await getDraftState(page);
          assert.equal(draft.modal, 'defects');
          assert.match(draft.defectModalClass, /retouche/);
          assert.deepEqual(draft.selectedCards, []);
          assert.deepEqual(draft.chips, []);
          assert.deepEqual(draft.locationChips, []);
          assert.equal(draft.pins, 0);
          assert.equal(draft.validateDisabled, true);
          assert.equal(draft.validateLabel, 'Valider la retouche');
          assert.equal(draft.photoPreview, false);
          assert.deepEqual(draft.defectLabels, [
            'Points cassés',
            'Points sautés',
            'Arrêt',
            'Ourlet',
            'Couture mal faite / mal achevée',
            'Fourrure sur la couture',
            'Tache',
            "Trace d'aiguille",
            'Fil non coupé',
            'Autre',
          ]);
          assert.deepEqual(draft.categoryLabels, ['Toutes', 'Coutures', 'Aspect', 'Ourlet', 'Finitions', 'Divers']);

          await clickText(page, '.qc-zone-item', 'Ourlet');
          draft = await getDraftState(page);
          assert.deepEqual(draft.defectLabels, ['Ourlet']);
          assert.equal(draft.activeCategory, 'Ourlet');
          assert.deepEqual(draft.chips, [], 'Aucune localisation attribuée automatiquement');
          await clickText(page, '.qc-zone-item', 'Toutes');
          draft = await getDraftState(page);
          assert.equal(draft.defectLabels.length, 10);

          await clickDefectCard(page, 'Points cassés');
          await clickDefectCard(page, 'Tache');
          draft = await getDraftState(page);
          assert.deepEqual(draft.selectedCards, ['Points cassés', 'Tache']);
          assert.deepEqual(draft.chips, ['Points cassés', 'Tache']);
          assert.equal(draft.validateDisabled, false);

          await clickAriaLabel(page, 'Retirer Tache');
          draft = await getDraftState(page);
          assert.deepEqual(draft.chips, ['Points cassés']);
          await clickDefectCard(page, 'Tache');
          draft = await getDraftState(page);
          assert.deepEqual(draft.chips, ['Points cassés', 'Tache']);

          await clickAriaLabel(page, 'Ajouter le repère Ourlet');
          draft = await getDraftState(page);
          assert.deepEqual(draft.locationChips, ['Retirer le repère Ourlet']);
          assert.equal(draft.pins, 0, 'Aucun repère dessiné sans coordonnées vérifiées');
          await clickAriaLabel(page, 'Ajouter le repère Col');
          draft = await getDraftState(page);
          assert.deepEqual(draft.locationChips, ['Retirer le repère Col', 'Retirer le repère Ourlet']);
          assert.equal(draft.pins, 0, 'Aucun repère dessiné sans coordonnées vérifiées');
          await clickAriaLabel(page, 'Retirer le repère Ourlet');
          draft = await getDraftState(page);
          assert.deepEqual(draft.locationChips, ['Retirer le repère Col']);
          assert.equal(draft.pins, 0, 'Aucun repère dessiné sans coordonnées vérifiées');

          await setComment(page, 'Fermeture à reprendre');
          await attachPhoto(page);
          await page.waitFor("Boolean(document.querySelector('.qc-photo-preview img'))");
          draft = await getDraftState(page);
          assert.equal(draft.photoPreview, true);
          assert.match(draft.photoPreviewSrc, /^blob:/);
          assert.equal(draft.photoName, 'defaut.png');
          assert.equal(draft.comment, 'Fermeture à reprendre');

          await click(page, '.qc-foot-right .qc-btn-cancel');
          await waitForModalGone(page);
          expectBaseline(await getDomState(page));
          const storedBeforeValidate = await getStoredState(page);
          assert.equal(storedBeforeValidate.sessionCount, 84);
          assert.equal(storedBeforeValidate.eventsCount, 4);

          // Enregistrement réel de la retouche
          await clickRetouche(page);
          await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
          await clickDefectCard(page, 'Points cassés');
          await clickDefectCard(page, 'Tache');
          await clickAriaLabel(page, 'Ajouter le repère Ourlet');
          await setComment(page, 'Fermeture à reprendre');
          await attachPhoto(page);
          await page.waitFor("Boolean(document.querySelector('.qc-photo-preview img'))");
          await installSavingObserver(page);
          await clickValidate(page);
          await waitForFeedback(page, 'n° 85');
          await waitForModalGone(page);

          const dom = await getDomState(page);
          assert.equal(dom.controlled, 85);
          assert.equal(dom.formula, '= 76 + 8 + 1');
          assert.equal(dom.retouche, 8);
          assert.equal(dom.rejete, 1);
          assert.equal(dom.occ, '14 sur 9 pièces');
          assert.equal(dom.rate, '89.4 %');
          assert.equal(dom.clock, '09:43');
          assert.equal(dom.sessionCurrent, '86e pièce contrôlée');
          assert.equal(
            dom.feedback,
            'Dernière action : pièce de session n° 85 — retouche (2 défauts), 09:42 · 1er contrôle',
          );
          assert.equal(dom.feedbackTone, 'retouche');
          assert.equal(dom.undoDisabled, false);
          assert.equal(dom.alert, null);

          expectSavingBeforeSuccess(await getSavingObserved(page), 'Retouche');
          const modalObserved = await getSavingObserved(page);
          assert.match(modalObserved.map((entry) => entry.hits).join('|'), /modal-busy|validate-saving/);

          const stored = await getStoredState(page);
          assert.equal(stored.sessionCount, 85);
          assert.equal(stored.eventsCount, 5);
          assert.equal(stored.pendingSync, 1);
          assert.deepEqual(stored.lastEvent.defectIds, ['def-points-casses', 'def-tache']);
          assert.deepEqual(stored.lastEvent.locationIds, ['ourlet']);
          assert.equal(stored.lastEvent.comment, 'Fermeture à reprendre');
          assert.equal(stored.lastEvent.photoAttached, true);
          assert.ok(stored.lastEvent.photoId, 'Identifiant photo persisté');
          assert.equal(stored.occurrences.firstPass['def-points-casses'], 4);
          assert.equal(stored.occurrences.firstPass['def-tache'], 2);
          const photos = await getStoredPhotos(page);
          assert.equal(photos.length, 1);
          assert.equal(photos[0].name, 'defaut.png');
          assert.equal(photos[0].type, 'image/png');
          assert.equal(photos[0].isBlob, true);

          await clickHistoryLink(page);
          await waitForHistory(page);
          const summary = await getHistorySummary(page);
          assert.equal(summary.title, 'OF-2026-45821 · Blouson de travail MEWA');
          assert.equal(
            summary.sub,
            '5 événements enregistrés · recontrôles conservés séparément des premiers contrôles',
          );
          await page.waitFor(
            "(() => { const img = document.querySelector('.qc-history-photo'); return Boolean(img && img.complete && img.naturalWidth > 0); })()",
            { message: 'Miniature de la photo stockée non chargée' },
          );
          const rows = await getHistory(page);
          assert.equal(rows.length, 5);
          assert.equal(rows[0].time, '09:42');
          assert.equal(rows[0].sequence, 'N° 85');
          assert.equal(rows[0].mode, '1er contrôle');
          assert.equal(rows[0].outcome, 'Retouche');
          assert.equal(
            rows[0].detail,
            'Points cassés, Tache · Commentaire : Fermeture à reprendre · Photo jointe',
          );
          assert.equal(rows[0].hasPhoto, true);
          assert.match(rows[0].photoSrc, /^blob:/);
          assert.ok(rows[0].photoWidth > 0);
          assert.equal(rows[0].photoAlt, 'Photo jointe — pièce n° 85');
          assert.equal(rows[0].photoDataId, 'stored-photo');
          assert.deepEqual(rows.slice(1).map((row) => [row.time, row.sequence, row.outcome, row.detail]), [
            ['09:41', 'N° 84', 'Conforme', '—'],
            ['09:38', 'N° 83', 'Retouche', 'Ourlet, Fil non coupé'],
            ['09:35', 'N° 82', 'Rejeté', 'Tache'],
            ['09:33', 'N° 81', 'Conforme', '—'],
          ]);

          await clickBack(page);
          await page.waitFor("Boolean(document.querySelector('.qc-workspace'))");
          assert.equal((await getDomState(page)).retouche, 8);

          await clickUndo(page);
          await waitForFeedback(page, 'Action annulée');
          const undone = await getDomState(page);
          expectBaseline(undone, { feedback: UNDO_FEEDBACK, feedbackTone: 'neutral' });
          const storedAfterUndo = await getStoredState(page);
          assert.equal(storedAfterUndo.sessionCount, 84);
          assert.equal(storedAfterUndo.eventsCount, 5, 'Événement et photo conservés après annulation');
          assert.equal(storedAfterUndo.pastLength, 0);
          assert.equal((await getStoredPhotos(page)).length, 1);

          await clickHistoryLink(page);
          await waitForHistory(page);
          const rowsAfterUndo = await getHistory(page);
          assert.equal(rowsAfterUndo.length, 4, 'Historique de session restauré après annulation');
          assert.equal(rowsAfterUndo.some((row) => row.hasPhoto), false);
        },
      },
      {
        name: 'Rejeté : confirmation explicite, retour sans perte, enregistrement puis annulation',
        async run() {
          await fresh();
          await clickRejete(page);
          await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
          let draft = await getDraftState(page);
          assert.match(draft.defectModalClass, /rejete/);
          assert.equal(draft.validateLabel, 'Continuer vers le rejet');
          assert.equal(draft.validateDisabled, true);

          await clickDefectCard(page, 'Couture mal faite / mal achevée');
          await clickDefectCard(page, 'Tache');
          await setComment(page, 'Couture à reprendre impossible');
          await attachPhoto(page);
          await page.waitFor("Boolean(document.querySelector('.qc-photo-preview img'))");
          await clickValidate(page);
          await page.waitFor("Boolean(document.querySelector('.qc-reject-modal'))");
          draft = await getDraftState(page);
          assert.equal(draft.modal, 'reject');
          assert.equal(draft.rejectTitle, 'Confirmer le rejet — Pièce N° 85');
          assert.deepEqual(draft.rejectItems, ['Couture mal faite / mal achevée', 'Tache']);
          assert.ok(draft.rejectExtra.includes('Commentaire : Couture à reprendre impossible'));
          assert.ok(draft.rejectExtra.includes('Photo jointe'));
          assert.equal(draft.rejectPhoto, true);
          assert.equal(draft.confirmLabel, 'Confirmer le rejet définitif');
          assert.equal(draft.confirmDisabled, false);
          assert.match(draft.rejectContext, /OF-2026-45821/);
          assert.match(draft.rejectContext, /BL-MEWA-240-NV/);
          assert.match(draft.rejectContext, /Pièce N° 85/);
          assert.match(draft.rejectContext, /1er contrôle/);

          // Rien n'est enregistré avant la confirmation explicite
          expectBaseline(await getDomState(page), { modal: 'reject' });
          let stored = await getStoredState(page);
          assert.equal(stored.sessionCount, 84);
          assert.equal(stored.eventsCount, 4);
          assert.equal(stored.pastLength, 0);

          await clickRejectBack(page);
          await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
          draft = await getDraftState(page);
          assert.deepEqual(draft.chips, ['Couture mal faite / mal achevée', 'Tache']);
          assert.equal(draft.comment, 'Couture à reprendre impossible');
          assert.equal(draft.photoPreview, true);
          assert.equal(draft.validateLabel, 'Continuer vers le rejet');

          // Échap sur la confirmation revient aux défauts sans perdre la saisie
          await clickValidate(page);
          await page.waitFor("Boolean(document.querySelector('.qc-reject-modal'))");
          await pressEscape(page);
          await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
          draft = await getDraftState(page);
          assert.deepEqual(draft.chips, ['Couture mal faite / mal achevée', 'Tache']);
          assert.equal(draft.comment, 'Couture à reprendre impossible');
          assert.equal(draft.photoPreview, true);

          await clickValidate(page);
          await page.waitFor("Boolean(document.querySelector('.qc-reject-modal'))");
          await installSavingObserver(page);
          await clickConfirmReject(page);
          await waitForFeedback(page, 'n° 85');
          await waitForModalGone(page);

          const dom = await getDomState(page);
          assert.equal(dom.controlled, 85);
          assert.equal(dom.formula, '= 76 + 7 + 2');
          assert.equal(dom.conforme, 76);
          assert.equal(dom.retouche, 7);
          assert.equal(dom.rejete, 2);
          assert.equal(dom.occ, '14 sur 9 pièces');
          assert.equal(dom.rate, '89.4 %');
          assert.equal(dom.clock, '09:43');
          assert.equal(
            dom.feedback,
            'Dernière action : pièce de session n° 85 — rejeté (2 défauts), 09:42 · 1er contrôle',
          );
          assert.equal(dom.feedbackTone, 'rejete');
          assert.equal(dom.undoDisabled, false);
          assert.equal(dom.alert, null);

          expectSavingBeforeSuccess(await getSavingObserved(page), 'Rejet');
          assert.match(
            (await getSavingObserved(page)).map((entry) => entry.hits).join('|'),
            /confirm-saving|modal-busy/,
          );

          stored = await getStoredState(page);
          assert.equal(stored.sessionCount, 85);
          assert.equal(stored.eventsCount, 5);
          assert.equal(stored.pendingSync, 1);
          assert.deepEqual(stored.lastEvent.defectIds, ['def-couture-mal-faite', 'def-tache']);
          assert.equal(stored.lastEvent.comment, 'Couture à reprendre impossible');
          assert.equal(stored.lastEvent.photoAttached, true);
          assert.equal(stored.lastEvent.outcome, 'rejete');
          assert.equal((await getStoredPhotos(page)).length, 1);

          await clickHistoryLink(page);
          await waitForHistory(page);
          await page.waitFor(
            "(() => { const img = document.querySelector('.qc-history-photo'); return Boolean(img && img.complete && img.naturalWidth > 0); })()",
            { message: 'Photo du rejet non chargée' },
          );
          const rows = await getHistory(page);
          assert.equal(rows.length, 5);
          assert.equal(rows[0].sequence, 'N° 85');
          assert.equal(rows[0].outcome, 'Rejeté');
          assert.equal(
            rows[0].detail,
            'Couture mal faite / mal achevée, Tache · Commentaire : Couture à reprendre impossible · Photo jointe',
          );
          assert.equal(rows[0].hasPhoto, true);

          await clickBack(page);
          await page.waitFor("Boolean(document.querySelector('.qc-workspace'))");
          await clickUndo(page);
          await waitForFeedback(page, 'Action annulée');
          const undone = await getDomState(page);
          expectBaseline(undone, { feedback: UNDO_FEEDBACK, feedbackTone: 'neutral' });
          const storedAfterUndo = await getStoredState(page);
          assert.equal(storedAfterUndo.sessionCount, 84);
          assert.equal(storedAfterUndo.eventsCount, 5);
          assert.equal(storedAfterUndo.pastLength, 0);
        },
      },
      {
        name: 'Recontrôle : compteurs isolés du premier contrôle et annulation',
        async run() {
          await fresh();
          await clickMode(page, 'Recontrôle');
          let dom = await getDomState(page);
          assert.equal(dom.controlled, 0);
          assert.equal(dom.formula, '= 0 + 0 + 0');
          assert.equal(dom.conforme, 0);
          assert.equal(dom.retouche, 0);
          assert.equal(dom.rejete, 0);
          assert.equal(dom.occ, '0 sur 0 pièce');
          assert.equal(dom.rate, '—');
          assert.equal(dom.modeChip, true);
          assert.equal(dom.modeActive, 'Recontrôle');
          assert.equal(dom.undoDisabled, true);
          assert.equal(dom.progressValue, '84 / 120');
          assert.equal(dom.progressFoot, '36 pièces restantes à produire');

          await clickConforme(page);
          await waitForFeedback(page, 'n° 85');
          dom = await getDomState(page);
          assert.equal(dom.controlled, 1);
          assert.equal(dom.formula, '= 1 + 0 + 0');
          assert.equal(dom.occ, '0 sur 0 pièce');
          assert.equal(dom.rate, '100.0 %');
          assert.equal(dom.clock, '09:43');
          assert.equal(
            dom.feedback,
            'Dernière action : pièce de session n° 85 — conforme, 09:42 · Recontrôle',
          );
          assert.equal(dom.feedbackTone, 'conforme');
          assert.equal(dom.undoDisabled, false);
          assert.equal(dom.modeChip, true);

          let stored = await getStoredState(page);
          assert.deepEqual(stored.counts.firstPass, { conforme: 76, retouche: 7, rejete: 1 });
          assert.deepEqual(stored.counts.reinspection, { conforme: 1, retouche: 0, rejete: 0 });
          assert.equal(stored.occurrences.firstPass['def-points-casses'], 3);
          assert.deepEqual(stored.occurrences.reinspection, {});
          assert.equal(stored.lastEvent.mode, 'reinspection');

          await clickMode(page, '1er contrôle');
          dom = await getDomState(page);
          expectFirstPassUnchanged(dom);

          await clickMode(page, 'Recontrôle');
          dom = await getDomState(page);
          assert.equal(dom.controlled, 1);
          assert.equal(dom.rate, '100.0 %');

          await clickUndo(page);
          await waitForFeedback(page, 'Action annulée');
          dom = await getDomState(page);
          assert.equal(dom.controlled, 0);
          assert.equal(dom.formula, '= 0 + 0 + 0');
          assert.equal(dom.occ, '0 sur 0 pièce');
          assert.equal(dom.rate, '—');
          assert.equal(dom.undoDisabled, true);
          assert.equal(dom.modeChip, true);
          stored = await getStoredState(page);
          assert.deepEqual(stored.counts.firstPass, { conforme: 76, retouche: 7, rejete: 1 });
          assert.deepEqual(stored.counts.reinspection, { conforme: 0, retouche: 0, rejete: 0 });

          // Retouche en recontrôle : occurrences isolées du premier contrôle
          await clickRetouche(page);
          await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
          await clickDefectCard(page, 'Points sautés');
          await clickValidate(page);
          await waitForFeedback(page, 'n° 85');
          await waitForModalGone(page);
          dom = await getDomState(page);
          assert.equal(dom.controlled, 1);
          assert.equal(dom.formula, '= 0 + 1 + 0');
          assert.equal(dom.occ, '1 sur 1 pièce');
          assert.equal(dom.rate, '0.0 %');
          assert.equal(
            dom.feedback,
            'Dernière action : pièce de session n° 85 — retouche (1 défaut), 09:42 · Recontrôle',
          );
          assert.equal(dom.feedbackTone, 'retouche');
          assert.equal(dom.modeChip, true);

          stored = await getStoredState(page);
          assert.deepEqual(stored.counts.firstPass, { conforme: 76, retouche: 7, rejete: 1 });
          assert.deepEqual(stored.counts.reinspection, { conforme: 0, retouche: 1, rejete: 0 });
          assert.deepEqual(stored.occurrences.reinspection, { 'def-points-sautes': 1 });
          assert.equal(stored.occurrences.firstPass['def-points-sautes'], undefined);
          assert.equal(stored.occurrences.firstPass['def-points-casses'], 3);

          await clickHistoryLink(page);
          await waitForHistory(page);
          const rows = await getHistory(page);
          assert.equal(rows.length, 5);
          assert.equal(rows[0].mode, 'Recontrôle');
          assert.equal(rows[0].outcome, 'Retouche');
          assert.equal(rows[0].detail, 'Points sautés');

          await clickBack(page);
          await page.waitFor("Boolean(document.querySelector('.qc-workspace'))");
          await clickMode(page, '1er contrôle');
          dom = await getDomState(page);
          expectFirstPassUnchanged(dom);

          await clickMode(page, 'Recontrôle');
          await clickUndo(page);
          await waitForFeedback(page, 'Action annulée');
          dom = await getDomState(page);
          assert.equal(dom.controlled, 0);
          assert.equal(dom.formula, '= 0 + 0 + 0');
          assert.equal(dom.occ, '0 sur 0 pièce');
          assert.equal(dom.rate, '—');
          stored = await getStoredState(page);
          assert.deepEqual(stored.counts.firstPass, { conforme: 76, retouche: 7, rejete: 1 });
          assert.deepEqual(stored.counts.reinspection, { conforme: 0, retouche: 0, rejete: 0 });
          assert.deepEqual(stored.occurrences.reinspection, {});
          assert.equal(stored.eventsCount, 6, 'Événements de recontrôle conservés dans le journal');
        },
      },
      {
        name: 'Navigation : ordres, historique et retours',
        async run() {
          await fresh();
          await clickNavTab(page, 'Ordres');
          await page.waitFor("Boolean(document.querySelector('.qc-orders-list'))");
          const orders = await page.evaluate(`(() => ({
            title: document.querySelector('.qc-page-title')?.textContent.trim(),
            sub: document.querySelector('.qc-page-sub')?.textContent.replace(/\\s+/g, ' ').trim(),
            cards: Array.from(document.querySelectorAll('.qc-order-card')).map((card) => ({
              active: card.classList.contains('active'),
              ref: card.querySelector('.qc-order-card-ref')?.textContent.trim(),
              title: card.querySelector('.qc-order-card-title')?.textContent.trim(),
              status: card.querySelector('.qc-order-status')?.textContent.trim(),
              meta: Array.from(card.querySelectorAll('.qc-order-card-meta dd')).map((el) => el.textContent.trim()),
            })),
          }))()`);
          assert.equal(orders.title, 'Ordres de la chaîne');
          assert.equal(
            orders.sub,
            'Ordres enregistrés localement sur cet appareil · saisie manuelle, Divatex non connecté',
          );
          assert.equal(orders.cards.length, 3);
          assert.deepEqual(
            orders.cards.map((card) => [card.ref, card.title, card.status, card.active]),
            [
              ['BL-MEWA-240-NV', 'Blouson de travail MEWA', 'Actif', true],
              ['PA-SCAN-118-GR', 'Pantalon technique Scania', 'Planifié', false],
              ['VE-ALS-305-BL', 'Veste haute visibilité', 'Planifié', false],
            ],
          );
          assert.deepEqual(orders.cards[0].meta, [
            'OF-2026-45821',
            'Chaîne 03',
            'OP-2148',
            '12 mai 2026',
            '120 pièces',
            'Non associée',
          ]);
          await clickBack(page);
          await page.waitFor("Boolean(document.querySelector('.qc-workspace'))");
          expectBaseline(await getDomState(page));

          await clickNavTab(page, 'Historique');
          await waitForHistory(page);
          const summary = await getHistorySummary(page);
          assert.equal(
            summary.sub,
            '4 événements enregistrés · recontrôles conservés séparément des premiers contrôles',
          );
          assert.equal(summary.rows, 4);
          const rows = await getHistory(page);
          assert.deepEqual(rows.map((row) => [row.time, row.sequence, row.mode, row.outcome, row.detail]), [
            ['09:41', 'N° 84', '1er contrôle', 'Conforme', '—'],
            ['09:38', 'N° 83', '1er contrôle', 'Retouche', 'Ourlet, Fil non coupé'],
            ['09:35', 'N° 82', '1er contrôle', 'Rejeté', 'Tache'],
            ['09:33', 'N° 81', '1er contrôle', 'Conforme', '—'],
          ]);
          assert.equal(rows.every((row) => !row.hasPhoto), true);
          await clickBack(page);
          await page.waitFor("Boolean(document.querySelector('.qc-workspace'))");

          await clickHistoryLink(page);
          await waitForHistory(page);
          await clickNavTab(page, 'Inspection');
          await page.waitFor("Boolean(document.querySelector('.qc-workspace'))");
          expectBaseline(await getDomState(page));

          await clickNavTab(page, 'Ordres');
          await page.waitFor("Boolean(document.querySelector('.qc-orders-list'))");
          await clickNavTab(page, 'Inspection');
          await page.waitFor("Boolean(document.querySelector('.qc-workspace'))");
          expectBaseline(await getDomState(page));
        },
      },
      {
        name: 'Paramètres d’aperçu : modales, localisations et vues après chargement asynchrone',
        async run() {
          await gotoApp(page, base, '?modal=retouche&loc=col,ourlet');
          await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
          let draft = await getDraftState(page);
          assert.equal(draft.modal, 'defects');
          assert.deepEqual(draft.selectedCards, ['Points cassés', 'Tache']);
          assert.deepEqual(draft.chips, ['Points cassés', 'Tache']);
          assert.deepEqual(draft.locationChips, ['Retirer le repère Col', 'Retirer le repère Ourlet']);
          assert.equal(draft.pins, 0, 'Aucun repère dessiné sans coordonnées vérifiées');
          await click(page, '.qc-foot-right .qc-btn-cancel');
          await waitForModalGone(page);
          expectBaseline(await getDomState(page));

          await gotoApp(page, base, '?modal=rejete');
          await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
          draft = await getDraftState(page);
          assert.equal(draft.modal, 'defects');
          assert.match(draft.defectModalClass, /rejete/);
          assert.deepEqual(draft.chips, ['Couture mal faite / mal achevée', 'Tache']);
          assert.equal(draft.validateLabel, 'Continuer vers le rejet');

          await gotoApp(page, base, '?modal=reject-confirm');
          await page.waitFor("Boolean(document.querySelector('.qc-reject-modal'))");
          draft = await getDraftState(page);
          assert.equal(draft.modal, 'reject');
          assert.equal(draft.rejectTitle, 'Confirmer le rejet — Pièce N° 85');
          assert.deepEqual(draft.rejectItems, ['Couture mal faite / mal achevée', 'Tache']);

          await gotoApp(page, base, '?view=orders');
          await page.waitFor("Boolean(document.querySelector('.qc-orders-list'))");
          assert.equal(await page.evaluate("document.querySelectorAll('.qc-order-card').length"), 3);

          await gotoApp(page, base, '?view=history');
          await waitForHistory(page);
          assert.equal((await getHistory(page)).length, 4);

          await gotoApp(page, base, '?loc=inconnu');
          await page.waitFor("Boolean(document.querySelector('.qc-workspace'))");
          assert.equal((await getDomState(page)).modal, null);
          await clickRetouche(page);
          await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
          draft = await getDraftState(page);
          assert.deepEqual(draft.locationChips, [], 'Localisation invalide ignorée');
          assert.equal(draft.pins, 0);
        },
      },
      {
        name: 'Synchronisation : statut local sincère, aucune fausse synchro',
        async run() {
          await fresh();
          let dom = await getDomState(page);
          assert.equal(dom.syncLabel, 'Données locales');
          assert.match(dom.syncTitle, /Données enregistrées sur cet appareil — synchronisation externe non configurée/);
          assert.match(dom.syncAria, /synchronisation externe non configurée/);
          assert.match(dom.footer, /Données enregistrées sur cet appareil — synchronisation externe non configurée/);

          await clickConforme(page);
          await waitForFeedback(page, 'n° 85');
          dom = await getDomState(page);
          assert.equal(dom.syncLabel, 'Données locales', 'Aucun compteur de synchronisation affiché');
          assert.ok(!/synchron/i.test(dom.feedback), 'Le feedback ne prétend pas synchroniser');

          const stored = await getStoredState(page);
          assert.equal(stored.pendingSync, 1);
          assert.equal(stored.lastEvent.syncStatus, 'pending');
          assert.equal(stored.lastEvent.syncAttempts, 0);
          assert.equal(stored.lastEvent.syncError, null);
          assert.ok(
            stored.eventSync.slice(0, -1).every((event) => event.syncStatus === 'not-applicable'),
            'Événements de démarrage non concernés par la synchronisation',
          );
          assert.deepEqual(
            stored.eventSync.slice(0, -1).map((event) => event.origin),
            ['demo-seed', 'demo-seed', 'demo-seed', 'demo-seed'],
          );

          await clickNavTab(page, 'Ordres');
          await page.waitFor("Boolean(document.querySelector('.qc-orders-list'))");
          const sub = await page.evaluate("document.querySelector('.qc-page-sub')?.textContent.replace(/\\s+/g, ' ').trim()");
          assert.equal(
            sub,
            'Ordres enregistrés localement sur cet appareil · saisie manuelle, Divatex non connecté',
          );
        },
      },
      {
        name: 'Sémantique visuelle : accents RETOUCHE (ambre) et REJETÉ (rouge)',
        async run() {
          await fresh();
          const colors = () =>
            page.evaluate(`(() => {
              const style = (selector, prop) => {
                const el = document.querySelector(selector);
                return el ? getComputedStyle(el)[prop] : null;
              };
              return {
                eyebrow: style('.qc-modal-eyebrow', 'color'),
                check: style('.qc-defect-card.selected .qc-defect-check', 'backgroundColor'),
                validate: style('.qc-btn-validate', 'backgroundColor'),
                location: style('.qc-location-chip.selected', 'borderColor'),
              };
            })()`);

          await clickRetouche(page);
          await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
          await clickDefectCard(page, 'Points cassés');
          await clickAriaLabel(page, 'Ajouter le repère Col');
          await page.waitFor(
            "(getComputedStyle(document.querySelector('.qc-defect-card.selected .qc-defect-check')).backgroundColor === 'rgb(180, 83, 9)' && getComputedStyle(document.querySelector('.qc-location-chip.selected')).borderColor === 'rgb(180, 83, 9)')",
            { message: 'Transition de couleur ambre non terminée' },
          );
          const amber = await colors();
          assert.equal(amber.eyebrow, 'rgb(180, 83, 9)');
          assert.equal(amber.check, 'rgb(180, 83, 9)');
          assert.equal(amber.validate, 'rgb(180, 83, 9)');
          assert.equal(amber.location, 'rgb(180, 83, 9)');
          await click(page, '.qc-foot-right .qc-btn-cancel');
          await waitForModalGone(page);

          await clickRejete(page);
          await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
          await clickDefectCard(page, 'Tache');
          await clickAriaLabel(page, 'Ajouter le repère Col');
          await page.waitFor(
            "(getComputedStyle(document.querySelector('.qc-defect-card.selected .qc-defect-check')).backgroundColor === 'rgb(184, 50, 43)' && getComputedStyle(document.querySelector('.qc-location-chip.selected')).borderColor === 'rgb(184, 50, 43)')",
            { message: 'Transition de couleur rouge non terminée' },
          );
          const red = await colors();
          assert.equal(red.eyebrow, 'rgb(184, 50, 43)');
          assert.equal(red.check, 'rgb(184, 50, 43)');
          assert.equal(red.validate, 'rgb(184, 50, 43)');
          assert.equal(red.location, 'rgb(184, 50, 43)');
          await click(page, '.qc-foot-right .qc-btn-cancel');
          await waitForModalGone(page);
          expectBaseline(await getDomState(page));
        },
      },
      {
        name: 'Bouton Retour Android : priorité aux modales, au brouillon et à la navigation',
        async run() {
          const results = await page.evaluate(`(async () => {
            const { resolveBackAction } = await import('/src/qc/utils/backButton.js');
            const entries = [
              [{}, 'exit'],
              [{ view: 'inspection', stage: 'workspace' }, 'exit'],
              [{ view: 'inspection', stage: 'workspace', saving: true }, 'ignore'],
              [{ view: 'orders' }, 'go-inspection'],
              [{ view: 'history' }, 'go-inspection'],
              [{ view: 'orders', backupOpen: true }, 'close-backup'],
              [{ view: 'orders', backupOpen: true, saving: true }, 'ignore'],
              [{ view: 'inspection', settingsOpen: true }, 'close-settings'],
              [{ view: 'inspection', settingsOpen: true, saving: true }, 'ignore'],
              [{ view: 'orders', settingsOpen: true }, 'close-settings'],
              [{ view: 'orders', settingsOpen: true, backupOpen: true }, 'close-settings'],
              [{ view: 'inspection', stage: 'defects', settingsOpen: true }, 'close-settings'],
              [{ view: 'inspection', stage: 'reject-confirm', settingsOpen: true }, 'close-settings'],
              [{ view: 'orders', settingsOpen: false, backupOpen: true }, 'close-backup'],
              [{ view: 'inspection', stage: 'defects' }, 'cancel-draft'],
              [{ view: 'inspection', stage: 'defects', photoSheetOpen: true }, 'close-photo-sheet'],
              [{ view: 'inspection', stage: 'defects', photoSheetOpen: true, saving: true }, 'ignore'],
              [{ view: 'inspection', stage: 'reject-confirm' }, 'back-to-defects'],
              [{ view: 'inspection', stage: 'reject-confirm', photoSheetOpen: true }, 'back-to-defects'],
            ];
            return entries.map(([input, expected]) => ({ input, expected, actual: resolveBackAction(input) }));
          })()`);
          for (const entry of results) {
            assert.equal(
              entry.actual,
              entry.expected,
              `Retour Android pour ${JSON.stringify(entry.input)}`,
            );
          }
        },
      },
    ];

    const summary = await runCases('Interactions UI (avec stockage local)', cases, { base });
    const pageErrors = page.errors.slice();
    if (pageErrors.length > 0) {
      console.log(`\n  Erreurs JS inattendues pendant les tests d’interaction :\n      ${pageErrors.join('\n      ')}`);
      summary.failed += pageErrors.length;
    }
    return summary;
  } finally {
    await page.close();
  }
}
