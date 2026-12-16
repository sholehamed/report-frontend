# RPT-36E.11b — independent report export history UI

Backend #159 passed all three workflows at head 735c5faed1615780a56a6f7a775b4a36e980a644 (baseline 49692123899, native PDF 49692124017, paired HTTP 49692123891) and merged a6786bd1a6ff95c3700b731bbdd0197a1de39e1a.

- Opt-in Persian RTL history panel in the saved independent report parameter workspace, accessible before executing preview. Existing admission panel and synchronous report paths remain unchanged.
- Explicit history load, newest-first server pages with at most ten candidates, empty pages with hasMore supported, reload from page 1. No browser storage of identifiers, frozen inputs or owner identity.
- Selecting a history entry fetches current status before enabling cancellation or download. Track a single selected job with sequential 2.5-second polling while active; exact revision cancellation, authenticated blob download and safe filename reuse existing client contract. On failed status or action, remove selected stale metadata and require current status reconciliation. Closing or changing report cancels in-flight subscriptions and timers; durable jobs remain server-owned.
- Validate page number, bounds, duplicate IDs and all job views. Test request shape, empty pages, malformed responses, fresh status, cancellation revision, authorization failure and teardown through mock HTTP CI.
- History is report-specific; server excludes stale definitions and revoked permissions. Offset pages can shift when jobs are added. Browser memory still buffers downloaded files; no global inventory or large-file streaming client added. Default-off environment flag remains false. Production identity, rendered live browser acceptance, load and offline installation acceptance remain outstanding.
