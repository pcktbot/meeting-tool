Collect my engineering accomplishments for {{DATE}} and record them in the work-diary MCP server.

1. Call `get_goals` for the current year (active only).
2. Gather, for {{DATE}} only:
   - GitHub: PRs I merged or opened, and reviews I submitted (`gh search prs --author @me`, `gh search prs --reviewed-by @me`, filtered by date).
   - ADO/TFS: run exactly these two WIQL queries via `run_wiql`, do not write your own:
     - State changes: `SELECT [System.Id] FROM WorkItems WHERE [System.AssignedTo] = @Me AND [Microsoft.VSTS.Common.StateChangeDate] >= '{{DATE}}' AND [Microsoft.VSTS.Common.StateChangeDate] < '{{NEXT_DATE}}'`
     - Touches: `SELECT [System.Id] FROM WorkItems WHERE [System.ChangedBy] = @Me AND [System.ChangedDate] >= '{{DATE}}' AND [System.ChangedDate] < '{{NEXT_DATE}}'`
     Record every state-change item. From the touches query, record only items where I added a substantive comment (more than a line or two) and that are not already in the state-change set.
   - Confluence: pages I created or edited (confluence tools).
3. For each item call `record_accomplishment` with:
   - `source`: `github_pr`, `github_review`, `ado`, or `confluence`
   - `source_ref`: the PR URL, work item id, or page id (required, keeps reruns idempotent)
   - `title`: one line, outcome-focused, not the raw PR title if it is vague
   - `detail`: 1-3 sentences on what changed and why it mattered
   - `goal_ids`: link using these rules, best-fit goal first, a second only when it clearly applies:
     - Goal 1 (AI tooling): work on Claude skills, MCP servers, agent workflows, lifecycle or QA automation, or anything that helps other devs work faster with AI.
     - Goal 2 (suite-level design): PRs or reviews that touch more than one repo, a repo owned by another team, or a shared contract (API, auth, schema, deploy order); design docs, specs, and spikes.
     - Goal 3 (reference architecture and standards): written standards, conventions, reference docs, or reusable patterns meant for other teams to follow.
     - ADO items inherit the goals of the PR that closed them.
     - Leave empty only for pure hygiene inside one repo (dependency bumps, lint, task bookkeeping).
4. Skip routine noise (dependency bumps, merge commits, bot PRs) unless significant.
5. Reply with a one-line count per source. Do not ask questions.
