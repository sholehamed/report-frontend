# RPT-38N — Formula export acceptance

Pair the real Angular/HTTP/SQL browser fixture with the merged RPT-38M backend
(60a7d146611535a1e2168c4be1315ce126fdc814).
Extend the existing saved expression journey rather than creating duplicate
fixtures or a new workflow. After authoring row and dataset formulas and
checking their saved layout, request all three formats through the existing
authenticated export-job controls. Check the revision and applied inputs.
Read CSV and Excel archive entries, validate all 104 formula rows (including
the four outside the 100-row sample), row/cell color precedence, summary count,
exact sum and Persian text. Verify PDF download type and signature; native PDF
content and print rendering remain covered on the backend. Existing denial,
concurrent revision and deletion tests continue unchanged.

No production flags, new endpoints or UI design changes. The test only opts
in on the mounted fixture instance. CI is the required execution environment.
