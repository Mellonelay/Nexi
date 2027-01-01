# Issue tracker: GitHub

Use GitHub Issues in `Mellonelay/Nexi` for authorized engineering tickets and specs. The repository is public: publish only appropriate, sanitized details. Existing NEXI product authority, current-state and acceptance records remain authoritative; a ticket or label never grants authorization to deploy, handle finances, or change production.

Use `gh`; always specify `-R Mellonelay/Nexi` or the fully qualified API path. Verify the destination with `gh repo view Mellonelay/Nexi --json nameWithOwner` before the first write. Never create tickets in `mattpocock/skills` or a different repo.

- Read: `gh issue view <n> -R Mellonelay/Nexi --json number,title,body,labels,comments`.
- List: `gh issue list -R Mellonelay/Nexi --state open --json number,title,body,labels,comments`.
- Create: `gh issue create -R Mellonelay/Nexi --title "..." --body "..."`.
- Comment: `gh issue comment <n> -R Mellonelay/Nexi --body "..."`.
- Labels: `gh issue edit <n> -R Mellonelay/Nexi --add-label "..." --remove-label "..."`, supplying only needed options.
- Close: post the verified resolution first, then `gh issue close <n> -R Mellonelay/Nexi`. No automatic closure or merging of unrelated work.
- Parent/child and dependencies: prefer native GitHub sub-issues/dependencies. On gh older than 2.94, use `gh api --method POST repos/Mellonelay/Nexi/issues/<parent>/sub_issues -F sub_issue_id=<child-database-id>` and `gh api --method POST repos/Mellonelay/Nexi/issues/<child>/dependencies/blocked_by -F issue_id=<blocker-database-id>`. Resolve numeric database IDs via `gh api repos/Mellonelay/Nexi/issues/<n> --jq .id`. If unsupported, use `Part of #<parent>` and `Blocked by: #<n>` in issue bodies. Count open blockers via `gh api repos/Mellonelay/Nexi/issues/<n> --jq .issue_dependencies_summary.blocked_by`.
- Wayfinder: map issue `wayfinder:map`; child issue types `wayfinder:research`, `wayfinder:prototype`, `wayfinder:grilling`, `wayfinder:task`. Use native relations or documented fallback; choose the first open unassigned child with zero open blockers in map order. Claim with `gh issue edit <n> -R Mellonelay/Nexi --add-assignee @me` only when authorized. Record resolution, close the child and add a decision pointer to the map. Create additional workflow labels only when needed and approved.

**PRs as a request surface: no.** Treat PR reviews separately. A bare issue number can refer to a PR; verify type before editing.
