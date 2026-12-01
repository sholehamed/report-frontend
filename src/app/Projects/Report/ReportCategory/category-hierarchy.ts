export interface CategoryItem {guid?:string;parentGuid?:string|null;title?:string;sortOrder?:number|null}
export function parentOptions(items:CategoryItem[], currentId?:string):CategoryItem[] {
    const parents=new Map(items.filter(x=>x.guid).map(x=>[x.guid!,x.parentGuid]));
    return items.filter(item=>{
        if (!item.guid) return false;
        let id:string|null|undefined=item.guid;
        const seen=new Set<string>();
        while(id){
            if(id===currentId || seen.has(id)) return false;
            seen.add(id);
            if(!parents.has(id))return false;
            id=parents.get(id);
        }
        return true;
    });
}
