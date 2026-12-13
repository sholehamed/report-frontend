# RPT-30B — Contextual source details in report designer
Status: implementation in review. RPT-30A PR #30 merged both (backend 97/97, frontend 75/75; runs 49099433681 and 49099015951).

## Acceptance before implementation
- In existing source browser, add an independent, visible "فیلدها" button per source. Existing click-to-add, create report, prepared paths and manual relationship flow remain unchanged. Viewing fields does not select/create/mutate a report, and stays available while column edits lock adding sources.
- Load only on explicit request; do not make a descriptor call for each list item or require it before adding. Inline panel with semantic name, Persian kind, count, field search, semantic type, nullability and unavailable state. No physical identifiers, schema, SQL or raw backend errors rendered.
- One active panel. Cancel previous request on switching source, closing, catalog reload or destroy. Retry failures without blocking existing add actions. Reject unexpected contract version, source GUID or malformed field payload; no physical metadata fallback. Unknown/missing fields remain distinguishable from nullable fields.
- Native accessible buttons with explicit names, aria-expanded, live loading/error feedback, keyboard focus, responsive RTL and theme tokens. No new dependency; preserve existing p-panel and shared DropdownComponent.
- Chrome component tests: no requests before explicit click, field labels and unavailable state, search, cancel stale response and retry, independent add behavior, existing source catalog and descriptor contract tests retained. Check exact-head CI before merge.
- No backend changes needed: RPT-30A already exposes authorized descriptor and is verified. Next phase RPT-31 is SQL query source design and security gates, not unrestricted SQL execution.

## Outstanding acceptance
The live Angular-to-API runner has not been executed and human UX timing/screenshot checks are still open. Production Identity, authoring authorization, isolated read-only SQL access and mandatory row/field policies remain release gates. This PR adds component-level evidence only, not a claim of full RPT-29 closure.
