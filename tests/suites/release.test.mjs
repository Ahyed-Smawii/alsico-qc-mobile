import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createServer, build } from 'vite';
import { launchBrowser, sleep } from '../lib/cdp.mjs';
import { runCases } from '../lib/runner.mjs';
import {
  gotoApp,
  reloadApp,
  getDomState,
  getStoredState,
  click,
  clickDefectCard,
  setComment,
  attachPhoto,
  clickConforme,
  clickRetouche,
  clickValidate,
  clickUndo,
  clickNavTab,
  waitForFeedback,
  waitForModalGone,
  armStorageFailure,
  disarmStorageFailure,
} from '../lib/app.mjs';

const CONFIGURE_LINE = 'Ligne pilote 07';
const CONFIGURE_REF = 'MAT-042';

async function startPilotServer(projectRoot) {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const port = 6100 + Math.floor(Math.random() * 700);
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
    const proto = el.tagName === 'SELECT' ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    setter.call(el, ${JSON.stringify(String(value))});
    el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
    return true;
  })()`);
}

async function waitForText(page, selector, expected, timeout = 6000) {
  await page.waitFor(
    `(document.querySelector(${JSON.stringify(selector)})?.textContent || '').includes(${JSON.stringify(expected)})`,
    { timeout, message: `Texte attendu dans ${selector} : ${expected}` },
  );
}

async function openSettings(page, viaFirstLaunch = false) {
  await click(page, viaFirstLaunch ? '[data-testid=first-open-settings]' : '.qc-nav-settings');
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

async function configureWorkstation(page, { ligne = CONFIGURE_LINE, inspecteur = CONFIGURE_REF } = {}) {
  await openSettings(page);
  await setField(page, '#qc-workstation-ligne', ligne);
  await setField(page, '#qc-workstation-inspecteur', inspecteur);
  await setField(page, '#qc-workstation-langue', 'fr');
  await click(page, '[data-testid=workstation-save]');
  await waitForText(page, '.qc-workstation-status', 'Poste de travail enregistré localement.');
  await closeSettings(page);
}

async function fillOrderForm(page, values) {
  if (values.numeroOF !== undefined) await setField(page, '#qc-order-numero', values.numeroOF);
  if (values.referenceProduit !== undefined) await setField(page, '#qc-order-reference', values.referenceProduit);
  if (values.designation !== undefined) await setField(page, '#qc-order-designation', values.designation);
  if (values.ligne !== undefined) await setField(page, '#qc-order-ligne', values.ligne);
  if (values.operateur !== undefined) await setField(page, '#qc-order-operateur', values.operateur);
  if (values.quantitePlanifiee !== undefined) {
    await setField(page, '#qc-order-quantite', values.quantitePlanifiee);
  }
}

async function createOrderViaUi(page, values) {
  const trigger = await page.evaluate(
    "document.querySelector('.qc-btn-new-order') ? '.qc-btn-new-order' : '[data-testid=first-create-order]'",
  );
  await click(page, trigger);
  await page.waitFor("Boolean(document.querySelector('[data-testid=order-form-modal]'))", {
    message: 'Formulaire de nouvel ordre non affiché',
  });
  await fillOrderForm(page, values);
  await click(page, '[data-testid=order-submit]');
  await page.waitFor(
    `!document.querySelector('[data-testid=order-form-modal]') && Boolean(document.querySelector('.qc-order-header'))`,
    { timeout: 8000, message: `Création de l'ordre non confirmée : ${values.numeroOF}` },
  );
}

async function getNavUser(page) {
  return page.evaluate(`(() => ({
    name: document.querySelector('.qc-user-name')?.textContent.replace(/\\s+/g, ' ').trim() || null,
    role: document.querySelector('.qc-user-role')?.textContent.replace(/\\s+/g, ' ').trim() || null,
  }))()`);
}

async function getOrderHeader(page) {
  return page.evaluate(`(() => {
    const header = document.querySelector('.qc-order-header');
    if (!header) return null;
    const clean = (el) => (el ? el.textContent.replace(/\\s+/g, ' ').trim() : null);
    return {
      title: clean(header.querySelector('.qc-order-title')),
      sub: clean(header.querySelector('.qc-order-sub')),
      values: Array.from(header.querySelectorAll('.qc-meta-value')).map((el) => el.textContent.trim()),
    };
  })()`);
}

async function getStoresSnapshot(page) {
  return page.evaluate(`(async () => {
    const database = await import('/src/qc/storage/database.js');
    const schema = await import('/src/qc/storage/schema.js');
    const names = [schema.STORES.META, schema.STORES.ORDERS, schema.STORES.SESSIONS, schema.STORES.EVENTS, schema.STORES.PHOTOS, schema.STORES.JOURNAL];
    return database.withTransaction(names, 'readonly', async (transaction) => {
      const out = {};
      for (const name of names) {
        out[name] = await database.requestAsPromise(transaction.objectStore(name).getAll());
      }
      return {
        counts: Object.fromEntries(names.map((name) => [name, out[name].length])),
        metaKeys: out[schema.STORES.META].map((record) => record.key),
        orders: out[schema.STORES.ORDERS],
        sessions: out[schema.STORES.SESSIONS],
      };
    });
  })()`);
}

const FORBIDDEN_PRODUCTION_STRINGS = [
  'Sonia Ben Ali',
  'OF-2026-45821',
  'OF-2026-45834',
  'OF-2026-45850',
  'BL-MEWA-240-NV',
  'PA-SCAN-118-GR',
  'VE-ALS-305-BL',
  'MEWA',
  'Synchro ·',
  'Données de démonstration',
  'Indicateur de démonstration',
  'Tablette Android · paysage',
  'Chargé pour la démonstration',
  'alsico-qc-demo',
  'qcMockData',
  'google-analytics.com',
  'googletagmanager.com',
  'hotjar.com',
  'sentry.io',
  'mixpanel.com',
  'segment.io',
  'firebaseio.com',
];

function listFiles(dir) {
  const result = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) result.push(...listFiles(full));
    else result.push(full);
  }
  return result;
}

export async function runReleaseSuite({ projectRoot }) {
  const { server, base } = await startPilotServer(projectRoot);
  const page = await launchBrowser({ width: 1280, height: 800 });
  const fresh = () => gotoApp(page, base);

  try {
    const cases = [
      {
        name: 'Build de production : aucun contenu de démonstration ni traceur externe',
        async run() {
          const outDir = path.join(projectRoot, '.tmp-release-build-audit');
          fs.rmSync(outDir, { recursive: true, force: true });
          try {
            await build({
              root: projectRoot,
              mode: 'production',
              logLevel: 'error',
              build: { outDir, emptyOutDir: true },
            });
            const files = listFiles(outDir);
            assert.ok(files.length >= 3, 'Build de production vide');
            const texts = files
              .filter((file) => /\.(js|css|html|json)$/i.test(file))
              .map((file) => ({ file, content: fs.readFileSync(file, 'utf8') }));
            for (const forbidden of FORBIDDEN_PRODUCTION_STRINGS) {
              const hit = texts.find((entry) => entry.content.includes(forbidden));
              assert.ok(!hit, `Contenu interdit dans le build de production : ${forbidden} (${hit ? path.basename(hit.file) : ''})`);
            }
            const all = texts.map((entry) => entry.content).join('\n');
            assert.ok(all.includes('Données locales'), 'Statut local absent du build');
            assert.ok(all.includes('synchronisation externe non configurée'), 'Statut externe sincère absent du build');
            assert.ok(all.includes("Créer un ordre de fabrication"), 'Parcours de création d’ordre absent du build');
            assert.ok(!all.includes('VITE_QC_DB_NAME=alsico-qc-demo'), 'Base de démonstration dans le build');
          } finally {
            fs.rmSync(outDir, { recursive: true, force: true });
          }
        },
      },
      {
        name: 'Premier démarrage : base vide, aucune donnée fabriquée, statut local sincère',
        async run() {
          await fresh();
          await page.waitFor("Boolean(document.querySelector('[data-testid=first-launch]'))", {
            message: 'Écran de premier démarrage absent',
          });
          const view = await page.evaluate(`(() => {
            const clean = (selector) => {
              const el = document.querySelector(selector);
              return el ? el.textContent.replace(/\\s+/g, ' ').trim() : null;
            };
            return {
              title: clean('.qc-first-launch .qc-page-title'),
              sub: clean('.qc-first-launch .qc-page-sub'),
              cardTitle: clean('.qc-first-card .qc-empty-title'),
              status: clean('.qc-first-status'),
              note: clean('.qc-first-note'),
              orderHeader: Boolean(document.querySelector('.qc-order-header')),
              mainCard: Boolean(document.querySelector('.qc-main-card')),
              navUser: clean('.qc-user-name'),
              navRole: clean('.qc-user-role'),
              body: document.body.textContent.replace(/\\s+/g, ' '),
            };
          })()`);
          assert.equal(view.title, 'Aucun ordre en cours');
          assert.match(view.sub, /uniquement sur cette tablette/);
          assert.equal(view.cardTitle, 'Prêt pour la première inspection');
          assert.match(view.status, /Configuration du poste à compléter/);
          assert.match(view.note, /aucune connexion Divatex, aucun compte utilisateur authentifié/);
          assert.equal(view.orderHeader, false, 'Aucun ordre actif ne doit être affiché');
          assert.equal(view.mainCard, false, 'Aucune session ne doit être affichée');
          assert.equal(view.navUser, 'Poste non configuré');
          assert.equal(view.navRole, 'Poste de travail local');
          assert.doesNotMatch(view.body, /Sonia|OF-2026|MEWA|Synchro/);

          const dom = await getDomState(page);
          assert.equal(dom.syncLabel, 'Données locales');
          assert.match(dom.syncTitle, /Données enregistrées sur cet appareil — synchronisation externe non configurée/);
          assert.match(dom.syncAria, /synchronisation externe non configurée/);

          const stores = await getStoresSnapshot(page);
          assert.deepEqual(stores.counts, {
            meta: 1,
            orders: 0,
            sessions: 0,
            events: 0,
            photos: 0,
            journal: 0,
          });
          assert.deepEqual(stores.metaKeys, ['schema'], 'Aucune métadonnée de seed ne doit exister');
        },
      },
      {
        name: 'Configuration locale du poste : persistance, reprise sur erreur, sans authentification simulée',
        async run() {
          await fresh();
          await openSettings(page, true);
          const settingsAudit = await page.evaluate(`(() => {
            const modal = document.querySelector('[data-testid=settings-modal]');
            const text = modal ? modal.textContent.replace(/\\s+/g, ' ').trim() : '';
            return {
              passwordFields: modal ? modal.querySelectorAll('input[type=password]').length : -1,
              warnsNoAuth: text.includes('ne constitue pas un compte utilisateur authentifié'),
              workstationSection: Boolean(modal && modal.querySelector('.qc-workstation-section')),
            };
          })()`);
          assert.equal(settingsAudit.passwordFields, 0, 'Aucun champ de mot de passe ne doit être présenté');
          assert.equal(settingsAudit.warnsNoAuth, true, 'La configuration locale doit être distinguée d’un compte authentifié');
          assert.equal(settingsAudit.workstationSection, true);

          await setField(page, '#qc-workstation-ligne', CONFIGURE_LINE);
          await setField(page, '#qc-workstation-inspecteur', CONFIGURE_REF);
          await setField(page, '#qc-workstation-langue', 'fr');
          await click(page, '[data-testid=workstation-save]');
          await waitForText(page, '.qc-workstation-status', 'Poste de travail enregistré localement.');

          // Panne de stockage : message d'erreur puis reprise explicite.
          await armStorageFailure(page, 'meta');
          await setField(page, '#qc-workstation-inspecteur', 'MAT-043');
          await click(page, '[data-testid=workstation-save]');
          await page.waitFor("Boolean(document.querySelector('[data-testid=workstation-error]'))", {
            message: 'Erreur de configuration du poste non affichée',
          });
          await waitForText(page, '[data-testid=workstation-error]', "n'a pas pu être enregistrée");
          await disarmStorageFailure(page);
          await click(page, '[data-testid=workstation-retry]');
          await waitForText(page, '.qc-workstation-status', 'Poste de travail enregistré localement.');
          await closeSettings(page);

          let user = await getNavUser(page);
          assert.equal(user.name, 'MAT-043');
          assert.equal(user.role, `Inspection · ${CONFIGURE_LINE}`);
          await waitForText(page, '.qc-first-workstation', CONFIGURE_LINE);
          await waitForText(page, '.qc-first-workstation', 'MAT-043');
          await waitForText(page, '.qc-first-status', 'Poste de travail configuré localement sur cette tablette.');

          await reloadApp(page);
          await page.waitFor("Boolean(document.querySelector('[data-testid=first-launch]'))", {
            message: 'Premier démarrage non restauré après rechargement',
          });
          user = await getNavUser(page);
          assert.equal(user.name, 'MAT-043', 'Configuration du poste conservée après redémarrage');
          assert.equal(user.role, `Inspection · ${CONFIGURE_LINE}`);
          await waitForText(page, '.qc-first-workstation', CONFIGURE_LINE);
          await waitForText(page, '.qc-first-workstation', 'MAT-043');
          const stores = await getStoresSnapshot(page);
          assert.equal(stores.counts.orders, 0, 'Aucun ordre créé par la configuration du poste');
          assert.equal(stores.counts.sessions, 0);
        },
      },
      {
        name: 'Création manuelle d’un ordre : session vide, horodatage réel, aucune donnée de démonstration',
        async run() {
          await fresh();
          await configureWorkstation(page);
          await click(page, '[data-testid=first-create-order]');
          await page.waitFor("Boolean(document.querySelector('[data-testid=order-form-modal]'))", {
            message: 'Formulaire de nouvel ordre non affiché',
          });
          await waitForText(page, '.qc-order-form-modal', 'Aucune connexion Divatex');
          await click(page, '[data-testid=order-submit]');
          await page.waitFor("Boolean(document.querySelector('[data-testid=order-form-error]'))", {
            message: 'Validation des champs obligatoires non affichée',
          });
          await waitForText(page, '[data-testid=order-form-error]', "numéro d'ordre de fabrication est obligatoire");

          await fillOrderForm(page, {
            numeroOF: 'OF-PILOTE-0001',
            referenceProduit: 'REF-PILOTE-001',
            designation: 'Veste pilote',
            operateur: 'OP-PILOTE',
            quantitePlanifiee: '10',
          });
          const prefilledLine = await page.evaluate("document.querySelector('#qc-order-ligne').value");
          assert.equal(prefilledLine, CONFIGURE_LINE, 'Chaîne préremplie depuis la configuration du poste');
          await click(page, '[data-testid=order-submit]');
          await page.waitFor(
            "!document.querySelector('[data-testid=order-form-modal]') && Boolean(document.querySelector('.qc-order-header'))",
            { timeout: 8000, message: 'Création de l’ordre non confirmée' },
          );

          let header = await getOrderHeader(page);
          assert.equal(header.title, 'Veste pilote');
          assert.match(header.sub, /REF-PILOTE-001/);
          assert.match(header.sub, /10 pièces planifiées/);
          assert.deepEqual(header.values.slice(0, 4), [
            'OF-PILOTE-0001',
            CONFIGURE_LINE,
            'OP-PILOTE',
            CONFIGURE_REF,
          ]);

          let dom = await getDomState(page);
          assert.equal(dom.controlled, 0, 'Session d’ordre vide au démarrage');
          assert.equal(dom.conforme, 0);
          assert.equal(dom.retouche, 0);
          assert.equal(dom.rejete, 0);
          assert.equal(dom.pieceNumber, 'N°1');
          assert.equal(dom.feedback, 'Aucune pièce enregistrée dans cette session.');
          assert.equal(dom.feedbackTone, 'neutral');
          assert.equal(dom.undoDisabled, true);
          assert.match(dom.footer, /OF-PILOTE-0001 · Données enregistrées sur cet appareil — synchronisation externe non configurée/);
          assert.match(dom.footer, /Version 1\.6\.0 · hors ligne/);

          let stores = await getStoresSnapshot(page);
          assert.equal(stores.counts.orders, 1);
          assert.equal(stores.counts.sessions, 1);
          assert.equal(stores.counts.events, 0);
          assert.equal(stores.orders[0].origin, 'local-manual');
          assert.equal(stores.sessions[0].clockMode, 'realtime');
          assert.equal(stores.sessions[0].origin, 'local-manual');
          assert.equal(stores.sessions[0].id, 'session-OF-PILOTE-0001');

          const beforeClick = Date.now();
          await clickConforme(page);
          await waitForFeedback(page, 'n° 1');
          const afterClick = Date.now();
          dom = await getDomState(page);
          assert.equal(dom.controlled, 1);
          assert.equal(dom.conforme, 1);
          assert.equal(dom.pieceNumber, 'N°2');
          assert.match(dom.feedback, /Dernière action : pièce de session n° 1 — conforme/);
          assert.match(dom.feedback, /1er contrôle/);
          assert.doesNotMatch(dom.feedback, /09:42|09:43|Synchro/);

          const stored = await getStoredState(page);
          assert.equal(stored.eventsCount, 1);
          assert.equal(stored.lastEvent.origin, 'inspector');
          assert.equal(stored.lastEvent.syncStatus, 'pending');
          const recordedMs = Date.parse(stored.lastEvent.recordedAt);
          assert.ok(recordedMs >= beforeClick - 1000 && recordedMs <= afterClick + 1000, 'Horodatage réel de l’événement');
          const clockCheck = await page.evaluate(`(async () => {
            const mod = await import('/src/qc/utils/inspection.js');
            return { expected: mod.formatClock(new Date(${JSON.stringify(stored.lastEvent.recordedAt)})), stored: ${JSON.stringify(stored.lastEvent.time)} };
          })()`);
          assert.equal(clockCheck.stored, clockCheck.expected, 'Heure de l’événement issue de l’horloge de l’appareil');
          assert.notEqual(clockCheck.stored, '09:42');
        },
      },
      {
        name: 'Ordres locaux : activation, sessions séparées, doublon refusé',
        async run() {
          await fresh();
          await configureWorkstation(page);
          await createOrderViaUi(page, {
            numeroOF: 'OF-PILOTE-A',
            referenceProduit: 'REF-A',
            designation: 'Veste A',
            operateur: 'OP-A',
            quantitePlanifiee: '8',
          });
          await clickConforme(page);
          await waitForFeedback(page, 'n° 1');

          await clickNavTab(page, 'Ordres');
          await page.waitFor("Boolean(document.querySelector('.qc-orders-list'))", {
            message: 'Liste des ordres non affichée',
          });
          await waitForText(page, '.qc-page-sub', 'Ordres enregistrés localement sur cet appareil · saisie manuelle, Divatex non connecté');
          await click(page, '.qc-btn-new-order');
          await page.waitFor("Boolean(document.querySelector('[data-testid=order-form-modal]'))");
          await fillOrderForm(page, {
            numeroOF: 'OF-PILOTE-B',
            referenceProduit: 'REF-B',
            designation: 'Chemise B',
            ligne: 'Ligne pilote 08',
            quantitePlanifiee: '5',
          });
          await click(page, '[data-testid=order-submit]');
          await page.waitFor(
            "!document.querySelector('[data-testid=order-form-modal]') && Boolean(document.querySelector('.qc-order-header'))",
            { timeout: 8000, message: 'Création du second ordre non confirmée' },
          );
          let header = await getOrderHeader(page);
          assert.equal(header.values[0], 'OF-PILOTE-B');
          let dom = await getDomState(page);
          assert.equal(dom.controlled, 0, 'Nouvel ordre = session vide');
          assert.equal(dom.pieceNumber, 'N°1');
          assert.equal(dom.feedback, 'Aucune pièce enregistrée dans cette session.');

          await clickNavTab(page, 'Ordres');
          await page.waitFor("Boolean(document.querySelector('.qc-orders-list'))");
          const cards = await page.evaluate(`(() => Array.from(document.querySelectorAll('.qc-order-card')).map((card) => ({
            text: card.textContent.replace(/\\s+/g, ' ').trim(),
            active: card.classList.contains('active'),
            hasActivate: Boolean(card.querySelector('.qc-btn-activate')),
          })))()`);
          assert.equal(cards.length, 2);
          assert.equal(cards[0].active, true);
          assert.equal(cards[1].active, false);
          assert.equal(cards[1].hasActivate, true);

          await page.evaluate(`(() => {
            const card = Array.from(document.querySelectorAll('.qc-order-card')).find((node) => node.textContent.includes('OF-PILOTE-A'));
            card.querySelector('.qc-btn-activate').click();
            return true;
          })()`);
          await page.waitFor(
            "document.querySelector('.qc-order-header')?.textContent.includes('OF-PILOTE-A')",
            { timeout: 8000, message: 'Activation de l’ordre A non confirmée' },
          );
          dom = await getDomState(page);
          assert.equal(dom.controlled, 1, 'Session A conservée après réactivation');
          assert.match(dom.feedback, /pièce de session n° 1 — conforme/);

          let stores = await getStoresSnapshot(page);
          assert.equal(stores.counts.orders, 2);
          assert.equal(stores.counts.sessions, 2);
          assert.equal(stores.counts.events, 1, 'Aucun événement dupliqué entre sessions');
          assert.equal(stores.sessions.find((item) => item.id === 'session-OF-PILOTE-B').current.sessionCount, 0);

          await clickNavTab(page, 'Ordres');
          await page.waitFor("Boolean(document.querySelector('.qc-orders-list'))");
          await click(page, '.qc-btn-new-order');
          await page.waitFor("Boolean(document.querySelector('[data-testid=order-form-modal]'))");
          await fillOrderForm(page, {
            numeroOF: 'OF-PILOTE-A',
            referenceProduit: 'REF-A2',
            designation: 'Doublon',
            ligne: 'Ligne pilote 07',
            quantitePlanifiee: '3',
          });
          await click(page, '[data-testid=order-submit]');
          await page.waitFor("Boolean(document.querySelector('[data-testid=order-form-error]'))", {
            message: 'Refus de doublon non affiché',
          });
          await waitForText(page, '[data-testid=order-form-error]', 'existe déjà');
          await click(page, '.qc-order-form-cancel');
          await page.waitFor("!document.querySelector('[data-testid=order-form-modal]')");
          stores = await getStoresSnapshot(page);
          assert.equal(stores.counts.orders, 2, 'Doublon refusé sans écriture');
        },
      },
      {
        name: 'États vides sincères : ordres, historique et sauvegarde sans démonstration',
        async run() {
          await fresh();
          await clickNavTab(page, 'Ordres');
          await page.waitFor("Boolean(document.querySelector('.qc-orders-empty'))", {
            message: 'État vide des ordres absent',
          });
          const ordersEmpty = await page.evaluate(`(() => ({
            text: document.querySelector('.qc-orders-empty').textContent.replace(/\\s+/g, ' ').trim(),
            cards: document.querySelectorAll('.qc-order-card').length,
            hasNew: Boolean(document.querySelector('.qc-btn-new-order')),
            hasBackup: Boolean(document.querySelector('.qc-btn-backup')),
            hasCreate: Boolean(document.querySelector('.qc-btn-create-order')),
          }))()`);
          assert.match(ordersEmpty.text, /Aucun ordre de fabrication sur cet appareil/);
          assert.match(ordersEmpty.text, /Aucune donnée n'est reprise de Divatex/);
          assert.equal(ordersEmpty.cards, 0);
          assert.equal(ordersEmpty.hasNew, true);
          assert.equal(ordersEmpty.hasBackup, true);
          assert.equal(ordersEmpty.hasCreate, true);

          await click(page, '.qc-btn-backup');
          await page.waitFor(
            "Boolean(document.querySelector('[data-testid=backup-modal]') && document.querySelector('.qc-backup-counts'))",
            { message: 'Modale de sauvegarde non affichée' },
          );
          const backupText = await page.evaluate(`(() => ({
            intro: document.querySelector('.qc-backup-intro').textContent.replace(/\\s+/g, ' ').trim(),
            counts: document.querySelector('.qc-backup-counts').textContent.replace(/\\s+/g, ' ').trim(),
          }))()`);
          assert.match(backupText.intro, /Aucune donnée n'est envoyée vers un serveur externe/);
          assert.match(backupText.counts, /0 ordre/);
          assert.match(backupText.counts, /0 session/);
          assert.match(backupText.counts, /0 événement/);
          assert.match(backupText.counts, /0 entrée de journal/);
          await click(page, '.qc-backup-close');
          await page.waitFor("!document.querySelector('[data-testid=backup-modal]')");

          await clickNavTab(page, 'Historique');
          await page.waitFor("Boolean(document.querySelector('[data-testid=empty-history]'))", {
            message: 'État vide de l’historique absent',
          });
          const historyText = await page.evaluate(
            "document.querySelector('[data-testid=empty-history]').textContent.replace(/\\s+/g, ' ').trim()",
          );
          assert.match(historyText, /Aucun historique local/);
          assert.doesNotMatch(historyText, /Sonia|OF-2026|MEWA/);
          await click(page, '.qc-btn-back');
          await page.waitFor("Boolean(document.querySelector('[data-testid=first-launch]'))", {
            message: 'Retour à l’accueil non affiché',
          });
        },
      },
      {
        name: 'Sauvegarde/restauration sur base pilote : base vide acceptée, configuration du poste incluse',
        async run() {
          await fresh();
          const emptyBackup = await page.evaluate(`(async () => {
            const backup = await import('/src/qc/storage/backupRepository.js');
            const created = await backup.createBackup();
            const validated = backup.validateBackup(created);
            const summary = await backup.getStorageSummary();
            return { created, validatedSummary: backup.getBackupSummary(validated), summary };
          })()`);
          assert.deepEqual(
            {
              orders: emptyBackup.created.summary.orders,
              sessions: emptyBackup.created.summary.sessions,
              events: emptyBackup.created.summary.events,
              photos: emptyBackup.created.summary.photos,
              journal: emptyBackup.created.summary.journal,
              activeSessionId: emptyBackup.summary.activeSessionId,
            },
            { orders: 0, sessions: 0, events: 0, photos: 0, journal: 0, activeSessionId: null },
          );

          await configureWorkstation(page);
          await click(page, '[data-testid=first-create-order]');
          await page.waitFor("Boolean(document.querySelector('[data-testid=order-form-modal]'))");
          await fillOrderForm(page, {
            numeroOF: 'OF-PILOTE-SAUVE',
            referenceProduit: 'REF-SAUVE',
            designation: 'Parka sauvegarde',
            operateur: 'OP-SAUVE',
            quantitePlanifiee: '12',
          });
          await click(page, '[data-testid=order-submit]');
          await page.waitFor(
            "!document.querySelector('[data-testid=order-form-modal]') && Boolean(document.querySelector('.qc-order-header'))",
            { timeout: 8000 },
          );
          await clickConforme(page);
          await waitForFeedback(page, 'n° 1');
          await clickRetouche(page);
          await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
          await clickDefectCard(page, 'Ourlet');
          await clickValidate(page);
          await waitForModalGone(page);
          await waitForFeedback(page, 'n° 2');
          await clickUndo(page);
          await waitForFeedback(page, 'Action annulée');

          const backupAudit = await page.evaluate(`(async () => {
            const backup = await import('/src/qc/storage/backupRepository.js');
            const created = await backup.createBackup();
            const validated = backup.validateBackup(created);
            const storage = await backup.getStorageSummary();
            const metaKeys = validated.data.meta.map((record) => record.key);
            const workstation = validated.data.meta.find((record) => record.key === 'workstationConfig');
            return {
              format: created.format,
              version: created.version,
              summary: created.summary,
              validatedSummary: backup.getBackupSummary(validated),
              storage,
              metaKeys,
              workstation: workstation ? workstation.value : null,
              journalTypes: validated.data.journal.map((entry) => entry.type).sort(),
            };
          })()`);
          assert.equal(backupAudit.format, 'alsico-qc-backup');
          assert.equal(backupAudit.version, 1);
          assert.equal(backupAudit.summary.orders, 1);
          assert.equal(backupAudit.summary.sessions, 1);
          assert.equal(backupAudit.summary.events, 2);
          assert.equal(backupAudit.summary.photos, 0);
          assert.equal(backupAudit.storage.activeSessionId, 'session-OF-PILOTE-SAUVE');
          assert.ok(backupAudit.metaKeys.includes('activeSessionId'));
          assert.ok(backupAudit.metaKeys.includes('workstationConfig'));
          assert.equal(backupAudit.workstation.ligne, CONFIGURE_LINE);
          assert.equal(backupAudit.workstation.inspecteurRef, CONFIGURE_REF);
          assert.equal(backupAudit.workstation.langue, 'fr');
          assert.ok(backupAudit.journalTypes.includes('session-created'));
          assert.ok(backupAudit.journalTypes.includes('action-undone'));

          // Restauration de la sauvegarde vide : la base locale revient à l'état premier démarrage.
          const restoreResult = await page.evaluate(`(async () => {
            const backup = await import('/src/qc/storage/backupRepository.js');
            const empty = ${JSON.stringify(emptyBackup.created)};
            const summaryBefore = await backup.getStorageSummary();
            const restored = await backup.restoreBackup(empty, { confirm: true });
            const summaryAfter = await backup.getStorageSummary();
            return { summaryBefore, restored, summaryAfter };
          })()`);
          assert.equal(restoreResult.summaryBefore.orders, 1);
          assert.equal(restoreResult.summaryAfter.orders, 0);
          assert.equal(restoreResult.summaryAfter.sessions, 0);
          assert.equal(restoreResult.summaryAfter.events, 0);
          assert.equal(restoreResult.summaryAfter.activeSessionId, null);

          await reloadApp(page);
          await page.waitFor("Boolean(document.querySelector('[data-testid=first-launch]'))", {
            timeout: 8000,
            message: 'Premier démarrage non retrouvé après restauration vide',
          });
          assert.equal(await page.evaluate("Boolean(document.querySelector('.qc-order-header'))"), false);
          const dom = await getDomState(page);
          assert.equal(dom.syncLabel, 'Données locales');
          const user = await getNavUser(page);
          assert.equal(user.name, 'Poste non configuré');
        },
      },
      {
        name: 'Contrats d’intégration : statut sincère, adaptateurs désactivés, aucune communication réseau',
        async run() {
          await fresh();
          const audit = await page.evaluate(`(async () => {
            const statusMod = await import('/src/qc/integrations/integrationStatus.js');
            let fetchCalls = 0;
            const originalFetch = window.fetch;
            window.fetch = (...args) => {
              fetchCalls += 1;
              return originalFetch(...args);
            };
            const status = statusMod.getIntegrationStatus();
            const pending = statusMod.localRepositoryAdapter.getQualityExport();
            const errors = {};
            for (const [name, adapter] of [
              ['kaizen', statusMod.digitalKaizenBoardAdapter],
              ['study4', statusMod.study4DataExploitationAdapter],
            ]) {
              errors[name] = { connect: null, push: null, pull: null, isConfigured: adapter.isConfigured() };
              try { await adapter.connect(); } catch (error) { errors[name].connect = error.code; }
              try { await adapter.pushQualityEvents([]); } catch (error) { errors[name].push = error.code; }
              try { await adapter.pullChanges(); } catch (error) { errors[name].pull = error.code; }
            }
            window.fetch = originalFetch;
            const pendingExport = await pending;
            const externalTags = Array.from(document.querySelectorAll('script[src^="http"], link[href^="http"], img[src^="http"]')).map((el) => el.src || el.href);
            return { status, errors, fetchCalls, exportFormat: pendingExport.format, exportEvents: pendingExport.events.length, externalTags };
          })()`);
          assert.equal(audit.fetchCalls, 0, 'Aucun appel réseau ne doit être effectué');
          assert.deepEqual(audit.externalTags, [], 'Aucune ressource distante dans l’interface');
          assert.equal(audit.status.sourceApplication.id, 'alsico-qc');
          assert.equal(audit.status.sourceApplication.version, '1.6.0');
          assert.equal(audit.status.localData.provider, 'local-qc-repository');
          assert.equal(audit.status.localData.status, 'active');
          assert.equal(audit.status.localData.message, 'Données enregistrées sur cet appareil.');
          assert.equal(audit.status.storage.localOnly, true);
          assert.equal(audit.status.storage.message, 'Stockage local disponible.');
          assert.equal(audit.status.externalSynchronization.configured, false);
          assert.equal(audit.status.externalSynchronization.status, 'not-configured');
          assert.equal(audit.status.externalSynchronization.networkCallsEnabled, false);
          assert.equal(audit.status.externalSynchronization.lastSuccessAt, null);
          assert.equal(audit.status.externalSynchronization.message, 'Synchronisation externe non configurée.');
          assert.equal(audit.status.targets.kaizen.enabled, false);
          assert.equal(audit.status.targets.study4.enabled, false);
          assert.equal(audit.errors.kaizen.isConfigured, false);
          assert.equal(audit.errors.study4.isConfigured, false);
          for (const name of ['kaizen', 'study4']) {
            assert.equal(audit.errors[name].connect, 'INTEGRATION_NOT_CONFIGURED');
            assert.equal(audit.errors[name].push, 'INTEGRATION_NOT_CONFIGURED');
            assert.equal(audit.errors[name].pull, 'INTEGRATION_NOT_CONFIGURED');
          }
          assert.equal(audit.exportFormat, 'alsico-qc-quality-export');
          assert.equal(audit.exportEvents, 0, 'Base pilote vide : aucun événement inventé');
        },
      },
      {
        name: 'Export qualité : événements actifs, annulations exclues, IDs stables, confidentialité par défaut',
        async run() {
          await fresh();
          await configureWorkstation(page);
          await click(page, '[data-testid=first-create-order]');
          await page.waitFor("Boolean(document.querySelector('[data-testid=order-form-modal]'))");
          await fillOrderForm(page, {
            numeroOF: 'OF-PILOTE-EXP',
            referenceProduit: 'REF-EXP',
            designation: 'Blouson export',
            operateur: 'OP-PILOTE',
            quantitePlanifiee: '20',
          });
          await click(page, '[data-testid=order-submit]');
          await page.waitFor(
            "!document.querySelector('[data-testid=order-form-modal]') && Boolean(document.querySelector('.qc-order-header'))",
            { timeout: 8000 },
          );

          await clickRetouche(page);
          await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
          await clickDefectCard(page, 'Ourlet');
          await setComment(page, 'Note interne sensible');
          await attachPhoto(page);
          await clickValidate(page);
          await waitForModalGone(page);
          await waitForFeedback(page, 'n° 1');
          await clickConforme(page);
          await waitForFeedback(page, 'n° 2');
          await clickRetouche(page);
          await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
          await clickDefectCard(page, 'Tache');
          await clickValidate(page);
          await waitForModalGone(page);
          await waitForFeedback(page, 'n° 3');
          await clickUndo(page);
          await waitForFeedback(page, 'Action annulée');

          const result = await page.evaluate(`(async () => {
            const service = await import('/src/qc/integrations/qualityExportService.js');
            const schema = await import('/src/qc/integrations/qualityEventSchema.js');
            const sessionSchema = await import('/src/qc/integrations/qualitySessionSchema.js');
            const exportA = await service.createQualityExport();
            const exportB = await service.createQualityExport();
            const included = await service.createQualityExport({
              policy: { includeComments: true, includeOperatorReference: true, includeInspectorReference: true },
            });
            let photoErrorCode = null;
            try {
              await service.createQualityExport({ policy: { includePhotos: true } });
            } catch (error) {
              photoErrorCode = error.code;
            }
            const pure = service.buildQualityExport({
              orders: [
                { numeroOF: 'OF-DEMO', referenceProduit: 'REF-DEMO', designation: 'Démo', ligne: 'Ligne démo', origin: 'demo-seed' },
                { numeroOF: 'OF-REEL', referenceProduit: 'REF-REEL', designation: 'Réel', ligne: 'Ligne réelle', origin: 'local-manual' },
              ],
              sessions: [
                { id: 'session-OF-DEMO', orderId: 'OF-DEMO', origin: 'demo-seed', createdAt: '2026-01-01T09:00:00.000Z', updatedAt: '2026-01-01T09:01:00.000Z', revision: 1,
                  current: { counts: { firstPass: { conforme: 0, retouche: 1, rejete: 0 }, reinspection: { conforme: 0, retouche: 0, rejete: 0 } }, occurrences: { firstPass: { 'def-ourlet': 1 }, reinspection: {} } } },
                { id: 'session-OF-REEL', orderId: 'OF-REEL', origin: 'local-manual', createdAt: '2026-01-01T09:00:00.000Z', updatedAt: '2026-01-01T09:02:00.000Z', revision: 1,
                  current: { counts: { firstPass: { conforme: 1, retouche: 0, rejete: 0 }, reinspection: { conforme: 0, retouche: 0, rejete: 0 } }, occurrences: { firstPass: {}, reinspection: {} } } },
              ],
              events: [
                { id: 'ev-demo', sessionId: 'session-OF-DEMO', orderId: 'OF-DEMO', sequence: 1, mode: 'firstPass', outcome: 'retouche', defectIds: ['def-ourlet'], locationIds: [], recordedAt: '2026-01-01T10:00:00.000Z', time: '10:00', origin: 'demo-seed' },
                { id: 'ev-reel', sessionId: 'session-OF-REEL', orderId: 'OF-REEL', sequence: 1, mode: 'firstPass', outcome: 'conforme', defectIds: [], locationIds: [], recordedAt: '2026-01-01T10:01:00.000Z', time: '10:01', origin: 'inspector' },
              ],
              journal: [],
              exportedAt: '2026-01-01T10:05:00.000Z',
            });
            return {
              exportA,
              exportB,
              included,
              photoErrorCode,
              eventErrors: exportA.events.map((event) => schema.validateQualityEvent(event)),
              sessionErrors: exportA.sessions.map((session) => sessionSchema.validateQualitySession(session)),
              pure: {
                events: pure.events.map((event) => event.eventId),
                sessions: pure.sessions.map((session) => session.sessionId),
                demoEventsExcluded: pure.exclusionSummary.demoEventsExcluded,
                demoRecordsDetected: pure.exclusionSummary.demoRecordsDetected,
                totalInspected: pure.aggregates.totalInspected,
              },
            };
          })()`);

          const { exportA, exportB, included } = result;
          assert.equal(exportA.format, 'alsico-qc-quality-export');
          assert.equal(exportA.schemaVersion, '1.0.0');
          assert.equal(exportA.contractVersion, '1.0.0');
          assert.equal(exportA.sourceApplication.id, 'alsico-qc');
          assert.equal(exportA.sourceApplication.channel, 'internship-pilot');
          assert.ok(typeof exportA.exportedAt === 'string' && !Number.isNaN(Date.parse(exportA.exportedAt)));
          assert.ok(typeof exportA.exportId === 'string' && exportA.exportId.length > 0);
          assert.deepEqual(exportA.policy, {
            includePhotos: false,
            includeComments: false,
            includeOperatorReference: false,
            includeInspectorReference: false,
          });
          assert.equal(exportA.exclusionSummary.photosExcluded, true);
          assert.equal(exportA.exclusionSummary.commentsExcluded, true);
          assert.equal(exportA.exclusionSummary.operatorReferencesExcluded, true);
          assert.equal(exportA.exclusionSummary.inspectorReferencesExcluded, true);
          assert.equal(exportA.exclusionSummary.demoOriginAlwaysExcluded, true);

          assert.equal(exportA.events.length, 2, 'Deux événements actifs attendus');
          assert.equal(exportA.annulledEvents.length, 1, 'Un événement annulé attendu');
          assert.deepEqual(exportA.recordCounts, {
            ordersIncluded: 1,
            sessions: 1,
            activeEvents: 2,
            annulledEvents: 1,
            rawEventsConsidered: 3,
          });
          const activeIds = exportA.events.map((event) => event.eventId);
          assert.equal(new Set(activeIds).size, 2, 'Identifiants d’événements uniques');
          assert.ok(!activeIds.includes(exportA.annulledEvents[0].eventId), 'Événement annulé hors des événements actifs');
          assert.equal(exportA.annulledEvents[0].reason, 'undo');
          assert.equal(exportA.annulledEvents[0].orderNumber, 'OF-PILOTE-EXP');
          assert.equal(exportA.annulledEvents[0].sequence, 3);
          for (const [index, expected] of ['retouche', 'conforme'].entries()) {
            const event = exportA.events[index];
            assert.equal(event.correctionStatus, 'active');
            assert.equal(event.outcome, expected);
            assert.equal(event.orderNumber, 'OF-PILOTE-EXP');
            assert.equal(event.productReference, 'REF-EXP');
            assert.equal(event.productDesignation, 'Blouson export');
            assert.equal(event.productionLine, CONFIGURE_LINE);
            assert.equal(event.recordType, 'quality-inspection-event');
            assert.equal(event.schemaVersion, '1.0.0');
            assert.equal(event.sourceApplication.id, 'alsico-qc');
            assert.doesNotMatch(event.recordedAt, /09:42|09:43/);
            assert.ok(!('comment' in event));
            assert.ok(!('operatorReference' in event));
            assert.ok(!('inspectorReference' in event));
            assert.ok(!('photoBlob' in event) && !('photoDataUrl' in event) && !('photo' in event));
          }
          assert.equal(exportA.events[0].sequence, 1);
          assert.equal(exportA.events[0].outcome, 'retouche');
          assert.deepEqual(exportA.events[0].defectIds, ['def-ourlet']);
          assert.equal(exportA.events[0].photoAttached, true);
          assert.equal(exportA.events[1].sequence, 2);
          assert.equal(exportA.events[1].outcome, 'conforme');
          assert.deepEqual(exportA.events[1].defectIds, []);
          const serializedA = JSON.stringify(exportA);
          assert.ok(!serializedA.includes('Note interne sensible'), 'Commentaire libre exclu par défaut');
          assert.ok(!serializedA.includes('data:image'), 'Photographie exclue par défaut');
          assert.ok(!serializedA.includes('OP-PILOTE'), 'Référence opérateur exclue par défaut');
          assert.ok(!serializedA.includes('MAT-042'), 'Référence inspecteur exclue par défaut');

          assert.deepEqual(exportB.events.map((event) => event.eventId), activeIds, 'IDs d’événements stables entre exports');
          assert.deepEqual(
            exportB.annulledEvents.map((event) => event.eventId),
            exportA.annulledEvents.map((event) => event.eventId),
            'IDs d’annulation stables entre exports',
          );
          assert.notEqual(exportB.exportId, exportA.exportId);

          assert.equal(exportA.sessions.length, 1);
          const sessionRecord = exportA.sessions[0];
          assert.equal(sessionRecord.recordType, 'quality-inspection-session');
          assert.equal(sessionRecord.sessionId, 'session-OF-PILOTE-EXP');
          assert.equal(sessionRecord.totalInspected, 2);
          assert.equal(sessionRecord.firstPass.inspected, 2);
          assert.equal(sessionRecord.firstPass.conforme, 1);
          assert.equal(sessionRecord.firstPass.retouche, 1);
          assert.deepEqual(sessionRecord.activeEventIds.slice().sort(), activeIds.slice().sort());
          assert.equal(sessionRecord.annulledEventIds.length, 1);
          assert.equal(sessionRecord.annulledEventIds[0], exportA.annulledEvents[0].eventId);
          assert.equal(sessionRecord.orderOrigin, 'local-manual');
          assert.equal(sessionRecord.sessionOrigin, 'local-manual');

          const aggregates = exportA.aggregates;
          assert.equal(aggregates.derived, true);
          assert.equal(aggregates.totalInspected, 2);
          assert.deepEqual(aggregates.byOutcome, { conforme: 1, retouche: 1, rejete: 0 });
          assert.equal(aggregates.qualityRate.overall, 0.5);
          assert.equal(aggregates.qualityRate.firstPass, 0.5);
          assert.equal(aggregates.defects.length, 1);
          assert.equal(aggregates.defects[0].defectId, 'def-ourlet');
          assert.equal(aggregates.defects[0].occurrences, 1);
          assert.equal(aggregates.defects[0].pieces, 1);
          assert.equal(aggregates.byProductionLine[0].productionLine, CONFIGURE_LINE);
          assert.equal(aggregates.byProductionLine[0].inspected, 2);
          assert.equal(aggregates.byProduct[0].productReference, 'REF-EXP');
          assert.equal(aggregates.byOrder[0].orderNumber, 'OF-PILOTE-EXP');

          assert.ok(result.eventErrors.every((errors) => errors.length === 0), `Erreurs de schéma : ${JSON.stringify(result.eventErrors)}`);
          assert.ok(result.sessionErrors.every((errors) => errors.length === 0), `Erreurs de session : ${JSON.stringify(result.sessionErrors)}`);

          assert.equal(result.photoErrorCode, 'PHOTO_EXPORT_NOT_SUPPORTED');

          const includedEvents = included.events;
          assert.ok(includedEvents.some((event) => event.comment === 'Note interne sensible'));
          assert.ok(includedEvents.every((event) => event.operatorReference === 'OP-PILOTE'));
          assert.ok(includedEvents.every((event) => event.inspectorReference === CONFIGURE_REF));
          assert.equal(included.policy.includeComments, true);
          assert.equal(included.exclusionSummary.commentsExcluded, false);
          assert.equal(included.exclusionSummary.operatorReferencesExcluded, false);
          assert.equal(included.exclusionSummary.inspectorReferencesExcluded, false);

          assert.deepEqual(result.pure.events, ['ev-reel'], 'Événement d’origine démonstration exclu du pur agrégateur');
          assert.deepEqual(result.pure.sessions, ['session-OF-REEL']);
          assert.equal(result.pure.demoEventsExcluded, 1);
          assert.equal(result.pure.demoRecordsDetected, true);
          assert.equal(result.pure.totalInspected, 1);
        },
      },
    ];

    const summary = await runCases('Productisation pilote, intégrations et build de production', cases, {
      base,
      projectRoot,
    });
    return summary;
  } finally {
    await page.close();
    await server.close();
    await sleep(100);
  }
}
