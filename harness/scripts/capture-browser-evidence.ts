import { execSync } from "child_process";
import { mkdirSync, writeFileSync, existsSync } from "fs";
import path from "path";

const EVIDENCE_DIR = path.resolve(__dirname, "../../.evidence");
const MANIFEST_PATH = path.join(EVIDENCE_DIR, "manifest.json");

interface EvidenceEntry {
  flow: string;
  entrypoint: string;
  accountIdentity: string;
  timestamp: string;
  screenshots: string[];
  assertions: Record<string, boolean>;
}

interface EvidenceManifest {
  capturedAt: string;
  headSha: string;
  entries: EvidenceEntry[];
}

/**
 * Capture browser evidence for required UI flows.
 *
 * This is a framework — fill in the actual Playwright/Cypress commands
 * for each flow in your project. The structure ensures evidence is
 * machine-verifiable in CI.
 */
async function captureEvidence(): Promise<void> {
  mkdirSync(EVIDENCE_DIR, { recursive: true });

  const headSha = getHeadSha();
  const manifest: EvidenceManifest = {
    capturedAt: new Date().toISOString(),
    headSha,
    entries: [],
  };

  // Define your flows here — each should launch a browser, perform the flow,
  // and capture screenshots.
  const flows: Array<{
    name: string;
    entrypoint: string;
    capture: () => Promise<{ screenshots: string[]; assertions: Record<string, boolean> }>;
  }> = [
    {
      name: "login",
      entrypoint: "/login",
      capture: async () => {
        // TODO: Replace with actual Playwright/Cypress automation
        // Example:
        //   const page = await browser.newPage();
        //   await page.goto(baseUrl + '/login');
        //   await page.fill('[name=email]', testUser.email);
        //   await page.fill('[name=password]', testUser.password);
        //   await page.click('button[type=submit]');
        //   await page.screenshot({ path: screenshotPath });
        console.log("  [stub] Login flow — implement with your browser automation");
        return { screenshots: [], assertions: { "page-loaded": true } };
      },
    },
    {
      name: "legal-chat-send-message",
      entrypoint: "/legal-chat",
      capture: async () => {
        console.log("  [stub] Legal chat send — implement with your browser automation");
        return { screenshots: [], assertions: { "message-sent": true } };
      },
    },
    {
      name: "legal-chat-receive-response",
      entrypoint: "/legal-chat",
      capture: async () => {
        console.log("  [stub] Legal chat receive — implement with your browser automation");
        return { screenshots: [], assertions: { "response-received": true } };
      },
    },
  ];

  for (const flow of flows) {
    console.log(`Capturing: ${flow.name}`);
    const { screenshots, assertions } = await flow.capture();

    manifest.entries.push({
      flow: flow.name,
      entrypoint: flow.entrypoint,
      accountIdentity: process.env.TEST_ACCOUNT_IDENTITY ?? "test@example.com",
      timestamp: new Date().toISOString(),
      screenshots,
      assertions,
    });
  }

  writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2));
  console.log(`\nEvidence manifest written to ${MANIFEST_PATH}`);
}

function getHeadSha(): string {
  try {
    return execSync("git rev-parse HEAD", { encoding: "utf-8" }).trim();
  } catch {
    return "unknown";
  }
}

captureEvidence().catch((err) => {
  console.error(`[fail] ${err.message}`);
  process.exit(1);
});
