import { Routes } from '@angular/router';
import { authGuardGuard } from '../../../Shared/AuthGuard/auth-guard.guard';
import { StaticFunctions } from '../../../Shared/Services/StaticFunctions';
export default [
    {path:'',canActivate:[authGuardGuard],loadComponent:()=>import('./ReportCategory.component').then(m=>m.ReportCategoryComponent),data:{animation:StaticFunctions.GetUUID()}},
    {path:'Create',canActivate:[authGuardGuard],loadComponent:()=>import('./CreateReportCategory.component').then(m=>m.CreateReportCategoryComponent),data:{animation:StaticFunctions.GetUUID()}},
    {path:'Change/:CategoryGUID',canActivate:[authGuardGuard],loadComponent:()=>import('./CreateReportCategory.component').then(m=>m.CreateReportCategoryComponent),data:{animation:StaticFunctions.GetUUID()}}
] as Routes;
