import { Routes } from '@angular/router';
import { authGuardGuard } from '../../../Shared/AuthGuard/auth-guard.guard';
import { StaticFunctions } from '../../../Shared/Services/StaticFunctions';
import { FieldComponent } from './Field.component';
import { CreateFieldComponent } from './CreateField/CreateField.component';

export default [
    {path: '', component:FieldComponent , canActivate: [authGuardGuard], data: { animation: StaticFunctions.GetUUID() }},
    {path: 'Create', component:CreateFieldComponent , canActivate: [authGuardGuard], data: { animation: StaticFunctions.GetUUID() }}, 
    {path: 'Change/:FieldGUID', component:CreateFieldComponent , canActivate: [authGuardGuard], data: { animation: StaticFunctions.GetUUID() }},

    { path: '**', redirectTo: '/notfound' }
] as Routes;