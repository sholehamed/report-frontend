# RPT-39B — visual data blocks
- The visual canvas can reference saved Pivot and row/dataset expression definitions by dataset GUID. The Quick conversion includes those existing definitions.
- Explicit sample execution uses saved-preview endpoints with the opened revision and applied parameter snapshot. Pivot tables and their charts share the verified matrix; samples and numeric strings are not stored in the visual document.
- Charts support grouped bars and stacked bars for additive measures only. Subtotal axes are excluded; chart display is bounded to 8 row groups and 6 series with a visible truncation notice. Exact source decimal strings remain in tooltips.
- Missing definitions are preserved in an existing draft and must be repaired or removed before explicit visual save. Legacy layout and export remain unchanged.
- The live binding regression retains the merged RPT-39A backend as its pinned baseline. RPT-39B canvas behavior is covered by Angular HTTP/component tests and the backend SQL suite; end-to-end rendering and output integration are subsequent work.
