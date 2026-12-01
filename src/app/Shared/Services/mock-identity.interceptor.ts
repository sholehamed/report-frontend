import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { demoCanOpen, demoMenu, demoPassword, demoRoleFor, demoRoles, demoToken, demoUserFromToken, demoUsers } from './mock-identity.data';

// NSwag generated clients request Blob, while direct HttpClient calls request JSON.
export const mockIdentityInterceptor: HttpInterceptorFn = (req, next) => {
    const url = new URL(req.url, window.location.origin);
    const path = url.pathname.toLowerCase().replace(/\/+$/, '');
    // Never send demo traffic or credentials to an external server.
    if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
        return throwError(() => new HttpErrorResponse({ status: 403, statusText: 'External request blocked in demo', url: req.url }));
    }
    if (!path.startsWith('/identity/')) return next(req);
    const reply = (data: unknown) => of(new HttpResponse({
        status: 200, url: req.url,
        body: req.responseType === 'blob' ? new Blob([JSON.stringify(data)], { type: 'application/json' }) : data
    }));
    const fail = (status: number, message: string) => throwError(() => new HttpErrorResponse({ status, statusText: message, url: req.url, error: { detail: message } }));
    const body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}) as Record<string, unknown>;
    if (path === '/identity/user/login' && req.method === 'POST') {
        const user = demoUsers.find(u => u.username === String(body['username'] ?? body['Username'] ?? '').trim());
        if (!user || (body['password'] ?? body['Password']) !== demoPassword) return fail(401, 'Invalid demo credentials');
        return reply(demoToken(user, user.roles[0]));
    }
    const user = demoUserFromToken(sessionStorage.getItem('Token'));
    if (!user) return fail(401, 'Demo login required');
    const role = demoRoleFor(user, Number(sessionStorage.getItem('UserRole')));
    if (path === '/identity/user/refreshtoken' && req.method === 'GET') return reply(demoToken(user, role));
    if (path === '/identity/userrole/getcurrentuserroles' && req.method === 'GET') return reply(demoRoles.filter(r => user.roles.includes(r.gkey)).map(({name,gkey,orgLocationName,organizationName}) => ({name,gkey,orgLocationName,organizationName})));
    if (path === '/identity/menu/menubindusermenu' && req.method === 'GET') return reply(demoMenu(role));
    if (path === '/identity/roleaccess/checkpagepermission' && req.method === 'POST') return reply(demoCanOpen(role, String(body['menu'] ?? body['Menu'] ?? '')));
    if (path === '/identity/role/findall' && req.method === 'GET') return reply(demoRoles.map(({guid,name,pRoleGUID}) => ({guid,name,pRoleGUID})));
    if (path === '/identity/role/rolefindalltree' && req.method === 'GET') return reply(demoRoles.map(r => ({key:r.guid,label:r.name,leaf:true,selectable:true,children:[]})));
    if (path.startsWith('/identity/role/') && req.method === 'GET') {
        const found = demoRoles.find(r => r.guid === path.split('/').pop());
        return found ? reply({guid:found.guid,name:found.name}) : fail(404,'Role not found');
    }
    if (path === '/identity/user/findall' && req.method === 'GET') return reply(demoUsers.map(({roles,...u}) => u));
    if (path === '/identity/user/userlogout' && req.method === 'GET') return reply({});
    return fail(501, 'Identity endpoint not implemented in local mock');
};
