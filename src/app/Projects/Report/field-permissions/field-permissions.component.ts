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
import { PermissionDraft, SourceField, SourceTable, categoryOf, matchesSearch } from './permission-draft';

@Component({
    selector: 'app-field-permissions',
    standalone: true,
    imports: [CommonModule, FormsModule, ButtonModule, PanelModule, InputTextModule],
    providers: [RoleClient, SqlDatabaseClient, FieldClient, ReportCategoryClient],
    templateUrl: './field-permissions.component.html'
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
    readonly fieldCache = new Map<string, SourceField[]>();
    readonly fieldLoading = new Set<string>();
    readonly fieldErrors = new Set<string>();
    private readonly catalogCache = new Map<string, SourceTable[]>();
    private catalogRequest = 0;

    constructor(private roleClient: RoleClient, private catalogClient: SqlDatabaseClient,
        private fieldClient: FieldClient, private categoryClient: ReportCategoryClient,
        private http: HttpClient, private messages: MessageService) {}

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
            if (this.catalogId) await this.loadCatalog();
        } catch { this.error = 'دریافت نقش‌ها یا کاتالوگ‌ها ناموفق بود. اتصال سرویس‌ها را بررسی کنید.'; }
        finally { this.loading = false; }
    }
    async loadCatalog(): Promise<void> {
        const id = this.catalogId;
        const request = ++this.catalogRequest;
        this.tables = [];
        this.expanded.clear();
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
            if (this.selectedOnly && !(this.fieldCache.get(table.guid) ?? []).some(f => this.chosen.has(f.guid))) continue;
            const items = result.get(group) ?? [];
            items.push(table); result.set(group, items);
        }
        return [...result].map(([id, tables]) => ({id, label: this.groupName(id), tables}));
    }
    get groupOptions(): string[] { return [...new Set(this.tables.map(categoryOf))]; }
    visibleFields(table: SourceTable): SourceField[] {
        return (this.fieldCache.get(table.guid) ?? []).filter(f =>
            (!this.selectedOnly || this.chosen.has(f.guid)) && matchesSearch(this.fieldSearch, f.name, f.enName, f.fieldType));
    }
    allFields(table: SourceTable): SourceField[] { return this.fieldCache.get(table.guid) ?? []; }
    allVisibleSelected(table: SourceTable): boolean { return this.visibleFields(table).every(f => this.chosen.has(f.guid)); }
    selectedCount(table: SourceTable): number { return this.allFields(table).filter(f => this.chosen.has(f.guid)).length; }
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
                const query = new FieldWithPaginationQuery({tableGUID: table.guid, pageNumber: page, pageSize: 200, sortBy: 'GUID', isDescending: false, filters: []});
                const result = await firstValueFrom(this.fieldClient.getFieldWithPagination(query));
                for (const item of result.data ?? []) if (item.guid) fields.push({guid:item.guid,name:item.name ?? '',enName:item.enName ?? '',fieldType:item.fieldType});
                if (!result.hasNextPage && page >= (result.totalPages ?? 1)) break;
                if (!(result.data?.length)) throw new Error('Incomplete field page');
                page++;
            }
            this.fieldCache.set(table.guid, fields);
        } catch { this.fieldErrors.add(table.guid); }
        finally { this.fieldLoading.delete(table.guid); }
    }
    retry(table: SourceTable): void { this.expanded.delete(table.guid); void this.toggleTable(table); }
    changeFields(fields: SourceField[], enabled: boolean): void {
        this.draft.toggle(this.roleId, this.catalogId, fields.map(f => f.guid), enabled);
    }
    clear(): void { this.draft.clear(this.roleId, this.catalogId); }
    download(): void {
        const data = this.draft.export(this.roleId, this.catalogId);
        const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], {type: 'application/json'}));
        const link = document.createElement('a'); link.href = url; link.download = 'field-permission-draft.json'; link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        this.messages.add({severity:'info',summary:'پیش‌نویس',detail:'فایل تنظیمات انتخابی دریافت شد. مجوزها هنوز در سرور ثبت نشده‌اند.'});
    }
}
