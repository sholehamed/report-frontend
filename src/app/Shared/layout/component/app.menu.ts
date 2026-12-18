import { MenuItem } from 'primeng/api';

import { AuthService } from './../../Services/AuthService';
import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';

import { AppMenuitem } from './app.menuitem';
import { FormsModule } from '@angular/forms';
import { MenuClient, UserRoleClient, UserRoleGetCurrentUserRolesDTO } from './../../../Services/api-client';
import { localIdentityEnabled } from '../../../../environments/local-identity';
import { mockIdentityEnabled } from '../../../../environments/mock-identity';
import { Router } from '@angular/router';
import { InputTextModule } from 'primeng/inputtext';
import { DropdownComponent } from "../../Components/dropdown/dropdown.component";
import { environment } from '../../../../environments/environment';

@Component({
    selector: 'app-menu',
    standalone: true,
    providers: [MenuClient, UserRoleClient],
    imports: [CommonModule, AppMenuitem, RouterModule, FormsModule, InputTextModule, FormsModule],
    template: `
        @if (mockMode) {
            <div class="p-2 mb-2 rounded border border-orange-400 text-sm">{{localMode ? "دیتابیس واقعی — هویت محلی" : "محیط آزمایشی"}}</div>
            <label for="mock-role" class="block mb-1">نقش جاری</label>
            <select id="mock-role" class="w-full p-inputtext" [ngModel]="UserRole" (ngModelChange)="SetUserRole($event)">
                @for (role of demoUserRoles; track role.gkey) {
                    <option [ngValue]="role.gkey">{{ role.name }}</option>
                }
            </select>
        }
       <br>
        
        <div class="search-container">
            <input pInputText type="text" [(ngModel)]="searchQuery" placeholder="جستجو..." (ngModelChange)="onSearchChange()" />
        </div>
        <br>
        <ul class="layout-menu">
            <ng-container *ngFor="let item of filteredModel; let i = index">
                <li app-menuitem  *ngIf="!item.separator" [item]="item" [index]="i" [root]="true" [expanded]="expanded"></li>
                <li *ngIf="item.separator" class="menu-separator"></li>
            </ng-container>
        </ul>
    `
})
export class AppMenu {
    expanded: boolean = false;
    searchQuery: string = '';
    model: MenuItem[] = [];
    originalModel: string = "[]";


    get filteredModel() {

        return this.filterMenuItems(this.model, this.searchQuery);
    }

    readonly mockMode = mockIdentityEnabled;
    readonly localMode = localIdentityEnabled;
    demoUserRoles: UserRoleGetCurrentUserRolesDTO[] = [];
    UserRole: number;
    constructor(private MenuClient: MenuClient, private AuthService: AuthService, private UserRoleClient: UserRoleClient, private router: Router) {
        this.UserRole = AuthService.GetUserRole();
        if (this.mockMode) this.UserRoleClient.getCurrentUserRoles().subscribe(roles => this.demoUserRoles = roles);
        this.loadMenu();
    }

    SetUserRole(UserRole: any) {

        if(UserRole!=null){
            this.AuthService.SetUserRole(UserRole);
            this.UserRole = Number(UserRole);
            this.loadMenu();
            if (this.mockMode) this.router.navigate(['/Report/Dashboard']);
        }
      
    }

    ngOnInit() {

    }

    loadMenu() {
       
        this.MenuClient.menuBindUserMenu(environment.SubPath).subscribe(data => {
       
            
            const normalize = (items: MenuItem[]): MenuItem[] => items.map(item => ({ ...item,
                routerLink: typeof item.routerLink === 'string' ? [item.routerLink] : item.routerLink,
                items: item.items ? normalize(item.items) : undefined }));
            this.model = normalize(data);
            this.originalModel = JSON.stringify(this.model);
            
        });

    }

    filterMenuItems(items: MenuItem[], query: string): MenuItem[] {
        if (!query) {
            return items;
        }

        return items
            .map(item => {
                const matches = item.label?.toLowerCase().includes(query.toLowerCase());
                if (item.items && item.items.length > 0) {
                    item.items = this.filterMenuItems(item.items, query);
                }
                if (matches || (item.items && item.items.length > 0)) {
                    return item;
                }

                return null;
            })
            .filter(item => item !== null);
    }

    onSearchChange() {
        this.model = JSON.parse(this.originalModel);
        if (!this.searchQuery) {
            this.expanded = false;

        } else {
            this.expanded = true;
        }
    }
}
