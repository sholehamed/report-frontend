# RPT-21 — Report workspace visual consistency

- Report workspace and designer, sources, output columns, filter designer, chart designer, report viewer, runtime filters and source relation administration use PrimeNG panels. Draggable diagram cards, dialog content and recursive condition groups remain lightweight containers.
- Workspace tab colors: current application primary (design), blue (conditions), violet (charts), emerald (preview). Uses theme tokens and responsive layouts rather than changing the global theme.
- Report title can be edited with the pencil in the workspace header. Existing report update API updates only Name, trims input, enforces 1–256 characters and requires source access. Pending edits block the rename dialog and navigation. No migration.
- Each diagram card, including a temporary source, has its own field search. Persian/Arabic keyboard variants and whitespace are normalized. Select all still selects all authorized fields of that source, not only visible search matches.
- Cards display registered business source title and separate relation role. Technical SQL names are not exposed. Repeated instances retain independent identities; restricted sources remain generic.
- Previous advanced selection and diagram interactions are preserved. The frontend test suite checks scoped search; backend tests cover title validation and safe source labels.

Manual acceptance: check light/dark theme, narrow screens, full-screen diagram and dragging/resizing; search one card while another remains unchanged; compare two repeated source instances; rename an existing report and refresh/list/preview it; verify title update does not affect output, filters, charts or graph settings. Browser visual acceptance on actual installed application is still required.
