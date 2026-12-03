# RPT-00 — Local mock Identity (frontend only)

Run from the frontend repository:
```sh
npm ci
npm run start:mock
```
Open http://127.0.0.1:4200/auth/login.

| Username | Demo password | Available roles |
| --- | --- | --- |
| demo-admin | demo123 | Administrator, designer, viewer |
| demo-designer | demo123 | Designer |
| demo-viewer | demo123 | Viewer |

These are synthetic fixture accounts, not real credentials. The mock is enabled only by the explicit mock build/serve configuration and on loopback hosts. Normal development and production retain the existing Identity integration. The generated client is unchanged. Mock Identity requests are intercepted, including JSON/Blob responses. Unknown Identity endpoints fail rather than falling through to the company service.

Smoke check: sign in as admin; check dashboard, catalog, designer and report navigation. Switch to viewer: only dashboard and report list are visible; navigating directly to /Report/Databases or /Report/CreateReport must be denied. Test wrong credentials and logout. Check Network for no external Identity or captcha calls. Role identifiers are deterministic fixture GUIDs plus separate numeric UserRole keys.

**Scope:** real report pages still call the existing local Report backend (port 1006); no report responses or database contents are faked. The demo token is not a real JWT and is not accepted as proof of identity by a real authenticated backend. Backend startup, SQL Server seed, and development identity context are a separate RPT-00 increment. This is not a deployable production auth system.
