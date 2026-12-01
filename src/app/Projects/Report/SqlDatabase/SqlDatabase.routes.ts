import { Routes } from '@angular/router';
import { authGuardGuard } from '../../../Shared/AuthGuard/auth-guard.guard';
import { StaticFunctions } from '../../../Shared/Services/StaticFunctions';
import { SqlDatabaseComponent } from './SqlDatabase.component';
import { CreateSqlDatabaseComponent } from './CreateSqlDatabase/CreateSqlDatabase.component';

export default [
    {path: '', component:SqlDatabaseComponent , canActivate: [authGuardGuard], data: { animation: StaticFunctions.GetUUID() }},
    {path: 'Create', component:CreateSqlDatabaseComponent , canActivate: [authGuardGuard], data: { animation: StaticFunctions.GetUUID() }}, 
    {path: 'Change/:SqlDatabaseGUID', component:CreateSqlDatabaseComponent , canActivate: [authGuardGuard], data: { animation: StaticFunctions.GetUUID() }},
{path: ':SqlDatabaseGUID/Tables', loadChildren: () => import('../Table/Table.routes')},

    { path: '**', redirectTo: '/notfound' }
] as Routes;