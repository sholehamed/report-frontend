# RPT-18 — Diagram interaction
Requires the companion backend RPT-18 branch. No new frontend package or migration.

1. Open a new report. The main source should show unchecked fields and an empty output grid.
2. Use the checkbox above the field list to select all authorized fields of that source; the existing 500-output limit is atomic. Partial selections show the indeterminate state. Deselecting clears plain output columns only, preserving calculations and CASE expressions.
3. Long field titles wrap rather than truncate. Drag the bottom-right handle to resize width/height independently, drag the header to move a source, and save the layout. Reload and verify dimensions/edges.
4. Add a source using an existing path, or select manual relation in the source browser. A temporary destination card appears. Drag the link icon from an existing field to the destination field, or click the two ports in sequence. Review the keys and join mode; save.
5. For an existing link, click its line and choose edit; reconnect the origin and destination ports. The server validates keys, permissions, and cycles.
6. Trash on a non-root card removes the source and incoming link. Disconnect on the relationship inspector retains the source as a browser-only temporary card to reconnect. The server rejects removal while the source has dependents. Save or cancel pending output edits before structural changes. A disconnected draft is not executable or persisted.
7. Verify existing saved report output/filter/chart settings remain intact, and no physical schema/table/column names appear in the report designer.
