# RPT-39A — Angular Advanced visual flow draft

Paired with backend #188. The existing Quick table designer remains the default.
Open Advanced only from a clean saved/loaded table workspace; initial conversion
uses the report title and authorized dataset tables, not new SQL sources.
A right-to-left flow canvas shows a maximum of five sample rows per table and
uses saved table headers, selected columns and logical alignment. Palette,
selected-block properties, drag reorder and accessible up/down buttons,
duplicate, remove, undo/redo (30 states), zoom and optional Quick reset are
available. Tables grow in flow with no absolute positioning or overlap.
The canvas represents an authoring draft; production printing/output does not
yet apply the visual blocks. The editor says so explicitly.

Save only the visual draft through Layout/Visual/Save (observed CAS revision,
frozen applied inputs, explicit null for Quick reset), never send rows or
change the other definition sections. Failed/stale writes retain local changes,
require reload and explicit reconciliation, and do not silently overwrite.
Feature defaults stay false in both Angular environments; enable
independentVisualLayoutEnabled and backend Report:EnableIndependentVisualLayout
together with existing independent table-layout permission.

Tests: validation, actual Angular canvas, sample limit, conversion, insertion,
reorder, duplicate, undo/redo, save/reset, stale revision, malformed response.
The previous pinned live fixture remains unchanged until #188 merges; the new
visual-specific end-to-end rendering acceptance is a subsequent increment.
