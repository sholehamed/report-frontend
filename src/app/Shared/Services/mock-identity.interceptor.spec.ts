/// <reference types="jasmine" />
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { API_BASE_URL, MenuClient, RoleClient, UserClient, UserLoginCommand, UserRoleClient } from '../../Services/api-client';
import { mockIdentityInterceptor } from './mock-identity.interceptor';
import { demoCanOpen, demoRoleFor, demoUsers } from './mock-identity.data';

describe('Local mock Identity', () => {
    const base = 'http://127.0.0.1:1002';
    let http: HttpClient;
    beforeEach(() => {
        sessionStorage.removeItem('Token');
        sessionStorage.removeItem('UserRole');
        TestBed.configureTestingModule({providers: [
            provideHttpClient(withInterceptors([mockIdentityInterceptor])), provideHttpClientTesting(),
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
        const roles = await firstValueFrom(TestBed.inject(UserRoleClient).getCurrentUserRoles());
        expect(roles.map(r => r.gkey)).toEqual([101, 102, 103]);
        const menu = await firstValueFrom(TestBed.inject(MenuClient).menuBindUserMenu('/Report'));
        expect(menu[0].items?.length).toBe(4);
        const catalog = await firstValueFrom(TestBed.inject(RoleClient).roleFindAll());
        expect(catalog.length).toBe(3);
        expect(catalog[0].guid).toBe('00000000-0000-4000-8000-000000000101');
    });
    it('changes menu and page access when admin selects viewer', async () => {
        await login();
        sessionStorage.setItem('UserRole', '103');
        const menu = await firstValueFrom(TestBed.inject(MenuClient).menuBindUserMenu('/Report'));
        expect(menu[0].items?.map(m => m.routerLink)).toEqual(['/Report/Dashboard','/Report/Reports']);
        expect(await firstValueFrom(http.post<boolean>(base+'/Identity/RoleAccess/CheckPagePermission',{Menu:'/Report/Databases'}))).toBeFalse();
        expect(await firstValueFrom(http.post<boolean>(base+'/Identity/RoleAccess/CheckPagePermission',{Menu:'/Report/Reports/Result/:ReportGUID'}))).toBeTrue();
    });
    it('does not allow a viewer to select an unassigned role', async () => {
        await login('demo-viewer');
        sessionStorage.setItem('UserRole','101');
        expect(demoRoleFor(demoUsers[2],101)).toBe(103);
        expect(demoCanOpen(103,'/Report/CreateReport')).toBeFalse();
        const menu = await firstValueFrom(TestBed.inject(MenuClient).menuBindUserMenu('/Report'));
        expect(menu[0].items?.length).toBe(2);
    });
    it('rejects incorrect credentials, unknown endpoints and external requests', async () => {
        await expectAsync(firstValueFrom(http.post(base+'/Identity/User/Login',{username:'demo-admin',password:'wrong'}))).toBeRejected();
        await login();
        await expectAsync(firstValueFrom(http.get(base+'/Identity/Unknown'))).toBeRejected();
        await expectAsync(firstValueFrom(http.get('https://example.invalid/Identity/Role/FindAll'))).toBeRejected();
    });
});
