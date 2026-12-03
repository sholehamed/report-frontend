import { HttpErrorResponse, HttpInterceptorFn, HttpResponse, HttpHeaders } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { demoCanOpen, demoCurrentUserRoles, demoMenu, demoOrganizations, demoPassword, demoRoleCode, demoRoleFor, demoRoles, demoRoleTree, demoToken, demoUserFromToken, demoUserRoleList, demoUsers } from './mock-identity.data';

// Same HTTP request and response boundary as Identity; no component-specific fake results.
export const mockIdentityInterceptor: HttpInterceptorFn = (req, next) => {
    const url = new URL(req.urlWithParams, window.location.origin);
    const path = url.pathname.toLowerCase().replace(/\/+$/, '');
    const jsonBody = (data: unknown) => req.responseType === 'blob' ? new Blob([JSON.stringify(data)], { type: 'application/json' }) : data;
    const headers = new HttpHeaders({'Content-Type':'application/json'});
    const reply = (data: unknown) => of(new HttpResponse({status:200,url:req.urlWithParams,headers,body:jsonBody(data)}));
    const fail = (status: number, message: string) => throwError(() => new HttpErrorResponse({status,statusText:message,url:req.urlWithParams,headers,error:jsonBody({detail:message})}));
    if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) return fail(403,'External request blocked in demo');
    if (!path.startsWith('/identity/')) return next(req);
    let body: Record<string,unknown> = {};
    try {
        const parsed = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) body = parsed;
    } catch { return fail(400,'Invalid JSON'); }
    if (path === '/identity/user/login' && req.method === 'POST') {
        const user = demoUsers.find(u => u.username === String(body['username'] ?? '').trim());
        if (!user || body['password'] !== demoPassword) return fail(401,'Invalid demo credentials');
        return reply(demoToken(user, 0));
    }
    const authorization = req.headers.get('Authorization') ?? '';
    const user = demoUserFromToken(authorization.startsWith('Bearer ') ? authorization.slice(7) : null);
    if (!user) return fail(401,'Demo login required');
    const membershipKey = Number(req.headers.get('UserRole'));
    const role = demoRoleCode(user, membershipKey);
    if (path === '/identity/user/refreshtoken' && req.method === 'GET') return reply(demoToken(user,demoRoleFor(user,membershipKey)));
    if (path === '/identity/userrole/getcurrentuserroles' && req.method === 'GET') return reply(demoCurrentUserRoles(user));
    if (path === '/identity/userrole/findall' && req.method === 'GET') return reply(demoUserRoleList());
    if (path === '/identity/menu/menubindusermenu' && req.method === 'GET') {
        const subPath = url.searchParams.get('SubPath');
        if (subPath === null) return fail(400,'SubPath is required');
        return reply(subPath.toLowerCase() === '/report' ? demoMenu(role) : []);
    }
    if (path === '/identity/roleaccess/checkpagepermission' && req.method === 'POST') {
        if (typeof body['menu'] !== 'string') return fail(400,'menu is required');
        return reply(demoCanOpen(role,body['menu']));
    }
    if (path === '/identity/role/findall' && req.method === 'GET') return reply(demoRoles);
    if (path === '/identity/role/rolefindalltree' && req.method === 'GET') return reply(demoRoleTree());
    if (/^\/identity\/role\/[0-9a-f-]{36}$/.test(path) && req.method === 'GET') {
        const found = demoRoles.find(r => r.guid === path.split('/').pop());
        return found ? reply({guid:found.guid,name:found.name,orgLocationTypeGUIO:null}) : fail(404,'Role not found');
    }
    if (path === '/identity/orglocation/findall' && req.method === 'GET') return reply(demoOrganizations);
    if (path === '/identity/user/findall' && req.method === 'GET') return reply(demoUsers);
    if (path === '/identity/user/userlogout' && req.method === 'GET') return reply({...user,nationalcode:null});
    return fail(501,'Identity endpoint not implemented in local mock');
};
