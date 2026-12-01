import { Routes } from '@angular/router';
import { authGuardGuard } from '../../../Shared/AuthGuard/auth-guard.guard';
import { StaticFunctions } from '../../../Shared/Services/StaticFunctions';
import { ReportComponent } from './Report.component';
import { CreateReportComponent } from './CreateReport/CreateReport.component';
import { ReportResultComponent } from './ReportResult/ReportResult.component';

export default [
    {path: '', component:ReportComponent , canActivate: [authGuardGuard], data: { animation: StaticFunctions.GetUUID() }},
    {path: 'Create', component:CreateReportComponent , canActivate: [authGuardGuard], data: { animation: StaticFunctions.GetUUID() }},
    {path: 'Change/:ReportGUID', component:CreateReportComponent , canActivate: [authGuardGuard], data: { animation: StaticFunctions.GetUUID() }},
    {path: 'Result/:ReportGUID', component:ReportResultComponent , canActivate: [authGuardGuard], data: { animation: StaticFunctions.GetUUID() }},

    { path: '**', redirectTo: '/notfound' }
] as Routes;
