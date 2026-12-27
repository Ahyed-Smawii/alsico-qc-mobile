import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const filter = process.argv[2] ? process.argv[2].toLowerCase() : null;

const SUITES = [
  { key: 'storage', file: './suites/storage.test.mjs', exportName: 'runStorageSuite' },
  { key: 'garments', file: './suites/garments.test.mjs', exportName: 'runGarmentSuite' },
  { key: 'interaction', file: './suites/interaction.test.mjs', exportName: 'runInteractionSuite' },
  { key: 'persistence', file: './suites/persistence.test.mjs', exportName: 'runPersistenceSuite' },
  { key: 'layout', file: './suites/layout.test.mjs', exportName: 'runLayoutSuite' },
  { key: 'sound', file: './suites/sound.test.mjs', exportName: 'runSoundSuite' },
  { key: 'release', file: './suites/release.test.mjs', exportName: 'runReleaseSuite' },
  { key: 'schedule', file: './suites/schedule.test.mjs', exportName: 'runScheduleSuite' },
];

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
  throw new Error('Impossible de démarrer le serveur Vite de test.');
}

const { server, base } = await startVite();
const summaries = [];
let exitCode = 0;

try {
  console.log(`ALSICO QC — tests automatisés (${base})`);
  for (const suite of SUITES) {
    if (filter && filter !== suite.key) continue;
    const module = await import(suite.file);
    const summary = await module[suite.exportName]({ base, projectRoot });
    summaries.push(summary);
    if (summary.failed > 0) exitCode = 1;
  }
} catch (error) {
  console.error('\nErreur du lanceur de tests :', error);
  exitCode = 1;
} finally {
  await server.close();
}

const totals = summaries.reduce(
  (accumulator, summary) => ({
    passed: accumulator.passed + summary.passed,
    total: accumulator.total + summary.total,
    failed: accumulator.failed + summary.failed,
  }),
  { passed: 0, total: 0, failed: 0 },
);

console.log('\n════════════════════════════════════════════════════════════');
for (const summary of summaries) {
  console.log(
    `${summary.passed === summary.total && summary.failed === 0 ? 'OK ' : 'ÉCHEC'} ${summary.suite} : ${summary.passed}/${summary.total} tests réussis${summary.failed ? ` — ${summary.failed} échec(s)` : ''}`,
  );
}
console.log(`TOTAL : ${totals.passed}/${totals.total} tests réussis — ${totals.failed} échec(s)`);
process.exitCode = exitCode;
