import assert from 'node:assert/strict';
import { launchBrowser } from '../lib/cdp.mjs';
import { runCases } from '../lib/runner.mjs';

export async function runStorageSuite({ base }) {
  const page = await launchBrowser({ width: 1280, height: 800 });
  try {
    await page.navigate(`${base}/tests/harness.html`);
    await page.waitFor("document.readyState === 'complete'");

    const names = await page.evaluate(
      `(async () => { const mod = await import('/tests/browser/storage-cases.js'); return mod.caseNames; })()`,
    );
    assert.ok(Array.isArray(names) && names.length >= 10, 'Cas de stockage chargés');

    const cases = names.map((name) => ({
      name,
      async run() {
        const result = await page.evaluate(
          `(async () => {
            const mod = await import('/tests/browser/storage-cases.js');
            return mod.runCase(${JSON.stringify(name)});
          })()`,
        );
        if (!result.ok) {
          const error = new Error(result.error || 'Échec du cas de stockage');
          if (result.stack) error.stack = result.stack;
          throw error;
        }
      },
    }));

    const summary = await runCases('Stockage local (IndexedDB)', cases, { base });
    const pageErrors = page.errors.slice();
    if (pageErrors.length > 0) {
      console.log(`\n  Erreurs JS inattendues pendant les tests de stockage :\n      ${pageErrors.join('\n      ')}`);
      summary.failed += pageErrors.length;
    }
    return summary;
  } finally {
    await page.close();
  }
}
