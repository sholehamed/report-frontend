export interface SourceField { guid: string; name: string; enName: string; fieldType?: string }
export interface SourceTable { guid: string; name: string; enName: string; schema: string; categoryGUID?: string; categoryGuid?: string }
export class PermissionDraft {
    private selections = new Map<string, Set<string>>();
    private key(role: string, catalog: string): string { return role + ':' + catalog; }
    selected(role: string, catalog: string): ReadonlySet<string> {
        return this.selections.get(this.key(role, catalog)) ?? new Set<string>();
    }
    toggle(role: string, catalog: string, ids: string[], enabled: boolean): void {
        if (!role || !catalog) return;
        const next = new Set(this.selected(role, catalog));
        for (const id of ids) { if (enabled) next.add(id); else next.delete(id); }
        this.selections.set(this.key(role, catalog), next);
    }
    clear(role: string, catalog: string): void { this.selections.delete(this.key(role, catalog)); }
    export(role: string, catalog: string) {
        return { roleGuid: role, sqlDatabaseGuid: catalog, fieldGuids: [...this.selected(role, catalog)].sort() };
    }
}
export function matchesSearch(search: string, ...values: (string | undefined)[]): boolean {
    const term = search.trim().toLocaleLowerCase();
    return !term || values.some(v => (v ?? '').toLocaleLowerCase().includes(term));
}
export function categoryOf(table: SourceTable): string {
    const id = table.categoryGUID ?? table.categoryGuid;
    return id && id !== '00000000-0000-0000-0000-000000000000' ? id : '';
}
