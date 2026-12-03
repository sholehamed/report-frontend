# RPT-20 — Advanced relationship designer

Requires backend RPT-19 and the companion RPT-20 summary response. Existing reports use the normal relationship behavior until explicitly configured.

## User workflow
1. Open a report and add the related source (e.g. appointments) using a predefined path or a manual field connection.
2. Save or discard pending output changes, then select the connection line or the relationship footer of the related card.
3. Choose "حفظ همه موارد منبع قبلی" to retain unmatched people, or "فقط موارد دارای ارتباط" to require a match.
4. Open "تنظیمات پیشرفته ارتباط".
5. Select a bounded number of related records, set count to 1, select appointment date descending, and optionally add other ordering fields using the up/down priority controls.
6. Add additional AND conditions: person organization = appointment organization (compare to a field on the opposite source); appointment type = the required value; end date is empty; deleted = false if appropriate. Mandatory source predicates and existing registered relationship conditions remain in effect.
7. Save, select output columns, then preview.

All selectors show semantic source/field labels. Sort fields are restricted to the destination instance and condition fields to the two connected instances. A report-specific extra condition cannot remove fixed administrator predicates. To clear, choose "پاک کردن تنظیمات پیشرفته", then save. Removing the limit keeps additional conditions if they remain in the draft. Changing the parent of a configured relationship requires clearing its advanced configuration first.

The editor loads a fresh revision and locks competing output/source edits while open. A rejected stale save leaves the draft visible; reloading discards the draft and reads the server configuration. The diagram shows bounded-selection labels and condition counts without exposing values or physical identifiers. Mode is intentionally configured separately using the existing relationship selector.

## Acceptance checklist
- Existing report with no advanced selection behaves as before.
- Set one latest eligible appointment per person, preserve unmatched people, then change to require a match.
- Add a second sort key and reorder the priorities.
- Set two column comparisons, typed constant conditions, and null conditions; verify only appropriate fields appear.
- Reject invalid limits, duplicates, incompatible types and unrelated fields. Server validation is authoritative.
- Reload and verify persisted settings; clear settings and verify normal joins return.
- Exercise stale revision, restricted field, fullscreen diagram, responsive layout, and existing resize/delete/drag interactions.

The automated frontend tests cover draft validation and semantic API contracts. Real browser interaction and the user's actual SQL catalog require manual acceptance. Root nullable soft-delete semantics and non-GUID organization policy support are unchanged from RPT-19.
