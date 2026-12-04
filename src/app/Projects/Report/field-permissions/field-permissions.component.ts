import {DropdownOptionsPipe} from '../../../Shared/Components/dropdown/dropdown-options.pipe';
import {DropdownComponent} from '../../../Shared/Components/dropdown/dropdown.component';
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { PanelModule } from 'primeng/panel';
import { InputTextModule } from 'primeng/inputtext';
import { MessageService } from 'primeng/api';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { RoleClient, RoleFindAllDTO } from '../../../Services/api-client';
import { SqlDatabaseClient, SqlDatabaseFindAllDTO, FieldClient, FieldWithPaginationQuery, ReportCategoryClient, ReportCategoryFindAllDTO } from '../../../Services/Report-client';
import { environment } from '../../../../environments/environment';
import { PermissionScope, PermissionScopeService } from './permission-scope.service';
import { PermissionDraft, SourceField, SourceTable, categoryOf, matchesSearch } from './permission-draft';

@Component({
    selector: 'app-field-permissions',
    standalone: true,
    imports: [DropdownComponent,DropdownOptionsPipe,CommonModule, FormsModule, ButtonModule, PanelModule, InputTextModule],
    providers: [RoleClient, SqlDatabaseClient, FieldClient, ReportCategoryClient],
    templateUrl: './field-permissions.component.html',
    styleUrl: './field-permissions.component.scss'
})
export class FieldPermissionsComponent implements OnInit {
    roles: RoleFindAllDTO[] = [];
    catalogs: SqlDatabaseFindAllDTO[] = [];
    categories: ReportCategoryFindAllDTO[] = [];
    roleId = '';
    catalogId = '';
    categoryFilter = 'all';
    tableSearch = '';
    fieldSearch = '';
    selectedOnly = false;
    tables: SourceTable[] = [];
    loading = true;
    tableLoading = false;
    error = '';
    categoryWarning = false;
    categoriesMissing = false;
    readonly draft = new PermissionDraft();
    readonly expanded = new Set<string>();
    readonly collapsedGroups = new Set<string>();
    toggleGroup(id:string):void { if(this.collapsedGroups.has(id))this.collapsedGroups.delete(id);else this.collapsedGroups.add(id); }
    collapseAll():void { this.expanded.clear(); for(const group of this.groups)this.collapsedGroups.add(group.id); }
    expandGroups():void { this.collapsedGroups.clear(); }
    readonly fieldCache = new Map<string, SourceField[]>();
    readonly fieldLoading = new Set<string>();
    readonly fieldErrors = new Set<string>();
    private readonly catalogCache = new Map<string, SourceTable[]>();
    private catalogRequest = 0;
    private scopeRequest = 0;
    private readonly fieldTable = new Map<string,string>();
    permissionLoading = false;
    permissionError = '';
    saving = false;
    get canEdit():boolean {
        return !this.loading && !this.tableLoading && !this.permissionLoading && !this.saving && !this.permissionError
            && !!this.roleId && !!this.catalogId && this.draft.loaded(this.roleId,this.catalogId);
    }
    get dirty():boolean {return this.draft.dirty(this.roleId,this.catalogId);}
    get pendingCount():number {
        const change=this.draft.delta(this.roleId,this.catalogId);
        return change.grantFieldGuids.length+change.revokeFieldGuids.length;
    }
    private hydrate(scope:PermissionScope):void {
        for(const grant of scope.grants)this.fieldTable.set(grant.fieldGuid,grant.tableGuid);
        this.draft.hydrate(scope.roleGuid,scope.sqlDatabaseGuid,scope.grants.map(g=>g.fieldGuid));
    }
    async loadPermissions(force=false):Promise<void>{
        const role=this.roleId,catalog=this.catalogId,version=++this.scopeRequest;
        this.permissionError='';this.permissionLoading=false;
        if(!role||!catalog)return;
        if(!force && this.draft.loaded(role,catalog) && this.draft.dirty(role,catalog))return;
        this.permissionLoading=true;
        try{
            const scope=await firstValueFrom(this.permissionService.read(role,catalog));
            if(version!==this.scopeRequest)return;
            if(scope.roleGuid.toLowerCase()!==role.toLowerCase()||scope.sqlDatabaseGuid.toLowerCase()!==catalog.toLowerCase())
                throw new Error('Unexpected permission scope');
            this.hydrate({...scope,roleGuid:role,sqlDatabaseGuid:catalog});
        }catch{
            if(version===this.scopeRequest)this.permissionError='دریافت مجوزهای ثبت‌شده ناموفق بود. وضعیت جدول Permission را بررسی کنید.';
        }finally{if(version===this.scopeRequest)this.permissionLoading=false;}
    }
    onCatalogChange():void{void Promise.all([this.loadCatalog(),this.loadPermissions()]);}
    async save():Promise<void>{
        if(!this.canEdit || !this.dirty)return;
        const role=this.roleId,catalog=this.catalogId;
        const change=this.draft.delta(role,catalog);
        this.saving=true;
        try{
            const scope=await firstValueFrom(this.permissionService.change(change));
            if(scope.roleGuid.toLowerCase()!==role.toLowerCase()||scope.sqlDatabaseGuid.toLowerCase()!==catalog.toLowerCase())
                throw new Error('Unexpected permission scope');
            this.hydrate({...scope,roleGuid:role,sqlDatabaseGuid:catalog});
            this.messages.add({severity:'success',summary:'ذخیره شد',detail:'دسترسی فیلدهای نقش ثبت شد.'});
        }catch{
            this.messages.add({severity:'error',summary:'خطای ذخیره',detail:'ذخیره ناموفق بود. تغییرات انتخابی حفظ شده‌اند.'});
        }finally{this.saving=false;}
    }

    constructor(private roleClient: RoleClient, private catalogClient: SqlDatabaseClient,
        private fieldClient: FieldClient, private categoryClient: ReportCategoryClient,
        private http: HttpClient, private messages: MessageService, private permissionService: PermissionScopeService) {}

    async ngOnInit(): Promise<void> {
        try {
            [this.roles, this.catalogs] = await Promise.all([
                firstValueFrom(this.roleClient.roleFindAll()),
                firstValueFrom(this.catalogClient.sqlDatabaseFindAll())
            ]);
            this.roleId = this.roles[0]?.guid ?? '';
            this.catalogId = this.catalogs[0]?.guid ?? '';
            // Group metadata is optional on older deployed report servers.
            try { this.categories = await firstValueFrom(this.categoryClient.reportCategoryFindAll()); }
            catch { this.categoryWarning = true; }
            if (this.catalogId) await Promise.all([this.loadCatalog(),this.loadPermissions()]);
        } catch { this.error = 'دریافت نقش‌ها یا کاتالوگ‌ها ناموفق بود. اتصال سرویس‌ها را بررسی کنید.'; }
        finally { this.loading = false; }
    }
    async loadCatalog(): Promise<void> {
        const id = this.catalogId;
        const request = ++this.catalogRequest;
        this.tables = [];
        this.expanded.clear();
        this.collapsedGroups.clear();
        this.categoryFilter = 'all';
        this.error = '';
        this.tableLoading = true;
        try {
            let tables = this.catalogCache.get(id);
            if (!tables && id) {
                // Additive CategoryGUID is not yet in the generated NSwag client.
                tables = await firstValueFrom(this.http.get<SourceTable[]>(environment.devUrl + '/Report/Table/FindAll/' + encodeURIComponent(id)));
                this.catalogCache.set(id, tables);
            }
            if (request !== this.catalogRequest) return;
            this.tables = tables ?? [];
            this.categoriesMissing = this.tables.some(t => t.categoryGUID === undefined && t.categoryGuid === undefined);
        } catch { if (request === this.catalogRequest) this.error = 'دریافت جدول‌های کاتالوگ ناموفق بود.'; }
        finally { if (request === this.catalogRequest) this.tableLoading = false; }
    }
    get chosen(): ReadonlySet<string> { return this.draft.selected(this.roleId, this.catalogId); }
    groupName(id: string): string {
        return id ? (this.categories.find(c => c.guid === id)?.title ?? 'گروه بدون عنوان') : 'بدون گروه';
    }
    get groups(): {id: string; label: string; tables: SourceTable[]}[] {
        const result = new Map<string, SourceTable[]>();
        for (const table of this.tables) {
            const group = categoryOf(table);
            if (this.categoryFilter !== 'all' && this.categoryFilter !== group) continue;
            if (!matchesSearch(this.tableSearch, table.name, table.enName, table.schema, this.groupName(group))) continue;
            if (this.selectedOnly && this.selectedCount(table) === 0) continue;
            const items = result.get(group) ?? [];
            items.push(table); result.set(group, items);
        }
        return [...result].map(([id, tables]) => ({id, label: this.groupName(id), tables: tables.sort((a,b)=>a.name.localeCompare(b.name,'fa') || a.enName.localeCompare(b.enName))})).sort((a,b)=>a.label.localeCompare(b.label,'fa'));
    }
    get groupDropdownOptions(){return [{value:'all',label:'همه گروه‌ها'},...this.groupOptions.map(g=>({value:g,label:this.groupName(g)}))];}
    get groupOptions(): string[] { return [...new Set(this.tables.map(categoryOf))]; }
    visibleFields(table: SourceTable): SourceField[] {
        return (this.fieldCache.get(table.guid) ?? []).filter(f =>
            (!this.selectedOnly || this.chosen.has(f.guid)) && matchesSearch(this.fieldSearch, f.name, f.enName, f.fieldType));
    }
    allFields(table: SourceTable): SourceField[] { return this.fieldCache.get(table.guid) ?? []; }
    allVisibleSelected(table: SourceTable): boolean { const fields=this.visibleFields(table); return fields.length>0 && fields.every(f => this.chosen.has(f.guid)); }
    someVisibleSelected(table:SourceTable):boolean { const fields=this.visibleFields(table); const count=fields.filter(f=>this.chosen.has(f.guid)).length; return count>0 && count<fields.length; }
    selectedCount(table: SourceTable): number { let count=0;for(const id of this.chosen)if(this.fieldTable.get(id)===table.guid)count++;return count; }
    async toggleTable(table: SourceTable): Promise<void> {
        if (this.expanded.has(table.guid)) { this.expanded.delete(table.guid); return; }
        this.expanded.add(table.guid);
        if (this.fieldCache.has(table.guid) || this.fieldLoading.has(table.guid)) return;
        this.fieldLoading.add(table.guid); this.fieldErrors.delete(table.guid);
        try {
            const fields: SourceField[] = [];
            let page = 1;
            // Scoped, paginated API; no request for fields of unrelated tables.
            while (true) {
                const query = new FieldWithPaginationQuery();
                // NSwag derived-class constructors may lose child properties under ES2022.
                query.tableGUID = table.guid;
                query.pageNumber = page;
                query.pageSize = 200;
                query.sortBy = 'GUID';
                query.isDescending = false;
                query.filters = [];
                const result = await firstValueFrom(this.fieldClient.getFieldWithPagination(query));
                if (!Array.isArray(result.data)) throw new Error('Invalid field page response');
                for (const item of result.data) {
                    if (!item.guid) throw new Error('Missing field GUID in response');
                    fields.push({guid:item.guid,name:item.name ?? '',enName:item.enName ?? '',fieldType:item.fieldType});
                }
                if (!result.hasNextPage && page >= (result.totalPages ?? 1)) break;
                if (!(result.data?.length)) throw new Error('Incomplete field page');
                page++;
            }
            for(const field of fields)this.fieldTable.set(field.guid,table.guid);
            this.fieldCache.set(table.guid, fields.sort((a,b)=>a.name.localeCompare(b.name,'fa') || a.enName.localeCompare(b.enName)));
        } catch { this.fieldErrors.add(table.guid); }
        finally { this.fieldLoading.delete(table.guid); }
    }
    retry(table: SourceTable): void { this.fieldCache.delete(table.guid); this.expanded.delete(table.guid); void this.toggleTable(table); }
    changeFields(fields: SourceField[], enabled: boolean): void {
        if(this.canEdit)this.draft.toggle(this.roleId, this.catalogId, fields.map(f => f.guid), enabled);
    }
    reset():void {
        if(this.canEdit)this.draft.reset(this.roleId,this.catalogId);
    }

}
