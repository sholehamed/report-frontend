# RPT-37j — Angular saved pivot execution
Backend #171 passed all three workflows at 46e8d9ac930ff6f9dc86b1240f7c0205419fe5b9 (500/500); merged f8607341e70382774bf3487b5943dbad2892b843.

Expose a separate saved execution action only for a clean loaded persisted pivot with a known revision. Send report GUID, dataset GUID, revision and the applied typed inputs, never the draft definition. Verify the response report/revision and matrix against the loaded definition; invalidate results on edits, reload, parameter changes, report changes or destruction. Never fall back to draft preview on a server rejection. Label saved execution and draft results distinctly. Existing feature flags remain disabled by default.

Add three mandatory mock/Angular HTTP and DOM tests. The existing live binding workflow still pins backend b9b8247f7f91d1579c7918976a63ebe122229207, which predates the pivot endpoints. The separate real HTTP/SQL saved-pivot fixture and its browser journey must be added and pinned to a reviewed backend revision before declaring end-to-end pivot acceptance. Backend #171 already covers actual SQL and saved formula/filter semantics. No export or category changes.
