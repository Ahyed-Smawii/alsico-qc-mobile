import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { launchBrowser, sleep } from '../lib/cdp.mjs';
import { runCases } from '../lib/runner.mjs';
import {
  gotoApp,
  reloadApp,
  getDomState,
  getDraftState,
  getStoredState,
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
  clickConfirmReject,
  clickRetry,
  clickMode,
  clickNavTab,
  clickHistoryLink,
  clickBack,
  waitForFeedback,
  waitForHistory,
  waitForModalGone,
  waitForModalError,
  waitForWorkspaceError,
  armStorageFailure,
  disarmStorageFailure,
  pressEscape,
  doubleClick,
} from '../lib/app.mjs';

const SOUND_TEST_ORDER = ['conforme', 'retouche', 'rejete', 'recontrole', 'annuler', 'erreur'];
const SOUND_PREFERENCES_ERROR_MESSAGE =
  "Les préférences sonores n'ont pas pu être enregistrées. Le réglage reste actif pour cette session. Réessayez.";
const DISCREET_VOLUME = 0.32;
const NORMAL_VOLUME = 0.68;

const SOUND_PRELOAD = `(() => {
  window.__qcSoundEvents = [];
  window.__qcTxCommits = [];
  window.__qcLastWriteCommitAt = 0;
  HTMLMediaElement.prototype.play = function patchedPlay() {
    let cue = 'unknown';
    try {
      const source = String(this.currentSrc || this.src || '').split('?')[0];
      const file = source.slice(source.lastIndexOf('/') + 1);
      cue = file.replace(/\\.[a-z0-9]+$/i, '');
    } catch (error) {
      cue = 'unknown';
    }
    window.__qcSoundEvents.push({
      cue,
      src: String(this.src || ''),
      volume: this.volume,
      currentTime: this.currentTime,
      at: performance.now(),
      lastCommitAt: window.__qcLastWriteCommitAt,
      commits: window.__qcTxCommits.length,
    });
    return Promise.resolve();
  };
  const originalTransaction = IDBDatabase.prototype.transaction;
  IDBDatabase.prototype.transaction = function patchedTransaction(storeNames, mode, options) {
    const tx = originalTransaction.call(this, storeNames, mode, options);
    if (tx && mode === 'readwrite') {
      const stores = Array.isArray(storeNames) ? storeNames.slice() : [String(storeNames)];
      tx.addEventListener('complete', () => {
        const at = performance.now();
        window.__qcLastWriteCommitAt = at;
        window.__qcTxCommits.push({ stores, at });
      });
    }
    return tx;
  };
})();`;

async function resetSoundLog(page) {
  await page.evaluate('window.__qcSoundEvents.length = 0; true');
}

async function getSoundEvents(page) {
  return page.evaluate('window.__qcSoundEvents.map((event) => ({ ...event }))');
}

async function getCommitCount(page) {
  return page.evaluate('window.__qcTxCommits.length');
}

async function waitForSoundCount(page, count, timeout = 5000) {
  await page.waitFor(`window.__qcSoundEvents.length >= ${count}`, {
    timeout,
    message: `Sons attendus : ${count}`,
  });
  return getSoundEvents(page);
}

async function waitForCue(page, cue, timeout = 5000) {
  await page.waitFor(
    `window.__qcSoundEvents.some((event) => event.cue === ${JSON.stringify(cue)})`,
    { timeout, message: `Son attendu : ${cue}` },
  );
  return getSoundEvents(page);
}

function assertCommittedCue(event, cue, { volume = DISCREET_VOLUME, commitsBefore = 0, label = '' } = {}) {
  assert.ok(event, `${label} : son enregistré`);
  assert.equal(event.cue, cue, `${label} : son attendu ${cue}`);
  assert.match(event.src, new RegExp(`${cue}\\.wav`), `${label} : fichier local ${cue}.wav`);
  assert.ok(
    Math.abs(event.volume - volume) < 0.011,
    `${label} : volume ${event.volume} (attendu ${volume})`,
  );
  assert.ok(
    event.commits > commitsBefore,
    `${label} : transaction locale validée avant le son`,
  );
  assert.ok(
    event.lastCommitAt > 0 && event.lastCommitAt <= event.at + 1,
    `${label} : commit antérieur au son`,
  );
}

async function assertSilent(page, label) {
  await sleep(160);
  const events = await getSoundEvents(page);
  assert.deepEqual(
    events.map((event) => event.cue),
    [],
    `${label} : aucun son attendu`,
  );
}

async function openSettings(page) {
  await click(page, '.qc-nav-settings');
  await page.waitFor("Boolean(document.querySelector('[data-testid=settings-modal]'))", {
    message: 'Modale des paramètres non affichée',
  });
}

async function closeSettings(page) {
  await click(page, '.qc-settings-close');
  await page.waitFor("!document.querySelector('[data-testid=settings-modal]')", {
    message: 'Modale des paramètres toujours ouverte',
  });
}

async function waitSettingsSaved(page) {
  await page.waitFor(
    "(document.querySelector('.qc-settings-foot-note')?.textContent || '').includes('Préférences enregistrées localement')",
    { timeout: 4000, message: 'Enregistrement des préférences non confirmé' },
  );
}

async function getStoredSoundPreferences(page) {
  return page.evaluate(`(async () => {
    const prefs = await import('/src/qc/storage/preferencesRepository.js');
    const config = await import('/src/qc/config/soundPreferences.js');
    const database = await import('/src/qc/storage/database.js');
    const schema = await import('/src/qc/storage/schema.js');
    const loaded = await prefs.loadSoundPreferences();
    const raw = await database.withTransaction([schema.STORES.META], 'readonly', async (transaction) => {
      const record = await database.requestAsPromise(
        transaction.objectStore(schema.STORES.META).get(config.SOUND_PREFERENCES_KEY),
      );
      return record ? { key: record.key, value: record.value } : null;
    });
    return { loaded, raw };
  })()`);
}

async function waitForStoredPreferences(page, expected) {
  await page.waitFor(
    `(async () => {
      const prefs = await import('/src/qc/storage/preferencesRepository.js');
      const loaded = await prefs.loadSoundPreferences();
      return loaded.enabled === ${expected.enabled} && loaded.level === ${JSON.stringify(expected.level)};
    })()`,
    { timeout: 4000, message: `Préférences attendues : ${JSON.stringify(expected)}` },
  );
  await waitSettingsSaved(page);
}

function readWavInfo(filePath) {
  const buffer = fs.readFileSync(filePath);
  assert.equal(buffer.toString('ascii', 0, 4), 'RIFF', `${path.basename(filePath)} : en-tête RIFF`);
  assert.equal(buffer.toString('ascii', 8, 12), 'WAVE', `${path.basename(filePath)} : format WAVE`);
  let offset = 12;
  let fmt = null;
  let dataSize = null;
  while (offset + 8 <= buffer.length) {
    const id = buffer.toString('ascii', offset, offset + 4);
    const size = buffer.readUInt32LE(offset + 4);
    if (id === 'fmt ') {
      fmt = {
        audioFormat: buffer.readUInt16LE(offset + 8),
        channels: buffer.readUInt16LE(offset + 10),
        sampleRate: buffer.readUInt32LE(offset + 12),
        byteRate: buffer.readUInt32LE(offset + 16),
        blockAlign: buffer.readUInt16LE(offset + 20),
        bitsPerSample: buffer.readUInt16LE(offset + 22),
      };
    }
    if (id === 'data') {
      dataSize = size;
      break;
    }
    offset += 8 + size + (size % 2);
  }
  assert.ok(fmt, `${path.basename(filePath)} : bloc fmt présent`);
  assert.ok(dataSize !== null && dataSize > 0, `${path.basename(filePath)} : données audio présentes`);
  return { fmt, dataSize, bytes: buffer.length, duration: dataSize / fmt.byteRate };
}

export async function runSoundSuite({ base, projectRoot }) {
  const page = await launchBrowser({ width: 1280, height: 800, preloadScript: SOUND_PRELOAD });
  const fresh = () => gotoApp(page, base);

  try {
    const cases = [
      {
        name: 'Ambiance locale : six WAV courts, embarqués, sans dépendance réseau',
        async run() {
          const soundsDir = path.join(projectRoot, 'src', 'qc', 'assets', 'sounds');
          for (const cue of SOUND_TEST_ORDER) {
            const info = readWavInfo(path.join(soundsDir, `${cue}.wav`));
            assert.equal(info.fmt.audioFormat, 1, `${cue}.wav : PCM non compressé`);
            assert.equal(info.fmt.channels, 1, `${cue}.wav : mono`);
            assert.equal(info.fmt.sampleRate, 22050, `${cue}.wav : fréquence locale 22050 Hz`);
            assert.equal(info.fmt.bitsPerSample, 16, `${cue}.wav : 16 bits`);
            assert.equal(info.fmt.byteRate, 44100, `${cue}.wav : débit 44,1 ko/s`);
            assert.ok(
              info.duration >= 0.1 && info.duration <= 0.25,
              `${cue}.wav : durée ${Math.round(info.duration * 1000)} ms hors plage 100–250 ms`,
            );
            assert.ok(info.bytes < 16000, `${cue}.wav : fichier court et léger (${info.bytes} octets)`);
          }

          const source = fs.readFileSync(path.join(projectRoot, 'src', 'qc', 'sound', 'soundFeedback.js'), 'utf8');
          assert.ok(!/https?:\/\//.test(source), 'Aucune URL distante dans le moteur sonore');
          assert.ok(!/fetch\s*\(/.test(source), 'Aucun chargement réseau dans le moteur sonore');

          const pkg = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));
          const dependencyNames = Object.keys(pkg.dependencies || {});
          assert.deepEqual(
            dependencyNames.filter((name) => /sound|audio|howler|tone/i.test(name)),
            [],
            'Aucune dépendance audio supplémentaire',
          );

          await fresh();
          const info = await page.evaluate(`(async () => {
            const sound = await import('/src/qc/sound/soundFeedback.js');
            const loaded = [];
            for (const [cue, url] of Object.entries(sound.SOUND_CUES)) {
              const response = await fetch(url);
              const bytes = await response.arrayBuffer();
              loaded.push({ cue, url, ok: response.ok, status: response.status, bytes: bytes.byteLength });
            }
            return { cues: sound.SOUND_CUES, order: sound.SOUND_TEST_ORDER, loaded };
          })()`);
          assert.deepEqual(Object.keys(info.cues).sort(), [...SOUND_TEST_ORDER].sort());
          assert.deepEqual(info.order, SOUND_TEST_ORDER);
          for (const item of info.loaded) {
            assert.ok(item.ok, `${item.cue} : ressource locale servie (${item.status})`);
            assert.match(item.url, new RegExp(`^/src/qc/assets/sounds/${item.cue}\\.wav$`));
            assert.ok(item.bytes > 5000, `${item.cue} : ressource audio lisible (${item.bytes} octets)`);
          }
          await assertSilent(page, 'Chargement initial');
        },
      },
      {
        name: 'Conforme : confirmation douce, unique, après validation locale',
        async run() {
          await fresh();
          await assertSilent(page, 'Démarrage');
          assert.equal((await getSoundEvents(page)).length, 0);
          const commitsBefore = await getCommitCount(page);
          await clickConforme(page);
          await waitForFeedback(page, 'n° 85');
          const events = await waitForCue(page, 'conforme');
          await sleep(160);
          assert.equal((await getSoundEvents(page)).length, 1, 'Un seul son pour une confirmation');
          assertCommittedCue(events[0], 'conforme', { commitsBefore, label: 'Conforme' });
          assert.equal(events[0].currentTime, 0, 'Lecture depuis le début du son');
          const dom = await getDomState(page);
          assert.equal(dom.feedbackTone, 'conforme');
          assert.match(dom.feedback, /pièce de session n° 85 — conforme, 09:42 · 1er contrôle/);
          const stored = await getStoredState(page);
          assert.equal(stored.sessionCount, 85);
          assert.equal(stored.lastEvent.outcome, 'conforme');
        },
      },
      {
        name: 'Actions non significatives : aucun son à l’ouverture, sélection, saisie, navigation ou réglage',
        async run() {
          await fresh();
          await resetSoundLog(page);

          await clickRetouche(page);
          await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
          await assertSilent(page, 'Ouverture de la modale de défauts');
          await clickDefectCard(page, 'Tache');
          await clickDefectCard(page, 'Points cassés');
          await clickAriaLabel(page, 'Ajouter le repère Col');
          await click(page, '.qc-zone-item:not(.active)');
          await clickText(page, '.qc-zone-item', 'Toutes');
          await setComment(page, 'Contrôle silence');
          await attachPhoto(page);
          await page.waitFor("Boolean(document.querySelector('.qc-photo-preview img'))");
          await assertSilent(page, 'Sélection, filtre, commentaire et photo');
          await click(page, '.qc-foot-right .qc-btn-cancel');
          await waitForModalGone(page);
          await assertSilent(page, 'Fermeture de la modale');

          await clickMode(page, 'Recontrôle');
          await assertSilent(page, 'Changement de mode');
          await clickMode(page, '1er contrôle');
          await assertSilent(page, 'Retour au premier contrôle');

          await clickNavTab(page, 'Ordres');
          await page.waitFor("Boolean(document.querySelector('.qc-orders-list'))");
          await clickBack(page);
          await page.waitFor("Boolean(document.querySelector('.qc-workspace'))");
          await clickHistoryLink(page);
          await waitForHistory(page);
          await clickBack(page);
          await page.waitFor("Boolean(document.querySelector('.qc-workspace'))");
          await assertSilent(page, 'Navigation ordres et historique');

          await openSettings(page);
          await assertSilent(page, 'Ouverture des paramètres');
          await click(page, '[data-testid=sound-level-normal]');
          await waitForStoredPreferences(page, { enabled: true, level: 'normal' });
          await assertSilent(page, 'Changement de volume');
          await click(page, '[data-testid=sound-toggle]');
          await waitForStoredPreferences(page, { enabled: false, level: 'normal' });
          await assertSilent(page, 'Désactivation des sons');
          await click(page, '[data-testid=sound-toggle]');
          await waitForStoredPreferences(page, { enabled: true, level: 'normal' });
          await assertSilent(page, 'Réactivation des sons');
          await closeSettings(page);
          await assertSilent(page, 'Fermeture des paramètres');
          const stored = await getStoredState(page);
          assert.equal(stored.sessionCount, 84, 'Aucune pièce enregistrée par ces interactions');
        },
      },
      {
        name: 'Retouche : deux notes confirmées après validation et commit',
        async run() {
          await fresh();
          await clickRetouche(page);
          await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
          await clickDefectCard(page, 'Points cassés');
          await clickDefectCard(page, 'Tache');
          await setComment(page, 'Fermeture à reprendre');
          await attachPhoto(page);
          await page.waitFor("Boolean(document.querySelector('.qc-photo-preview img'))");
          await resetSoundLog(page);
          const commitsBefore = await getCommitCount(page);
          await clickValidate(page);
          await waitForFeedback(page, 'n° 85');
          await waitForCue(page, 'retouche');
          await waitForModalGone(page);
          await sleep(160);
          const events = await getSoundEvents(page);
          assert.equal(events.length, 1, 'Un seul son pour la retouche');
          assertCommittedCue(events[0], 'retouche', { commitsBefore, label: 'Retouche' });
          const stored = await getStoredState(page);
          assert.equal(stored.sessionCount, 85);
          assert.equal(stored.lastEvent.outcome, 'retouche');
          assert.deepEqual(stored.lastEvent.defectIds, ['def-points-casses', 'def-tache']);
          assert.equal(stored.lastEvent.photoAttached, true);
        },
      },
      {
        name: 'Rejeté : silence avant confirmation, double ton retenu après confirmation explicite',
        async run() {
          await fresh();
          await clickRejete(page);
          await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
          await clickDefectCard(page, 'Couture mal faite / mal achevée');
          await clickDefectCard(page, 'Tache');
          await setComment(page, 'Couture à reprendre impossible');
          await resetSoundLog(page);
          await clickValidate(page);
          await page.waitFor("Boolean(document.querySelector('.qc-reject-modal'))");
          await assertSilent(page, 'Ouverture de la confirmation de rejet');
          let stored = await getStoredState(page);
          assert.equal(stored.sessionCount, 84, 'Aucun enregistrement avant la confirmation');
          const commitsBefore = await getCommitCount(page);
          await clickConfirmReject(page);
          await waitForFeedback(page, 'n° 85');
          await waitForCue(page, 'rejete');
          await waitForModalGone(page);
          await sleep(160);
          const events = await getSoundEvents(page);
          assert.equal(events.length, 1, 'Un seul son pour le rejet');
          assertCommittedCue(events[0], 'rejete', { commitsBefore, label: 'Rejeté' });
          stored = await getStoredState(page);
          assert.equal(stored.sessionCount, 85);
          assert.equal(stored.lastEvent.outcome, 'rejete');
          assert.equal(stored.counts.firstPass.rejete, 2);
        },
      },
      {
        name: 'Recontrôle : tonalité dédiée pour le premier contrôle et la retouche en recontrôle',
        async run() {
          await fresh();
          await clickMode(page, 'Recontrôle');
          await resetSoundLog(page);
          let commitsBefore = await getCommitCount(page);
          await clickConforme(page);
          await waitForFeedback(page, 'n° 85');
          await waitForCue(page, 'recontrole');
          await sleep(160);
          let events = await getSoundEvents(page);
          assert.equal(events.length, 1, 'Un seul son pour le recontrôle conforme');
          assertCommittedCue(events[0], 'recontrole', { commitsBefore, label: 'Recontrôle conforme' });
          let stored = await getStoredState(page);
          assert.equal(stored.lastEvent.mode, 'reinspection');
          assert.deepEqual(stored.counts.reinspection, { conforme: 1, retouche: 0, rejete: 0 });

          await resetSoundLog(page);
          await clickRetouche(page);
          await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
          await clickDefectCard(page, 'Points sautés');
          await resetSoundLog(page);
          commitsBefore = await getCommitCount(page);
          await clickValidate(page);
          await waitForFeedback(page, 'n° 86');
          await waitForCue(page, 'recontrole');
          await waitForModalGone(page);
          await sleep(160);
          events = await getSoundEvents(page);
          assert.equal(events.length, 1, 'Un seul son pour la retouche en recontrôle');
          assertCommittedCue(events[0], 'recontrole', { commitsBefore, label: 'Recontrôle retouche' });
          assert.equal(events.some((event) => event.cue === 'retouche'), false, 'Pas de son de premier contrôle');
          stored = await getStoredState(page);
          assert.equal(stored.lastEvent.mode, 'reinspection');
          assert.deepEqual(stored.counts.firstPass, { conforme: 76, retouche: 7, rejete: 1 });
          assert.deepEqual(stored.counts.reinspection, { conforme: 1, retouche: 1, rejete: 0 });
        },
      },
      {
        name: 'Annuler : tonalité descendante après restauration locale',
        async run() {
          await fresh();
          await clickConforme(page);
          await waitForFeedback(page, 'n° 85');
          await waitForCue(page, 'conforme');
          await resetSoundLog(page);
          const commitsBefore = await getCommitCount(page);
          await clickUndo(page);
          await waitForFeedback(page, 'Action annulée');
          await waitForCue(page, 'annuler');
          await sleep(160);
          const events = await getSoundEvents(page);
          assert.equal(events.length, 1, 'Un seul son pour l’annulation');
          assertCommittedCue(events[0], 'annuler', { commitsBefore, label: 'Annuler' });
          const dom = await getDomState(page);
          assert.equal(dom.controlled, 84);
          const stored = await getStoredState(page);
          assert.equal(stored.sessionCount, 84);
          assert.equal(stored.pastLength, 0);
          assert.equal(stored.eventsCount, 5, 'Événement conservé dans le journal après annulation');
        },
      },
      {
        name: 'Échec d’enregistrement : son d’erreur seul, aucun succès ; reprise sans doublon',
        async run() {
          await fresh();
          await resetSoundLog(page);
          await armStorageFailure(page, 'sessions');
          await clickConforme(page);
          await waitForWorkspaceError(page);
          await waitForCue(page, 'erreur');
          await sleep(180);
          let events = await getSoundEvents(page);
          assert.deepEqual(events.map((event) => event.cue), ['erreur'], 'Échec Conforme : seul le son d’erreur');
          assert.ok(Math.abs(events[0].volume - DISCREET_VOLUME) < 0.011, 'Son d’erreur discret');
          let stored = await getStoredState(page);
          assert.equal(stored.sessionCount, 84, 'Aucune pièce enregistrée après échec');
          assert.equal(stored.eventsCount, 4);

          await disarmStorageFailure(page);
          await resetSoundLog(page);
          let commitsBefore = await getCommitCount(page);
          await clickRetry(page);
          await waitForFeedback(page, 'n° 85');
          await waitForCue(page, 'conforme');
          await sleep(160);
          events = await getSoundEvents(page);
          assert.equal(events.length, 1, 'Reprise Conforme : un seul son de succès');
          assertCommittedCue(events[0], 'conforme', { commitsBefore, label: 'Reprise Conforme' });
          stored = await getStoredState(page);
          assert.equal(stored.sessionCount, 85);

          // Échec puis reprise dans la modale de retouche
          await clickRetouche(page);
          await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
          await clickDefectCard(page, 'Tache');
          await armStorageFailure(page, 'sessions');
          await resetSoundLog(page);
          await clickValidate(page);
          await waitForModalError(page);
          await waitForCue(page, 'erreur');
          await sleep(180);
          events = await getSoundEvents(page);
          assert.deepEqual(events.map((event) => event.cue), ['erreur'], 'Échec Retouche : seul le son d’erreur');
          let draft = await getDraftState(page);
          assert.equal(draft.modal, 'defects');
          assert.deepEqual(draft.selectedCards, ['Tache']);
          stored = await getStoredState(page);
          assert.equal(stored.sessionCount, 85);
          assert.equal(stored.eventsCount, 5);
          await disarmStorageFailure(page);

          await resetSoundLog(page);
          commitsBefore = await getCommitCount(page);
          await clickRetry(page);
          await waitForFeedback(page, 'n° 86');
          await waitForCue(page, 'retouche');
          await waitForModalGone(page);
          await sleep(180);
          events = await getSoundEvents(page);
          assert.equal(events.length, 1, 'Reprise Retouche : un seul son de succès');
          assertCommittedCue(events[0], 'retouche', { commitsBefore, label: 'Reprise Retouche' });
          stored = await getStoredState(page);
          assert.equal(stored.sessionCount, 86);
          assert.equal(stored.lastEvent.outcome, 'retouche');
        },
      },
      {
        name: 'Échec d’annulation : son d’erreur puis tonalité descendante unique à la reprise',
        async run() {
          await fresh();
          await clickConforme(page);
          await waitForFeedback(page, 'n° 85');
          await waitForCue(page, 'conforme');
          await armStorageFailure(page, 'sessions');
          await resetSoundLog(page);
          await clickUndo(page);
          await waitForWorkspaceError(page);
          await waitForCue(page, 'erreur');
          await sleep(180);
          let events = await getSoundEvents(page);
          assert.deepEqual(events.map((event) => event.cue), ['erreur'], 'Échec Annuler : seul le son d’erreur');
          let stored = await getStoredState(page);
          assert.equal(stored.sessionCount, 85);
          assert.equal(stored.pastLength, 1);
          await disarmStorageFailure(page);

          await resetSoundLog(page);
          const commitsBefore = await getCommitCount(page);
          await clickRetry(page);
          await waitForFeedback(page, 'Action annulée');
          await waitForCue(page, 'annuler');
          await sleep(160);
          events = await getSoundEvents(page);
          assert.equal(events.length, 1, 'Reprise Annuler : un seul son');
          assertCommittedCue(events[0], 'annuler', { commitsBefore, label: 'Reprise Annuler' });
          stored = await getStoredState(page);
          assert.equal(stored.sessionCount, 84);
          assert.equal(stored.pastLength, 0);
        },
      },
      {
        name: 'Double clic et traitement répété : un seul son par opération',
        async run() {
          await fresh();
          await resetSoundLog(page);
          const commitsBefore = await getCommitCount(page);
          await doubleClick(page, '.qc-btn-conforme');
          await waitForFeedback(page, 'n° 85');
          await waitForCue(page, 'conforme');
          await sleep(300);
          const events = await getSoundEvents(page);
          assert.equal(events.length, 1, 'Double clic Conforme : un seul son');
          assertCommittedCue(events[0], 'conforme', { commitsBefore, label: 'Double clic Conforme' });
          let stored = await getStoredState(page);
          assert.equal(stored.sessionCount, 85);
          assert.equal(stored.eventsCount, 5);

          const dedupe = await page.evaluate(`(async () => {
            const sound = await import('/src/qc/sound/soundFeedback.js');
            sound.applySoundPreferences({ enabled: true, level: 'discreet' });
            window.__qcSoundEvents.length = 0;
            const result = { event: { id: 'evt-dedupe-suite' } };
            const recordFirst = sound.playRecordCue(result, { outcome: 'conforme', mode: 'firstPass' });
            const recordSecond = sound.playRecordCue(result, { outcome: 'conforme', mode: 'firstPass' });
            const undoResult = { undoneEventId: 'evt-undo-dedupe-suite' };
            const undoFirst = sound.playUndoCue(undoResult);
            const undoSecond = sound.playUndoCue(undoResult);
            return {
              recordFirst,
              recordSecond,
              undoFirst,
              undoSecond,
              events: window.__qcSoundEvents.map((event) => event.cue),
            };
          })()`);
          assert.equal(dedupe.recordFirst, true);
          assert.equal(dedupe.recordSecond, false, 'Même événement : pas de seconde lecture');
          assert.equal(dedupe.undoFirst, true);
          assert.equal(dedupe.undoSecond, false, 'Même annulation : pas de seconde lecture');
          assert.deepEqual(dedupe.events, ['conforme', 'annuler']);
          stored = await getStoredState(page);
          assert.equal(stored.sessionCount, 85);
        },
      },
      {
        name: 'Test des sons : six sons ordonnés, discret puis normal, arrêt à la fermeture',
        async run() {
          await fresh();
          await openSettings(page);
          const initial = await page.evaluate(`(() => {
            const text = (selector) => document.querySelector(selector)?.textContent.replace(/\\s+/g, ' ').trim() || null;
            return {
              title: text('#qc-settings-title'),
              eyebrow: text('.qc-settings-eyebrow'),
              sub: text('.qc-settings-modal .qc-modal-sub'),
              toggleChecked: document.querySelector('[data-testid=sound-toggle]')?.getAttribute('aria-checked'),
              toggleLabel: text('#qc-sound-toggle-label'),
              toggleHint: text('.qc-setting-row .qc-setting-hint'),
              levelLabel: text('#qc-sound-level-label'),
              discreetChecked: document.querySelector('[data-testid=sound-level-discreet]')?.getAttribute('aria-checked'),
              normalChecked: document.querySelector('[data-testid=sound-level-normal]')?.getAttribute('aria-checked'),
              levelNames: Array.from(document.querySelectorAll('.qc-level-name')).map((el) => el.textContent.trim()),
              levelHints: Array.from(document.querySelectorAll('.qc-level-hint')).map((el) => el.textContent.trim()),
              testDisabled: document.querySelector('[data-testid=sound-test]')?.disabled,
              testLabel: text('[data-testid=sound-test]'),
              testHint: text('.qc-test-hint'),
              footNote: text('.qc-settings-foot-note'),
              closeLabel: text('.qc-settings-close'),
            };
          })()`);
          assert.equal(initial.title, 'Paramètres');
          assert.equal(initial.eyebrow, "PRÉFÉRENCES DE L'APPLICATION");
          assert.equal(initial.sub, 'Réglages locaux de cette tablette, conservés après redémarrage.');
          assert.equal(initial.toggleChecked, 'true');
          assert.equal(initial.toggleLabel, 'Sons activés');
          assert.equal(initial.toggleHint, 'Confirmation discrète après chaque enregistrement réussi.');
          assert.equal(initial.levelLabel, 'Volume des sons');
          assert.equal(initial.discreetChecked, 'true');
          assert.equal(initial.normalChecked, 'false');
          assert.deepEqual(initial.levelNames, ['Discret', 'Normal']);
          assert.deepEqual(initial.levelHints, ['Recommandé en atelier', 'Atmosphère bruyante']);
          assert.equal(initial.testDisabled, false);
          assert.equal(initial.testLabel, 'Tester les sons');
          assert.equal(
            initial.testHint,
            'Joue les six sons dans l’ordre : conforme, retouche, rejeté, recontrôle, annuler, erreur.',
          );
          assert.equal(initial.footNote, 'Enregistré localement sur cet appareil.');
          assert.equal(initial.closeLabel, 'Fermer');

          await resetSoundLog(page);
          await click(page, '[data-testid=sound-test]');
          await page.waitFor(
            "document.querySelector('[data-testid=sound-test]')?.getAttribute('aria-busy') === 'true'",
            { timeout: 1000, message: 'Lecture des sons non démarrée' },
          );
          const sequence = await waitForSoundCount(page, 6, 4500);
          await page.waitFor(
            "document.querySelector('[data-testid=sound-test]')?.getAttribute('aria-busy') !== 'true'",
            { timeout: 1500, message: 'Lecture des sons non terminée' },
          );
          assert.deepEqual(sequence.map((event) => event.cue), SOUND_TEST_ORDER);
          for (const event of sequence) {
            assert.ok(Math.abs(event.volume - DISCREET_VOLUME) < 0.011, `Test ${event.cue} : volume discret`);
            assert.match(event.src, new RegExp(`${event.cue}\\.wav`));
          }
          for (let index = 1; index < sequence.length; index += 1) {
            assert.ok(
              sequence[index].at - sequence[index - 1].at >= 200,
              'Sons du test espacés et non superposés',
            );
          }
          assert.equal(
            await page.evaluate("document.querySelector('[data-testid=sound-test]')?.textContent.replace(/\\s+/g, ' ').trim()"),
            'Tester les sons',
          );

          // Navigation clavier dans le groupe de volume puis niveau Normal
          await page.evaluate(`(() => {
            const discreet = document.querySelector('[data-testid=sound-level-discreet]');
            discreet.focus();
            discreet.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
            return true;
          })()`);
          await page.waitFor(
            "document.querySelector('[data-testid=sound-level-normal]')?.getAttribute('aria-checked') === 'true'",
          );
          await page.waitFor(
            "document.activeElement && document.activeElement.getAttribute('data-testid') === 'sound-level-normal'",
            { message: 'Focus clavier non déplacé sur Normal' },
          );
          await page.evaluate(`(() => {
            document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }));
            return true;
          })()`);
          await page.waitFor(
            "document.querySelector('[data-testid=sound-level-discreet]')?.getAttribute('aria-checked') === 'true'",
          );
          await page.waitFor(
            "document.activeElement && document.activeElement.getAttribute('data-testid') === 'sound-level-discreet'",
            { message: 'Focus clavier non déplacé sur Discret' },
          );
          await page.evaluate(`(() => {
            document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
            return true;
          })()`);
          await page.waitFor(
            "document.querySelector('[data-testid=sound-level-normal]')?.getAttribute('aria-checked') === 'true'",
          );
          await page.waitFor(
            "document.activeElement && document.activeElement.getAttribute('data-testid') === 'sound-level-normal'",
            { message: 'Focus clavier non déplacé sur Normal' },
          );
          await waitForStoredPreferences(page, { enabled: true, level: 'normal' });
          const storedNormal = await getStoredSoundPreferences(page);
          assert.deepEqual(storedNormal.loaded, { enabled: true, level: 'normal' });
          assert.equal(storedNormal.raw.key, 'soundPreferences');
          assert.equal(storedNormal.raw.value.enabled, true);
          assert.equal(storedNormal.raw.value.level, 'normal');
          assert.equal(typeof storedNormal.raw.value.updatedAt, 'string');

          // Volume Normal appliqué au son suivant
          await closeSettings(page);
          await resetSoundLog(page);
          let commitsBefore = await getCommitCount(page);
          await clickConforme(page);
          await waitForFeedback(page, 'n° 85');
          await waitForCue(page, 'conforme');
          await sleep(160);
          let events = await getSoundEvents(page);
          assert.equal(events.length, 1);
          assertCommittedCue(events[0], 'conforme', {
            commitsBefore,
            volume: NORMAL_VOLUME,
            label: 'Conforme volume normal',
          });

          // Interruption du test à la fermeture
          await openSettings(page);
          await resetSoundLog(page);
          await click(page, '[data-testid=sound-test]');
          await waitForSoundCount(page, 2, 2500);
          await closeSettings(page);
          const countAtClose = (await getSoundEvents(page)).length;
          await sleep(800);
          assert.equal((await getSoundEvents(page)).length, countAtClose, 'Séquence arrêtée à la fermeture');
          assert.ok(countAtClose <= 3, 'Tous les sons n’ont pas été joués après fermeture');
        },
      },
      {
        name: 'Sourdine immédiate et préférences conservées après redémarrage',
        async run() {
          await fresh();
          await openSettings(page);
          await click(page, '[data-testid=sound-toggle]');
          await page.waitFor(
            "document.querySelector('[data-testid=sound-toggle]')?.getAttribute('aria-checked') === 'false'",
          );
          await waitForStoredPreferences(page, { enabled: false, level: 'discreet' });
          const mutedUi = await page.evaluate(`(() => {
            const text = (selector) => document.querySelector(selector)?.textContent.replace(/\\s+/g, ' ').trim() || null;
            return {
              label: text('#qc-sound-toggle-label'),
              hint: text('.qc-setting-row .qc-setting-hint'),
              testDisabled: document.querySelector('[data-testid=sound-test]')?.disabled,
              testHint: text('.qc-test-hint'),
              iconOff: Boolean(document.querySelector('.qc-settings-icon.off')),
            };
          })()`);
          assert.equal(mutedUi.label, 'Sons désactivés');
          assert.equal(mutedUi.hint, 'Aucun son ne sera joué. Les confirmations visuelles restent actives.');
          assert.equal(mutedUi.testDisabled, true);
          assert.equal(mutedUi.testHint, 'Réactivez les sons pour lancer le test.');
          assert.equal(mutedUi.iconOff, true);

          // Le réglage est immédiatement actif pour la session courante
          await closeSettings(page);
          await resetSoundLog(page);
          await clickConforme(page);
          await waitForFeedback(page, 'n° 85');
          await assertSilent(page, 'Conforme son coupé');
          let dom = await getDomState(page);
          assert.equal(dom.controlled, 85);
          assert.equal(dom.feedbackTone, 'conforme', 'Confirmation visuelle toujours présente');
          let stored = await getStoredState(page);
          assert.equal(stored.sessionCount, 85);

          // Même en erreur, aucun son quand la sourdine est active
          await armStorageFailure(page, 'sessions');
          await resetSoundLog(page);
          await clickConforme(page);
          await waitForWorkspaceError(page);
          await assertSilent(page, 'Erreur son coupé');
          await disarmStorageFailure(page);
          await resetSoundLog(page);
          await clickRetry(page);
          await waitForFeedback(page, 'n° 86');
          await assertSilent(page, 'Reprise son coupé');
          stored = await getStoredState(page);
          assert.equal(stored.sessionCount, 86);

          // Redémarrage : sourdine conservée
          await reloadApp(page);
          await resetSoundLog(page);
          await openSettings(page);
          const afterReload = await page.evaluate(`(() => ({
            checked: document.querySelector('[data-testid=sound-toggle]')?.getAttribute('aria-checked'),
            label: document.querySelector('#qc-sound-toggle-label')?.textContent.trim(),
            discreet: document.querySelector('[data-testid=sound-level-discreet]')?.getAttribute('aria-checked'),
            normal: document.querySelector('[data-testid=sound-level-normal]')?.getAttribute('aria-checked'),
            testDisabled: document.querySelector('[data-testid=sound-test]')?.disabled,
          }))()`);
          assert.deepEqual(afterReload, {
            checked: 'false',
            label: 'Sons désactivés',
            discreet: 'true',
            normal: 'false',
            testDisabled: true,
          });
          await closeSettings(page);
          await clickConforme(page);
          await waitForFeedback(page, 'n° 87');
          await assertSilent(page, 'Après redémarrage son coupé');
          stored = await getStoredState(page);
          assert.equal(stored.sessionCount, 87);

          // Réactivation + choix Normal conservés après redémarrage
          await openSettings(page);
          await click(page, '[data-testid=sound-level-normal]');
          await waitForStoredPreferences(page, { enabled: false, level: 'normal' });
          await click(page, '[data-testid=sound-toggle]');
          await waitForStoredPreferences(page, { enabled: true, level: 'normal' });
          await closeSettings(page);
          await resetSoundLog(page);
          const commitsBefore = await getCommitCount(page);
          await clickConforme(page);
          await waitForFeedback(page, 'n° 88');
          await waitForCue(page, 'conforme');
          await sleep(160);
          const events = await getSoundEvents(page);
          assert.equal(events.length, 1);
          assertCommittedCue(events[0], 'conforme', {
            commitsBefore,
            volume: NORMAL_VOLUME,
            label: 'Réactivé Normal',
          });

          await reloadApp(page);
          await resetSoundLog(page);
          await openSettings(page);
          const persisted = await page.evaluate(`(() => ({
            checked: document.querySelector('[data-testid=sound-toggle]')?.getAttribute('aria-checked'),
            label: document.querySelector('#qc-sound-toggle-label')?.textContent.trim(),
            discreet: document.querySelector('[data-testid=sound-level-discreet]')?.getAttribute('aria-checked'),
            normal: document.querySelector('[data-testid=sound-level-normal]')?.getAttribute('aria-checked'),
            testDisabled: document.querySelector('[data-testid=sound-test]')?.disabled,
          }))()`);
          assert.deepEqual(persisted, {
            checked: 'true',
            label: 'Sons activés',
            discreet: 'false',
            normal: 'true',
            testDisabled: false,
          });
          const restored = await getStoredSoundPreferences(page);
          assert.deepEqual(restored.loaded, { enabled: true, level: 'normal' });
          await assertSilent(page, 'Réouverture après redémarrage');
        },
      },
      {
        name: 'Échec d’enregistrement des préférences : réglage actif pour la session, reprise et persistance',
        async run() {
          await fresh();
          await openSettings(page);
          await armStorageFailure(page, 'meta');
          await click(page, '[data-testid=sound-toggle]');
          await page.waitFor("Boolean(document.querySelector('[data-testid=settings-error]'))", {
            message: 'Erreur d’enregistrement des préférences non affichée',
          });
          const errorState = await page.evaluate(`(() => {
            const text = (selector) => document.querySelector(selector)?.textContent.replace(/\\s+/g, ' ').trim() || null;
            return {
              error: text('[data-testid=settings-error] .qc-save-alert-text'),
              footNote: text('.qc-settings-foot-note'),
              checked: document.querySelector('[data-testid=sound-toggle]')?.getAttribute('aria-checked'),
              label: text('#qc-sound-toggle-label'),
              retryLabel: text('.qc-settings-alert .qc-btn-retry'),
            };
          })()`);
          assert.equal(errorState.error, SOUND_PREFERENCES_ERROR_MESSAGE);
          assert.equal(errorState.footNote, 'Enregistrement impossible — réglage actif pour cette session.');
          assert.equal(errorState.checked, 'false', 'Sourdine active pour la session malgré l’échec');
          assert.equal(errorState.label, 'Sons désactivés');
          assert.equal(errorState.retryLabel, 'Réessayer');
          let storedPrefs = await getStoredSoundPreferences(page);
          assert.equal(storedPrefs.raw, null, 'Aucune préférence écrite après échec');
          assert.deepEqual(storedPrefs.loaded, { enabled: true, level: 'discreet' });

          // Le réglage reste actif pour la session courante
          await resetSoundLog(page);
          await closeSettings(page);
          await clickConforme(page);
          await waitForFeedback(page, 'n° 85');
          await assertSilent(page, 'Sourdine de session après échec');
          let dom = await getDomState(page);
          assert.equal(dom.controlled, 85);

          // Reprise de l’enregistrement des préférences
          await openSettings(page);
          await click(page, '.qc-settings-alert .qc-btn-retry');
          await waitForStoredPreferences(page, { enabled: false, level: 'discreet' });
          await page.waitFor("!document.querySelector('[data-testid=settings-error]')", {
            message: 'Alerte d’échec toujours visible après reprise',
          });
          storedPrefs = await getStoredSoundPreferences(page);
          assert.equal(storedPrefs.raw.value.enabled, false);
          assert.equal(storedPrefs.raw.value.level, 'discreet');
          assert.equal(typeof storedPrefs.raw.value.updatedAt, 'string');

          await reloadApp(page);
          await resetSoundLog(page);
          await openSettings(page);
          assert.equal(
            await page.evaluate("document.querySelector('[data-testid=sound-toggle]')?.getAttribute('aria-checked')"),
            'false',
          );
          await closeSettings(page);
          await clickConforme(page);
          await waitForFeedback(page, 'n° 86');
          await assertSilent(page, 'Sourdine persistée après reprise');
          dom = await getDomState(page);
          assert.equal(dom.controlled, 86);
        },
      },
      {
        name: 'Sauvegarde : préférences sonores validées, refus des valeurs invalides',
        async run() {
          await fresh();
          await openSettings(page);
          await click(page, '[data-testid=sound-level-normal]');
          await waitForStoredPreferences(page, { enabled: true, level: 'normal' });
          await closeSettings(page);

          const backupCheck = await page.evaluate(`(async () => {
            const repo = await import('/src/qc/storage/backupRepository.js');
            const config = await import('/src/qc/config/soundPreferences.js');
            const backup = await repo.createBackup();
            const record = backup.data.meta.find((item) => item.key === config.SOUND_PREFERENCES_KEY) || null;
            const roundTrip = repo.parseBackupText(JSON.stringify(backup));
            const roundTripRecord = roundTrip.data.meta.find((item) => item.key === config.SOUND_PREFERENCES_KEY) || null;

            const tampered = JSON.parse(JSON.stringify(backup));
            const tamperedRecord = tampered.data.meta.find((item) => item.key === config.SOUND_PREFERENCES_KEY);
            tamperedRecord.value = { enabled: 'oui', level: 'fort' };
            let parseError = null;
            try {
              repo.parseBackupText(JSON.stringify(tampered));
            } catch (error) {
              parseError = { name: error.name, code: error.code, message: error.message };
            }
            let restoreError = null;
            try {
              await repo.restoreBackup(tampered, { confirm: true });
            } catch (error) {
              restoreError = { name: error.name, code: error.code, message: error.message };
            }

            const legacy = JSON.parse(JSON.stringify(backup));
            legacy.data.meta = legacy.data.meta.filter((item) => item.key !== config.SOUND_PREFERENCES_KEY);
            let legacyOk = false;
            try {
              const parsedLegacy = repo.parseBackupText(JSON.stringify(legacy));
              legacyOk = !parsedLegacy.data.meta.some((item) => item.key === config.SOUND_PREFERENCES_KEY);
            } catch (error) {
              legacyOk = false;
            }
            return { record, roundTripRecord, parseError, restoreError, legacyOk };
          })()`);

          assert.ok(backupCheck.record, 'Préférences sonores incluses dans la sauvegarde');
          assert.equal(backupCheck.record.value.enabled, true);
          assert.equal(backupCheck.record.value.level, 'normal');
          assert.equal(typeof backupCheck.record.value.updatedAt, 'string');
          assert.deepEqual(backupCheck.roundTripRecord.value.enabled, true);
          assert.equal(backupCheck.roundTripRecord.value.level, 'normal');
          assert.deepEqual(backupCheck.parseError, {
            name: 'StorageError',
            code: 'BACKUP_INVALID',
            message: 'Préférences sonores invalides dans la sauvegarde.',
          });
          assert.deepEqual(backupCheck.restoreError, {
            name: 'StorageError',
            code: 'BACKUP_INVALID',
            message: 'Préférences sonores invalides dans la sauvegarde.',
          });
          assert.equal(backupCheck.legacyOk, true, 'Ancienne sauvegarde sans préférences acceptée');
          const storedPrefs = await getStoredSoundPreferences(page);
          assert.deepEqual(storedPrefs.loaded, { enabled: true, level: 'normal' }, 'Données locales intactes');
        },
      },
      {
        name: 'Focus des modales : piège de tabulation, Échap et retour du focus',
        async run() {
          await fresh();
          await page.evaluate(`(() => {
            const button = document.querySelector('.qc-nav-settings');
            button.focus();
            button.click();
            return true;
          })()`);
          await page.waitFor("Boolean(document.querySelector('[data-testid=settings-modal]'))");
          await page.waitFor(
            "Boolean(document.activeElement && document.querySelector('[data-testid=settings-modal]').contains(document.activeElement))",
            { message: 'Focus non déplacé dans les paramètres' },
          );

          const trap = await page.evaluate(`(() => {
            const modal = document.querySelector('[data-testid=settings-modal]');
            const focusables = Array.from(modal.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])')).filter((el) => el.tabIndex >= 0 && el.getClientRects().length > 0);
            const first = focusables[0];
            const last = focusables[focusables.length - 1];
            last.focus();
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
            const forwardWraps = document.activeElement === first;
            first.focus();
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }));
            const backwardWraps = document.activeElement === last;
            document.querySelector('.qc-nav-settings').focus();
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
            const pullsInside = modal.contains(document.activeElement);
            return {
              count: focusables.length,
              firstLabel: first ? first.getAttribute('aria-label') : null,
              lastClass: last ? last.className : null,
              forwardWraps,
              backwardWraps,
              pullsInside,
            };
          })()`);
          assert.ok(trap.count >= 5, 'Contrôles focusables dans les paramètres');
          assert.equal(trap.firstLabel, 'Fermer les paramètres');
          assert.match(trap.lastClass, /qc-settings-close/);
          assert.equal(trap.forwardWraps, true, 'Tab boucle vers le premier contrôle');
          assert.equal(trap.backwardWraps, true, 'Maj+Tab boucle vers le dernier contrôle');
          assert.equal(trap.pullsInside, true, 'Tab depuis l’extérieur ramène dans la modale');
          await assertSilent(page, 'Focus dans les paramètres');

          await pressEscape(page);
          await page.waitFor("!document.querySelector('[data-testid=settings-modal]')", {
            message: 'Échap ne ferme pas les paramètres',
          });
          await page.waitFor(
            "document.activeElement && document.activeElement.classList.contains('qc-nav-settings')",
            { timeout: 2000, message: 'Focus non restitué au bouton Paramètres' },
          );

          // Modale de défauts : focus piégé dans le dialogue et restitué au bouton d’ouverture
          await page.evaluate(`(() => {
            const button = document.querySelector('.qc-btn-retouche');
            button.focus();
            button.click();
            return true;
          })()`);
          await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
          await page.waitFor(
            "Boolean(document.activeElement && document.querySelector('.qc-defect-modal').contains(document.activeElement))",
            { message: 'Focus non déplacé dans la modale de défauts' },
          );
          const defectTrap = await page.evaluate(`(() => {
            const modal = document.querySelector('.qc-defect-modal');
            const focusables = Array.from(modal.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])')).filter((el) => el.tabIndex >= 0 && el.getClientRects().length > 0);
            const first = focusables[0];
            const last = focusables[focusables.length - 1];
            first.focus();
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }));
            const backwardWraps = document.activeElement === last;
            last.focus();
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
            const forwardWraps = document.activeElement === first;
            return { forwardWraps, backwardWraps };
          })()`);
          assert.equal(defectTrap.forwardWraps, true, 'Retouche : Tab boucle dans la modale');
          assert.equal(defectTrap.backwardWraps, true, 'Retouche : Maj+Tab boucle dans la modale');
          await pressEscape(page);
          await waitForModalGone(page);
          await page.waitFor(
            "document.activeElement && document.activeElement.classList.contains('qc-btn-retouche')",
            { timeout: 2000, message: 'Focus non restitué au bouton Retouche' },
          );
          await assertSilent(page, 'Navigation clavier dans les modales');
        },
      },
    ];

    const summary = await runCases('Retour sonore, paramètres et accessibilité', cases, { base });
    const pageErrors = page.errors.slice();
    if (pageErrors.length > 0) {
      console.log(`\n  Erreurs JS inattendues pendant les tests sonores :\n      ${pageErrors.join('\n      ')}`);
      summary.failed += pageErrors.length;
    }
    return summary;
  } finally {
    await page.close();
  }
}
