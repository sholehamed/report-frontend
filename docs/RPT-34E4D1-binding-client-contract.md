# RPT-34E.4D1 — Query binding client contract
Backend #56 merged; engine workflow 49134883695 passed.
- Add typed declaration catalog, metadata sample input and semantic query binding descriptor (`parentParameterId`, `sqlParameter`). Add independent capability to author access model.
- Add POST wrappers for pinned QuerySourceInputs and BoundQuerySourceColumns. Samples travel only to the metadata endpoint; no persistence or option execution is added.
- HTTP tests cover exact pinned identifiers and typed zero/NULL samples.
- No UI activation in this slice. Next: mixed graph validation, capability propagation, visual binding editor, runtime descendant reset and dependent option dispatch; then combined browser/API acceptance. Existing profiles remain unchanged.
