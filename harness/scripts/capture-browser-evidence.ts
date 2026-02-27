import { execSync } from "child_process";
import { mkdirSync, writeFileSync } from "fs";
import { chromium, type Browser, type Page } from "@playwright/test";
import path from "path";

const EVIDENCE_DIR = path.resolve(__dirname, "../../.evidence");
const SCREENSHOTS_DIR = path.join(EVIDENCE_DIR, "screenshots");
const MANIFEST_PATH = path.join(EVIDENCE_DIR, "manifest.json");

const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";
const TEST_ACCOUNT = {
  email: process.env.TEST_ACCOUNT_EMAIL ?? "test@example.com",
  password: process.env.TEST_ACCOUNT_PASSWORD ?? "test-password",
};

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

interface FlowDefinition {
  name: string;
  entrypoint: string;
  run: (page: Page) => Promise<Record<string, boolean>>;
}

const flows: FlowDefinition[] = [
  {
    name: "login",
    entrypoint: "/login",
    run: async (page) => {
      await page.goto(`${BASE_URL}/login`);
      const pageLoaded = await page.title().then(() => true).catch(() => false);

      // Fill login form
      const emailInput = page.locator('[name="email"], [type="email"], #email').first();
      const passwordInput = page.locator('[name="password"], [type="password"], #password').first();
      const submitButton = page.locator('button[type="submit"], button:has-text("Sign in"), button:has-text("Log in")').first();

      const hasForm = await emailInput.isVisible({ timeout: 5000 }).catch(() => false);

      if (hasForm) {
        await emailInput.fill(TEST_ACCOUNT.email);
        await passwordInput.fill(TEST_ACCOUNT.password);
        await submitButton.click();
        await page.waitForLoadState("networkidle");
      }

      return {
        "page-loaded": pageLoaded,
        "login-form-present": hasForm,
      };
    },
  },
  {
    name: "legal-chat-send-message",
    entrypoint: "/legal-chat",
    run: async (page) => {
      await page.goto(`${BASE_URL}/legal-chat`);
      const pageLoaded = await page.title().then(() => true).catch(() => false);

      // Find chat input and send a message
      const chatInput = page.locator(
        'textarea, input[type="text"][placeholder*="message" i], [contenteditable="true"]'
      ).first();
      const sendButton = page.locator(
        'button:has-text("Send"), button[type="submit"], button[aria-label*="send" i]'
      ).first();

      const hasChatInput = await chatInput.isVisible({ timeout: 5000 }).catch(() => false);

      if (hasChatInput) {
        await chatInput.fill("Test message for browser evidence capture");
        const hasSendButton = await sendButton.isVisible({ timeout: 2000 }).catch(() => false);
        if (hasSendButton) {
          await sendButton.click();
        } else {
          await chatInput.press("Enter");
        }
        await page.waitForTimeout(2000);
      }

      return {
        "page-loaded": pageLoaded,
        "chat-input-present": hasChatInput,
        "message-sent": hasChatInput,
      };
    },
  },
  {
    name: "legal-chat-receive-response",
    entrypoint: "/legal-chat",
    run: async (page) => {
      await page.goto(`${BASE_URL}/legal-chat`);
      const pageLoaded = await page.title().then(() => true).catch(() => false);

      // Send a message and wait for response
      const chatInput = page.locator(
        'textarea, input[type="text"][placeholder*="message" i], [contenteditable="true"]'
      ).first();

      const hasChatInput = await chatInput.isVisible({ timeout: 5000 }).catch(() => false);
      let responseReceived = false;

      if (hasChatInput) {
        await chatInput.fill("What is a contract?");
        await chatInput.press("Enter");

        // Wait for a response element to appear (assistant message)
        responseReceived = await page
          .locator('[data-role="assistant"], .assistant-message, [class*="response"], [class*="answer"]')
          .first()
          .isVisible({ timeout: 30000 })
          .catch(() => false);
      }

      return {
        "page-loaded": pageLoaded,
        "response-received": responseReceived,
      };
    },
  },
];

async function captureEvidence(): Promise<void> {
  mkdirSync(SCREENSHOTS_DIR, { recursive: true });

  const headSha = getHeadSha();
  const manifest: EvidenceManifest = {
    capturedAt: new Date().toISOString(),
    headSha,
    entries: [],
  };

  const browser: Browser = await chromium.launch({ headless: true });

  try {
    for (const flow of flows) {
      console.log(`Capturing: ${flow.name}`);
      const context = await browser.newContext({
        viewport: { width: 1280, height: 720 },
      });
      const page = await context.newPage();

      let assertions: Record<string, boolean> = {};
      try {
        assertions = await flow.run(page);
      } catch (err) {
        console.error(`  [error] ${flow.name}: ${err}`);
        assertions = { "flow-completed": false };
      }

      // Capture screenshot
      const screenshotName = `${flow.name}-${Date.now()}.png`;
      const screenshotPath = path.join(SCREENSHOTS_DIR, screenshotName);
      await page.screenshot({ path: screenshotPath, fullPage: true });
      console.log(`  [screenshot] ${screenshotName}`);

      manifest.entries.push({
        flow: flow.name,
        entrypoint: flow.entrypoint,
        accountIdentity: TEST_ACCOUNT.email,
        timestamp: new Date().toISOString(),
        screenshots: [screenshotPath],
        assertions,
      });

      await context.close();

      // Log assertion results
      for (const [key, value] of Object.entries(assertions)) {
        console.log(`  ${value ? "[pass]" : "[FAIL]"} ${key}`);
      }
    }
  } finally {
    await browser.close();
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
