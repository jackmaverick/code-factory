import { Octokit } from "@octokit/rest";

const octokit = new Octokit({ auth: process.env.GITHUB_TOKEN });
const [owner, repo] = (process.env.GITHUB_REPOSITORY ?? "/").split("/");

const GREPTILE_LOGIN_PATTERN = /greptile/i;

interface ReviewThread {
  id: number;
  isResolved: boolean;
  comments: Array<{
    user: string;
    body: string;
  }>;
}

/**
 * Auto-resolve unresolved threads where ALL comments are from the review bot.
 * Never auto-resolve threads with human participation.
 * Only call this after a clean current-head rerun.
 */
export async function autoResolveBotOnlyThreads(prNumber: number): Promise<number> {
  // Use GraphQL to access review threads (REST doesn't expose thread resolution)
  const query = `
    query($owner: String!, $repo: String!, $pr: Int!) {
      repository(owner: $owner, name: $repo) {
        pullRequest(number: $pr) {
          reviewThreads(first: 100) {
            nodes {
              id
              isResolved
              comments(first: 50) {
                nodes {
                  author { login }
                  body
                }
              }
            }
          }
        }
      }
    }
  `;

  const result: any = await octokit.graphql(query, {
    owner,
    repo,
    pr: prNumber,
  });

  const threads = result.repository.pullRequest.reviewThreads.nodes;
  let resolved = 0;

  for (const thread of threads) {
    if (thread.isResolved) continue;

    const allBotComments = thread.comments.nodes.every((c: any) =>
      GREPTILE_LOGIN_PATTERN.test(c.author?.login ?? "")
    );

    if (!allBotComments) {
      console.log(`[skip] Thread ${thread.id} has human participation — not auto-resolving`);
      continue;
    }

    // Resolve the thread
    await octokit.graphql(
      `mutation($threadId: ID!) {
        resolveReviewThread(input: { threadId: $threadId }) {
          thread { id isResolved }
        }
      }`,
      { threadId: thread.id }
    );

    console.log(`[resolved] Thread ${thread.id} (bot-only)`);
    resolved++;
  }

  return resolved;
}

// CLI entrypoint
if (require.main === module) {
  const prNumber = parseInt(process.env.PR_NUMBER ?? "0", 10);

  if (!prNumber) {
    console.error("PR_NUMBER required");
    process.exit(1);
  }

  autoResolveBotOnlyThreads(prNumber)
    .then((count) => {
      console.log(`\nAuto-resolved ${count} bot-only thread(s)`);
    })
    .catch((err) => {
      console.error(`[fail] ${err.message}`);
      process.exit(1);
    });
}
