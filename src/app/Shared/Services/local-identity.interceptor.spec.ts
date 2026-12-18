import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { isLocalIdentityToken, localIdentityInterceptor } from './local-identity.interceptor';

describe('explicit local Identity / persistent Report API',()=>{
    const base='http://127.0.0.1:1006';
    const token='report-local-demo:actual:'+'A'.repeat(64);
    const headers={Authorization:'Bearer '+token,UserRole:'101'};
    const session={
        userGuid:'c597e032-498b-4bbd-88b6-2a0a083a0001',
        roleGuid:'c597e032-498b-4bbd-88b6-2a0a083a0002',
        orgLocationGuid:'c597e032-498b-4bbd-88b6-2a0a083a0003',
        membershipGuid:'c597e032-498b-4bbd-88b6-2a0a083a0004',
        expires:'2099-01-01T00:00:00Z'
    };
    let http:HttpClient, controller:HttpTestingController;
    beforeEach(()=>{
        TestBed.configureTestingModule({providers:[provideHttpClient(withInterceptors([localIdentityInterceptor])),provideHttpClientTesting()]});
        http=TestBed.inject(HttpClient);controller=TestBed.inject(HttpTestingController);
    });
    afterEach(()=>controller.verify());
    it('forwards Report requests unchanged (no synthetic report result)',()=>{
        const url=base+'/Report/SqlDatabase/FindAll';
        const data=[{guid:session.roleGuid}];
        http.get(url,{headers}).subscribe(result=>expect(result).toEqual(data));
        const request=controller.expectOne(url);expect(request.request.headers.get('Authorization')).toBe(headers.Authorization);
        request.flush(data);
    });
    it('routes login to the protected real host and exposes only the configured actual role',()=>{
        expect(isLocalIdentityToken(token)).toBeTrue();
        expect(isLocalIdentityToken('report-local-demo:demo-admin')).toBeFalse();
        http.post(base+'/Identity/User/Login',{username:'local-admin',password:'private-test-password'}).subscribe();
        const login=controller.expectOne(base+'/Report/LocalIdentity/Login');
        expect(login.request.method).toBe('POST');login.flush({key:token,userRole:101});
        http.get<any[]>(base+'/Identity/Role/FindAll',{headers}).subscribe(roles=>{
            expect(roles.length).toBe(1);expect(roles[0].guid).toBe(session.roleGuid);
        });
        controller.expectOne(base+'/Report/LocalIdentity/Session').flush(session);
    });
    it('exposes font administration only through the verified local session',()=>{
        http.get<any[]>(base+'/Identity/Menu/MenuBindUserMenu?SubPath=%2FReport',{headers}).subscribe(menu=>{
            expect(menu[0].items.some((item:any)=>item.routerLink==='/Report/CustomPrintFonts')).toBeTrue();
        });
        controller.expectOne(base+'/Report/LocalIdentity/Session').flush(session);
        http.post<boolean>(base+'/Identity/RoleAccess/CheckPagePermission',{menu:'/Report/CustomPrintFonts'},{headers})
            .subscribe(allowed=>expect(allowed).toBeTrue());
        controller.expectOne(base+'/Report/LocalIdentity/Session').flush(session);
    });
    it('does not send an Identity request or token to an external URL',()=>{
        http.get('https://example.com/Identity/Role/FindAll',{headers}).subscribe({next:()=>fail('must reject'),error:e=>expect(e.status).toBe(403)});
        controller.expectNone('https://example.com/Identity/Role/FindAll');
    });
    it('does not map demo memberships into the real database',()=>{
        http.get(base+'/Identity/Role/FindAll',{headers:{Authorization:'Bearer report-local-demo:demo-admin',UserRole:'101'}})
            .subscribe({next:()=>fail('must reject'),error:e=>expect(e.status).toBe(401)});
        controller.expectNone(base+'/Report/LocalIdentity/Session');
    });
});
