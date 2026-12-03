// Synthetic fixtures. Public DTO shapes are from specifi.txt (OpenAPI 3.0).
// Internal membership keys and role GUIDs deliberately have separate meanings.
const guid = (n: number) => '00000000-0000-4000-8000-' + n.toString().padStart(12, '0');
const expiry = '2099-01-01T00:00:00Z';

export const demoRoles = [
    { guid: guid(101), name: 'مدیر گزارش‌ساز', pRoleGUID: null },
    { guid: guid(102), name: 'طراح گزارش', pRoleGUID: guid(101) },
    { guid: guid(103), name: 'مشاهده‌کننده گزارش', pRoleGUID: guid(102) },
    { guid: guid(104), name: 'کارشناس منابع انسانی', pRoleGUID: guid(102) },
    { guid: guid(105), name: 'کارشناس مالی', pRoleGUID: guid(102) },
    { guid: guid(106), name: 'کارشناس عملیات', pRoleGUID: guid(102) },
    { guid: guid(107), name: 'طراح بدون دسترسی', pRoleGUID: guid(102) }
];
export const demoOrganizations = [
    {guid: guid(401), name:'سازمان آزمایشی A', pOrgLocationGUID:null, address:null,tell:null,fax:null,email:null,url:null},
    {guid: guid(402), name:'سازمان آزمایشی B', pOrgLocationGUID:guid(401), address:null,tell:null,fax:null,email:null,url:null}
];
export const demoUsers = [
    { guid: guid(201), username: 'demo-admin', firstName: 'مدیر', lastName: 'آزمایشی', mobile:null,email:null },
    { guid: guid(202), username: 'demo-designer', firstName: 'طراح', lastName: 'آزمایشی', mobile:null,email:null },
    { guid: guid(203), username: 'demo-viewer', firstName: 'کاربر', lastName: 'آزمایشی', mobile:null,email:null },
    { guid: guid(204), username: 'demo-hr', firstName: 'منابع انسانی', lastName: 'آزمایشی', mobile:null,email:null },
    { guid: guid(205), username: 'demo-finance', firstName: 'مالی', lastName: 'آزمایشی', mobile:null,email:null },
    { guid: guid(206), username: 'demo-operations', firstName: 'عملیات', lastName: 'آزمایشی', mobile:null,email:null },
    { guid: guid(207), username: 'demo-restricted', firstName: 'طراح محدود', lastName: 'آزمایشی', mobile:null,email:null }
];
// gkey is internal to the fixture; UserRoleFindAllDTO does not expose it.
const memberships = [
    { guid:guid(501), userGUID:guid(201), roleGUID:guid(101), orgLocationGUID:guid(401), gkey:101, expireDate:expiry },
    { guid:guid(502), userGUID:guid(201), roleGUID:guid(102), orgLocationGUID:guid(401), gkey:102, expireDate:expiry },
    { guid:guid(503), userGUID:guid(201), roleGUID:guid(103), orgLocationGUID:guid(402), gkey:103, expireDate:expiry },
    { guid:guid(504), userGUID:guid(202), roleGUID:guid(102), orgLocationGUID:guid(401), gkey:20202, expireDate:expiry },
    { guid:guid(505), userGUID:guid(203), roleGUID:guid(103), orgLocationGUID:guid(402), gkey:20303, expireDate:expiry },
    ...[104,105,106,107].map((code,index)=>({guid:guid(506+index),userGUID:guid(201),roleGUID:guid(code),orgLocationGUID:guid(401),gkey:code,expireDate:expiry})),
    ...[104,105,106,107].map((code,index)=>({guid:guid(510+index),userGUID:guid(204+index),roleGUID:guid(code),orgLocationGUID:guid(401),gkey:(204+index)*100+4+index,expireDate:expiry}))
];
export const demoPassword = 'demo123';
export const demoTokenPrefix = 'report-local-demo:';
export type DemoUser = typeof demoUsers[number];
export function demoUserFromToken(token: string | null): DemoUser | undefined {
    return demoUsers.find(u => token === demoTokenPrefix + u.username);
}
export function demoMembership(user: DemoUser, requested: number) {
    const assigned = memberships.filter(m => m.userGUID === user.guid);
    return assigned.find(m => m.gkey === requested) ?? assigned[0];
}
export function demoRoleFor(user: DemoUser, requested: number): number {
    return demoMembership(user, requested).gkey;
}
export function demoRoleCode(user: DemoUser, requested: number): number {
    return Number(demoMembership(user, requested).roleGUID.slice(-12));
}
export function demoToken(user: DemoUser, role: number) {
    return { key: demoTokenPrefix + user.username, firstName: user.firstName, lastName: user.lastName,
        expireDate: new Date(Date.now() + 8 * 3600000).toISOString(), forceChangePassword: false,
        multiLogin: true, userRole: demoRoleFor(user, role) };
}
export function demoCurrentUserRoles(user: DemoUser) {
    return memberships.filter(m => m.userGUID === user.guid).map(m => ({
        name: demoRoles.find(r => r.guid === m.roleGUID)!.name, gkey: m.gkey,
        orgLocationName: demoOrganizations.find(o => o.guid === m.orgLocationGUID)!.name,
        organizationName: 'شرکت آزمایشی'
    }));
}
export function demoUserRoleList() {
    return memberships.map(({gkey,...dto}) => dto);
}
interface RoleTree { key:string; label:string; checked:boolean|null; data:Record<string,never>|null; children:RoleTree[]; leaf:boolean; expanded:boolean; selectable:boolean }
export function demoRoleTree(parent: string|null = null): RoleTree[] {
    return demoRoles.filter(r => r.pRoleGUID === parent).map(r => {
        const children = demoRoleTree(r.guid);
        return {key:r.guid,label:r.name,checked:null,data:null,children,leaf:!children.length,expanded:false,selectable:true};
    });
}
const menu = [
    { guid: guid(301), label: 'داشبورد', icon: 'pi pi-home', routerLink: '/Report/Dashboard', roles: [101, 102, 103, 104, 105, 106, 107] },
    { guid: guid(302), label: 'کاتالوگ‌ها و منابع داده', icon: 'pi pi-database', routerLink: '/Report/Databases', roles: [101] },
    { guid: guid(303), label: 'طراحی گزارش', icon: 'pi pi-file-edit', routerLink: '/Report/CreateReport', roles: [101, 102, 104, 105, 106, 107] },
    { guid: guid(306), label: 'دسته‌بندی گزارش‌ها', icon: 'pi pi-folder-open', routerLink: '/Report/ReportCategories', roles: [101] },
    { guid: guid(307), label: 'روابط منابع', icon: 'pi pi-sitemap', routerLink: '/Report/SourceRelations', roles: [101] },
    { guid: guid(305), label: 'دسترسی فیلدها', icon: 'pi pi-lock', routerLink: '/Report/FieldPermissions', roles: [101] },
    { guid: guid(304), label: 'گزارش‌ها', icon: 'pi pi-chart-bar', routerLink: '/Report/Reports', roles: [101, 102, 103, 104, 105, 106, 107] }
];
export function demoMenu(role: number) {
    return [{ guid: guid(300), label: 'گزارش‌ساز', icon: 'pi pi-folder', routerLink:null,
        items: menu.filter(m => m.roles.includes(role)).map(({ roles, ...m }) => ({...m,items:null})) }];
}
export function demoCanOpen(role: number, route: string): boolean {
    const p = route.toLowerCase().replace(/\/+$/, '');
    if (p === '/report/dashboard' || p === '/report/reports' || p.startsWith('/report/reports/result/')) return [101, 102, 103, 104, 105, 106, 107].includes(role);
    if (p === '/report/createreport' || p.startsWith('/report/createreport/') || p === '/report/reports/create' || p.startsWith('/report/reports/change/')) return [101, 102, 104, 105, 106, 107].includes(role);
    if (p === '/report/reportcategories' || p.startsWith('/report/reportcategories/')) return role === 101;
    if (p === '/report/sourcerelations') return role === 101;
    if (p === '/report/fieldpermissions') return role === 101;
    if (p === '/report/databases' || p.startsWith('/report/databases/')) return role === 101;
    return false;
}
