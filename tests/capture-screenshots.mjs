import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { launchBrowser, sleep } from './lib/cdp.mjs';
import {
  gotoApp,
  reloadApp,
  click,
  clickConforme,
  clickRetouche,
  clickConfirmReject,
  clickRetry,
  clickValidate,
  clickDefectCard,
  clickAriaLabel,
  clickHistoryLink,
  setComment,
  attachPhoto,
  armStorageFailure,
  disarmStorageFailure,
  waitAppReady,
  waitForHistory,
  waitForModalError,
  waitForModalGone,
  waitForWorkspaceError,
} from './lib/app.mjs';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputDir = path.join(projectRoot, 'screenshots', 'alsico-qc-v1.2');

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

async function settle(page) {
  await sleep(260);
}

async function captureBootScreens(base) {
  const errorPreload = `(() => {
    window.__qcFailOpen = true;
    const originalOpen = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function patchedOpen(...args) {
      if (window.__qcFailOpen) throw new Error('IndexedDB indisponible (capture)');
      return originalOpen.apply(this, args);
    };
  })();`;
  const errorPage = await launchBrowser({ width: 1280, height: 800, preloadScript: errorPreload });
  try {
    await errorPage.navigate(`${base}/`);
    await errorPage.waitFor("Boolean(document.querySelector('.qc-boot-card.error'))", {
      message: 'Écran d’erreur de stockage non affiché',
    });
    await settle(errorPage);
    await errorPage.screenshot(path.join(outputDir, 'boot_error_1280x800.png'));
  } finally {
    await errorPage.close();
  }

  const loadingPreload = `(() => { IDBFactory.prototype.open = function pendingOpen() { return {}; }; })();`;
  const loadingPage = await launchBrowser({ width: 1280, height: 800, preloadScript: loadingPreload });
  try {
    await loadingPage.navigate(`${base}/`);
    await loadingPage.waitFor("Boolean(document.querySelector('.qc-boot-spinner'))", {
      message: 'Écran de chargement non affiché',
    });
    await settle(loadingPage);
    await loadingPage.screenshot(path.join(outputDir, 'boot_loading_1280x800.png'));
  } finally {
    await loadingPage.close();
  }
}

async function captureRestored(page, base, name) {
  await gotoApp(page, base);
  await clickConforme(page);
  await page.waitFor(
    "(document.querySelector('.qc-feedback-text')?.textContent || '').includes('pièce de session n° 85')",
    { message: 'Enregistrement conforme non confirmé' },
  );
  await reloadApp(page);
  await page.waitFor(
    "(document.querySelector('.qc-feedback-text')?.textContent || '').includes('Session restaurée')",
    { message: 'Avertissement de session restaurée absent après rechargement' },
  );
  await settle(page);
  await page.screenshot(path.join(outputDir, `${name}.png`));
}

async function captureUndo(page, base) {
  await gotoApp(page, base);
  await clickConforme(page);
  await page.waitFor(
    "(document.querySelector('.qc-feedback-text')?.textContent || '').includes('pièce de session n° 85')",
    { message: 'Enregistrement conforme non confirmé' },
  );
  await click(page, '.qc-btn-undo');
  await page.waitFor(
    "(document.querySelector('.qc-feedback-text')?.textContent || '').includes('Action annulée')",
    { message: 'Retour d’annulation absent' },
  );
  await settle(page);
  await page.screenshot(path.join(outputDir, 'workspace_undo_1280x800.png'));
}

async function captureWorkspaceError(page, base, name) {
  await gotoApp(page, base);
  await armStorageFailure(page, 'sessions');
  await clickConforme(page);
  await waitForWorkspaceError(page);
  await settle(page);
  await page.screenshot(path.join(outputDir, `${name}.png`));
  await disarmStorageFailure(page);
}

async function captureRetoucheAndHistory(page, base, viewportName) {
  await gotoApp(page, base);
  await clickRetouche(page);
  await page.waitFor("Boolean(document.querySelector('.qc-defect-modal'))", { message: 'Modale retouche non affichée' });
  await clickDefectCard(page, 'Points cassés');
  await clickDefectCard(page, 'Tache');
  await clickAriaLabel(page, 'Ajouter le repère Col');
  await setComment(page, 'Fermeture à reprendre');
  await attachPhoto(page);
  await page.waitFor("Boolean(document.querySelector('.qc-photo-preview img'))", { message: 'Aperçu photo absent' });
  await settle(page);
  await page.screenshot(path.join(outputDir, `retouche_filled_${viewportName}.png`));

  await armStorageFailure(page, 'sessions');
  await clickValidate(page);
  await waitForModalError(page);
  await settle(page);
  await page.screenshot(path.join(outputDir, `retouche_save_error_${viewportName}.png`));
  await disarmStorageFailure(page);

  await clickRetry(page);
  await waitForModalGone(page);
  await page.waitFor("Boolean(document.querySelector('.qc-link-history'))");
  await clickHistoryLink(page);
  await waitForHistory(page);
  await page.waitFor(
    "(() => { const img = document.querySelector('.qc-history-photo'); return Boolean(img && img.complete && img.naturalWidth > 0); })()",
    { message: 'Miniature photo stockée non chargée' },
  );
  await settle(page);
  await page.screenshot(path.join(outputDir, `history_photo_${viewportName}.png`));
}

async function captureRejectError(page, base) {
  await gotoApp(page, base, '?modal=reject-confirm');
  await page.waitFor("Boolean(document.querySelector('.qc-reject-modal'))", { message: 'Confirmation de rejet non affichée' });
  await armStorageFailure(page, 'sessions');
  await clickConfirmReject(page);
  await waitForModalError(page);
  await settle(page);
  await page.screenshot(path.join(outputDir, 'reject_confirm_error_1280x800.png'));
  await disarmStorageFailure(page);
}

async function main() {
  const { server, base } = await startVite();
  try {
    console.log(`Capture des captures d’écran V1.2 (${base}) → ${outputDir}`);
    await captureBootScreens(base);

    const page = await launchBrowser({ width: 1280, height: 800 });
    try {
      await page.setViewport(1280, 800);
      await captureRestored(page, base, 'workspace_restored_1280x800');
      await captureUndo(page, base);
      await captureWorkspaceError(page, base, 'workspace_save_error_1280x800');
      await captureRetoucheAndHistory(page, base, '1280x800');
      await captureRejectError(page, base);

      await page.setViewport(1024, 768);
      await captureRestored(page, base, 'workspace_restored_1024x768');
      await captureWorkspaceError(page, base, 'workspace_save_error_1024x768');
      await captureRetoucheAndHistory(page, base, '1024x768');

      await page.setViewport(800, 1280);
      await captureRestored(page, base, 'workspace_restored_800x1280');
      await captureWorkspaceError(page, base, 'workspace_save_error_800x1280');
      await captureRetoucheAndHistory(page, base, '800x1280');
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
