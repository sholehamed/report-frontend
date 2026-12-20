/// <reference types="jasmine" />
import { HttpClient, HttpInterceptorFn, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { API_BASE_URL, MenuClient, RoleClient, UserClient, UserLoginCommand, UserRoleClient } from '../../Services/api-client';
import { mockIdentityInterceptor } from './mock-identity.interceptor';
import { demoCanOpen, demoRoleCode, demoRoleFor, demoUsers } from './mock-identity.data';

// Reproduce the production header boundary for isolated transport tests.
const testHeaders: HttpInterceptorFn = (req,next) => next(req.clone({setHeaders:{
    Authorization:'Bearer '+sessionStorage.getItem('Token'), UserRole:sessionStorage.getItem('UserRole') ?? ''
}}));
describe('Local mock Identity', () => {
    const base = 'http://127.0.0.1:1002';
    let http: HttpClient;
    beforeEach(() => {
        sessionStorage.removeItem('Token');
        sessionStorage.removeItem('UserRole');
        TestBed.configureTestingModule({providers: [
            provideHttpClient(withInterceptors([testHeaders,mockIdentityInterceptor])), provideHttpClientTesting(),
            {provide: API_BASE_URL, useValue: base}, UserClient, MenuClient, RoleClient, UserRoleClient
        ]});
        http = TestBed.inject(HttpClient);
    });
    afterEach(() => {
        TestBed.inject(HttpTestingController).verify();
        sessionStorage.removeItem('Token');
        sessionStorage.removeItem('UserRole');
    });
    async function login(username = 'demo-admin') {
        const command = new UserLoginCommand();
        command.username = username;
        command.password = 'demo123';
        const token = await firstValueFrom(TestBed.inject(UserClient).login(command));
        sessionStorage.setItem('Token', token.key!);
        sessionStorage.setItem('UserRole', String(token.userRole));
        return token;
    }
    it('logs in through generated NSwag client and returns roles and menu', async () => {
        const token = await login();
        expect(token.userRole).toBe(101);
        expect(token.multiLogin).toBeTrue();
        const roles = await firstValueFrom(TestBed.inject(UserRoleClient).getCurrentUserRoles());
        expect(roles.map(r => r.gkey)).toEqual([101, 102, 103, 104, 105, 106, 107]);
        const menu = await firstValueFrom(TestBed.inject(MenuClient).menuBindUserMenu('/Report'));
        expect(menu[0].items?.length).toBe(7);
        expect(menu[0].items?.some(m=>m.routerLink==='/Report/SourceRelations')).toBeTrue();
        expect(menu[0].items?.some(m=>m.routerLink==='/Report/ReportCategories')).toBeTrue();
        expect(demoCanOpen(101,'/Report/ReportCategories/Change/:CategoryGUID')).toBeTrue();
        expect(demoCanOpen(103,'/Report/ReportCategories')).toBeFalse();
        const catalog = await firstValueFrom(TestBed.inject(RoleClient).roleFindAll());
        expect(catalog.length).toBe(7);
        expect(catalog[0].guid).toBe('00000000-0000-4000-8000-000000000101');
    });
    it('changes menu and page access when admin selects viewer', async () => {
        await login();
        sessionStorage.setItem('UserRole', '103');
        const menu = await firstValueFrom(TestBed.inject(MenuClient).menuBindUserMenu('/Report'));
        expect(menu[0].items?.map(m => m.routerLink)).toEqual(['/Report/Dashboard','/Report/Reports']);
        expect(await firstValueFrom(http.post<boolean>(base+'/Identity/RoleAccess/CheckPagePermission',{menu:'/Report/Databases'}))).toBeFalse();
        expect(await firstValueFrom(http.post<boolean>(base+'/Identity/RoleAccess/CheckPagePermission',{menu:'/Report/Reports/Result/:ReportGUID'}))).toBeTrue();
    });
    it('does not allow a viewer to select an unassigned role', async () => {
        // This is an authorization-boundary test, not an NSwag Blob decoding
        // test (covered above). Use the JSON transport to avoid an asynchronous
        // FileReader dependency when the whole browser suite is running.
        const token = await firstValueFrom(http.post<{key:string;userRole:number}>(base+'/Identity/User/Login',{
            username:'demo-viewer',password:'demo123'
        }));
        expect(token.userRole).toBe(20303);
        sessionStorage.setItem('Token',token.key);
        sessionStorage.setItem('UserRole','101');
        expect(demoRoleFor(demoUsers[2],101)).toBe(20303);
        expect(demoRoleCode(demoUsers[2],101)).toBe(103);
        expect(demoCanOpen(103,'/Report/CreateReport')).toBeFalse();
        const menu = await firstValueFrom(http.get<{items:{routerLink:string}[]}[]>(base+'/Identity/Menu/MenuBindUserMenu?SubPath=/Report'));
        expect(menu[0].items.map(item=>item.routerLink)).toEqual(['/Report/Dashboard','/Report/Reports']);
        expect(await firstValueFrom(http.post<boolean>(base+'/Identity/RoleAccess/CheckPagePermission',{
            menu:'/Report/CreateReport'
        }))).toBeFalse();
    });
    it('keeps the raw Swagger response DTOs separate from internal fixture metadata', async () => {
        await login();
        const roles = await firstValueFrom(http.get<Record<string,unknown>[]>(base+'/Identity/Role/FindAll'));
        expect(Object.keys(roles[0]).sort()).toEqual(['guid','name','pRoleGUID'].sort());
        const memberships = await firstValueFrom(http.get<Record<string,unknown>[]>(base+'/Identity/UserRole/FindAll'));
        expect(Object.keys(memberships[0]).sort()).toEqual(['userGUID','roleGUID','orgLocationGUID','expireDate','guid'].sort());
        const current = await firstValueFrom(http.get<Record<string,unknown>[]>(base+'/Identity/UserRole/GetCurrentUserRoles'));
        expect(Object.keys(current[0]).sort()).toEqual(['name','gkey','orgLocationName','organizationName'].sort());
        const tree = await firstValueFrom(TestBed.inject(RoleClient).roleFindAllTree());
        expect(tree[0].children?.[0].key).toBe(roles[1]['guid'] as string);
        const token = await firstValueFrom(http.get<Record<string,unknown>>(base+'/Identity/User/RefreshToken'));
        expect(Object.keys(token).sort()).toEqual(['key','firstName','lastName','expireDate','forceChangePassword','multiLogin','userRole'].sort());
        const menu = await firstValueFrom(http.get<Record<string,unknown>[]>(base+'/Identity/Menu/MenuBindUserMenu?SubPath=/Report'));
        expect(Object.keys(menu[0]).sort()).toEqual(['guid','label','icon','routerLink','items'].sort());
        expect(menu[0]['routerLink']).toBeNull();
        await expectAsync(firstValueFrom(http.get(base+'/Identity/Menu/MenuBindUserMenu'))).toBeRejected();
        const command = new UserLoginCommand({username:'demo-admin',password:'demo123',otpCode:null});
        expect(command.toJSON()['otpCode']).toBeNull();
    });
    it('maps the four new accounts to matching backend role fixtures', async () => {
        const scenarios = [
            ['demo-hr',20404,104], ['demo-finance',20505,105],
            ['demo-operations',20606,106], ['demo-restricted',20707,107]
        ] as const;
        for (const [username,gkey,role] of scenarios) {
            const token=await login(username);
            expect(token.userRole).toBe(gkey);
            const user=demoUsers.find(u=>u.username===username)!;
            expect(demoRoleCode(user,gkey)).toBe(role);
            const list=await firstValueFrom(TestBed.inject(RoleClient).roleFindAll());
            expect(list.some(r=>r.guid==='00000000-0000-4000-8000-'+String(role).padStart(12,'0'))).toBeTrue();
            expect(demoCanOpen(role,'/Report/CreateReport')).toBeTrue();
            expect(demoCanOpen(role,'/Report/FieldPermissions')).toBeFalse();
        }
    });
    it('rejects incorrect credentials, unknown endpoints and external requests', async () => {
        await expectAsync(firstValueFrom(http.post(base+'/Identity/User/Login',{username:'demo-admin',password:'wrong'}))).toBeRejected();
        await login();
        await expectAsync(firstValueFrom(http.get(base+'/Identity/Unknown'))).toBeRejected();
        await expectAsync(firstValueFrom(http.get('https://example.invalid/Identity/Role/FindAll'))).toBeRejected();
    });
});
