# RPT-34E.4D3 — Bound query runtime
Frontend #47 merged; workflow 49136226080 passed.
- Propagate CanUseQueryInputBindings from the author access contract through both query and composition designers. Query binding support requires query options, not table cascade flags.
- Reopen immutable, structurally valid saved bound query profiles. Render semantic parent labels, no SQL input names. Dispatch dependent options with explicit ancestor-only context (including zero and explicit NULL); honor independent capability flags for every involved dynamic node. Existing backend remains authoritative for grants and typed declarations.
- Reset all transitive descendant values, pages, search and retained labels on upstream changes. Reject option responses if required capability is lost during the request.
- Chrome HTTP regression covers saved profile reopen, zero, independent query capability, mixed descendants, unrelated input isolation and revocation during request.
- No UI binding authoring yet; metadata-driven binding editor is next. No backend/schema/package changes; combined real browser/API acceptance pending.
