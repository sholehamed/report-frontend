import type { SqlSourceInfo, SourceColumn } from './source-metadata.service';
export interface ColumnDraft extends SourceColumn { label: string; selected: boolean; registered: boolean }
export function buildColumnDraft(info: SqlSourceInfo, previous: ColumnDraft[] = []): ColumnDraft[] {
    const registered = new Map((info.registeredFields ?? []).map(f=>[f.columnName,f]));
    const old = new Map(previous.map(f=>[f.columnName,f]));
    return info.columns.map(column=>{
        const existing = registered.get(column.columnName);
        const draft = old.get(column.columnName);
        return {...column,label:draft?.label ?? existing?.label ?? column.columnName,
            selected:!!existing || (draft?.selected ?? true),registered:!!existing};
    });
}
export function selectedPayload(rows: ColumnDraft[]) {
    return rows.filter(r=>r.selected).map(r=>({columnName:r.columnName,label:r.label.trim()}));
}
