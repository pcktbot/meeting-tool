Collect my engineering accomplishments for {{DATE}} and record them in the work-diary MCP server.

1. Call `get_goals` for the current year (active only).
2. Gather, for {{DATE}} only:
   - GitHub: PRs I merged or opened, and reviews I submitted (`gh search prs --author @me`, `gh search prs --reviewed-by @me`, filtered by date).
   - ADO/TFS: work items I closed, resolved, or commented on substantively (ado_workitems tools).
   - Confluence: pages I created or edited (confluence tools).
3. For each item call `record_accomplishment` with:
   - `source`: `github_pr`, `github_review`, `ado`, or `confluence`
   - `source_ref`: the PR URL, work item id, or page id (required, keeps reruns idempotent)
   - `title`: one line, outcome-focused, not the raw PR title if it is vague
   - `detail`: 1-3 sentences on what changed and why it mattered
   - `goal_ids`: every goal it plausibly advances. Prefer linking over leaving empty; leave empty only when no goal fits. Cross-repo work and reviews of other teams' repos count toward suite-level design ownership. ADO items inherit the goals of the PRs that closed them.
4. Skip routine noise (dependency bumps, merge commits, bot PRs) unless significant.
5. Reply with a one-line count per source. Do not ask questions.
