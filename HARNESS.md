# Code Factory Harness

This repo uses a **Code Factory** pattern where agents write and review 100% of the code, enforced by deterministic, auditable standards.

## Architecture

```
PR opened/pushed
    │
    ├─► risk-policy-gate (preflight)
    │     ├─ compute risk tier (high/low)
    │     ├─ assert docs drift rules
    │     ├─ assert required checks
    │     └─ wait for Greptile review (if high tier)
    │
    ├─► CI Pipeline (waits for gate)
    │     ├─ typecheck
    │     ├─ test
    │     ├─ build
    │     ├─ lint
    │     ├─ browser evidence
    │     └─ harness smoke
    │
    ├─► Greptile Code Review
    │     ├─ on findings → remediation agent (optional)
    │     └─ on clean → auto-resolve bot-only threads
    │
    └─► merge (only when all gates pass)
```

## The Contract

All policy lives in `harness/risk-policy.json`:

- **Risk tiers** — paths classified as `high` or `low` risk
- **Merge policy** — required checks per tier
- **Docs drift rules** — when control-plane files change, docs must update
- **Browser evidence** — required UI flows, fields, and freshness

## Key Principles

### 1. Current-head SHA discipline
Review state is only valid when it matches the current PR head commit. Stale reviews are ignored. Every push triggers a rerun.

### 2. Single canonical rerun writer
Only `greptile-rerun.yml` posts rerun comments. SHA-deduped markers prevent duplicates and race conditions.

### 3. Preflight before expensive CI
`risk-policy-gate` runs first. CI fanout only starts after the gate passes. This avoids wasting CI minutes on blocked PRs.

### 4. Bot-only thread auto-resolution
After a clean current-head rerun, bot-only threads are auto-resolved. Human-participated threads are never auto-resolved.

### 5. Harness gap loop
```
production regression → harness-gap issue → case added → SLA tracked
```
Use the "Harness Gap" issue template. Run `npm run harness:weekly-metrics` for SLO tracking.

## Commands

| Command | Purpose |
|---------|---------|
| `npm run typecheck` | TypeScript type checking |
| `npm test` | Run unit tests |
| `npm run build:ci` | Production build |
| `npm run harness:risk-tier` | Show risk tier for current changes |
| `npm run harness:policy-gate` | Run full policy gate locally |
| `npm run harness:docs-drift` | Check docs drift rules |
| `npm run harness:smoke` | Run all smoke tests |
| `npm run harness:ui:pre-pr` | Capture + verify browser evidence |
| `npm run harness:ui:capture-browser-evidence` | Capture UI evidence |
| `npm run harness:ui:verify-browser-evidence` | Verify evidence manifest |
| `npm run harness:weekly-metrics` | Generate weekly metrics report |

## Setup

### Prerequisites
1. Install [Greptile](https://greptile.com) GitHub App on your repo
2. Set `GITHUB_TOKEN` with PR and check permissions

### GitHub Branch Protection
Configure these required status checks on `main`:
- `risk-policy-gate`
- `CI Pipeline / Build`
- `CI Pipeline / Tests`
- `CI Pipeline / harness-smoke`
- `Greptile Code Review` (for high-risk paths)

### Remediation Agent (Optional)
Edit `.github/workflows/remediation.yml` to plug in your coding agent (Codex, Claude Code Action, etc).

## Workflows

| Workflow | Trigger | Purpose |
|----------|---------|---------|
| `risk-policy-gate.yml` | PR open/sync | Preflight: tier, docs drift, policy checks |
| `ci.yml` | PR open/sync | Test, build, lint, browser evidence, smoke |
| `greptile-rerun.yml` | PR synchronize | Request Greptile re-review with SHA dedup |
| `greptile-auto-resolve-threads.yml` | Check run complete | Auto-resolve bot-only threads after clean review |
| `remediation.yml` | Check run complete | Auto-fix review findings (optional) |
