export interface SourceField { guid: string; name: string; enName: string; fieldType?: string }
export interface SourceTable { guid: string; name: string; enName: string; schema: string; categoryGUID?: string; categoryGuid?: string }
export class PermissionDraft {
    private selections = new Map<string, Set<string>>();
    private saved = new Map<string, Set<string>>();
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
    loaded(role:string,catalog:string):boolean {return this.saved.has(this.key(role,catalog));}
    hydrate(role:string,catalog:string,ids:string[]):void {
        const key=this.key(role,catalog);
        this.saved.set(key,new Set(ids));
        this.selections.set(key,new Set(ids));
    }
    delta(role:string,catalog:string) {
        const baseline=this.saved.get(this.key(role,catalog))??new Set<string>();
        const current=this.selected(role,catalog);
        return {roleGuid:role,sqlDatabaseGuid:catalog,
            grantFieldGuids:[...current].filter(id=>!baseline.has(id)).sort(),
            revokeFieldGuids:[...baseline].filter(id=>!current.has(id)).sort()};
    }
    dirty(role:string,catalog:string):boolean {
        const changes=this.delta(role,catalog);
        return !!(changes.grantFieldGuids.length || changes.revokeFieldGuids.length);
    }
    reset(role:string,catalog:string):void {
        const key=this.key(role,catalog);
        this.selections.set(key,new Set(this.saved.get(key)??[]));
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
