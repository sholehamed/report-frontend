# RPT-34N.2 — Final paired acceptance gate

## Verified baseline
- Backend #69: head c273b1b48617e15fc47f87c91833095374e5470c, workflow 49223892229, job 151431563256: 280 passed, 0 failed, 0 skipped. Merged as 62bd8487cfb91dc6ff36dc93e736c143d532cd8b. All cross-role/organization denial assertions, no-store metadata and safe error shape passed with the real SQL fixture.
- Frontend #60: head b105bfb8673f044073dfd2cc5eed895d1f97d2de, workflows 49222829114 and 49222829084: 118 mock tests, 15 real Chrome tests, 1 restricted SQL fixture, all successful. Merged d6a8e3db75f1a1004ea4ed9024ba883b05ab23a1. That workflow pinned backend 61a96d2370585875cf07ff88ee6c5dde37364c3c, so it is not evidence of the final backend pair.

## Final gate
- Pin backend 62bd8487cfb91dc6ff36dc93e736c143d532cd8b in the existing live acceptance workflow. Both frontend exact-head workflows must pass, including all 15 live tests and the backend SQL fixture; verify actual job logs and paired revisions before merging. Status: awaiting new CI, not certified yet.
- No production frontend code, dependencies, API payloads or schema changes. The test runner keeps isolated SQL, loopback HTTP, explicit fixture completeness and cleanup. No skipped acceptance cases.

## Delivered scope and deferred items
- Seven exact scalar types; single-value free/manual/system parameters; distinct table options, separate display column, supported schema-bound projection views, pinned query lookup including typed parent inputs, search and paging, explicit trusted FK suggestions, mixed dependency DAG and immutable saved profiles for query and composition.
- Server-owned catalog/role/organization resolution, live permission and metadata checks, dynamic membership validation at execution, no-store metadata/options and safe failure responses. Column permissions on View and base registration are rechecked. Runtime sample values and option pages are not persisted.
- Deferred: multi-selection/ranges, multi-label display, single-option auto-select, bulk manual paste/reorder, arbitrary registered relation inference, conditional visibility expressions and general arbitrary SQL/view execution. This is completion of the delivered RPT-34 slice, not every original roadmap item or a production security certification. Manual UX/RTL review, load/concurrency and full deployment acceptance remain open. Permission/schema checks are metadata snapshots rather than atomic protection against concurrent DDL.

## RPT-35 entry condition
After both final CI workflows pass and this PR is merged, begin the independent multi-dataset design contract. Preserve existing legacy report and query/composition contracts; distinguish independent datasets from SQL joins; define stable dataset identifiers, pinned sources, shared typed parameter mappings, per-dataset metadata/status, authorization and shared execution budgets before implementing new execution paths. Do not mark the remaining roadmap items complete or activate new production flags without separate evidence.
