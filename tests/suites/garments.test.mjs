import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from '../lib/cdp.mjs';
import { runCases } from '../lib/runner.mjs';
import {
  gotoApp,
  reloadApp,
  getDomState,
  getDraftState,
  getStoredState,
  getStoredPhotos,
  getGarmentState,
  waitForGarment,
  selectGarment,
  getStoredGarmentAssignments,
  click,
  clickRetouche,
  clickRejete,
  clickConforme,
  clickValidate,
  clickUndo,
  clickHistoryLink,
  clickBack,
  clickRetry,
  clickDefectCard,
  clickAriaLabel,
  setComment,
  attachPhoto,
  waitForFeedback,
  waitForHistory,
  waitForModalGone,
  waitForWorkspaceError,
  armStorageFailure,
  disarmStorageFailure,
  getFailureUsed,
} from '../lib/app.mjs';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const GARMENTS_DIR = path.join(projectRoot, 'src', 'assets', 'garments');
const REFERENCE = 'BL-MEWA-240-NV';
const GARMENT_SAVE_ERROR =
  "L'illustration n'a pas pu être enregistrée. La sélection précédente est conservée. Réessayez.";

const EXPECTED_FILES = [
  'salopette-bretelles.jpg',
  'veste-empiecement-contraste.jpg',
  'veste-face-dos-annotee.png',
  'veste-longue-travail.jpg',
  'veste-poches-devant.jpg',
];

function assertContained(figure, expected, label) {
  assert.ok(figure, `${label} : illustration introuvable`);
  assert.equal(figure.placeholder, false, `${label} : espace réservé affiché`);
  assert.equal(figure.garmentId, expected.id, `${label} : identifiant du dessin`);
  assert.equal(figure.imgLoaded, true, `${label} : image non chargée`);
  assert.equal(figure.naturalWidth, expected.width, `${label} : largeur naturelle`);
  assert.equal(figure.naturalHeight, expected.height, `${label} : hauteur naturelle`);
  assert.equal(figure.objectFit, 'contain', `${label} : ajustement sans déformation`);
  assert.ok(figure.renderedWidth > 0 && figure.renderedHeight > 0, `${label} : dimensions rendues`);
  assert.ok(figure.fits, `${label} : image hors du cadre (${JSON.stringify(figure)})`);
  const naturalRatio = figure.naturalWidth / figure.naturalHeight;
  const renderedRatio = figure.renderedWidth / figure.renderedHeight;
  const delta = Math.abs(renderedRatio / naturalRatio - 1);
  assert.ok(delta <= 0.02, `${label} : proportions altérées (écart ${(delta * 100).toFixed(2)} %)`);
}

async function loadCatalogue(page) {
  return page.evaluate(`(async () => {
    const mod = await import('/src/qc/config/garmentCatalogue.js');
    const assign = await import('/src/qc/config/garmentAssignments.js');
    return {
      catalogue: mod.GARMENT_CATALOGUE.map((item) => ({
        id: item.id,
        name: item.name,
        shortName: item.shortName,
        type: item.type,
        image: item.image,
        format: item.format,
        fileName: item.fileName,
        width: item.width,
        height: item.height,
        views: item.views,
        hasMeasurementAnnotations: item.hasMeasurementAnnotations,
        productReferences: item.productReferences,
        locationPins: item.locationPins,
      })),
      typeLabels: mod.GARMENT_TYPE_LABELS,
      defaultAssignments: assign.DEFAULT_GARMENT_ASSIGNMENTS,
    };
  })()`);
}

export async function runGarmentSuite({ base }) {
  const page = await launchBrowser({ width: 1280, height: 800 });
  const fresh = (query = '') => gotoApp(page, base, query);
  const baseOrigin = new URL(base).origin;

  try {
    const cases = [
      {
        name: 'Bibliothèque : cinq illustrations locales identifiables et fichiers préservés',
        async run() {
          const files = fs.readdirSync(GARMENTS_DIR).sort();
          assert.deepEqual(files, EXPECTED_FILES, 'Fichiers d’illustrations locaux');
          for (const fileName of files) {
            const filePath = path.join(GARMENTS_DIR, fileName);
            const bytes = fs.readFileSync(filePath);
            assert.ok(bytes.length > 20000, `${fileName} : fichier non vide`);
            if (fileName.endsWith('.png')) {
              assert.deepEqual(
                Array.from(bytes.subarray(0, 8)),
                [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
                `${fileName} : en-tête PNG préservé`,
              );
            } else {
              assert.deepEqual(
                Array.from(bytes.subarray(0, 3)),
                [0xff, 0xd8, 0xff],
                `${fileName} : en-tête JPEG préservé`,
              );
            }
          }

          await fresh();
          const { catalogue, typeLabels, defaultAssignments } = await loadCatalogue(page);
          assert.equal(catalogue.length, 5, 'Cinq entrées dans la bibliothèque');
          assert.equal(new Set(catalogue.map((item) => item.id)).size, 5, 'Identifiants uniques');
          assert.equal(new Set(catalogue.map((item) => item.name)).size, 5, 'Noms descriptifs uniques');
          assert.equal(new Set(catalogue.map((item) => item.fileName)).size, 5, 'Fichiers uniques');
          assert.equal(catalogue.filter((item) => item.format === 'jpeg').length, 4, 'Quatre JPEG');
          assert.equal(catalogue.filter((item) => item.format === 'png').length, 1, 'Un PNG (face/dos annoté)');
          assert.deepEqual(defaultAssignments, {}, 'Aucune attribution produit par défaut');

          const expectedTypes = {
            'veste-empiecement-contraste': 'veste',
            'veste-face-dos-annotee': 'veste',
            'veste-poches-devant': 'veste',
            'salopette-bretelles': 'salopette',
            'veste-longue-travail': 'veste-longue',
          };
          for (const item of catalogue) {
            assert.ok(item.id && item.name && item.shortName, `Champs descriptifs : ${item.id}`);
            assert.equal(item.type, expectedTypes[item.id], `Type de vêtement : ${item.id}`);
            assert.ok(typeLabels[item.type], `Libellé de type : ${item.type}`);
            assert.ok(item.image && typeof item.image === 'string', `Chemin local : ${item.id}`);
            assert.ok(fs.existsSync(path.join(GARMENTS_DIR, item.fileName)), `Fichier local : ${item.fileName}`);
            assert.ok(item.width > 0 && item.height > 0, `Dimensions : ${item.id}`);
            assert.ok(item.views.includes('face'), `Vue devant : ${item.id}`);
            assert.deepEqual(item.productReferences, [], `Aucun mapping produit inventé : ${item.id}`);
            assert.deepEqual(item.locationPins, {}, `Aucune coordonnée non vérifiée : ${item.id}`);
          }
          const annotated = catalogue.find((item) => item.id === 'veste-face-dos-annotee');
          assert.deepEqual(annotated.views, ['face', 'dos'], 'Vues face et dos conservées');
          assert.equal(annotated.hasMeasurementAnnotations, true, 'Annotations de mesures conservées');
          assert.equal(annotated.width, 1625);
          assert.equal(annotated.height, 752);
          assert.equal(annotated.format, 'png');
          assert.equal(
            catalogue.filter((item) => item.hasMeasurementAnnotations).length,
            1,
            'Seul le dessin face/dos porte des mesures',
          );
          for (const item of catalogue.filter((entry) => entry.id !== 'veste-face-dos-annotee')) {
            assert.deepEqual(item.views, ['face'], `Vue devant seule : ${item.id}`);
            assert.equal(item.hasMeasurementAnnotations, false, `Sans annotations : ${item.id}`);
          }

          const state = await getGarmentState(page);
          assert.equal(state.selectValue, '');
          assert.deepEqual(
            state.options,
            [
              { value: '', label: 'Aucune — espace réservé' },
              ...catalogue.map((item) => ({ value: item.id, label: item.shortName })),
            ],
            'Cinq illustrations identifiables dans le sélecteur',
          );
          assert.equal(state.workspace.placeholder, true, 'Espace réservé par défaut');
          assert.equal(state.headerSub, 'Aucune illustration associée');
        },
      },
      {
        name: 'Chargement local des cinq dessins et proportions conservées',
        async run() {
          await fresh();
          const { catalogue, typeLabels } = await loadCatalogue(page);
          for (const item of catalogue) {
            await selectGarment(page, item.id);
            await waitForGarment(page, item.id, 'workspace');
            const state = await getGarmentState(page);
            assertContained(state.workspace, item, `Poste — ${item.id}`);
            assert.equal(state.selectValue, item.id, `Sélecteur synchronisé — ${item.id}`);
            assert.equal(state.headerSub, item.hasMeasurementAnnotations ? 'Vues face et dos · Mesures' : 'Vue devant · Dessin technique');
            assert.ok(state.workspace.imgAlt.includes(item.name), `Texte alternatif — ${item.id}`);
            assert.ok(
              state.workspace.imgAlt.includes(item.hasMeasurementAnnotations ? 'annotations de mesures' : 'vue devant'),
              `Description de vue — ${item.id}`,
            );
            assert.ok(typeLabels[item.type], `Type lisible — ${item.id}`);
            const absolute = new URL(state.workspace.imgSrc, base);
            assert.equal(absolute.origin, baseOrigin, `Ressource locale sans domaine externe — ${item.id}`);
            assert.ok(
              absolute.pathname.includes(item.fileName),
              `Fichier d’origine servi localement — ${item.id} (${absolute.pathname})`,
            );
          }

          const resources = await page.evaluate(
            "performance.getEntriesByType('resource').map((entry) => entry.name)",
          );
          const imageResources = resources.filter((url) => /\.(jpe?g|png)(\?|$)/i.test(url));
          for (const item of catalogue) {
            assert.ok(
              imageResources.some((url) => url.includes(item.fileName)),
              `Illustration chargée localement : ${item.fileName}`,
            );
          }
          for (const url of resources) {
            assert.equal(new URL(url).origin, baseOrigin, `Aucune ressource externe chargée : ${url}`);
          }

          const dom = await getDomState(page);
          assert.equal(dom.controlled, 84, 'Compteurs inchangés par le changement d’illustration');
          assert.equal(dom.formula, '= 76 + 7 + 1');
          assert.equal((await getStoredState(page)).eventsCount, 4, 'Aucun événement créé');
        },
      },
      {
        name: 'Sélection manuelle cohérente : poste, identification des défauts, confirmation de rejet',
        async run() {
          await fresh();
          let state = await getGarmentState(page);
          assert.equal(state.workspace.placeholder, true);
          assert.match(state.workspace.placeholderText, /Aucune illustration/);
          assert.equal(state.headerSub, 'Aucune illustration associée');

          await clickRetouche(page);
          await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
          state = await getGarmentState(page);
          assert.equal(state.affected.placeholder, true, 'Espace réservé dans la modale de défauts');
          assert.equal(state.affected.garmentId, null);
          assert.match(
            await page.evaluate("document.querySelector('.qc-location-hint').textContent.replace(/\\s+/g, ' ').trim()"),
            /non positionnés sur ce dessin/,
          );
          await click(page, '.qc-foot-right .qc-btn-cancel');
          await waitForModalGone(page);

          await fresh('?modal=reject-confirm');
          await page.waitFor("Boolean(document.querySelector('.qc-reject-modal'))");
          state = await getGarmentState(page);
          assert.equal(state.reject.placeholder, true, 'Espace réservé dans la confirmation de rejet');
          assert.match(state.reject.placeholderText, /Aucune illustration/);

          await fresh();
          await selectGarment(page, 'veste-face-dos-annotee');
          await waitForGarment(page, 'veste-face-dos-annotee', 'workspace');
          state = await getGarmentState(page);
          assertContained(
            state.workspace,
            { id: 'veste-face-dos-annotee', width: 1625, height: 752 },
            'Poste — veste face/dos',
          );
          assert.equal(state.workspace.views, 'face,dos', 'Les deux vues restent présentes');
          assert.equal(state.headerSub, 'Vues face et dos · Mesures');
          assert.match(state.workspace.imgAlt, /vues face et dos avec annotations de mesures/);
          assert.equal((await getDomState(page)).controlled, 84, 'Aucune pièce contrôlée à la sélection');

          await clickRetouche(page);
          await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
          state = await getGarmentState(page);
          assertContained(
            state.affected,
            { id: 'veste-face-dos-annotee', width: 1625, height: 752 },
            'Modale de défauts — veste face/dos',
          );
          assert.equal(state.affected.views, 'face,dos');
          await clickDefectCard(page, 'Tache');
          let draft = await getDraftState(page);
          assert.deepEqual(draft.locationChips, [], 'Aucune localisation assignée automatiquement');
          assert.equal(draft.pins, 0, 'Aucun repère sans coordonnées vérifiées');
          await clickAriaLabel(page, 'Ajouter le repère Col');
          await clickAriaLabel(page, 'Ajouter le repère Ourlet');
          draft = await getDraftState(page);
          assert.equal(draft.locationChips.length, 2, 'Localisation optionnelle sélectionnable');
          assert.equal(draft.pins, 0, 'Aucun repère dessiné sans coordonnées vérifiées');
          assert.match(
            await page.evaluate("document.querySelector('.qc-location-hint').textContent.replace(/\\s+/g, ' ').trim()"),
            /non positionnés sur ce dessin/,
          );
          await click(page, '.qc-foot-right .qc-btn-cancel');
          await waitForModalGone(page);

          await clickRejete(page);
          await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
          state = await getGarmentState(page);
          assertContained(
            state.affected,
            { id: 'veste-face-dos-annotee', width: 1625, height: 752 },
            'Modale de rejet — veste face/dos',
          );
          await clickDefectCard(page, 'Tache');
          await clickValidate(page);
          await page.waitFor("Boolean(document.querySelector('.qc-reject-modal'))");
          state = await getGarmentState(page);
          assertContained(
            state.reject,
            { id: 'veste-face-dos-annotee', width: 1625, height: 752 },
            'Confirmation de rejet — veste face/dos',
          );
          assert.equal(state.reject.views, 'face,dos');
          assert.equal(state.selectValue, 'veste-face-dos-annotee', 'Sélecteur toujours synchronisé');
          assert.equal((await getStoredState(page)).eventsCount, 4, 'Rien enregistré avant confirmation');
          await click(page, '.qc-reject-foot .qc-btn-cancel');
          await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
          await click(page, '.qc-foot-right .qc-btn-cancel');
          await waitForModalGone(page);

          await selectGarment(page, 'salopette-bretelles');
          await waitForGarment(page, 'salopette-bretelles', 'workspace');
          await clickRetouche(page);
          await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
          state = await getGarmentState(page);
          assertContained(
            state.affected,
            { id: 'salopette-bretelles', width: 401, height: 981 },
            'Modale de défauts — salopette',
          );
        },
      },
      {
        name: 'Attribution persistée : rechargement réel, changement, effacement et espace réservé',
        async run() {
          await fresh();
          let stored = await getStoredGarmentAssignments(page);
          assert.deepEqual(stored.assignments, {}, 'Aucune attribution avant sélection');
          assert.equal(stored.raw, null, 'Aucune entrée meta avant sélection');

          await selectGarment(page, 'veste-empiecement-contraste');
          await waitForGarment(page, 'veste-empiecement-contraste', 'workspace');
          stored = await getStoredGarmentAssignments(page);
          assert.deepEqual(stored.assignments, { [REFERENCE]: 'veste-empiecement-contraste' });
          assert.deepEqual(stored.raw.value.assignments, { [REFERENCE]: 'veste-empiecement-contraste' });
          assert.equal(stored.raw.key, 'garmentAssignments');

          await reloadApp(page);
          await waitForGarment(page, 'veste-empiecement-contraste', 'workspace');
          let state = await getGarmentState(page);
          assert.equal(state.selectValue, 'veste-empiecement-contraste', 'Sélection restaurée après rechargement');
          assertContained(
            state.workspace,
            { id: 'veste-empiecement-contraste', width: 460, height: 401 },
            'Poste rechargé — veste empiècement',
          );
          const dom = await getDomState(page);
          assert.equal(dom.controlled, 84, 'Compteurs inchangés après rechargement');
          assert.equal(dom.formula, '= 76 + 7 + 1');
          await clickRetouche(page);
          await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
          state = await getGarmentState(page);
          assertContained(
            state.affected,
            { id: 'veste-empiecement-contraste', width: 460, height: 401 },
            'Modale après rechargement — veste empiècement',
          );
          await click(page, '.qc-foot-right .qc-btn-cancel');
          await waitForModalGone(page);

          await selectGarment(page, 'salopette-bretelles');
          await waitForGarment(page, 'salopette-bretelles', 'workspace');
          await reloadApp(page);
          await waitForGarment(page, 'salopette-bretelles', 'workspace');
          state = await getGarmentState(page);
          assert.equal(state.selectValue, 'salopette-bretelles', 'Nouvelle sélection restaurée');
          assert.equal(state.headerSub, 'Vue devant · Dessin technique');
          stored = await getStoredGarmentAssignments(page);
          assert.deepEqual(stored.assignments, { [REFERENCE]: 'salopette-bretelles' });
          assert.equal(stored.assignments['PA-SCAN-118-GR'], undefined, 'Autre ordre non associé');
          assert.equal(stored.assignments['VE-ALS-305-BL'], undefined, 'Autre ordre non associé');

          await selectGarment(page, '');
          await waitForGarment(page, null, 'workspace');
          state = await getGarmentState(page);
          assert.equal(state.selectValue, '', 'Effacement immédiat du sélecteur');
          assert.equal(state.headerSub, 'Aucune illustration associée');
          assert.equal(state.workspace.placeholder, true, 'Retour à l’espace réservé');
          stored = await getStoredGarmentAssignments(page);
          assert.deepEqual(stored.assignments, {}, 'Attribution effacée de la base');
          assert.deepEqual(stored.raw.value.assignments, {}, 'Entrée meta nettoyée');

          await reloadApp(page);
          await waitForGarment(page, null, 'workspace');
          state = await getGarmentState(page);
          assert.equal(state.selectValue, '', 'Espace réservé conservé après rechargement');
          assert.equal(state.workspace.placeholder, true);
          stored = await getStoredGarmentAssignments(page);
          assert.deepEqual(stored.assignments, {}, 'Aucune attribution fantôme après rechargement');
          assert.equal((await getStoredState(page)).eventsCount, 4);
        },
      },
      {
        name: 'Échec d’enregistrement de l’illustration : sélection précédente conservée et reprise',
        async run() {
          await fresh();
          await selectGarment(page, 'veste-poches-devant');
          await waitForGarment(page, 'veste-poches-devant', 'workspace');
          let stored = await getStoredGarmentAssignments(page);
          assert.deepEqual(stored.assignments, { [REFERENCE]: 'veste-poches-devant' });

          await armStorageFailure(page, 'meta');
          await selectGarment(page, 'salopette-bretelles');
          const errorDom = await waitForWorkspaceError(page);
          assert.equal(await getFailureUsed(page), true, 'Panne locale simulée utilisée');
          assert.equal(errorDom.alert, GARMENT_SAVE_ERROR, 'Message d’erreur compréhensible');
          assert.equal(errorDom.controlled, 84, 'Compteurs inchangés');
          assert.equal(errorDom.feedback.includes('n° 85'), false, 'Aucune fausse confirmation');
          const failedState = await getGarmentState(page);
          assert.equal(failedState.selectValue, 'veste-poches-devant', 'Sélecteur revenu à la sélection précédente');
          assertContained(
            failedState.workspace,
            { id: 'veste-poches-devant', width: 460, height: 396 },
            'Poste après échec — sélection précédente',
          );
          stored = await getStoredGarmentAssignments(page);
          assert.deepEqual(stored.assignments, { [REFERENCE]: 'veste-poches-devant' }, 'Base inchangée après échec');
          assert.equal((await getStoredState(page)).eventsCount, 4);

          await disarmStorageFailure(page);
          await clickRetry(page);
          await page.waitFor("!document.querySelector('.qc-workspace .qc-save-alert-text')", {
            message: 'Alerte d’illustration toujours affichée après reprise',
          });
          await waitForGarment(page, 'salopette-bretelles', 'workspace');
          const recoveredState = await getGarmentState(page);
          assert.equal(recoveredState.selectValue, 'salopette-bretelles', 'Nouvelle sélection appliquée après reprise');
          assertContained(
            recoveredState.workspace,
            { id: 'salopette-bretelles', width: 401, height: 981 },
            'Poste après reprise — salopette',
          );
          stored = await getStoredGarmentAssignments(page);
          assert.deepEqual(stored.assignments, { [REFERENCE]: 'salopette-bretelles' });

          await reloadApp(page);
          await waitForGarment(page, 'salopette-bretelles', 'workspace');
          assert.equal((await getGarmentState(page)).selectValue, 'salopette-bretelles');
        },
      },
      {
        name: 'Zones optionnelles : localisation sans repère inventé ni prérequis',
        async run() {
          await fresh();
          const config = await page.evaluate(`(async () => {
            const cat = await import('/src/qc/config/garmentCatalogue.js');
            const zone = await import('/src/qc/config/zoneConfig.js');
            return {
              pins: cat.GARMENT_CATALOGUE.map((item) => ({ id: item.id, pins: item.locationPins })),
              locations: zone.QC_ZONE_CONFIG.locations.map((location) => ({ id: location.id, keys: Object.keys(location) })),
            };
          })()`);
          for (const entry of config.pins) {
            assert.deepEqual(entry.pins, {}, `Coordonnées non vérifiées pour ${entry.id}`);
          }
          for (const location of config.locations) {
            assert.equal(location.keys.includes('pin'), false, `Anciennes coordonnées génériques supprimées : ${location.id}`);
          }

          await selectGarment(page, 'veste-longue-travail');
          await waitForGarment(page, 'veste-longue-travail', 'workspace');
          await clickRetouche(page);
          await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
          await clickDefectCard(page, 'Tache');
          await clickDefectCard(page, 'Points cassés');
          await clickDefectCard(page, 'Fil non coupé');
          let draft = await getDraftState(page);
          assert.deepEqual(draft.locationChips, [], 'Aucune localisation automatique à la sélection des défauts');
          assert.equal(draft.pins, 0);
          assert.equal(draft.validateDisabled, false, 'La localisation n’est pas requise pour valider');
          await clickAriaLabel(page, 'Ajouter le repère Poche');
          draft = await getDraftState(page);
          assert.deepEqual(draft.locationChips, ['Retirer le repère Poche']);
          assert.equal(draft.pins, 0, 'Aucun repère visuel inventé pour ce dessin');
          await clickAriaLabel(page, 'Retirer le repère Poche');
          draft = await getDraftState(page);
          assert.deepEqual(draft.locationChips, []);
          assert.equal(draft.pins, 0);
          assert.equal(draft.validateDisabled, false);
          await click(page, '.qc-foot-right .qc-btn-cancel');
          await waitForModalGone(page);
        },
      },
      {
        name: 'Flux existant avec illustration : conforme, retouche photo, historique et annulation',
        async run() {
          await fresh();
          await selectGarment(page, 'veste-face-dos-annotee');
          await waitForGarment(page, 'veste-face-dos-annotee', 'workspace');

          await clickConforme(page);
          await waitForFeedback(page, 'n° 85');
          let dom = await getDomState(page);
          assert.equal(dom.controlled, 85);
          assert.equal(dom.formula, '= 77 + 7 + 1');
          assert.equal(dom.conforme, 77);
          assert.equal((await getGarmentState(page)).workspace.garmentId, 'veste-face-dos-annotee');

          await clickRetouche(page);
          await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
          assert.equal((await getGarmentState(page)).affected.garmentId, 'veste-face-dos-annotee');
          await clickDefectCard(page, 'Tache');
          await clickAriaLabel(page, 'Ajouter le repère Col');
          await setComment(page, 'Contrôle avec illustration');
          await attachPhoto(page);
          await page.waitFor("Boolean(document.querySelector('.qc-photo-preview img'))");
          await clickValidate(page);
          await waitForFeedback(page, 'n° 86');
          await waitForModalGone(page);

          dom = await getDomState(page);
          assert.equal(dom.controlled, 86);
          assert.equal(dom.formula, '= 77 + 8 + 1');
          assert.equal(dom.retouche, 8);
          assert.equal(dom.occ, '13 sur 9 pièces');
          assert.match(dom.feedback, /n° 86 — retouche \(1 défaut\)/);
          assert.equal((await getGarmentState(page)).workspace.garmentId, 'veste-face-dos-annotee');
          const stored = await getStoredState(page);
          assert.equal(stored.eventsCount, 6);
          assert.equal(stored.lastEvent.photoAttached, true);
          assert.deepEqual(stored.lastEvent.locationIds, ['col']);
          assert.equal((await getStoredPhotos(page)).length, 1);

          await clickHistoryLink(page);
          await waitForHistory(page);
          await page.waitFor(
            "(() => { const img = document.querySelector('.qc-history-photo'); return Boolean(img && img.complete && img.naturalWidth > 0); })()",
            { message: 'Miniature photo non chargée' },
          );
          assert.equal(await page.evaluate("document.querySelectorAll('.qc-history-row:not(.qc-history-head)').length"), 6);
          const topRow = await page.evaluate(`(() => {
            const row = document.querySelectorAll('.qc-history-row:not(.qc-history-head)')[0];
            return Array.from(row.children).map((cell) => cell.textContent.replace(/\\s+/g, ' ').trim());
          })()`);
          assert.equal(topRow[1], 'N° 86');
          assert.match(topRow[topRow.length - 1], /Tache · Commentaire : Contrôle avec illustration · Photo jointe/);

          await clickBack(page);
          await page.waitFor("Boolean(document.querySelector('.qc-workspace'))");
          await clickUndo(page);
          await waitForFeedback(page, 'Action annulée');
          dom = await getDomState(page);
          assert.equal(dom.controlled, 85);
          assert.equal(dom.formula, '= 77 + 7 + 1');
          assert.equal((await getGarmentState(page)).workspace.garmentId, 'veste-face-dos-annotee', 'Illustration conservée après annulation');
          assert.equal((await getStoredState(page)).eventsCount, 6, 'Événement conservé dans le journal');
          const storedAssignments = await getStoredGarmentAssignments(page);
          assert.deepEqual(storedAssignments.assignments, { [REFERENCE]: 'veste-face-dos-annotee' });
        },
      },
    ];

    const summary = await runCases('Illustrations de vêtements et attributions', cases, { base });
    const pageErrors = page.errors.slice();
    if (pageErrors.length > 0) {
      console.log(`\n  Erreurs JS inattendues pendant les tests d’illustrations :\n      ${pageErrors.join('\n      ')}`);
      summary.failed += pageErrors.length;
    }
    return summary;
  } finally {
    await page.close();
  }
}
