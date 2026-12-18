import { HttpErrorResponse, HttpInterceptorFn, HttpResponse, HttpHeaders, HttpParams } from '@angular/common/http';
import { filter, map, throwError } from 'rxjs';
import { demoCanOpen, demoMenu } from './mock-identity.data';

const base = 'http://127.0.0.1:1006';
interface LocalSession {
    userGuid: string; roleGuid: string; orgLocationGuid: string; membershipGuid: string; expires: string;
}
const guid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isLocalIdentityToken = (token: string | null): boolean =>
    /^report-local-demo:actual:[A-F0-9]{64}$/.test(token ?? '');

// Only the explicit local configuration installs this interceptor. The regular
// report API is never mocked, rewritten to a fixture, or dispatched externally.
export const localIdentityInterceptor: HttpInterceptorFn = (req, next) => {
    const url = new URL(req.urlWithParams, base);
    const path = url.pathname.toLowerCase().replace(/\/+$/, '');
    const fail = (status: number, message: string) => new HttpErrorResponse({status,statusText:message,url:req.urlWithParams});
    if (url.origin !== base) return throwError(() => fail(403,'Only the local report host is allowed'));
    if (path.startsWith('/report/') && !path.startsWith('/report/localidentity/')) return next(req);
    if (!path.startsWith('/identity/')) return throwError(() => fail(403,'Only Report and local Identity are allowed'));

    if (path === '/identity/user/login' && req.method === 'POST')
        return next(req.clone({url:base+'/Report/LocalIdentity/Login',params:new HttpParams()}));
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer /,'');
    if (!isLocalIdentityToken(token) || req.headers.get('UserRole') !== '101')
        return throwError(() => fail(401,'Local login required'));

    const response = (data: unknown) => new HttpResponse({status:200,url:req.urlWithParams,
        headers:new HttpHeaders({'Content-Type':'application/json'}),
        body:req.responseType==='blob' ? new Blob([JSON.stringify(data)],{type:'application/json'}) : data});
    if (path === '/identity/user/userlogout' && req.method === 'GET')
        return next(req.clone({url:base+'/Report/LocalIdentity/Logout',method:'POST',body:null,params:new HttpParams()})).pipe(
            filter((event): event is HttpResponse<unknown> => event instanceof HttpResponse),
            map(()=>response({username:'local-admin'})));

    return next(req.clone({url:base+'/Report/LocalIdentity/Session',method:'GET',body:null,params:new HttpParams(),responseType:'json'})).pipe(
        filter((event): event is HttpResponse<unknown> => event instanceof HttpResponse),
        map(event => {
            const s = event.body as LocalSession;
            if (!s || ![s.userGuid,s.roleGuid,s.orgLocationGuid,s.membershipGuid].every(v=>guid.test(v)))
                throw fail(403,'Invalid local Identity session');
            const role={guid:s.roleGuid,name:'مدیر گزارش‌ساز',pRoleGUID:null};
            const org={guid:s.orgLocationGuid,name:'سازمان انتخاب‌شده',pOrgLocationGUID:null};
            const user={guid:s.userGuid,username:'local-admin',firstName:'مدیر',lastName:'محلی'};
            if (path === '/identity/user/refreshtoken' && req.method === 'GET')
                return response({key:token,firstName:user.firstName,lastName:user.lastName,expireDate:s.expires,forceChangePassword:false,multiLogin:false,userRole:101});
            if (path === '/identity/userrole/getcurrentuserroles' && req.method === 'GET')
                return response([{name:role.name,gkey:101,orgLocationName:org.name,organizationName:org.name}]);
            if (path === '/identity/userrole/findall' && req.method === 'GET')
                return response([{guid:s.membershipGuid,userGUID:s.userGuid,roleGUID:s.roleGuid,orgLocationGUID:s.orgLocationGuid,expireDate:s.expires}]);
            if (path === '/identity/menu/menubindusermenu' && req.method === 'GET') {
                if(url.searchParams.get('SubPath')?.toLowerCase()!=='/report')return response([]);
                const menu=demoMenu(101);
                menu[0].items.push({guid:'00000000-0000-4000-8000-000000000308',label:'فونت‌های چاپ',
                    icon:'pi pi-font',routerLink:'/Report/CustomPrintFonts',items:null});
                return response(menu);
            }
            if (path === '/identity/roleaccess/checkpagepermission' && req.method === 'POST') {
                const body=typeof req.body==='string'?JSON.parse(req.body):req.body;
                return response(typeof body?.menu==='string' && (demoCanOpen(101,body.menu)||body.menu.toLowerCase().replace(/\/+$/,'')==='/report/customprintfonts'));
            }
            if (path === '/identity/role/findall' && req.method === 'GET') return response([role]);
            if (path === '/identity/role/rolefindalltree' && req.method === 'GET')
                return response([{key:role.guid,label:role.name,checked:null,data:null,children:[],leaf:true,expanded:false,selectable:true}]);
            if (path === '/identity/role/'+s.roleGuid.toLowerCase() && req.method === 'GET') return response(role);
            if (path === '/identity/orglocation/findall' && req.method === 'GET') return response([org]);
            if (path === '/identity/user/findall' && req.method === 'GET') return response([user]);
            throw fail(501,'Identity endpoint not available in local mode');
        }));
};
