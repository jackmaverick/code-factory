import { Octokit } from "@octokit/rest";

const octokit = new Octokit({ auth: process.env.GITHUB_TOKEN });
const [owner, repo] = (process.env.GITHUB_REPOSITORY ?? "/").split("/");

interface WeeklyMetrics {
  period: { start: string; end: string };
  prs: {
    total: number;
    merged: number;
    avgTimeToMergeHours: number;
    blockedByPolicy: number;
    remediatedAutomatically: number;
  };
  harnessGaps: {
    open: number;
    closedThisWeek: number;
    avgSlaHours: number;
  };
  reviewAgent: {
    reviewsRun: number;
    findingsRaised: number;
    findingsAutoRemediated: number;
    botThreadsAutoResolved: number;
  };
}

async function collectMetrics(): Promise<WeeklyMetrics> {
  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  // Get PRs from this week
  const { data: prs } = await octokit.pulls.list({
    owner,
    repo,
    state: "all",
    sort: "updated",
    direction: "desc",
    per_page: 100,
  });

  const thisWeekPrs = prs.filter(
    (pr) => new Date(pr.updated_at) >= weekAgo
  );
  const mergedPrs = thisWeekPrs.filter((pr) => pr.merged_at);

  const mergeTimes = mergedPrs
    .map((pr) => {
      const created = new Date(pr.created_at).getTime();
      const merged = new Date(pr.merged_at!).getTime();
      return (merged - created) / (1000 * 60 * 60);
    })
    .filter((h) => h > 0);

  const avgMergeTime =
    mergeTimes.length > 0
      ? mergeTimes.reduce((a, b) => a + b, 0) / mergeTimes.length
      : 0;

  // Get harness-gap issues
  const { data: issues } = await octokit.issues.listForRepo({
    owner,
    repo,
    labels: "harness-gap",
    state: "all",
    per_page: 100,
  });

  const openGaps = issues.filter((i) => i.state === "open");
  const closedThisWeek = issues.filter(
    (i) => i.state === "closed" && i.closed_at && new Date(i.closed_at) >= weekAgo
  );

  const gapSlaTimes = closedThisWeek
    .map((i) => {
      const created = new Date(i.created_at).getTime();
      const closed = new Date(i.closed_at!).getTime();
      return (closed - created) / (1000 * 60 * 60);
    })
    .filter((h) => h > 0);

  const avgSla =
    gapSlaTimes.length > 0
      ? gapSlaTimes.reduce((a, b) => a + b, 0) / gapSlaTimes.length
      : 0;

  const metrics: WeeklyMetrics = {
    period: { start: weekAgo.toISOString(), end: now.toISOString() },
    prs: {
      total: thisWeekPrs.length,
      merged: mergedPrs.length,
      avgTimeToMergeHours: Math.round(avgMergeTime * 10) / 10,
      blockedByPolicy: 0, // Would need check-run data to compute
      remediatedAutomatically: 0, // Would need commit analysis
    },
    harnessGaps: {
      open: openGaps.length,
      closedThisWeek: closedThisWeek.length,
      avgSlaHours: Math.round(avgSla * 10) / 10,
    },
    reviewAgent: {
      reviewsRun: 0, // Would need check-run data
      findingsRaised: 0,
      findingsAutoRemediated: 0,
      botThreadsAutoResolved: 0,
    },
  };

  return metrics;
}

async function main() {
  const metrics = await collectMetrics();
  console.log(JSON.stringify(metrics, null, 2));

  // Write summary for GitHub Actions
  if (process.env.GITHUB_STEP_SUMMARY) {
    const { appendFileSync } = require("fs");
    const summary = `
## Weekly Harness Metrics

**Period:** ${metrics.period.start.slice(0, 10)} to ${metrics.period.end.slice(0, 10)}

### PRs
| Metric | Value |
|--------|-------|
| Total PRs | ${metrics.prs.total} |
| Merged | ${metrics.prs.merged} |
| Avg time to merge | ${metrics.prs.avgTimeToMergeHours}h |

### Harness Gaps
| Metric | Value |
|--------|-------|
| Open gaps | ${metrics.harnessGaps.open} |
| Closed this week | ${metrics.harnessGaps.closedThisWeek} |
| Avg SLA | ${metrics.harnessGaps.avgSlaHours}h |
`;
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  }
}

main().catch((err) => {
  console.error(`[fail] ${err.message}`);
  process.exit(1);
});
