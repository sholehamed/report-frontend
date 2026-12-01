import { Routes } from '@angular/router';
import { DashboardComponent } from './dashboard.component';
import { authGuardGuard } from '../../../Shared/AuthGuard/auth-guard.guard';
import { StaticFunctions } from '../../../Shared/Services/StaticFunctions';
import { TestComponent } from '../create-report/test/test.component';


export default [
    { path: '', component: DashboardComponent, canActivate: [authGuardGuard],data: { animation: StaticFunctions.GetUUID() } },


    { path: '**', redirectTo: '/notfound' }
] as Routes;
