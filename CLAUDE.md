# Code Factory

## Project Overview
Next.js/TypeScript app with a Code Factory harness — agents write and review 100% of the code, enforced by deterministic policy gates.

## Architecture
- **Contract**: `harness/risk-policy.json` — single source of truth for risk tiers, merge policy, docs drift, browser evidence
- **Scripts**: `harness/scripts/` — TypeScript scripts for policy enforcement, review integration, browser evidence
- **Workflows**: `.github/workflows/` — GitHub Actions implementing the control plane
- **Cases**: `harness/cases/` — harness gap test cases from production regressions

## Key Rules

### When changing control-plane files
If you modify `harness/risk-policy.json` or any `.github/workflows/` file, you MUST also update `HARNESS.md`.

### Risk tiers
- **High risk**: `app/api/**`, `lib/tools/**`, `db/schema.ts`, `middleware.ts`, `harness/**`, `.github/workflows/**`
- **Low risk**: everything else
- High-risk changes require Greptile code review to pass

### SHA discipline
All review state must match the current PR head SHA. Never reference stale review results.

### Testing
Run before pushing:
```bash
npm run typecheck
npm test
npm run build:ci
```

For UI changes, also run:
```bash
npm run harness:ui:pre-pr
```

### Commit style
- Conventional commits: `feat:`, `fix:`, `chore:`, `docs:`, `refactor:`, `test:`
- Keep commits atomic and focused

## Commands
```bash
npm run harness:risk-tier          # Check risk tier for current changes
npm run harness:policy-gate        # Run full policy gate locally
npm run harness:smoke              # Run all smoke tests
npm run harness:ui:pre-pr          # Capture + verify browser evidence
npm run harness:weekly-metrics     # Weekly metrics report
```
