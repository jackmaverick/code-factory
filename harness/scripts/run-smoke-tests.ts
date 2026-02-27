import { execSync } from "child_process";

interface SmokeTest {
  name: string;
  command: string;
}

const SMOKE_TESTS: SmokeTest[] = [
  { name: "typecheck", command: "npm run typecheck" },
  { name: "unit-tests", command: "npm test" },
  { name: "build", command: "npm run build:ci" },
];

async function main() {
  const results: { name: string; passed: boolean; error?: string }[] = [];

  for (const test of SMOKE_TESTS) {
    try {
      console.log(`\n--- Running: ${test.name} ---`);
      execSync(test.command, { stdio: "inherit", timeout: 300_000 });
      results.push({ name: test.name, passed: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      results.push({ name: test.name, passed: false, error: message });
    }
  }

  console.log("\n--- Smoke Test Results ---");
  for (const r of results) {
    console.log(`${r.passed ? "[pass]" : "[FAIL]"} ${r.name}`);
  }

  const failed = results.filter((r) => !r.passed);
  if (failed.length > 0) {
    console.error(`\n${failed.length} smoke test(s) failed`);
    process.exit(1);
  }

  console.log("\nAll smoke tests passed");
}

main();
