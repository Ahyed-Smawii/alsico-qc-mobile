import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { launchBrowser, sleep } from './lib/cdp.mjs';
import {
  gotoApp,
  reloadApp,
  selectGarment,
  waitForGarment,
  click,
  clickRetouche,
  clickRejete,
  clickValidate,
  clickDefectCard,
  clickAriaLabel,
  setComment,
  armStorageFailure,
  disarmStorageFailure,
  waitForModalGone,
  waitForWorkspaceError,
} from './lib/app.mjs';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputDir = path.join(projectRoot, 'screenshots', 'alsico-qc-v1.3');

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

async function settle(page, ms = 260) {
  await sleep(ms);
}

async function captureWorkspace(page, base, viewportName) {
  await gotoApp(page, base);
  await waitForGarment(page, null, 'workspace');
  await settle(page);
  await page.screenshot(path.join(outputDir, `workspace_placeholder_${viewportName}.png`));

  for (const garmentId of ['veste-face-dos-annotee', 'salopette-bretelles']) {
    await selectGarment(page, garmentId);
    await waitForGarment(page, garmentId, 'workspace');
    await settle(page);
    await page.screenshot(path.join(outputDir, `workspace_${garmentId}_${viewportName}.png`));
  }
}

async function captureAllFive(page, base) {
  const ids = [
    'veste-empiecement-contraste',
    'veste-face-dos-annotee',
    'veste-poches-devant',
    'salopette-bretelles',
    'veste-longue-travail',
  ];
  await gotoApp(page, base);
  for (const garmentId of ids) {
    await selectGarment(page, garmentId);
    await waitForGarment(page, garmentId, 'workspace');
    await settle(page);
    await page.screenshot(path.join(outputDir, `workspace_${garmentId}_1280x800.png`));
  }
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
  await settle(page);
  await page.screenshot(path.join(outputDir, `defect_modal_${viewportName}.png`));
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
  await clickValidate(page);
  await page.waitFor("Boolean(document.querySelector('.qc-reject-modal'))");
  await waitForGarment(page, 'veste-face-dos-annotee', 'reject');
  await settle(page);
  await page.screenshot(path.join(outputDir, `reject_confirm_${viewportName}.png`));
}

async function captureReloadedAssignment(page, base) {
  await gotoApp(page, base);
  await selectGarment(page, 'salopette-bretelles');
  await waitForGarment(page, 'salopette-bretelles', 'workspace');
  await reloadApp(page);
  await waitForGarment(page, 'salopette-bretelles', 'workspace');
  await settle(page);
  await page.screenshot(path.join(outputDir, 'workspace_assignment_reloaded_1280x800.png'));
}

async function captureGarmentError(page, base) {
  await gotoApp(page, base);
  await selectGarment(page, 'veste-poches-devant');
  await waitForGarment(page, 'veste-poches-devant', 'workspace');
  await armStorageFailure(page, 'meta');
  await selectGarment(page, 'salopette-bretelles');
  await waitForWorkspaceError(page);
  await settle(page);
  await page.screenshot(path.join(outputDir, 'garment_save_error_1280x800.png'));
  await disarmStorageFailure(page);
}

async function main() {
  const { server, base } = await startVite();
  try {
    console.log(`Capture des captures d’écran V1.3 (${base}) → ${outputDir}`);
    const page = await launchBrowser({ width: 1280, height: 800 });
    try {
      await page.setViewport(1280, 800);
      await captureAllFive(page, base);
      await captureDefectModal(page, base, '1280x800');
      await captureReject(page, base, '1280x800');
      await captureReloadedAssignment(page, base);
      await captureGarmentError(page, base);
      await captureWorkspace(page, base, '1280x800');

      await page.setViewport(1024, 768);
      await captureWorkspace(page, base, '1024x768');
      await captureDefectModal(page, base, '1024x768');
      await captureReject(page, base, '1024x768');

      await page.setViewport(800, 1280);
      await captureWorkspace(page, base, '800x1280');
      await captureDefectModal(page, base, '800x1280');
      await captureReject(page, base, '800x1280');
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
