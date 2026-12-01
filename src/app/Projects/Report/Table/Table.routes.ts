import { Routes } from '@angular/router';
import { authGuardGuard } from '../../../Shared/AuthGuard/auth-guard.guard';
import { StaticFunctions } from '../../../Shared/Services/StaticFunctions';
import { TableComponent } from './Table.component';
import { CreateTableComponent } from './CreateTable/CreateTable.component';

export default [
    {path: '', component:TableComponent , canActivate: [authGuardGuard], data: { animation: StaticFunctions.GetUUID() }},
    {path: 'Create', component:CreateTableComponent , canActivate: [authGuardGuard], data: { animation: StaticFunctions.GetUUID() }}, 
    {path: 'Change/:TableGUID', component:CreateTableComponent , canActivate: [authGuardGuard], data: { animation: StaticFunctions.GetUUID() }},
{path: ':TableGUID/Fields', loadChildren: () => import('../Field/Field.routes')},

    { path: '**', redirectTo: '/notfound' }
] as Routes;