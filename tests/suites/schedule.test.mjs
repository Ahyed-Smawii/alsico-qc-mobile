import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { launchBrowser } from '../lib/cdp.mjs';
import { runCases } from '../lib/runner.mjs';
import { gotoApp, click, clickNavTab } from '../lib/app.mjs';

const PILOT_LINE = 'Chaîne pilote';
const PILOT_INSPECTOR = 'REF-PILOTE-01';

async function startPilotServer(projectRoot) {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const port = 6400 + Math.floor(Math.random() * 900);
    let server = null;
    try {
      server = await createServer({
        root: projectRoot,
        mode: 'pilot',
        logLevel: 'error',
        server: { host: '127.0.0.1', port, strictPort: true },
      });
      await server.listen();
      return { server, base: `http://127.0.0.1:${port}` };
    } catch (error) {
      if (server) {
        try {
          await server.close();
        } catch {
          /* ignore */
        }
      }
      if (attempt === 9) throw error;
    }
  }
  throw new Error('Impossible de démarrer le serveur Vite pilote de test.');
}

async function setField(page, selector, value) {
  return page.evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) throw new Error('Champ introuvable : ' + ${JSON.stringify(selector)});
    let proto = window.HTMLInputElement.prototype;
    if (el.tagName === 'SELECT') proto = window.HTMLSelectElement.prototype;
    if (el.tagName === 'TEXTAREA') proto = window.HTMLTextAreaElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    setter.call(el, ${JSON.stringify(String(value))});
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
}

async function waitForText(page, selector, expected, timeout = 8000) {
  await page.waitFor(
    `(document.querySelector(${JSON.stringify(selector)})?.textContent || '').includes(${JSON.stringify(expected)})`,
    { timeout, message: `Texte attendu dans ${selector} : ${expected}` },
  );
}

async function waitForSelector(page, selector, timeout = 8000) {
  await page.waitFor(`Boolean(document.querySelector(${JSON.stringify(selector)}))`, {
    timeout,
    message: `Sélecteur attendu : ${selector}`,
  });
}

async function readStores(page) {
  return page.evaluate(`(async () => {
    const db = await import('/src/qc/storage/database.js');
    const schema = await import('/src/qc/storage/schema.js');
    const S = schema.STORES;
    const names = [
      S.META,
      S.ORDERS,
      S.SESSIONS,
      S.EVENTS,
      S.JOURNAL,
      S.PHOTOS,
      S.SCHEDULE_SNAPSHOTS,
      S.SCHEDULE_DAYS,
      S.SCHEDULE_ENTRIES,
      S.INSPECTION_PERIODS,
      S.ORDER_TRANSITIONS,
    ];
    return db.withTransaction(names, 'readonly', async (transaction) => {
      const out = {};
      for (const name of names) {
        out[name] = await db.requestAsPromise(transaction.objectStore(name).getAll());
      }
      out.metaMap = Object.fromEntries(out.meta.map((record) => [record.key, record.value]));
      return out;
    });
  })()`);
}

async function configureWorkstation(page, { ligne = PILOT_LINE, inspecteur = PILOT_INSPECTOR } = {}) {
  await click(page, '.qc-nav-settings');
  await waitForSelector(page, '[data-testid=settings-modal]');
  await setField(page, '#qc-workstation-ligne', ligne);
  await setField(page, '#qc-workstation-inspecteur', inspecteur);
  await setField(page, '#qc-workstation-langue', 'fr');
  await click(page, '[data-testid=workstation-save]');
  await waitForText(page, '.qc-workstation-status', 'Poste de travail enregistré localement.');
  await click(page, '.qc-settings-close');
  await page.waitFor("!document.querySelector('[data-testid=settings-modal]')", {
    message: 'Modale des paramètres toujours ouverte',
  });
}

async function openPlanning(page) {
  await clickNavTab(page, 'Planning');
  await waitForSelector(page, '[data-testid=planning-view]');
}

async function openImportModal(page) {
  const trigger = await page.evaluate(
    "document.querySelector('[data-testid=planning-import-empty]') ? '[data-testid=planning-import-empty]' : '[data-testid=planning-import-open]'",
  );
  await click(page, trigger);
  await waitForSelector(page, '[data-testid=schedule-import-modal]');
}

async function loadDemoPreview(page) {
  await click(page, '[data-testid=schedule-demo-load]');
  await waitForText(page, '[data-testid=schedule-preview-state]', 'Prêt à appliquer');
}

async function applyDemoPreview(page) {
  await click(page, '[data-testid=schedule-apply]');
  await page.waitFor("!document.querySelector('[data-testid=schedule-import-modal]')", {
    message: 'Modale d’import toujours ouverte après application',
  });
}

async function preparePilot(page, base, configure = true) {
  await gotoApp(page, base);
  if (configure) await configureWorkstation(page);
}

async function importDemoFromPlanning(page, base) {
  await preparePilot(page, base);
  await openPlanning(page);
  await waitForSelector(page, '[data-testid=planning-empty]');
  await openImportModal(page);
  await loadDemoPreview(page);
  await applyDemoPreview(page);
  await waitForSelector(page, '[data-testid=ready-to-start]');
}

async function readPlanningView(page) {
  return page.evaluate(`(() => {
    const clean = (el) => (el ? el.textContent.replace(/\\s+/g, ' ').trim() : null);
    const facts = Array.from(document.querySelectorAll('.qc-planning-fact')).map((node) => ({
      label: clean(node.querySelector('.qc-planning-fact-label')),
      value: clean(node.querySelector('.qc-planning-fact-value')),
    }));
    const rows = Array.from(document.querySelectorAll('[data-testid^=planning-row-]')).map((row) => {
      const ddValues = Array.from(row.querySelectorAll('.qc-planning-qty-main .qc-planning-qty-value')).map((el) => el.textContent.trim());
      return {
        testId: row.getAttribute('data-testid'),
        order: row.getAttribute('data-order'),
        status: row.getAttribute('data-status'),
        statusLabel: clean(row.querySelector('.qc-planning-status')),
        productionLabel: clean(row.querySelector('.qc-planning-prod-status')),
        qty: ddValues[0] ? Number(ddValues[0]) : null,
        position: clean(row.querySelector('.qc-planning-pos-num')),
        carryTag: clean(row.querySelector('.qc-planning-carry-tag')),
        progress: clean(row.querySelector('.qc-planning-progress-head strong')),
        startLabel: clean(row.querySelector('.qc-planning-start span')),
        hasStart: Boolean(row.querySelector('.qc-planning-start')),
        hasCancel: Boolean(row.querySelector('.qc-planning-cancel')),
      };
    });
    return {
      date: document.querySelector('#qc-planning-date')?.value || null,
      facts,
      rows,
      title: clean(document.querySelector('.qc-page-title')),
      error: clean(document.querySelector('[data-testid=schedule-error] .qc-save-alert-text')),
    };
  })()`);
}

async function readReadyView(page) {
  return page.evaluate(`(() => {
    const clean = (el) => (el ? el.textContent.replace(/\\s+/g, ' ').trim() : null);
    return {
      exists: Boolean(document.querySelector('[data-testid=ready-to-start]')),
      title: clean(document.querySelector('.qc-ready-view .qc-page-title')),
      orderNumber: clean(document.querySelector('.qc-ready-order-number')),
      position: clean(document.querySelector('.qc-ready-position')),
      startLabel: clean(document.querySelector('[data-testid=ready-start] span')),
      facts: Array.from(document.querySelectorAll('.qc-ready-facts > div')).map((node) => ({
        label: clean(node.querySelector('dt')),
        value: clean(node.querySelector('dd')),
      })),
      notice: clean(document.querySelector('[data-testid=app-notice] .qc-app-notice-text')),
    };
  })()`);
}

async function readPeriodState(page) {
  return page.evaluate(`(() => {
    const clean = (el) => (el ? el.textContent.replace(/\\s+/g, ' ').trim() : null);
    return {
      hasPeriodBar: Boolean(document.querySelector('[data-testid=period-bar]')),
      kicker: clean(document.querySelector('.qc-period-kicker')),
      orderNumber: clean(document.querySelector('.qc-period-order')),
      status: clean(document.querySelector('[data-testid=period-bar] .qc-planning-status')),
      target: clean(document.querySelector('.qc-period-target')),
      production: clean(document.querySelector('.qc-period-production')),
      progress: clean(document.querySelector('.qc-progress-value')),
      progressFoot: clean(document.querySelector('.qc-progress-foot')),
      reinspectionCount: clean(document.querySelector('[data-testid=period-reinspection-count]')),
      targetTitle: clean(document.querySelector('[data-testid=target-reached-panel] .qc-target-head-text strong')),
      targetSummary: Array.from(document.querySelectorAll('[data-testid=target-reached-panel] .qc-target-summary > div')).map((node) => ({
        label: clean(node.querySelector('dt')),
        value: clean(node.querySelector('dd')),
      })),
      targetNext: clean(document.querySelector('[data-testid=target-next-order]')),
      overAuthorized: clean(document.querySelector('[data-testid=target-over-authorized]')),
      blockedNote: clean(document.querySelector('[data-testid=target-firstpass-blocked]')),
      conformeDisabled: Boolean(document.querySelector('.qc-btn-conforme')?.disabled),
      activeMode: clean(document.querySelector('.qc-mode-btn.active')),
    };
  })()`);
}

async function attachFile(page, selector, name, content) {
  return page.evaluate(`(() => {
    const input = document.querySelector(${JSON.stringify(selector)});
    if (!input) throw new Error('Champ fichier introuvable : ' + ${JSON.stringify(selector)});
    const file = new File([${JSON.stringify(content)}], ${JSON.stringify(name)}, { type: 'application/json' });
    const transfer = new DataTransfer();
    transfer.items.add(file);
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
}

async function recordConformes(page, count) {
  for (let index = 0; index < count; index += 1) {
    const next = await page.evaluate(
      "document.querySelector('.qc-progress-value')?.textContent?.trim() || ''",
    );
    const current = Number(next.split('/')[0].trim());
    await click(page, '.qc-btn-conforme');
    await page.waitFor(
      `document.querySelector('.qc-progress-value')?.textContent.replace(/\\s+/g, ' ').trim() === ${JSON.stringify(`${current + 1} / ${next.split('/')[1].trim()}`)}`,
      { timeout: 8000, message: `Progression attendue : ${current + 1}` },
    );
  }
}

export async function runScheduleSuite({ projectRoot }) {
  const { server, base } = await startPilotServer(projectRoot);
  try {
    const repoPage = await launchBrowser({ width: 1280, height: 800 });
    let repoSummary = { suite: 'Planning pilote (dépôt)', passed: 0, total: 0, failed: 0 };
    try {
      await repoPage.navigate(`${base}/tests/harness.html`);
      await repoPage.waitFor("document.readyState === 'complete'");
      const names = await repoPage.evaluate(
        `(async () => { const mod = await import('/tests/browser/schedule-cases.js'); return mod.caseNames; })()`,
      );
      assert.ok(Array.isArray(names) && names.length >= 12, 'Cas de planning chargés');
      const cases = names.map((name) => ({
        name,
        async run() {
          const result = await repoPage.evaluate(
            `(async () => {
              const mod = await import('/tests/browser/schedule-cases.js');
              return mod.runCase(${JSON.stringify(name)});
            })()`,
          );
          if (!result.ok) {
            const error = new Error(result.error || 'Échec du cas de planning');
            if (result.stack) error.stack = result.stack;
            throw error;
          }
        },
      }));
      repoSummary = await runCases('Planning pilote (dépôt · IndexedDB)', cases, { base });
      const pageErrors = repoPage.errors.slice();
      if (pageErrors.length > 0) {
        console.log(`\n  Erreurs JS inattendues pendant les tests de planning :\n      ${pageErrors.join('\n      ')}`);
        repoSummary.failed += pageErrors.length;
      }
    } finally {
      await repoPage.close();
    }

    const page = await launchBrowser({ width: 1280, height: 900 });
    let uiSummary = { suite: 'Planning pilote (interface)', passed: 0, total: 0, failed: 0 };
    try {
      const uiCases = [
        {
          name: 'Premier démarrage sans planning : écran propre, aucune commande fictive, planning vide',
          async run() {
            await gotoApp(page, base);
            await waitForSelector(page, '[data-testid=first-launch]');
            const state = await page.evaluate(`(() => {
              const clean = (selector) => {
                const el = document.querySelector(selector);
                return el ? el.textContent.replace(/\\s+/g, ' ').trim() : null;
              };
              return {
                title: clean('.qc-first-launch .qc-page-title'),
                cardTitle: clean('.qc-first-card .qc-empty-title'),
                planningTitle: clean('[data-testid=first-planning-empty] .qc-empty-title'),
                planningText: clean('[data-testid=first-planning-empty]'),
                hasImport: Boolean(document.querySelector('[data-testid=first-import-schedule]')),
                hasOpenPlanning: Boolean(document.querySelector('[data-testid=first-open-planning]')),
                body: document.body.innerText,
              };
            })()`);
            assert.equal(state.title, 'Aucun ordre en cours');
            assert.equal(state.cardTitle, 'Prêt pour la première inspection');
            assert.equal(state.planningTitle, 'Aucun planning disponible.');
            assert.ok(state.planningText.includes('jamais remplacée par des commandes fictives'));
            assert.equal(state.hasImport, true);
            assert.equal(state.hasOpenPlanning, true);
            assert.ok(!/SYNTH-OF|OF-2026/.test(state.body), 'Aucune commande de démonstration chargée automatiquement');

            const stores = await readStores(page);
            assert.equal(stores.orders.length, 0);
            assert.equal(stores.sessions.length, 0);
            assert.equal(stores.events.length, 0);
            assert.equal(stores.scheduleSnapshots.length, 0);
            assert.equal(stores.scheduleEntries.length, 0);

            await click(page, '[data-testid=first-open-planning]');
            await waitForSelector(page, '[data-testid=planning-view]');
            await waitForSelector(page, '[data-testid=planning-empty]');
            const planning = await readPlanningView(page);
            assert.equal(planning.title, 'Planning du Jour');
            assert.equal(planning.rows.length, 0);
            const emptyTitle = await page.evaluate(
              "document.querySelector('[data-testid=planning-empty] .qc-empty-title')?.textContent.replace(/\\s+/g, ' ').trim()",
            );
            assert.equal(emptyTitle, 'Aucun planning disponible.');
            const lineFact = planning.facts.find((fact) => fact.label === 'Chaîne assignée');
            assert.equal(lineFact.value, 'Non configurée');
            const importEmpty = await page.evaluate("Boolean(document.querySelector('[data-testid=planning-import-empty]'))");
            assert.equal(importEmpty, true);

            await click(page, '.qc-btn-back');
            await waitForSelector(page, '[data-testid=first-launch]');
          },
        },
        {
          name: 'Import du planning synthétique : aperçu, application idempotente et file du jour',
          async run() {
            await preparePilot(page, base);
            await openPlanning(page);
            await waitForSelector(page, '[data-testid=planning-empty]');
            await openImportModal(page);
            const applyDisabledBefore = await page.evaluate(
              "document.querySelector('[data-testid=schedule-apply]')?.disabled ?? null",
            );
            assert.equal(applyDisabledBefore, true, 'Application impossible avant aperçu');

            await loadDemoPreview(page);
            const previewText = await page.evaluate(
              "document.querySelector('[data-testid=schedule-import-modal]').textContent.replace(/\\s+/g, ' ').trim()",
            );
            assert.ok(previewText.includes('SYNTH-OF-2001'));
            assert.ok(previewText.includes('SYNTH-OF-2002'));
            assert.ok(previewText.includes('SYNTH-OF-2003'));
            assert.ok(previewText.includes('jeu synthétique de présentation uniquement'));
            assert.ok(previewText.includes('jeu-demo-synthetique.json'));
            await applyDemoPreview(page);
            await waitForSelector(page, '[data-testid=ready-to-start]');
            await waitForSelector(page, '[data-testid=app-notice]');

            const stores = await readStores(page);
            assert.equal(stores.scheduleSnapshots.length, 1);
            assert.equal(stores.scheduleSnapshots[0].sourceApplication.id, 'alsico-qc-synthetic-dataset');
            assert.equal(stores.scheduleSnapshots[0].revisionLabel, 'DEMO-SYNTH-R1');
            assert.equal(stores.scheduleEntries.length, 3);
            assert.equal(stores.orders.length, 3);
            assert.equal(stores.sessions.length, 0, 'Aucune session avant confirmation explicite');
            assert.equal(stores.metaMap.activePeriodId, undefined);

            const ready = await readReadyView(page);
            assert.equal(ready.orderNumber, 'N° SYNTH-OF-2001');
            assert.equal(ready.position, 'Position 1');
            assert.equal(ready.startLabel, 'Démarrer le contrôle');
            assert.ok(ready.facts.some((fact) => fact.label === 'Objectif quotidien provisoire' && fact.value === '4 pièces'));
            assert.ok(ready.notice.includes('Jeu de démonstration synthétique (présentation uniquement)'));
            assert.ok(ready.notice.includes('révision DEMO-SYNTH-R1'));
            assert.ok(ready.notice.includes('Production officielle non confirmée'));

            await openPlanning(page);
            const planning = await readPlanningView(page);
            assert.ok(planning.date && /^\d{4}-\d{2}-\d{2}$/.test(planning.date));
            const factValue = (label) => planning.facts.find((fact) => fact.label === label)?.value;
            assert.equal(factValue('Chaîne assignée'), PILOT_LINE);
            assert.ok(factValue('Source').includes('synthetic-demo-dataset'));
            assert.ok(factValue('Source').includes('jeu-demonstration-synthetique.json'));
            assert.equal(factValue('Révision'), 'DEMO-SYNTH-R1 · séquence 1');
            assert.equal(factValue('Commandes planifiées'), '3');
            assert.deepEqual(
              planning.rows.map((row) => [row.order, row.status, row.statusLabel, row.qty, row.position]),
              [
                ['SYNTH-OF-2001', 'upcoming', 'À venir', 4, '1'],
                ['SYNTH-OF-2002', 'upcoming', 'À venir', 3, '2'],
                ['SYNTH-OF-2003', 'upcoming', 'À venir', 3, '3'],
              ],
            );

            await openImportModal(page);
            await click(page, '[data-testid=schedule-demo-load]');
            await waitForText(page, '[data-testid=schedule-preview-state]', 'Déjà importé');
            await waitForSelector(page, '[data-testid=schedule-duplicate-notice]');
            const duplicateApplyDisabled = await page.evaluate(
              "document.querySelector('[data-testid=schedule-apply]')?.disabled ?? null",
            );
            assert.equal(duplicateApplyDisabled, true);
            await click(page, '[data-testid=schedule-import-modal] .qc-modal-close');
            await page.waitFor("!document.querySelector('[data-testid=schedule-import-modal]')", {
              message: 'Modale d’import toujours ouverte',
            });
            const afterDuplicate = await readStores(page);
            assert.equal(afterDuplicate.scheduleSnapshots.length, 1);
            assert.equal(afterDuplicate.scheduleEntries.length, 3);
          },
        },
        {
          name: 'Flux complet : cible atteinte, dépassement motivé, recontrôle séparé, clôture et commande suivante',
          async run() {
            await importDemoFromPlanning(page, base);
            await waitForSelector(page, '[data-testid=ready-start]');
            await click(page, '[data-testid=ready-start]');
            await waitForSelector(page, '[data-testid=period-bar]');
            await waitForText(page, '.qc-progress-value', '0 / 4');

            let periodState = await readPeriodState(page);
            assert.equal(periodState.kicker, 'PÉRIODE QC PLANIFIÉE');
            assert.equal(periodState.orderNumber, 'N° SYNTH-OF-2001');
            assert.equal(periodState.status, 'En cours');
            assert.equal(periodState.target, 'Objectif quotidien provisoire : 4 pièces');
            assert.equal(periodState.production, 'Production officielle : en attente de confirmation');
            assert.equal(periodState.progress, '0 / 4');
            assert.ok(periodState.progressFoot.includes('4 pièces restantes'));

            await recordConformes(page, 4);
            await waitForSelector(page, '[data-testid=target-reached-panel]');
            periodState = await readPeriodState(page);
            assert.equal(periodState.targetTitle, 'Objectif quotidien atteint');
            const summaryValue = (label) =>
              periodState.targetSummary.find((item) => item.label === label)?.value;
            assert.equal(summaryValue('1er contrôle'), '4 / 4');
            assert.equal(summaryValue('Conforme'), '4');
            assert.equal(summaryValue('Recontrôles (séparés)'), '0');
            assert.equal(summaryValue('Hors objectif'), '0');
            assert.ok(periodState.targetNext.includes('N° SYNTH-OF-2002'));
            assert.ok(periodState.targetNext.includes('3 pièces'));
            assert.ok(periodState.blockedNote.includes('autorisation explicite avec motif'));
            assert.equal(periodState.conformeDisabled, true, 'Enregistrement 1er contrôle bloqué hors objectif');

            let stores = await readStores(page);
            let period1 = stores.inspectionPeriods.find((item) => item.orderNumber === 'SYNTH-OF-2001');
            assert.equal(period1.status, 'target-reached');
            assert.equal(period1.firstPassInspected, 4);
            assert.equal(period1.productionCompletionStatus, 'unconfirmed');
            assert.ok(stores.orderTransitions.some((item) => item.type === 'target-reached'));

            await click(page, '[data-testid=target-overtarget]');
            await waitForSelector(page, '[data-testid=overtarget-modal]');
            const confirmDisabledInitially = await page.evaluate(
              "document.querySelector('[data-testid=overtarget-confirm]')?.disabled ?? null",
            );
            assert.equal(confirmDisabledInitially, true, 'Motif obligatoire pour le dépassement');
            await setField(page, '[data-testid=overtarget-reason]', 'Pièces supplémentaires présentées au contrôle');
            await page.waitFor("!document.querySelector('[data-testid=overtarget-confirm]').disabled", {
              message: 'Confirmation de dépassement toujours désactivée',
            });
            await click(page, '[data-testid=overtarget-confirm]');
            await page.waitFor("!document.querySelector('[data-testid=overtarget-modal]')", {
              message: 'Modale de dépassement toujours ouverte',
            });
            await waitForSelector(page, '[data-testid=target-over-authorized]');
            await waitForText(page, '[data-testid=app-notice] .qc-app-notice-text', 'Dépassement explicite autorisé');
            periodState = await readPeriodState(page);
            assert.ok(periodState.overAuthorized.includes('Pièces supplémentaires présentées au contrôle'));
            assert.equal(periodState.conformeDisabled, false, 'Dépassement autorisé : saisie rouverte');

            await click(page, '.qc-btn-conforme');
            await waitForText(page, '.qc-progress-value', '5 / 4');
            periodState = await readPeriodState(page);
            assert.ok(periodState.overAuthorized.includes('+1 pièce(s)'));
            assert.equal(periodState.targetSummary.find((item) => item.label === 'Hors objectif')?.value, '1');
            assert.ok(periodState.progressFoot.includes('dépassement autorisé (+1'));

            stores = await readStores(page);
            const overEvent = stores.events.find((item) => item.overTarget === true);
            assert.ok(overEvent, 'Événement hors objectif présent');
            assert.equal(overEvent.overTarget, true);
            assert.deepEqual(overEvent.auditFlags, ['over-target']);
            assert.equal(overEvent.overTargetReason, 'Pièces supplémentaires présentées au contrôle');
            const flaggedJournal = stores.journal.find((item) => item.eventId === overEvent.id);
            assert.ok(flaggedJournal, 'Journal d’audit de l’événement hors objectif présent');
            assert.deepEqual(flaggedJournal.auditFlags, ['over-target']);

            await click(page, '[data-testid=target-reinspect]');
            await page.waitFor(
              "(document.querySelector('.qc-mode-btn.active')?.textContent || '').includes('Recontrôle')",
              { message: 'Mode recontrôle non activé' },
            );
            await click(page, '.qc-btn-conforme');
            await waitForText(page, '[data-testid=period-reinspection-count]', 'Recontrôles séparés : 1');
            periodState = await readPeriodState(page);
            assert.equal(periodState.progress, '5 / 4', 'Le recontrôle ne modifie pas la progression du 1er contrôle');
            stores = await readStores(page);
            period1 = stores.inspectionPeriods.find((item) => item.orderNumber === 'SYNTH-OF-2001');
            assert.equal(period1.firstPassInspected, 5);
            assert.equal(period1.reinspectionInspected, 1);

            await click(page, '[data-testid=target-complete]');
            await waitForSelector(page, '[data-testid=complete-period-modal]');
            const completeText = await page.evaluate(
              "document.querySelector('[data-testid=complete-period-modal]').textContent.replace(/\\s+/g, ' ').trim()",
            );
            const completeSummary = await page.evaluate(`(() => Array.from(document.querySelectorAll('[data-testid=complete-period-modal] .qc-workflow-summary > div')).map((node) => ({
              label: node.querySelector('dt')?.textContent.replace(/\\s+/g, ' ').trim(),
              value: node.querySelector('dd')?.textContent.replace(/\\s+/g, ' ').trim(),
            })))()`);
            const completeValue = (label) => completeSummary.find((item) => item.label === label)?.value;
            assert.equal(completeValue('1er contrôle réalisé'), '5 pièces');
            assert.equal(completeValue('Recontrôles (hors objectif)'), '1');
            assert.equal(completeValue('Reliquat de planification restant'), '0 pièces');
            assert.ok(completeText.includes('ne confirme pas la fin officielle de la production'));
            assert.ok(completeText.includes('En attente de confirmation'));
            await setField(page, '#qc-complete-reason', 'Contrôle planifié terminé');
            await click(page, '[data-testid=complete-confirm]');
            await page.waitFor("!document.querySelector('[data-testid=complete-period-modal]')", {
              message: 'Modale de clôture toujours ouverte',
            });
            await waitForSelector(page, '[data-testid=ready-to-start]');
            await waitForText(page, '[data-testid=app-notice] .qc-app-notice-text', 'Contrôle QC de SYNTH-OF-2001 terminé');
            const noticeText = await page.evaluate(
              "document.querySelector('[data-testid=app-notice] .qc-app-notice-text')?.textContent.replace(/\\s+/g, ' ').trim()",
            );
            assert.ok(noticeText.includes('Production officielle : en attente de confirmation'));
            assert.ok(noticeText.includes('Commande suivante proposée : SYNTH-OF-2002 (3 pièces)'));
            const ready = await readReadyView(page);
            assert.equal(ready.orderNumber, 'N° SYNTH-OF-2002');

            stores = await readStores(page);
            const completed = stores.inspectionPeriods.find((item) => item.orderNumber === 'SYNTH-OF-2001');
            assert.equal(completed.status, 'completed');
            assert.equal(completed.productionCompletionStatus, 'unconfirmed');
            assert.equal(completed.completionReason, 'Contrôle planifié terminé');
            const completedSession = stores.sessions.find((item) => item.id === completed.sessionId);
            assert.equal(completedSession.status, 'closed');
            assert.equal(stores.events.filter((item) => item.sessionId === completed.sessionId).length, 6);
            assert.equal(stores.metaMap.activePeriodId, null);
            assert.equal(stores.metaMap.activeSessionId, null);
            assert.equal(stores.orderTransitions.filter((item) => item.type === 'period-completed').length, 1);

            await openPlanning(page);
            const planning = await readPlanningView(page);
            assert.equal(planning.rows.length, 3);
            assert.equal(planning.rows[0].order, 'SYNTH-OF-2001');
            assert.equal(planning.rows[0].status, 'completed');
            assert.equal(planning.rows[0].statusLabel, 'Contrôle terminé');
            assert.equal(planning.rows[0].productionLabel, 'Production : En attente de confirmation');
            assert.equal(planning.rows[0].progress, '5 / 4');
            assert.equal(planning.rows[1].order, 'SYNTH-OF-2002');
            assert.equal(planning.rows[1].statusLabel, 'À venir');

            await click(page, `.qc-planning-row[data-order="SYNTH-OF-2002"] .qc-planning-start`);
            await waitForSelector(page, '[data-testid=period-bar]');
            await waitForText(page, '.qc-period-order', 'N° SYNTH-OF-2002');
            stores = await readStores(page);
            const secondPeriod = stores.inspectionPeriods.find((item) => item.orderNumber === 'SYNTH-OF-2002');
            assert.equal(secondPeriod.status, 'in-progress');
            assert.equal(stores.metaMap.activePeriodId, secondPeriod.id);
          },
        },
        {
          name: 'Changement de commande tracé, reprise conservée et report de reliquat au jour suivant',
          async run() {
            await importDemoFromPlanning(page, base);
            await click(page, '[data-testid=ready-start]');
            await waitForSelector(page, '[data-testid=period-bar]');
            await recordConformes(page, 1);
            await waitForText(page, '.qc-progress-value', '1 / 4');

            await click(page, '[data-testid=period-next-open]');
            await waitForSelector(page, '[data-testid=switch-order-modal]');
            await click(page, '[data-testid=switch-confirm]');
            await page.waitFor("!document.querySelector('[data-testid=switch-order-modal]')", {
              message: 'Modale de changement toujours ouverte',
            });
            await waitForText(page, '.qc-period-order', 'N° SYNTH-OF-2002');

            let stores = await readStores(page);
            const order1Period = stores.inspectionPeriods.find((item) => item.orderNumber === 'SYNTH-OF-2001');
            const order2Period = stores.inspectionPeriods.find((item) => item.orderNumber === 'SYNTH-OF-2002');
            assert.equal(order1Period.status, 'paused');
            assert.equal(order1Period.firstPassInspected, 1);
            assert.equal(order2Period.status, 'in-progress');
            assert.equal(stores.events.filter((item) => item.sessionId === order1Period.sessionId).length, 1);
            assert.ok(stores.orderTransitions.some((item) => item.type === 'order-switched-away'));
            assert.ok(stores.orderTransitions.some((item) => item.type === 'order-switched-to'));

            await openPlanning(page);
            const today = (await readPlanningView(page)).date;
            await page.waitFor(
              "Boolean(document.querySelector('.qc-planning-row[data-order=\"SYNTH-OF-2001\"]'))",
              { message: 'Ligne de la commande 1 absente du planning' },
            );
            let planning = await readPlanningView(page);
            const pausedRow = planning.rows.find((row) => row.order === 'SYNTH-OF-2001');
            assert.equal(pausedRow.status, 'paused');
            assert.equal(pausedRow.statusLabel, 'En pause');
            assert.equal(pausedRow.startLabel, 'Reprendre');

            await click(page, '.qc-planning-row[data-order="SYNTH-OF-2001"] .qc-planning-start');
            await waitForSelector(page, '[data-testid=switch-order-modal]');
            const switchText = await page.evaluate(
              "document.querySelector('[data-testid=switch-order-modal]').textContent.replace(/\\s+/g, ' ').trim()",
            );
            assert.ok(switchText.includes('commande active sera mise en pause'));
            await click(page, '[data-testid=switch-confirm]');
            await page.waitFor("!document.querySelector('[data-testid=switch-order-modal]')", {
              message: 'Modale de changement toujours ouverte après reprise',
            });
            await waitForText(page, '.qc-period-order', 'N° SYNTH-OF-2001');
            await waitForText(page, '.qc-progress-value', '1 / 4');
            stores = await readStores(page);
            assert.equal(
              stores.events.filter((item) => item.sessionId === order1Period.sessionId).length,
              1,
              'Événement de la commande 1 conservé après changement aller-retour',
            );
            assert.equal(
              stores.inspectionPeriods.find((item) => item.orderNumber === 'SYNTH-OF-2002').status,
              'paused',
            );

            const expectedNextDate = await page.evaluate(`(async () => {
              const mod = await import('/src/qc/utils/schedule.js');
              return mod.nextBusinessDateIso(${JSON.stringify(today)});
            })()`);
            await click(page, '[data-testid=period-carryover-open]');
            await waitForSelector(page, '[data-testid=carryover-modal]');
            const modalState = await page.evaluate(`(() => {
              const clean = (selector) => document.querySelector(selector)?.textContent.replace(/\\s+/g, ' ').trim() || '';
              return {
                text: clean('[data-testid=carryover-modal]'),
                defaultDate: document.querySelector('[data-testid=carryover-date]')?.value || '',
              };
            })()`);
            assert.ok(modalState.text.includes('quantité de planification, non issue de la production réelle'));
            assert.ok(modalState.text.includes('3 pièce(s)'));
            assert.equal(modalState.defaultDate, expectedNextDate);
            await setField(page, '#qc-carry-reason', 'Fin de poste, reliquat non contrôlé');
            await click(page, '[data-testid=carryover-confirm]');
            await page.waitFor("!document.querySelector('[data-testid=carryover-modal]')", {
              message: 'Modale de report toujours ouverte',
            });
            await waitForSelector(page, '[data-testid=ready-to-start]');
            await waitForText(page, '[data-testid=app-notice] .qc-app-notice-text', 'Reliquat de SYNTH-OF-2001 reporté au');
            const carryNotice = await page.evaluate(
              "document.querySelector('[data-testid=app-notice]')?.textContent.replace(/\\s+/g, ' ').trim()",
            );
            assert.ok(carryNotice.includes('Reliquat de SYNTH-OF-2001 reporté au'));
            assert.ok(carryNotice.includes('pièce(s) de planification QC (non issues de la production réelle)'));
            assert.ok(carryNotice.includes('Événements d’origine conservés'));

            const readyAfterCarry = await readReadyView(page);
            assert.equal(readyAfterCarry.orderNumber, 'N° SYNTH-OF-2002');
            assert.equal(readyAfterCarry.startLabel, 'Reprendre le contrôle');

            stores = await readStores(page);
            const carried = stores.inspectionPeriods.find((item) => item.id === order1Period.id);
            assert.equal(carried.status, 'carried-over');
            assert.equal(carried.productionCompletionStatus, 'unconfirmed');
            assert.equal(carried.remainingPlannedQcTarget, 3);
            assert.equal(carried.carryOverReason, 'Fin de poste, reliquat non contrôlé');
            assert.equal(stores.events.filter((item) => item.sessionId === order1Period.sessionId).length, 1);
            const carryEntry = stores.scheduleEntries.find((item) => item.origin === 'local-carry-over');
            assert.ok(carryEntry, 'Entrée de report créée');
            assert.equal(carryEntry.orderNumber, 'SYNTH-OF-2001');
            assert.equal(carryEntry.businessDate, expectedNextDate);
            assert.equal(carryEntry.dailyScheduledQuantity, 3);
            assert.ok(carryEntry.planningQuantityLabel.includes('non issue de la production réelle'));

            await click(page, '.qc-app-notice-action');
            await waitForSelector(page, '[data-testid=planning-view]');
            await page.waitFor(
              `document.querySelector('#qc-planning-date')?.value === ${JSON.stringify(expectedNextDate)}`,
              { message: 'Planning non positionné sur la date de report' },
            );
            await page.waitFor(
              "document.querySelectorAll('[data-testid^=planning-row-]').length === 1 && Boolean(document.querySelector('.qc-planning-carry-tag'))",
              { message: 'Planning du report non stabilisé' },
            );
            planning = await readPlanningView(page);
            assert.equal(planning.date, expectedNextDate);
            assert.equal(planning.rows.length, 1);
            assert.equal(planning.rows[0].order, 'SYNTH-OF-2001');
            assert.equal(planning.rows[0].status, 'upcoming');
            assert.equal(planning.rows[0].statusLabel, 'À venir');
            assert.equal(planning.rows[0].qty, 3);
            assert.equal(planning.rows[0].carryTag, 'Report de reliquat');
            const carryRowText = await page.evaluate(
              "document.querySelector('.qc-planning-row').textContent.replace(/\\s+/g, ' ').trim()",
            );
            assert.ok(carryRowText.includes('non issue de la production réelle'));

            await setField(page, '#qc-planning-date', today);
            await page.waitFor(
              `document.querySelectorAll('[data-testid^=planning-row-]').length === 3`,
              { message: 'Planning du jour non rechargé' },
            );
            planning = await readPlanningView(page);
            assert.deepEqual(
              planning.rows.map((row) => [row.order, row.status, row.statusLabel]),
              [
                ['SYNTH-OF-2001', 'carried-over', 'Reporté'],
                ['SYNTH-OF-2002', 'paused', 'En pause'],
                ['SYNTH-OF-2003', 'upcoming', 'À venir'],
              ],
            );
            const carriedRow = planning.rows.find((row) => row.order === 'SYNTH-OF-2001');
            assert.equal(carriedRow.hasStart, false, 'Une commande reportée ne se redémarre pas');
          },
        },
        {
          name: 'Import invalide sans écriture et révision de planning : notice, bannière et version obsolète refusée',
          async run() {
            await preparePilot(page, base);
            await openPlanning(page);
            await waitForSelector(page, '[data-testid=planning-empty]');
            await openImportModal(page);

            await attachFile(page, '#qc-schedule-file', 'planning-invalide.json', '{ ceci n’est pas du JSON');
            await waitForText(page, '[data-testid=schedule-import-error]', 'Le fichier n’est pas un JSON valide');
            let modalState = await page.evaluate(`(() => ({
              stateTag: Boolean(document.querySelector('[data-testid=schedule-preview-state]')),
              applyPresent: Boolean(document.querySelector('[data-testid=schedule-apply]')),
              applyDisabled: document.querySelector('[data-testid=schedule-apply]')?.disabled ?? null,
            }))()`);
            assert.equal(modalState.stateTag, false);
            assert.ok(modalState.applyPresent === false || modalState.applyDisabled === true);
            let stores = await readStores(page);
            assert.equal(stores.scheduleSnapshots.length, 0);
            assert.equal(stores.scheduleEntries.length, 0);

            await attachFile(
              page,
              '#qc-schedule-file',
              'planning-schema-inconnu.json',
              JSON.stringify({ format: 'format-inconnu', schemaVersion: '0.0.0', entries: [] }),
            );
            await waitForSelector(page, '[data-testid=schedule-preview-errors]');
            await waitForText(page, '[data-testid=schedule-preview-state]', 'Refusé');
            const previewErrors = await page.evaluate(
              "document.querySelector('[data-testid=schedule-preview-errors]').textContent.replace(/\\s+/g, ' ').trim()",
            );
            assert.ok(previewErrors.includes('Import impossible'));
            const schemaApplyDisabled = await page.evaluate(
              "document.querySelector('[data-testid=schedule-apply]')?.disabled ?? null",
            );
            assert.equal(schemaApplyDisabled, true);
            stores = await readStores(page);
            assert.equal(stores.scheduleSnapshots.length, 0);
            assert.equal(stores.scheduleEntries.length, 0);

            await click(page, '[data-testid=schedule-import-modal] .qc-modal-close');
            await page.waitFor("!document.querySelector('[data-testid=schedule-import-modal]')", {
              message: 'Modale d’import toujours ouverte',
            });
            await waitForSelector(page, '[data-testid=planning-empty]');

            await openImportModal(page);
            await loadDemoPreview(page);
            await applyDemoPreview(page);
            await waitForSelector(page, '[data-testid=ready-to-start]');
            await click(page, '[data-testid=ready-start]');
            await waitForSelector(page, '[data-testid=period-bar]');
            await recordConformes(page, 1);
            await waitForText(page, '.qc-progress-value', '1 / 4');

            await openPlanning(page);
            const today = (await readPlanningView(page)).date;
            const r2Content = await page.evaluate(`(async () => {
              const mod = await import('/src/qc/utils/schedule.js');
              const pkg = mod.buildDemoSchedulePackage({ businessDate: ${JSON.stringify(today)}, line: ${JSON.stringify(PILOT_LINE)} });
              const previousId = pkg.scheduleVersion.versionId;
              const nextId = previousId + '-r2';
              pkg.exportId = pkg.exportId + '-r2';
              pkg.scheduleVersion = {
                ...pkg.scheduleVersion,
                versionId: nextId,
                revisionLabel: 'DEMO-SYNTH-R2',
                sequenceNumber: 2,
                supersedesVersionId: previousId,
                revisionReason: 'Révision de démonstration pour test interface.',
              };
              pkg.entries = pkg.entries.map((entry, index) => ({
                ...entry,
                scheduleEntryId: entry.scheduleEntryId.replace(previousId, nextId),
                dailyScheduledQuantity: index === 0 ? 6 : entry.dailyScheduledQuantity,
              }));
              pkg.recordCounts = { ...pkg.recordCounts, entries: pkg.entries.length };
              return JSON.stringify(pkg);
            })()`);
            const r1Content = await page.evaluate(`(async () => {
              const mod = await import('/src/qc/utils/schedule.js');
              return JSON.stringify(mod.buildDemoSchedulePackage({ businessDate: ${JSON.stringify(today)}, line: ${JSON.stringify(PILOT_LINE)} }));
            })()`);

            await openImportModal(page);
            await attachFile(page, '#qc-schedule-file', 'planning-revision-2.json', r2Content);
            await waitForText(page, '[data-testid=schedule-preview-state]', 'Prêt à appliquer');
            await applyDemoPreview(page);
            await waitForSelector(page, '[data-testid=revision-notice]');
            await waitForSelector(page, '[data-testid=app-notice]');
            const revisionNotice = await page.evaluate(
              "document.querySelector('[data-testid=revision-notice]').textContent.replace(/\\s+/g, ' ').trim()",
            );
            assert.ok(revisionNotice.includes('DEMO-SYNTH-R2'));
            assert.ok(revisionNotice.includes('SYNTH-OF-2001'));
            assert.ok(revisionNotice.includes('passe de 4 à 6'));
            assert.ok(revisionNotice.includes('reste basé sur 4'));
            await waitForSelector(page, '[data-testid=planning-active-prior]');
            const activePriorText = await page.evaluate(
              "document.querySelector('[data-testid=planning-active-prior]').textContent.replace(/\\s+/g, ' ').trim()",
            );
            assert.ok(activePriorText.includes('SYNTH-OF-2001'));
            assert.ok(activePriorText.includes('Événements') || activePriorText.includes('événements'));
            const planningAfterRevision = await readPlanningView(page);
            assert.equal(planningAfterRevision.rows[0].order, 'SYNTH-OF-2001');
            assert.equal(planningAfterRevision.rows[0].qty, 6);
            assert.equal(planningAfterRevision.rows.length, 3);
            const factsAfterRevision = planningAfterRevision.facts;
            assert.equal(
              factsAfterRevision.find((fact) => fact.label === 'Révision')?.value,
              'DEMO-SYNTH-R2 · séquence 2',
            );
            const snapshotsSummary = await page.evaluate(
              "document.querySelector('.qc-planning-snapshots summary')?.textContent.replace(/\\s+/g, ' ').trim()",
            );
            assert.equal(snapshotsSummary, 'Versions de planning conservées (2)');

            stores = await readStores(page);
            assert.equal(stores.scheduleSnapshots.length, 2);
            const r2Snapshot = stores.scheduleSnapshots.find((item) => item.revisionLabel === 'DEMO-SYNTH-R2');
            const r1Snapshot = stores.scheduleSnapshots.find((item) => item.revisionLabel === 'DEMO-SYNTH-R1');
            assert.equal(r2Snapshot.active, true);
            assert.equal(r1Snapshot.active, false);
            assert.equal(r1Snapshot.supersededByVersionId, r2Snapshot.versionId);
            const preservedPeriod = stores.inspectionPeriods.find((item) => item.id === stores.metaMap.activePeriodId);
            assert.ok(preservedPeriod, 'Période active identifiée');
            assert.equal(preservedPeriod.orderNumber, 'SYNTH-OF-2001');
            assert.equal(preservedPeriod.status, 'in-progress');
            assert.equal(preservedPeriod.dailyScheduledQuantity, 4);
            assert.equal(preservedPeriod.firstPassInspected, 1);
            assert.equal(stores.events.length, 1, 'Événement historique conservé sans réécriture');

            await clickNavTab(page, 'Inspection');
            await waitForSelector(page, '[data-testid=revision-banner]');
            const bannerText = await page.evaluate(
              "document.querySelector('[data-testid=revision-banner]').textContent.replace(/\\s+/g, ' ').trim()",
            );
            assert.ok(bannerText.includes('Nouvelle révision de planning appliquée'));
            assert.ok(bannerText.includes('DEMO-SYNTH-R2'));
            await waitForSelector(page, '[data-testid=period-bar]');
            await waitForText(page, '.qc-progress-value', '1 / 4');
            const periodText = await page.evaluate(
              "document.querySelector('[data-testid=period-bar]').textContent.replace(/\\s+/g, ' ').trim()",
            );
            assert.ok(periodText.includes('Objectif quotidien provisoire : 4 pièces'));
            await click(page, '[data-testid=revision-ack]');
            await page.waitFor("!document.querySelector('[data-testid=revision-banner]')", {
              message: 'Bannière de révision toujours affichée après acquittement',
            });

            await openPlanning(page);
            await openImportModal(page);
            await attachFile(page, '#qc-schedule-file', 'planning-revision-1-obsolete.json', r1Content);
            await waitForText(page, '[data-testid=schedule-preview-state]', 'Refusé');
            await waitForText(page, '[data-testid=schedule-preview-errors]', 'Révision plus ancienne refusée');
            const staleErrors = await page.evaluate(
              "document.querySelector('[data-testid=schedule-preview-errors]').textContent.replace(/\\s+/g, ' ').trim()",
            );
            assert.ok(staleErrors.includes('séquence 1 < version active 2'));
            const staleApplyDisabled = await page.evaluate(
              "document.querySelector('[data-testid=schedule-apply]')?.disabled ?? null",
            );
            assert.equal(staleApplyDisabled, true);
            await click(page, '[data-testid=schedule-import-modal] .qc-modal-close');
            await page.waitFor("!document.querySelector('[data-testid=schedule-import-modal]')", {
              message: 'Modale d’import toujours ouverte',
            });
            stores = await readStores(page);
            assert.equal(stores.scheduleSnapshots.length, 2);
            assert.equal(
              stores.scheduleSnapshots.find((item) => item.revisionLabel === 'DEMO-SYNTH-R2').active,
              true,
            );
          },
        },
      ];

      const wrapped = uiCases.map((item) => ({
        name: item.name,
        async run() {
          await item.run();
          const pageErrors = page.errors.splice(0);
          assert.equal(pageErrors.length, 0, `Erreurs JS pendant le cas : ${pageErrors.join(' | ')}`);
        },
      }));
      uiSummary = await runCases('Planning pilote (interface)', wrapped, { base });
    } finally {
      await page.close();
    }

    const failed = repoSummary.failed + uiSummary.failed;
    const passed = repoSummary.passed + uiSummary.passed;
    const total = repoSummary.total + uiSummary.total;
    return {
      suite: 'Planning quotidien & workflow automatique',
      passed,
      total,
      failed,
      failures: [...(repoSummary.failures || []), ...(uiSummary.failures || [])],
    };
  } finally {
    await server.close();
  }
}
