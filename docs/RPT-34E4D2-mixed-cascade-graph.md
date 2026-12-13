# RPT-34E.4D2 — Mixed parameter graph
Frontend #46 merged; workflow 49135317567 passed.
- Graph validation and topological order now support both table dependency edges and pinned query input bindings. Query edges permit all supported scalar parent types; table edges retain their existing restrictions. Reject self/cyclic/missing parents, repeated SQL names (case-insensitive), reserved system name, mixed edge kinds, unpinned sources, non-null dependent defaults, and more than eight edges. One parent may bind distinct query inputs.
- Ancestor and descendant traversal includes both kinds of edge; unrelated parameters remain outside the closure.
- Pure graph regression tests cover mixed ordering, closure, cycles, descriptor validation and scalar type isolation. Exact declaration coverage and input type agreement remain server-authoritative.
- Bound profiles explicitly fail closed in the current UI until capability propagation, metadata-driven editor and dependent runtime dispatch are implemented. No backend/schema/package changes; existing unbound query and table flow unchanged. Combined browser/API acceptance pending.
