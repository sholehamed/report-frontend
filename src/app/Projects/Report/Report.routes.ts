import { Routes } from '@angular/router';
import { CreateReportComponent } from './create-report/create-report.component';
import { authGuardGuard } from '../../Shared/AuthGuard/auth-guard.guard';
import { StaticFunctions } from '../../Shared/Services/StaticFunctions';
import { SqlDatabaseComponent } from './SqlDatabase/SqlDatabase.component';
export default [
    {
        path: 'CreateReport', component: CreateReportComponent, canActivate: [authGuardGuard], data: { animation: StaticFunctions.GetUUID() }
    },
    {path:'CreateReport/:ReportGUID',component:CreateReportComponent,canActivate:[authGuardGuard],data:{animation:StaticFunctions.GetUUID()}},
    {     path: 'Databases', loadChildren: () => import('./SqlDatabase/SqlDatabase.routes') },
    {     path: 'Reports', loadChildren: () => import('./Report/Report.routes') },
    { path: 'Dashboard', loadChildren: () => import('./dashboard/dashboard.routes') },
    { path:'SourceRelations',canActivate:[authGuardGuard],loadComponent:()=>import('./source-relations/source-relations.component').then(m=>m.SourceRelationsComponent),data:{animation:StaticFunctions.GetUUID()}},
    { path: 'FieldPermissions', canActivate: [authGuardGuard], loadComponent: () => import('./field-permissions/field-permissions.component').then(m => m.FieldPermissionsComponent), data: { animation: StaticFunctions.GetUUID() } },
    { path: 'ReportCategories', loadChildren: () => import('./ReportCategory/ReportCategory.routes') },
    { path:'CustomPrintFonts',canActivate:[authGuardGuard],loadComponent:()=>import('./custom-print-fonts/custom-print-fonts.component').then(m=>m.CustomPrintFontsComponent),data:{animation:StaticFunctions.GetUUID()}},
    { path: '**', redirectTo: '/notfound' }
] as Routes;



