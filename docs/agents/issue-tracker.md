# Issue Tracker — GitHub

Repository: `leberamai/new-year-school-discotheque`

Issues and specifications live in GitHub Issues. Use the GitHub CLI (`gh`) from the repository root.

## Conventions

- Before creating the first issue of a session, verify that `gh repo view --json nameWithOwner --jq .nameWithOwner` returns `leberamai/new-year-school-discotheque`. If the target differs, resolve the mismatch before publishing.
- To publish a specification or ticket, create an issue with `gh issue create --title "..." --body "..."`. For multiline text, use `--body-file <path>`.
- Fetch the relevant ticket with `gh issue view <number> --json number,title,body,labels,comments`.
- List open issues with `gh issue list --state open --json number,title,labels`. Filter by label with `--label <label>`.
- To create a sub-issue, add `--parent <parent>` to `gh issue create`. To attach an existing issue, use `gh issue edit <parent> --add-sub-issue <child>`. If sub-issues are unavailable, put `Part of #<parent>` at the top of the child description.
- Track dependencies with `gh issue create --blocked-by <n>,<n> ...` or `gh issue edit <child> --add-blocked-by <blocker>`. If native dependencies are unavailable, put `Blocked by: #<n>, #<n>` at the top of the child description.
- An issue is unblocked when all its blockers are closed. Count open native blockers with `gh api repos/leberamai/new-year-school-discotheque/issues/<number> --jq .issue_dependencies_summary.blocked_by`. Check any fallback links as well.
- Apply or remove labels with `gh issue edit <number> --add-label <label>` or `gh issue edit <number> --remove-label <label>`. See [triage-labels.md](triage-labels.md).
- Explain the resolution with `gh issue comment <number> --body "..."` before closing with `gh issue close <number>`.

## Pull requests as a triage surface

**PRs as a request surface: no.**

Triage incoming issues only. GitHub shares a number space across issues and pull requests. If a reference is ambiguous, check it with `gh pr view <number>` and `gh issue view <number>`.
