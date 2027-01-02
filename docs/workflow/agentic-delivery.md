# Agentic Delivery Workflow (Orca + GitHub Sub-Issues)

On-demand reference doc for the **orchestrator** agent managing multi-slice features on `yabbadabbadev/voice-teleprompter`. (Loaded only when planning, orchestrating slices, opening PRs, or handling reviews—keeps `AGENTS.md` lean for focused slice workers.)

## 1. Feature Planning (Knowledge Checkpoint)

1. **Design Spec** (`docs/superpowers/specs/YYYY-MM-DD-<topic>-design.md`): capture intent, goals/non-goals/anti-goals, chosen approach, and deferred commitments before coding.
2. **Implementation Plan** (`docs/superpowers/plans/YYYY-MM-DD-<topic>.md`): decompose into vertical, independently testable slices with explicit interfaces, Review Focus edge cases, and TDD steps.
3. **GitHub Parent Issue (`feature-plan`):**
   - Create a parent issue summarizing goal, architecture, links to spec & plan, and slice list, tagged with label `feature-plan`.
   - Attach the parent issue to the orchestrator's Orca worktree:
     ```bash
     orca reference add --worktree current --url https://github.com/yabbadabbadev/voice-teleprompter/issues/<parent> --json
     ```
4. **Linked Sub-Issues (Slices):**
   - Create one issue per slice (`Part of #<parent>`) with scope and acceptance criteria (`1 sub-issue = 1 slice = 1 child worktree = 1 PR`).
   - Link each slice natively as a GitHub sub-issue via REST API (`sub_issue_id` = numeric issue `id`, not `number`):
     ```bash
     gh api repos/yabbadabbadev/voice-teleprompter/issues/<parent>/sub_issues -X POST -F sub_issue_id=<child_id>
     ```

## 2. Per-Slice Execution (Orca Child Worktree + Draft PR)

The user talks **only** to the orchestrator in the parent Orca worktree. For each slice:

1. **Create an Orca-managed child worktree** linked to the parent orchestrator and the slice issue:
   ```bash
   orca worktree create \
     --name slice-<N>-<slug> \
     --branch feat/slice-<N>-<slug> \
     --base-branch <main-or-prev-slice-branch> \
     --parent-worktree current \
     --reference https://github.com/yabbadabbadev/voice-teleprompter/issues/<slice-issue> \
     --setup skip --json
   ```
   Run `npm ci` inside the child worktree when it runs tests or builds.
2. **Implement (TDD):** Follow RED → GREEN → verify (`npm run lint && npm test -- --run && npm run build`) and commit locally without pushing straight to `main`.
3. **Review (Feedback Flip):** Generate a diff package (`git diff -U10 <base>..<head>`) and run an **independent read-only review** to verify spec compliance and code quality. Fix Critical/Important findings (each with a failing test first for code fixes) before marking the PR ready.
4. **Open PR in Draft & Link in Orca:**
   - Push the slice branch and open a **Draft PR** (`--draft`) titled `<type>(<scope>): [Slice <N>] <summary>` (keeping Conventional Commit prefix for Release Please) with `Closes #<slice-issue>` and `Part of #<parent>` (stacked on the previous slice branch if unmerged, or targeting `main`).
   - Attach the PR to the child worktree and mark it `in-review` once moved to Ready:
     ```bash
     orca reference add --worktree name:slice-<N>-<slug> --url <pr-url> --json
     orca worktree set --worktree name:slice-<N>-<slug> --workspace-status in-review --json
     ```
   - Mark the PR **Ready** (`gh pr ready <num>`) only when local and CI checks are green.
5. **Track Progress in a Ledger:** Record completed slice commits, rulings, and PR URLs in a git-ignored ledger (`.superpowers/sdd/<plan>/progress.md`) so compaction never causes duplicate work.

## 3. Event-Driven PR Tracking (`gh event listen`)

Right after opening a PR on `github.com` (or resuming an open PR waiting for review, CI, or merge):

1. Read the current state once (`gh pr view <num>` / `gh pr checks <num>`), because earlier events are not replayed.
2. Subscribe to PR events in the background (no `--follow`, no polling loops):
   ```bash
   gh event listen \
     --resource <PR_URL> \
     --event com.github.pull_request.review.submitted.v1,com.github.pull_request.state.changed.v1,com.github.pull_request.check_suite.status.changed.v1
   ```
3. When an event fires, inspect what changed and re-subscribe while the PR remains open.

## 4. Review Threads (CodeRabbit & Other Reviewers)

After applying, verifying, and pushing fixes for review comments:

1. Resolve the fixed threads on GitHub via `resolveReviewThread` (`gh api graphql`):
   ```bash
   gh api graphql -f query='mutation { resolveReviewThread(input: { threadId: "<THREAD_ID>" }) { thread { id isResolved } } }'
   ```
2. Verify `mergeStateStatus` is not blocked (`gh pr view <num> --json mergeStateStatus`).
3. **Never** resolve deferred, declined, or still-open discussion threads.

## 5. Visual PR Artifacts (`gh pr-artifact`)

For PRs with visible UI changes (`src/components/` or `src/styles/`):

- Publish an interactive **`embedded_html` PR Artifact** (`.html`, self-contained with compressed WebP data URIs to stay well under the artifact size limit) via `gh pr-artifact publish --type embedded_html` using a stable name (e.g., `Comparativa visual interactiva`).
- Include real before/after captures (desktop `1440×900` and compact `960×640`) with a **draggable before/after divider** (`role="slider"`, pointer drag + `←`/`→`, `Shift` ±10%, `Home`/`End`), a **Lado a lado** toggle, and a concise verification summary — matching the pattern from `allyme`.
- Update the artifact if screens change, or re-associate its commit (`gh pr-artifact edit <pr> <num> --commit <full-40-char-sha>`) when rebasing or updating metadata.
- **Never** commit temporary screenshots to the repository and do not dump full visual reports into PR descriptions or comments.

## 6. Merging & Safe Lifecycle Cleanup (Squash-Merge Aware)

Never merge PRs into `main` without explicit user approval. Merge stacked PRs in order (`Slice 1 → Slice 2 → ...`), retargeting dependent stacked PRs to `main` *before* deleting the previous slice's remote branch so GitHub does not auto-close downstream PRs.

When `gh event listen` delivers `com.github.pull_request.state.changed.v1` with `state === "MERGED"`:

1. Audit the child worktree:
   ```bash
   orca worktree current
   git fetch origin
   git status --short --ignored
   git stash list
   git log <baseRef>..HEAD --oneline
   gh pr view <linkedPR> --json state,mergedAt,headRefOid,url
   ```
2. Read `identity.key`, `baseRef`, `linkedPR`, and `childWorktreeIds` from `orca worktree current`.
3. **Squash-merge note:** after a squash merge, `git log <baseRef>..HEAD` may still list the branch commits because the commit SHA changed. Verify `HEAD` matches (or is an ancestor of) the merged PR's `headRefOid` to rule out unpushed post-merge commits.
4. Confirm:
   - No uncommitted changes, untracked files, or stashes.
   - No local commits after `headRefOid` and `childWorktreeIds` is empty.
   - No ignored entries (`!!`) other than regenerable build/dependency outputs (`node_modules/`, `dist/`, `build/`, `out/`, `coverage/`, `*.tsbuildinfo`). Treat anything else (e.g., `.env*`, `.superpowers/`, `artifacts/`) as pending.
5. **Decision:**
   - If clean and merged, summarize the audit briefly and remove the worktree:
     ```bash
     orca worktree rm --worktree "identity:<identity.key>" --delete-branch --json
     ```
     Note: `stopsCaller: true` stops the current session if run from inside that worktree.
   - If anything is pending, **do not** close—report it and ask for explicit confirmation. Never use `--force` without explicit approval.
6. **Close the parent `feature-plan` issue once all sub-issues are closed:**
   ```bash
   gh issue close <parent> --repo yabbadabbadev/voice-teleprompter --comment "All slices merged and verified."
   ```
7. **Retire the orchestrator worktree** once all child worktrees are removed, the parent issue is closed, and its own audit is clean.
