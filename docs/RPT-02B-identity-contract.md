# RPT-02B — Identity contract fixtures

Source: supplied specifi.txt, OpenAPI 3.0, 169 paths. Supported read/login endpoints are an explicit subset, not a full Identity implementation.

| HTTP | Path | Response schema |
| --- | --- | --- |
| POST | /Identity/User/Login | Token |
| GET | /Identity/User/RefreshToken | Token |
| GET | /Identity/User/UserLogout | UserLogoutDTO |
| GET | /Identity/User/FindAll | UserFindAllDTO[] |
| GET | /Identity/Role/FindAll | RoleFindAllDTO[] |
| GET | /Identity/Role/RoleFindAllTree | RoleFindAllTreeDTO[] |
| GET | /Identity/Role/{Guid} | RoleFindByIdDTO |
| GET | /Identity/UserRole/FindAll | UserRoleFindAllDTO[] |
| GET | /Identity/UserRole/GetCurrentUserRoles | UserRoleGetCurrentUserRolesDTO[] |
| GET | /Identity/OrgLocation/FindAll | OrgLocationFindAllDTO[] |
| GET | /Identity/Menu/MenuBindUserMenu?SubPath=/Report | MenuBindUserMenuDTO[] |
| POST | /Identity/RoleAccess/CheckPagePermission | boolean |

Fixtures include three users, three hierarchical roles, five memberships, two organizational locations, and role-dependent nested menus. Membership gkey is not Role GUID. The current-role response does not contain Role GUID; the membership list does not expose gkey. Do not invent a production mapping. Token.key is a synthetic token, not a JWT. MultiLogin and otpCode were added to the existing generated client classes using the supplied schema; full NSwag regeneration is not part of this change.

Normal Angular app calls remain the same. AuthInterceptor prepares headers before mock transport; generated client deserializes the same JSON/Blob contract. Run npm run start:mock for loopback-only demo, npm start for normal configured Identity, npm run mapna for company build. Set environment.apiUrl/devUrl according to deployment. Mock has no effect on Report API calls to local backend. Clear demo session and sign in with real Identity when switching.

Captcha is outside this Swagger; demo login omits it. Production page guard policy is intentionally unchanged from earlier code, while mock guard uses its test permission result. No real Identity behavior, JWT claims, permission mappings, or production deployment was tested. Unsupported endpoints fail explicitly, rather than inventing DTOs or contacting company servers. Existing real Identity menus must include the new page via company configuration.
