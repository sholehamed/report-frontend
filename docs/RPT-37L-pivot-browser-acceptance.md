# RPT-37L — real Angular pivot acceptance

Backend #172 passed all three workflows on 381996075469aa44a301663d8436d7ee8ce90cf0 and was squash-merged as 8f9c359e67c556013379ca829e9f0686980fb433. Pin that exact backend in the live frontend workflow.

The disposable fixture must publish a distinct report, current empty revision, dataset and shared decimal parameter IDs. The runner explicitly enables pivot and disables export-load mode. Missing or malformed fixture metadata fails CI, never skips the journey.

The browser test opens the saved report, opts in only on the test editor, uses rendered controls and shared dropdown outputs to build row and column dimensions, count, sum and divide formula, verifies draft and revision-pinned saved totals (104 / 1283.36 / 12.34, beyond the 100-row sample), saves and reopens, checks the exact saved execution payload, wrong-role and stale revision rejection without falling back to draft, reloads the remote revision, checks typed empty-filter totals and explicitly deletes the pivot. Runtime parameter edits use the editor's existing runtime methods. No production flags or application behavior change. This is a new required browser journey; results are pending CI, not yet accepted. Pivot-specific export and production activation remain separate.
