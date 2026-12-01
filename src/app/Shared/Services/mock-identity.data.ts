// Synthetic identities only. Never use this fixture as a production identity provider.
const guid = (n: number) => '00000000-0000-4000-8000-' + n.toString().padStart(12, '0');

export const demoRoles = [
    { guid: guid(101), name: 'مدیر گزارش‌ساز', gkey: 101, pRoleGUID: null, orgLocationName: 'سازمان آزمایشی A', organizationName: 'سازمان آزمایشی A' },
    { guid: guid(102), name: 'طراح گزارش', gkey: 102, pRoleGUID: null, orgLocationName: 'سازمان آزمایشی A', organizationName: 'سازمان آزمایشی A' },
    { guid: guid(103), name: 'مشاهده‌کننده گزارش', gkey: 103, pRoleGUID: null, orgLocationName: 'سازمان آزمایشی B', organizationName: 'سازمان آزمایشی B' }
];

export const demoUsers = [
    { guid: guid(201), username: 'demo-admin', firstName: 'مدیر', lastName: 'آزمایشی', roles: [101, 102, 103] },
    { guid: guid(202), username: 'demo-designer', firstName: 'طراح', lastName: 'آزمایشی', roles: [102] },
    { guid: guid(203), username: 'demo-viewer', firstName: 'کاربر', lastName: 'آزمایشی', roles: [103] }
];
export const demoPassword = 'demo123';
export const demoTokenPrefix = 'report-local-demo:';
export type DemoUser = typeof demoUsers[number];
export function demoUserFromToken(token: string | null): DemoUser | undefined {
    return demoUsers.find(u => token === demoTokenPrefix + u.username);
}
export function demoRoleFor(user: DemoUser, requested: number): number {
    return user.roles.includes(requested) ? requested : user.roles[0];
}
export function demoToken(user: DemoUser, role: number) {
    return { key: demoTokenPrefix + user.username, firstName: user.firstName, lastName: user.lastName,
        expireDate: new Date(Date.now() + 8 * 3600000).toISOString(), forceChangePassword: false,
        userRole: demoRoleFor(user, role) };
}
const menu = [
    { guid: guid(301), label: 'داشبورد', icon: 'pi pi-home', routerLink: '/Report/Dashboard', roles: [101, 102, 103] },
    { guid: guid(302), label: 'کاتالوگ‌ها و منابع داده', icon: 'pi pi-database', routerLink: '/Report/Databases', roles: [101] },
    { guid: guid(303), label: 'طراحی گزارش', icon: 'pi pi-file-edit', routerLink: '/Report/CreateReport', roles: [101, 102] },
    { guid: guid(305), label: 'دسترسی فیلدها', icon: 'pi pi-lock', routerLink: '/Report/FieldPermissions', roles: [101] },
    { guid: guid(304), label: 'گزارش‌ها', icon: 'pi pi-chart-bar', routerLink: '/Report/Reports', roles: [101, 102, 103] }
];
export function demoMenu(role: number) {
    return [{ guid: guid(300), label: 'گزارش‌ساز', icon: 'pi pi-folder', items: menu.filter(m => m.roles.includes(role)).map(({ roles, ...m }) => m) }];
}
export function demoCanOpen(role: number, route: string): boolean {
    const p = route.toLowerCase().replace(/\/+$/, '');
    if (p === '/report/dashboard' || p === '/report/reports' || p.startsWith('/report/reports/result/')) return [101, 102, 103].includes(role);
    if (p === '/report/createreport' || p === '/report/reports/create' || p.startsWith('/report/reports/change/')) return [101, 102].includes(role);
    if (p === '/report/fieldpermissions') return role === 101;
    if (p === '/report/databases' || p.startsWith('/report/databases/')) return role === 101;
    return false;
}
