# RPT-27 — Controlled dropdown layout

The RPT-26 controlled wrapper used display:block on the PrimeNG dropdown host. In the output grid this caused the selected label to collapse and the trigger to wrap to another line. Restore the select's non-wrapping horizontal flex layout, keep the label flexible and ellipsized only when necessary, and reserve the trigger's width. Remove redundant padding from the dropdown host in the output table. Keep the sort priority input and dropdown side by side.

Scoped to ValueMode. Legacy forms, option values, callbacks, disabled state, search and body-appended popup behavior are unchanged. No backend, package or database changes. Add a browser geometry regression at 180px width in RTL. Manual visual verification with a real report remains necessary.
