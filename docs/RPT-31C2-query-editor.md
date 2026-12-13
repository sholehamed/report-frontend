# RPT-31C.2 — Custom SQL author workspace
RPT-31C.1 merged: backend #33 (115 tests), frontend #34 (84 tests). Runs 49102236305 / 49102240112.

## Scope and acceptance
- Add author-only entry to existing source browser; access capability checked independently, fail closed, no effect on existing Table/View workflows. Scope dialog to selected catalog. No draft added to executable sources.
- Dedicated standalone editor using existing p-panel, p-dialog, shared DropdownComponent, PrimeNG and native accessible textarea. Persian labels, LTR monospace SQL, line numbers and jump to diagnostic line/column. No new dependency. Full syntax highlighting/autocomplete postponed to later editor enhancement; no claim of SQL execution or metadata inspect.
- List paginated drafts, new draft, title/SQL/typed parameter editing, structural analyze, save, history and read-only historical revisions. Require successful analysis of exact current draft before save; changing any input invalidates analysis. Server still authoritative. Suggest adding missing parameters from parsed usedParameters (not regex).
- Keep server revision token, preserve edits on failed save, explicit discard confirmation before switching/closing, no silent overwrite. History read-only, reload latest to edit. Prevent concurrent operations; cancel on destroy. Never store SQL in browser storage or render raw server error. No execution/preview route.
- Responsive layout, keyboard access, RTL labels, theme variables. Test real Chrome components with mocked HTTP: capability denied, list/create/analyze/save, invalidation, history, errors, close/discard, existing source actions. Exact-head CI before merge.
- Deployment remains opt-in: Report:EnableCustomQueryDrafts and Report:CustomQueryAuthorRoles; real Identity unresolved; SQL Server metadata upgrade required, PostgreSQL run not verified. Live browser/API and human UX acceptance still outstanding. Backend unchanged.
