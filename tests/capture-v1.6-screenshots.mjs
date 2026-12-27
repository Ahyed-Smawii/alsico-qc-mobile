import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { launchBrowser, sleep } from './lib/cdp.mjs';
import { gotoApp, click, clickNavTab, clickDefectCard, clickRetouche, clickValidate, waitForModalGone, waitForFeedback } from './lib/app.mjs';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(projectRoot, 'screenshots', 'alsico-qc-v1.6');

async function startServer() {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const port = 6800 + Math.floor(Math.random() * 300);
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
      if (server) await server.close().catch(() => {});
      if (attempt === 9) throw error;
    }
  }
  throw new Error('Serveur Vite indisponible');
}

const setField = (page, selector, value) =>
  page.evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) throw new Error('Champ introuvable : ' + ${JSON.stringify(selector)});
    const proto = el.tagName === 'SELECT' ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    setter.call(el, ${JSON.stringify(String(value))});
    el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
    return true;
  })()`);

async function shot(page, name) {
  await sleep(220);
  const file = path.join(outDir, `${name}.png`);
  await page.screenshot(file);
  console.log('captured', name);
}

const { server, base } = await startServer();
const page = await launchBrowser({ width: 1280, height: 800 });

try {
  fs.mkdirSync(outDir, { recursive: true });
  await gotoApp(page, base);
  await page.waitFor("Boolean(document.querySelector('[data-testid=first-launch]'))");
  await shot(page, '01-first-launch-default');
  await page.setViewport(800, 1280);
  await shot(page, '02-first-launch-portrait');
  await page.setViewport(1280, 800);

  await click(page, '.qc-nav-settings');
  await page.waitFor("Boolean(document.querySelector('[data-testid=settings-modal]'))");
  await setField(page, '#qc-workstation-ligne', 'Ligne pilote 07');
  await setField(page, '#qc-workstation-inspecteur', 'MAT-042');
  await click(page, '[data-testid=workstation-save]');
  await page.waitFor("(document.querySelector('.qc-workstation-status')?.textContent || '').includes('Poste de travail enregistré localement.')");
  await page.evaluate("document.querySelector('.qc-settings-body').scrollTop = document.querySelector('.qc-settings-body').scrollHeight");
  await shot(page, '03-settings-workstation');
  await click(page, '.qc-settings-close');
  await page.waitFor("!document.querySelector('[data-testid=settings-modal]')");
  await shot(page, '04-first-launch-configured');

  await click(page, '[data-testid=first-create-order]');
  await page.waitFor("Boolean(document.querySelector('[data-testid=order-form-modal]'))");
  await setField(page, '#qc-order-numero', 'OF-PILOTE-0001');
  await setField(page, '#qc-order-reference', 'REF-PILOTE-001');
  await setField(page, '#qc-order-designation', 'Veste pilote');
  await setField(page, '#qc-order-operateur', 'OP-PILOTE');
  await setField(page, '#qc-order-quantite', '10');
  await shot(page, '05-order-form');
  await click(page, '[data-testid=order-submit]');
  await page.waitFor("!document.querySelector('[data-testid=order-form-modal]') && Boolean(document.querySelector('.qc-order-header'))", { timeout: 8000 });
  await shot(page, '06-workspace-empty');

  await clickRetouche(page);
  await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
  await clickDefectCard(page, 'Ourlet');
  await clickValidate(page);
  await waitForModalGone(page);
  await waitForFeedback(page, 'n° 1');
  await shot(page, '07-workspace-retouche');

  await clickNavTab(page, 'Historique');
  await page.waitFor("Boolean(document.querySelector('.qc-page-card'))");
  await shot(page, '08-history');
  await clickNavTab(page, 'Ordres');
  await page.waitFor("Boolean(document.querySelector('.qc-orders-list'))");
  await shot(page, '09-orders');

  await click(page, '.qc-btn-new-order');
  await page.waitFor("Boolean(document.querySelector('[data-testid=order-form-modal]'))");
  await page.setViewport(800, 1280);
  await shot(page, '10-order-form-portrait');
  await click(page, '.qc-order-form-cancel');
  await page.waitFor("!document.querySelector('[data-testid=order-form-modal]')");
  await page.setViewport(1280, 800);

  await click(page, '.qc-btn-backup');
  await page.waitFor("Boolean(document.querySelector('[data-testid=backup-modal]') && document.querySelector('.qc-backup-counts'))");
  await shot(page, '11-backup');
  await click(page, '.qc-backup-close');
  await page.waitFor("!document.querySelector('[data-testid=backup-modal]')");
} finally {
  await page.close();
  await server.close();
}
