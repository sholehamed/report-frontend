# RPT-26 — Standard dropdown controls
     
## Scope
All 50 direct native or PrimeNG single-selection dropdowns found in the Report module (including the inline transformation editor) now render the existing `app-dropdown` shared component. Existing legacy app-dropdown instances remain in their original mode. Specialized multi-select, tree-select and remote paginated lookup components are not replaced: their contracts are different and replacing them with a single-select would break existing functionality.

## Compatibility
The shared component has opt-in `ValueMode` for controlled local option lists. Pass `Options`, `Data`, `DataIdName`, `OptionName` and handle `DataValueChange`. Values are not coerced; false, 0, empty string and null retain their original meaning. No selection event is emitted when a list or external value changes. Disabled options, loading and read-only state are guarded. Explicit null options and clear actions are supported. Existing API-backed object selection is not migrated or rewritten. `Standalone=false` and `ControlName` preserve form registration where an original dropdown was a required/optional form control. Dynamic fields preserve their existing change handlers, including dependent selection resets. Composite field/source labels remain visible and searchable; old optgroups are flattened to semantic labels to make searching easier. Dropdown overlays append to body to avoid clipping in diagrams, dialogs and tables.

No backend, API, database or dependency changes. No change to report documents. Existing checkbox multi-choice and dynamic lookup paging/search remain as implemented.

## Regression
- Browser fixture for typed controlled values, actual overlay selection, option replacement and model resets.
- Disabled/unknown choices, read-only/loading, clear, required form registration, legacy API-based form.
- Existing report CI suites including output, relation, filter, chart, preview, export and field permissions.
- Manual acceptance: run old reports, edit/create sources, select category/no parent, select all runtime options, edit transforms and relation boolean comparisons, avoid duplicate sort fields, switch source, check dependent controls, page size and RTL/overlay in light and dark themes. Verify dropdown search in long field lists. Visual production browser checks are still required.
