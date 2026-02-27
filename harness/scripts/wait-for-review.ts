import { Octokit } from "@octokit/rest";

const octokit = new Octokit({ auth: process.env.GITHUB_TOKEN });
const [owner, repo] = (process.env.GITHUB_REPOSITORY ?? "/").split("/");

const REVIEW_CHECK_NAME = "Greptile Code Review";
const POLL_INTERVAL_MS = 30_000;

// Actionable finding patterns — treat vulnerability language and weak-confidence
// summaries as actionable per the control-plane spec.
const ACTIONABLE_PATTERNS = [
  /vulnerability/i,
  /security\s+(issue|risk|concern)/i,
  /sql\s+injection/i,
  /xss/i,
  /authentication\s+bypass/i,
  /critical/i,
  /high\s+severity/i,
  /must\s+fix/i,
  /action\s+required/i,
  /may\s+(cause|lead|result)/i,
  /could\s+(allow|enable|expose)/i,
  /potentially\s+(unsafe|dangerous|vulnerable)/i,
];

export async function waitForCodeReviewCompletion(opts: {
  headSha: string;
  timeoutMinutes: number;
}): Promise<void> {
  const deadline = Date.now() + opts.timeoutMinutes * 60_000;

  while (Date.now() < deadline) {
    const { data } = await octokit.checks.listForRef({
      owner,
      repo,
      ref: opts.headSha,
    });

    const reviewRun = data.check_runs.find(
      (cr) => cr.name === REVIEW_CHECK_NAME
    );

    if (reviewRun) {
      // SHA discipline: only trust check runs for this exact head
      if (reviewRun.head_sha !== opts.headSha) {
        console.log(
          `[stale] Review check for ${reviewRun.head_sha}, waiting for ${opts.headSha}...`
        );
      } else if (reviewRun.status === "completed") {
        if (reviewRun.conclusion === "success") {
          console.log("[pass] Code review check completed successfully");
          return;
        }
        throw new Error(
          `Code review check completed with conclusion: ${reviewRun.conclusion}`
        );
      } else {
        console.log(
          `[wait] Review check status: ${reviewRun.status} — polling...`
        );
      }
    } else {
      console.log("[wait] No review check run found yet — polling...");
    }

    await sleep(POLL_INTERVAL_MS);
  }

  throw new Error(
    `Code review did not complete within ${opts.timeoutMinutes} minutes`
  );
}

export async function assertNoActionableFindingsForHead(
  headSha: string
): Promise<void> {
  const prNumber = await getPrNumberForSha(headSha);
  if (!prNumber) {
    throw new Error(`No PR found for SHA ${headSha}`);
  }

  const { data: reviews } = await octokit.pulls.listReviews({
    owner,
    repo,
    pull_number: prNumber,
  });

  // Only consider reviews from the review bot for the current head
  const botReviews = reviews.filter(
    (r) =>
      r.user?.login?.toLowerCase().includes("greptile") &&
      r.commit_id === headSha
  );

  if (botReviews.length === 0) {
    console.log("[info] No Greptile reviews found for current head SHA");
    return;
  }

  const latestReview = botReviews[botReviews.length - 1];

  if (latestReview.state === "APPROVED") {
    console.log("[pass] Latest review is APPROVED");
    return;
  }

  // Check body for actionable patterns
  const body = latestReview.body ?? "";
  const actionable = ACTIONABLE_PATTERNS.some((pattern) =>
    pattern.test(body)
  );

  if (actionable) {
    throw new Error(
      `Actionable findings in Greptile review for ${headSha}. ` +
        `Review state: ${latestReview.state}. Fix findings and push again.`
    );
  }

  // Also check review comments
  const { data: comments } = await octokit.pulls.listReviewComments({
    owner,
    repo,
    pull_number: prNumber,
  });

  const currentHeadComments = comments.filter(
    (c) =>
      c.user?.login?.toLowerCase().includes("greptile") &&
      c.commit_id === headSha
  );

  for (const comment of currentHeadComments) {
    const isActionable = ACTIONABLE_PATTERNS.some((p) =>
      p.test(comment.body)
    );
    if (isActionable) {
      throw new Error(
        `Actionable finding in review comment: "${comment.body.slice(0, 100)}..."`
      );
    }
  }

  console.log("[pass] No actionable findings for current head");
}

async function getPrNumberForSha(sha: string): Promise<number | null> {
  const { data: prs } = await octokit.repos.listPullRequestsAssociatedWithCommit({
    owner,
    repo,
    commit_sha: sha,
  });
  return prs[0]?.number ?? null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
