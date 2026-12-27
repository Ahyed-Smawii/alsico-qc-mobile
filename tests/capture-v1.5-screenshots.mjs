import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { launchBrowser, sleep } from './lib/cdp.mjs';
import {
  gotoApp,
  waitForHistory,
  selectGarment,
  waitForGarment,
  click,
  clickConforme,
  clickRetouche,
  clickRejete,
  clickValidate,
  clickDefectCard,
  clickAriaLabel,
  setComment,
  attachPhoto,
  armStorageFailure,
  disarmStorageFailure,
  waitForFeedback,
  waitForModalGone,
  waitForWorkspaceError,
} from './lib/app.mjs';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputDir = path.join(projectRoot, 'screenshots', 'alsico-qc-v1.5');

async function startVite() {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const port = 5200 + Math.floor(Math.random() * 700);
    let server = null;
    try {
      server = await createServer({
        root: projectRoot,
        mode: 'demo',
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
  throw new Error('Impossible de démarrer le serveur Vite.');
}

async function settle(page, ms = 280) {
  await sleep(ms);
}

async function openSettings(page) {
  await click(page, '.qc-nav-settings');
  await page.waitFor("Boolean(document.querySelector('[data-testid=settings-modal]'))");
  await settle(page);
}

async function captureWorkspace(page, base, viewportName) {
  await gotoApp(page, base);
  await waitForGarment(page, null, 'workspace');
  await settle(page);
  await page.screenshot(path.join(outputDir, `workspace_placeholder_${viewportName}.png`));

  await selectGarment(page, 'veste-face-dos-annotee');
  await waitForGarment(page, 'veste-face-dos-annotee', 'workspace');
  await settle(page);
  await page.screenshot(path.join(outputDir, `workspace_${viewportName}.png`));
}

async function captureConformeFeedback(page, base, viewportName) {
  await gotoApp(page, base);
  await clickConforme(page);
  await waitForFeedback(page, 'n° 85');
  await settle(page);
  await page.screenshot(path.join(outputDir, `workspace_feedback_conforme_${viewportName}.png`));
}

async function captureWorkspaceError(page, base, viewportName) {
  await gotoApp(page, base);
  await armStorageFailure(page, 'sessions');
  await clickConforme(page);
  await waitForWorkspaceError(page);
  await settle(page);
  await page.screenshot(path.join(outputDir, `workspace_error_${viewportName}.png`));
  await disarmStorageFailure(page);
}

async function captureDefectModal(page, base, viewportName) {
  await gotoApp(page, base);
  await selectGarment(page, 'veste-face-dos-annotee');
  await waitForGarment(page, 'veste-face-dos-annotee', 'workspace');
  await clickRetouche(page);
  await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
  await waitForGarment(page, 'veste-face-dos-annotee', 'affected');
  await clickDefectCard(page, 'Points cassés');
  await clickDefectCard(page, 'Tache');
  await clickAriaLabel(page, 'Ajouter le repère Col');
  await clickAriaLabel(page, 'Ajouter le repère Ourlet');
  await setComment(page, 'Fermeture à reprendre');
  await attachPhoto(page);
  await page.waitFor("Boolean(document.querySelector('.qc-photo-preview img'))");
  await settle(page);
  await page.screenshot(path.join(outputDir, `defect_modal_retouche_${viewportName}.png`));
  await click(page, '.qc-foot-right .qc-btn-cancel');
  await waitForModalGone(page);
}

async function captureReject(page, base, viewportName) {
  await gotoApp(page, base);
  await selectGarment(page, 'veste-face-dos-annotee');
  await waitForGarment(page, 'veste-face-dos-annotee', 'workspace');
  await clickRejete(page);
  await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))");
  await waitForGarment(page, 'veste-face-dos-annotee', 'affected');
  await clickDefectCard(page, 'Couture mal faite / mal achevée');
  await clickDefectCard(page, 'Tache');
  await setComment(page, 'Couture à reprendre impossible');
  await settle(page);
  await page.screenshot(path.join(outputDir, `defect_modal_rejete_${viewportName}.png`));
  await clickValidate(page);
  await page.waitFor("Boolean(document.querySelector('.qc-reject-modal'))");
  await waitForGarment(page, 'veste-face-dos-annotee', 'reject');
  await settle(page);
  await page.screenshot(path.join(outputDir, `reject_confirm_${viewportName}.png`));
}

async function captureHistory(page, base, viewportName) {
  await gotoApp(page, base, '?view=history');
  await waitForHistory(page);
  await settle(page);
  await page.screenshot(path.join(outputDir, `history_${viewportName}.png`));
}

async function captureOrders(page, base, viewportName) {
  await gotoApp(page, base, '?view=orders');
  await page.waitFor("Boolean(document.querySelector('.qc-orders-list'))");
  await settle(page);
  await page.screenshot(path.join(outputDir, `orders_${viewportName}.png`));
}

async function captureSettings(page, base, viewportName) {
  await gotoApp(page, base);
  await openSettings(page);
  await page.screenshot(path.join(outputDir, `settings_${viewportName}.png`));

  await click(page, '[data-testid=sound-level-normal]');
  await page.waitFor(
    "(document.querySelector('.qc-settings-foot-note')?.textContent || '').includes('Préférences enregistrées localement')",
  );
  await settle(page);
  await page.screenshot(path.join(outputDir, `settings_normal_saved_${viewportName}.png`));

  await click(page, '[data-testid=sound-toggle]');
  await page.waitFor(
    "document.querySelector('[data-testid=sound-toggle]')?.getAttribute('aria-checked') === 'false'",
  );
  await settle(page);
  await page.screenshot(path.join(outputDir, `settings_muted_${viewportName}.png`));

  await click(page, '[data-testid=sound-toggle]');
  await page.waitFor(
    "document.querySelector('[data-testid=sound-toggle]')?.getAttribute('aria-checked') === 'true'",
  );
  await page.waitFor(
    "(async () => { const prefs = await import('/src/qc/storage/preferencesRepository.js'); const loaded = await prefs.loadSoundPreferences(); return loaded.enabled === true && loaded.level === 'normal'; })()",
    { timeout: 4000 },
  );
  await page.waitFor(
    "(document.querySelector('.qc-settings-foot-note')?.textContent || '').includes('Préférences enregistrées localement')",
  );
  await armStorageFailure(page, 'meta');
  await click(page, '[data-testid=sound-level-discreet]');
  await page.waitFor("Boolean(document.querySelector('[data-testid=settings-error]'))");
  await settle(page);
  await page.screenshot(path.join(outputDir, `settings_error_${viewportName}.png`));
  await disarmStorageFailure(page);
  await click(page, '.qc-settings-close');
  await page.waitFor("!document.querySelector('[data-testid=settings-modal]')");
}

async function captureSettingsTestBusy(page, base) {
  await gotoApp(page, base);
  await openSettings(page);
  await click(page, '[data-testid=sound-test]');
  await page.waitFor(
    "document.querySelector('[data-testid=sound-test]')?.getAttribute('aria-busy') === 'true'",
  );
  await settle(page, 120);
  await page.screenshot(path.join(outputDir, 'settings_test_busy_1280x800.png'));
  await page.waitFor(
    "document.querySelector('[data-testid=sound-test]')?.getAttribute('aria-busy') !== 'true'",
    { timeout: 4000 },
  );
}

async function main() {
  const { server, base } = await startVite();
  try {
    console.log(`Capture des captures d’écran V1.5 (${base}) → ${outputDir}`);
    const page = await launchBrowser({ width: 1280, height: 800 });
    try {
      for (const [width, height, name] of [
        [1280, 800, '1280x800'],
        [1024, 768, '1024x768'],
        [800, 1280, '800x1280'],
      ]) {
        await page.setViewport(width, height);
        await captureWorkspace(page, base, name);
        await captureConformeFeedback(page, base, name);
        await captureWorkspaceError(page, base, name);
        await captureDefectModal(page, base, name);
        await captureReject(page, base, name);
        await captureHistory(page, base, name);
        await captureOrders(page, base, name);
        await captureSettings(page, base, name);
      }
      await page.setViewport(1280, 800);
      await captureSettingsTestBusy(page, base);
    } finally {
      await page.close();
    }
  } finally {
    await server.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
