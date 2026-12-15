# RPT-36E.4o — actual Angular print acceptance

- Backend #114 exact head 85d718e9eb473d6a13694ed8ae5c606910f0c2c1 passed baseline (49480167278), native PDF (49480167290) and paired print HTTP (49480167376); merged 09db4c543ecb462388b2954d8f8d5d44a21fbe0e.
- Pin live Angular acceptance to that backend revision. Provision its existing offline Chromium and licensed Vazirmatn bundle on the connected CI runner, require the explicit print-ready handshake and fail on missing manifest/fixture. No production config or application dependency change.
- Extend the existing single disposable layout journey, after its grouped results assertions; no dependency on test execution order. Use actual dropdown events, numeric typography input, regular/bold FontFace, actual PDF Blob and iframe, and verify PDF signature and that unsaved preview does not persist settings.
- Verify save advances the common revision and preserves table/group definitions, close/reopen refreshes revision, role 102 cannot obtain PDF, authorized retry recovers, stale print save preserves draft and blocks retry until explicit remote adoption, and reset persists null print settings without clearing layout. Re-render actual group totals afterwards.
- Existing mock and live journeys remain mandatory. Require exact-head mock/build and paired live CI before merge.
- PDF signature and font-loading acceptance are automated; visual Persian shaping/page appearance still needs independent visual inspection. No custom-font upload, full PDF export job or production feature activation in this slice.

- CI correction: initial live run 49481551407 failed TypeScript compilation (TS2345, optional reset revision in a Jasmine matcher). Require a nonempty new reset revision explicitly before assertions. The backend package/preflight passed; browser execution had not started. No assertions removed or production code changed.
