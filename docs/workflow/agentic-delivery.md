# Agentic Delivery Workflow (Orca + GitHub Sub-Issues)

On-demand reference doc for the **orchestrator** agent managing multi-slice features on `yabbadabbadev/voice-teleprompter`. (Loaded only when planning, orchestrating slices, or opening PRs—keeps `AGENTS.md` lean for focused slice workers.)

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
   - Create one issue per slice (`Part of #<parent>`) with scope and acceptance criteria.
   - Link each slice natively as a GitHub sub-issue via REST API (`sub_issue_id` = numeric issue `id`, not `number`):
     ```bash
     gh api repos/yabbadabbadev/voice-teleprompter/issues/<parent>/sub_issues -X POST -F sub_issue_id=<child_id>
     ```

## 2. Per-Slice Execution (Focused Agent + Orca Child Worktree)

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
2. **Implement (Focused Agent + TDD):** Dispatch a fresh implementer subagent scoped strictly to that child worktree and its task brief (never paste prior session history). The implementer writes failing tests (RED), implements minimal code (GREEN), verifies `npm test && npm run build`, and commits locally without pushing.
3. **Review (Feedback Flip):** Generate a diff package (`git diff -U10 <base>..<head>`) and dispatch a **fresh read-only reviewer** to verify spec compliance and code quality. Fix any Critical/Important findings and run a scoped re-review before opening the PR.
4. **Open PR & Link in Orca:**
   - Push the slice branch and open a PR with `Closes #<slice-issue>` and `Part of #<parent>` (stacked on the previous slice branch if unmerged, or targeting `main`).
   - Attach the PR to the child worktree and mark it `in-review`:
     ```bash
     orca reference add --worktree name:slice-<N>-<slug> --url <pr-url> --json
     orca worktree set --worktree name:slice-<N>-<slug> --workspace-status in-review --json
     ```
5. **Track Progress in a Ledger:** Record completed slice commits, rulings, and PR URLs in a git-ignored ledger (`.superpowers/sdd/.../progress.md`) so compaction never causes duplicate work.

## 3. Merging & Cleanup

- Merge PRs in stack order (`Slice 1 → Slice 2 → ...`) only after user approval or explicit auto-merge instruction.
- Once merged, audit and remove finished child worktrees via `orca worktree rm --worktree "identity:<id>" --delete-branch --json`.
