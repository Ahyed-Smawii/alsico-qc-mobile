import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { launchBrowser } from '../tests/lib/cdp.mjs';
import { gotoApp, click, clickNavTab } from '../tests/lib/app.mjs';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(projectRoot, 'screenshots', 'alsico-qc-v2-scheduling');
const PILOT_LINE = 'Chaîne pilote';
const PILOT_INSPECTOR = 'REF-PILOTE-01';

async function startPilotServer() {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const port = 6600 + Math.floor(Math.random() * 500);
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
  throw new Error('Impossible de démarrer le serveur Vite pilote.');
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

async function shoot(page, name) {
  const file = path.join(outDir, name);
  await page.screenshot(file);
  console.log(`  capture ${name}`);
}

async function configureWorkstation(page) {
  await click(page, '.qc-nav-settings');
  await waitForSelector(page, '[data-testid=settings-modal]');
  await setField(page, '#qc-workstation-ligne', PILOT_LINE);
  await setField(page, '#qc-workstation-inspecteur', PILOT_INSPECTOR);
  await setField(page, '#qc-workstation-langue', 'fr');
  await click(page, '[data-testid=workstation-save]');
  await waitForText(page, '.qc-workstation-status', 'Poste de travail enregistré localement.');
  await click(page, '.qc-settings-close');
  await page.waitFor("!document.querySelector('[data-testid=settings-modal]')", {
    message: 'Modale des paramètres toujours ouverte',
  });
}

async function recordConforme(page) {
  const before = await page.evaluate("document.querySelector('.qc-progress-value')?.textContent?.replace(/\\s+/g, ' ').trim() || ''");
  const [current, planned] = before.split('/').map((part) => part.trim());
  await click(page, '.qc-btn-conforme');
  await page.waitFor(
    `document.querySelector('.qc-progress-value')?.textContent.replace(/\\s+/g, ' ').trim() === ${JSON.stringify(`${Number(current) + 1} / ${planned}`)}`,
    { timeout: 8000, message: 'Progression non mise à jour' },
  );
}

const { server, base } = await startPilotServer();
const page = await launchBrowser({ width: 1280, height: 900 });
try {
  await gotoApp(page, base);
  await waitForSelector(page, '[data-testid=first-launch]');
  await waitForSelector(page, '[data-testid=first-planning-empty]');
  await shoot(page, '01-first-launch-no-planning.png');

  await configureWorkstation(page);
  await clickNavTab(page, 'Planning');
  await waitForSelector(page, '[data-testid=planning-empty]');
  await click(page, '[data-testid=planning-import-empty]');
  await waitForSelector(page, '[data-testid=schedule-import-modal]');
  await click(page, '[data-testid=schedule-demo-load]');
  await waitForText(page, '[data-testid=schedule-preview-state]', 'Prêt à appliquer');
  await shoot(page, '02-import-preview-synthetic.png');
  await click(page, '[data-testid=schedule-apply]');
  await page.waitFor("!document.querySelector('[data-testid=schedule-import-modal]')", {
    message: 'Modale d’import toujours ouverte',
  });
  await waitForSelector(page, '[data-testid=ready-to-start]');
  await shoot(page, '03-ready-to-start.png');

  await clickNavTab(page, 'Planning');
  await waitForSelector(page, '[data-testid=planning-view]');
  await page.waitFor("document.querySelectorAll('[data-testid^=planning-row-]').length === 3", {
    message: 'Lignes du planning non chargées',
  });
  await shoot(page, '04-planning-du-jour.png');

  await clickNavTab(page, 'Inspection');
  await waitForSelector(page, '[data-testid=ready-start]');
  await click(page, '[data-testid=ready-start]');
  await waitForSelector(page, '[data-testid=period-bar]');
  await waitForText(page, '.qc-progress-value', '0 / 4');
  await recordConforme(page);
  await shoot(page, '05-workspace-scheduled.png');

  for (let index = 0; index < 3; index += 1) await recordConforme(page);
  await waitForSelector(page, '[data-testid=target-reached-panel]');
  await shoot(page, '06-target-reached.png');

  await click(page, '[data-testid=target-overtarget]');
  await waitForSelector(page, '[data-testid=overtarget-modal]');
  await setField(page, '[data-testid=overtarget-reason]', 'Pièces supplémentaires présentées au contrôle');
  await page.waitFor("!document.querySelector('[data-testid=overtarget-confirm]').disabled", {
    message: 'Confirmation de dépassement toujours désactivée',
  });
  await shoot(page, '07-overtarget-modal.png');
  await click(page, '[data-testid=overtarget-confirm]');
  await page.waitFor("!document.querySelector('[data-testid=overtarget-modal]')", {
    message: 'Modale de dépassement toujours ouverte',
  });
  await waitForSelector(page, '[data-testid=target-over-authorized]');
  await click(page, '.qc-btn-conforme');
  await waitForText(page, '.qc-progress-value', '5 / 4');
  await shoot(page, '08-target-overtarget-authorized.png');

  await click(page, '[data-testid=target-complete]');
  await waitForSelector(page, '[data-testid=complete-period-modal]');
  await setField(page, '#qc-complete-reason', 'Contrôle planifié terminé');
  await shoot(page, '09-complete-period-modal.png');
  await click(page, '[data-testid=complete-confirm]');
  await page.waitFor("!document.querySelector('[data-testid=complete-period-modal]')", {
    message: 'Modale de clôture toujours ouverte',
  });
  await waitForSelector(page, '[data-testid=ready-to-start]');
  await waitForText(page, '[data-testid=app-notice] .qc-app-notice-text', 'Contrôle QC de SYNTH-OF-2001 terminé');
  await shoot(page, '10-next-order-proposed.png');

  await clickNavTab(page, 'Planning');
  await waitForSelector(page, '[data-testid=planning-view]');
  await page.waitFor(
    "(document.querySelector('.qc-planning-row[data-order=\"SYNTH-OF-2001\"]')?.getAttribute('data-status')) === 'completed'",
    { message: 'Ligne terminée non visible' },
  );
  await shoot(page, '11-planning-completed-awaiting-confirmation.png');

  await click(page, '.qc-planning-row[data-order="SYNTH-OF-2002"] .qc-planning-start');
  await waitForSelector(page, '[data-testid=period-bar]');
  await waitForText(page, '.qc-period-order', 'N° SYNTH-OF-2002');
  await recordConforme(page);
  await shoot(page, '12-workspace-second-order.png');

  await click(page, '[data-testid=period-next-open]');
  await waitForSelector(page, '[data-testid=switch-order-modal]');
  await shoot(page, '13-switch-order-modal.png');
  await click(page, '[data-testid=switch-confirm]');
  await page.waitFor("!document.querySelector('[data-testid=switch-order-modal]')", {
    message: 'Modale de changement toujours ouverte',
  });
  await waitForText(page, '.qc-period-order', 'N° SYNTH-OF-2003');

  await click(page, '[data-testid=period-carryover-open]');
  await waitForSelector(page, '[data-testid=carryover-modal]');
  await setField(page, '#qc-carry-reason', 'Fin de poste, reliquat non contrôlé');
  await shoot(page, '14-carryover-modal.png');
  await click(page, '[data-testid=carryover-confirm]');
  await page.waitFor("!document.querySelector('[data-testid=carryover-modal]')", {
    message: 'Modale de report toujours ouverte',
  });
  await waitForSelector(page, '[data-testid=ready-to-start]');
  await waitForText(page, '[data-testid=app-notice] .qc-app-notice-text', 'Reliquat de SYNTH-OF-2003 reporté au');
  await shoot(page, '15-carryover-notice.png');

  await click(page, '.qc-app-notice-action');
  await waitForSelector(page, '[data-testid=planning-view]');
  await page.waitFor(
    "document.querySelectorAll('[data-testid^=planning-row-]').length === 1 && Boolean(document.querySelector('.qc-planning-carry-tag'))",
    { message: 'Planning du report non stabilisé' },
  );
  await shoot(page, '16-planning-next-day-carryover.png');

  const today = await page.evaluate(
    `(async () => { const mod = await import('/src/qc/utils/schedule.js'); return mod.localDateIso(); })()`,
  );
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
      revisionReason: 'Révision de démonstration pour présentation.',
    };
    pkg.entries = pkg.entries.map((entry, index) => ({
      ...entry,
      scheduleEntryId: entry.scheduleEntryId.replace(previousId, nextId),
      dailyScheduledQuantity: index === 1 ? 5 : entry.dailyScheduledQuantity,
    }));
    pkg.recordCounts = { ...pkg.recordCounts, entries: pkg.entries.length };
    return JSON.stringify(pkg);
  })()`);
  await setField(page, '#qc-planning-date', today);
  await page.waitFor("document.querySelectorAll('[data-testid^=planning-row-]').length === 3", {
    message: 'Planning du jour non rechargé',
  });
  await click(page, '.qc-planning-row[data-order="SYNTH-OF-2002"] .qc-planning-start');
  await waitForSelector(page, '[data-testid=period-bar]');
  await waitForText(page, '.qc-period-order', 'N° SYNTH-OF-2002');
  await clickNavTab(page, 'Planning');
  await waitForSelector(page, '[data-testid=planning-view]');
  await click(page, '[data-testid=planning-import-open]');
  await waitForSelector(page, '[data-testid=schedule-import-modal]');
  await page.evaluate(`(() => {
    const input = document.querySelector('#qc-schedule-file');
    const file = new File([${JSON.stringify(r2Content)}], 'planning-revision-2.json', { type: 'application/json' });
    const transfer = new DataTransfer();
    transfer.items.add(file);
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  await waitForText(page, '[data-testid=schedule-preview-state]', 'Prêt à appliquer');
  await click(page, '[data-testid=schedule-apply]');
  await page.waitFor("!document.querySelector('[data-testid=schedule-import-modal]')", {
    message: 'Modale d’import toujours ouverte',
  });
  await waitForSelector(page, '[data-testid=revision-notice]');
  await shoot(page, '17-revision-notice.png');

  const errors = page.errors.filter((item) => !/favicon/.test(item));
  if (errors.length > 0) {
    console.log(`Erreurs JS pendant la capture : ${errors.join(' | ')}`);
    process.exitCode = 1;
  } else {
    console.log('Captures terminées sans erreur JS.');
  }
} finally {
  await page.close();
  await server.close();
}
