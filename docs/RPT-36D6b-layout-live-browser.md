# RPT-36D.6b — live persisted layout acceptance

- Backend #98 exact head 0729b958114c8494c36f97b2ae6a4e0d167f6ecd: CI run 49342623123/job 151841793803, build successful, 332/332 tests, merged d86b1e7c740700bbcd90d1c78e77993d6203efb2. Pin this revision in paired frontend CI.
- Require the opt-in isolated layout fixture metadata in the existing SQL runner. No changes to application feature defaults, packages or schema.
- Extend the existing real Angular Chrome workspace harness with capability and layout busy-state checks. A disposable report exercises no-layout preview, actual table editor, nested header, dataset and visibleRows footer, whole-document save, revision reopen, server totals and rendered DOM, wrong-role HTTP denial/recovery, changed runtime inputs and empty result. Footer definitions use the same validated contract helpers as the editor.
- Expected: 100 visible rows vs 104 complete rows, exact 1234 vs 1283.36. Preserve previous live journeys; require both mock and paired live workflows on exact head before merge.
- Real concurrent revision conflict and group-summary authoring acceptance remain a separate follow-up slice. Existing mock coverage retained. This is component-level real Chrome/HTTP/SQL acceptance, not full deployed app login or export acceptance.
