# RPT-02A — Field permissions UI

Based on the accepted mock login branch. Open the new menu as demo-admin or navigate to /Report/FieldPermissions. The form reads roles from Identity and catalogs, tables and fields from Report APIs. It uses one table request per selected catalog and caches fields per expanded table. Fields use scoped paging. Table group data uses the additive CategoryGUID backend change (backend PR #2); older API versions show ungrouped sources and a warning.

This is an explicit in-memory draft, not persisted permission enforcement. Download JSON to inspect Role GUID / catalog GUID / field GUIDs. Refresh discards drafts. Search on field names applies to expanded tables. Production menu registration is external Identity work; only the mock menu is updated here. No report output data are mocked. No database migration or permissions persistence is performed by this frontend change.

Manual acceptance: open as demo-admin, select an existing catalog, expand a table, select individual or visible fields, switch role and return to verify draft isolation, filter group/table/fields and download the JSON. Switch active role to viewer and confirm the mock menu no longer contains the permission screen.
