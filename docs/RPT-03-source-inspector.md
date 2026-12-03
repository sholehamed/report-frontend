# RPT-03 source inspector

Run the companion backend branch rpt-03/source-policies and this frontend branch. Log in as demo-admin, choose a registered catalog, then create or edit a table or view. Enter schema and SQL object name, press بررسی منبع, review actual object kind, OrgLocationGUID, IsDeleted/IsDelete and column types. A single physical primary key is prefilled if the key field is empty; views may have an empty key. A successful check of the current catalog/schema/name is required before saving; changing any invalidates the inspection. Backend verifies the object again on save.

No automatic catalog import, no metadata migration, no new mock Report API. All data are read from the configured SQL Server. Scope and authorization limits are documented in backend docs/RPT-03-source-policies.md.
