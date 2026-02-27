import { readFileSync, existsSync } from "fs";
import path from "path";

const EVIDENCE_DIR = path.resolve(__dirname, "../../.evidence");
const MANIFEST_PATH = path.join(EVIDENCE_DIR, "manifest.json");
const POLICY_PATH = path.resolve(__dirname, "../risk-policy.json");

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

interface BrowserEvidencePolicy {
  requiredFlows: string[];
  requiredFields: string[];
  maxAgeSec: number;
}

function loadEvidencePolicy(): BrowserEvidencePolicy {
  const policy = JSON.parse(readFileSync(POLICY_PATH, "utf-8"));
  return policy.browserEvidence;
}

function verifyEvidence(): void {
  if (!existsSync(MANIFEST_PATH)) {
    throw new Error(
      `Evidence manifest not found at ${MANIFEST_PATH}. Run: npm run harness:ui:capture-browser-evidence`
    );
  }

  const manifest: EvidenceManifest = JSON.parse(
    readFileSync(MANIFEST_PATH, "utf-8")
  );
  const policy = loadEvidencePolicy();
  const errors: string[] = [];

  // 1. Check freshness
  const capturedAt = new Date(manifest.capturedAt).getTime();
  const ageSec = (Date.now() - capturedAt) / 1000;
  if (ageSec > policy.maxAgeSec) {
    errors.push(
      `Evidence is ${Math.round(ageSec)}s old (max ${policy.maxAgeSec}s). Re-capture.`
    );
  }

  // 2. Check required flows exist
  const capturedFlows = new Set(manifest.entries.map((e) => e.flow));
  for (const required of policy.requiredFlows) {
    if (!capturedFlows.has(required)) {
      errors.push(`Missing required flow: ${required}`);
    }
  }

  // 3. Check required fields on each entry
  for (const entry of manifest.entries) {
    for (const field of policy.requiredFields) {
      const value = (entry as any)[field];
      if (value === undefined || value === null || value === "") {
        errors.push(`Flow "${entry.flow}" missing required field: ${field}`);
      }
    }

    // 4. Check all assertions passed
    for (const [assertion, passed] of Object.entries(entry.assertions)) {
      if (!passed) {
        errors.push(`Flow "${entry.flow}" assertion failed: ${assertion}`);
      }
    }
  }

  // 5. Report
  if (errors.length > 0) {
    console.error("Browser evidence verification FAILED:\n");
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    throw new Error(`${errors.length} evidence verification error(s)`);
  }

  console.log(`[pass] All ${manifest.entries.length} flows verified`);
  console.log(`[pass] Evidence age: ${Math.round(ageSec)}s (max ${policy.maxAgeSec}s)`);
  console.log(`[pass] Head SHA: ${manifest.headSha}`);
}

verifyEvidence();
