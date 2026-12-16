# RPT-38g — Angular expression client

Backend #183 passed 534/534 engine regression, native PDF and paired HTTP/SQL, merged 940eb199394672c1352b1f9cbb098562cdd92e4e.

Add typed expression catalog, AST, binding, validation, computed preview and persisted expression response contracts; all five POST methods use the existing independent report service, with cloned request arrays and draft definitions. Saved execution carries only report ID, revision, dataset and scope plus applied parameter inputs; save carries explicit nullable CAS revision. Legacy table-only writes are unchanged; optional expressions are typed in the layout response.

Response guards compare report/dataset/scope, verified field shape, bounded catalog metadata, canonical AST/bindings and cell IDs (including server dependency ordering and trimmed labels), exact numeric strings, null values, full aggregate completeness, capped sample rows and saved revision. No JS calculation or arbitrary code execution. Six Jasmine tests cover transport, cloning, metadata mismatches, canonical AST and substituted operands, malformed or duplicate results, incomplete aggregates, row limits and stale revisions.

This is the client contract foundation, not a user-facing formula editor. No environment flag or UI change, no backend fixture pin change; existing live browser suite remains regression coverage for previous features. New positive HTTP/browser expression acceptance will follow the editor. CI pending.

Next: RTL formula builder and revision-aware authoring workspace, then conditional styling and renderer integration.
