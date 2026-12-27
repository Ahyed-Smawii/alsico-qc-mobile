import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { launchBrowser, sleep } from './lib/cdp.mjs';
import {
  gotoApp,
  waitForGarment,
  selectGarment,
  click,
  clickConforme,
  armStorageFailure,
  disarmStorageFailure,
  waitForFeedback,
  waitForWorkspaceError,
  clickMode,
} from './lib/app.mjs';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mode = (process.argv[2] || 'after').toLowerCase();
if (!['before', 'after'].includes(mode)) {
  throw new Error('Usage : node tests/capture-v1.5.1-screenshots.mjs <before|after>');
}
const outputDir = path.join(projectRoot, 'screenshots', 'alsico-qc-v1.5.1', mode);
fs.mkdirSync(outputDir, { recursive: true });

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

const sleepMs = sleep;

async function settle(page, ms = 280) {
  await sleepMs(ms);
}

async function measureWorkspace(page) {
  return page.evaluate(`(() => {
    const round = (value) => Math.round(value * 10) / 10;
    const pick = (selector) => {
      const el = document.querySelector(selector);
      if (!el) return null;
      const box = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return {
        x: round(box.x),
        y: round(box.y),
        width: round(box.width),
        height: round(box.height),
        bottom: round(box.bottom),
        right: round(box.right),
        padding: [style.paddingTop, style.paddingRight, style.paddingBottom, style.paddingLeft].map((v) => round(parseFloat(v))).join(' '),
        gap: style.gap,
        marginTop: round(parseFloat(style.marginTop)),
        marginBottom: round(parseFloat(style.marginBottom)),
      };
    };
    const selectors = [
      '.qc-order-header',
      '.qc-session-line',
      '.qc-main-card',
      '.qc-garment-panel',
      '.qc-garment-head',
      '.qc-garment-visual',
      '.qc-garment-picker',
      '.qc-zone-pills',
      '.qc-progress-block',
      '.qc-decision-panel',
      '.qc-piece-row',
      '.qc-piece-id',
      '.qc-session-main',
      '.qc-decision-body',
      '.qc-decision-heading',
      '.qc-decision-kicker',
      '.qc-decision-title',
      '.qc-decision-sub',
      '.qc-actions',
      '.qc-actions-grid',
      '.qc-btn-conforme',
      '.qc-secondary-actions',
      '.qc-btn-retouche',
      '.qc-btn-rejete',
      '.qc-actions-note',
      '.qc-counters',
      '.qc-feedback',
      '.qc-footer',
    ];
    const rects = {};
    for (const selector of selectors) rects[selector] = pick(selector);
    const doc = document.documentElement;
    const body = document.body;
    return {
      viewport: { width: window.innerWidth, height: window.innerHeight },
      overflowX: Math.max(doc.scrollWidth, body.scrollWidth) - window.innerWidth,
      overflowY: Math.max(doc.scrollHeight, body.scrollHeight) - window.innerHeight,
      rects,
    };
  })()`);
}

async function captureViewport(page, base, width, height, name) {
  const viewportName = `${width}x${height}`;
  await page.setViewport(width, height);

  await gotoApp(page, base);
  await waitForGarment(page, null, 'workspace');
  await settle(page);
  await page.screenshot(path.join(outputDir, `workspace_placeholder_${viewportName}.png`));

  await selectGarment(page, 'veste-face-dos-annotee');
  await waitForGarment(page, 'veste-face-dos-annotee', 'workspace');
  await settle(page);
  await page.screenshot(path.join(outputDir, `workspace_${viewportName}.png`));
  const defaultMetrics = await measureWorkspace(page);

  await clickMode(page, 'Recontrôle');
  await settle(page);
  await page.screenshot(path.join(outputDir, `workspace_recontrole_${viewportName}.png`));
  await clickMode(page, '1er contrôle');
  await settle(page);

  await gotoApp(page, base);
  await clickConforme(page);
  await waitForFeedback(page, 'n° 85');
  await settle(page);
  await page.screenshot(path.join(outputDir, `workspace_feedback_conforme_${viewportName}.png`));

  await gotoApp(page, base);
  await armStorageFailure(page, 'sessions');
  await clickConforme(page);
  await waitForWorkspaceError(page);
  await settle(page);
  await page.screenshot(path.join(outputDir, `workspace_error_${viewportName}.png`));
  const errorMetrics = await measureWorkspace(page);
  await disarmStorageFailure(page);

  return { viewport: viewportName, default: defaultMetrics, error: errorMetrics };
}

async function main() {
  const { server, base } = await startVite();
  try {
    console.log(`Capture V1.5.1 (${mode}) (${base}) → ${outputDir}`);
    const page = await launchBrowser({ width: 1280, height: 800 });
    const results = [];
    try {
      for (const [width, height] of [
        [1280, 800],
        [1024, 768],
        [800, 1280],
      ]) {
        results.push(await captureViewport(page, base, width, height));
      }
    } finally {
      await page.close();
    }
    fs.writeFileSync(path.join(outputDir, 'workspace-metrics.json'), JSON.stringify(results, null, 2));
    console.log(`Métriques : ${path.join(outputDir, 'workspace-metrics.json')}`);
  } finally {
    await server.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
