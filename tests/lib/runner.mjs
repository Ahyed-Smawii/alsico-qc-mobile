export async function runCases(suiteName, cases, ctx) {
  let passed = 0;
  const failures = [];
  console.log(`\n── ${suiteName} ──`);
  for (const item of cases) {
    try {
      await item.run(ctx);
      passed += 1;
      console.log(`  ✓ ${item.name}`);
    } catch (error) {
      const message = String((error && error.message) || error);
      failures.push({ name: item.name, message, stack: error && error.stack });
      console.log(`  ✗ ${item.name}`);
      console.log(
        message
          .split('\n')
          .map((line) => `      ${line}`)
          .join('\n'),
      );
    }
  }
  return { suite: suiteName, passed, failed: failures.length, total: cases.length, failures };
}
