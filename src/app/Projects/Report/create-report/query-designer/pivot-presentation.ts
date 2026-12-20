// Presentation only: use raw tuple prefixes, never formatted labels, for
// merging. Short subtotal keys and grand totals must remain separate.
export type PivotKey=readonly (string|null)[];
export function pivotKeyLabel(value:string|null):string{
 return value===null?'بدون مقدار':value===''?'(متن خالی)':value;
}
export function pivotAxisSpans(keys:readonly (PivotKey|null)[],depth:number):number[][]{
 const spans=keys.map(()=>Array<number>(depth).fill(1));
 for(let level=0;level<depth;level++){
  for(let start=0;start<keys.length;){
   const key=keys[start];
   let end=start+1;
   if(key?.length===depth){
    while(end<keys.length){
     const next=keys[end];
     if(next?.length!==depth||!key.slice(0,level+1).every((v,i)=>v===next[i]))break;
     end++;
    }
   }
   spans[start][level]=end-start;
   for(let i=start+1;i<end;i++)spans[i][level]=0;
   start=end;
  }
 }
 return spans;
}
export interface PivotHeaderCell{label:string;start:number;colspan:number;rowspan:number}
export function pivotHeaderRows(keys:readonly (PivotKey|null)[],depth:number,measures:readonly string[],showMeasures=measures.length>1):PivotHeaderCell[][]{
 const count=measures.length;
 const rows=Array.from({length:depth+(showMeasures?1:0)},()=>[] as PivotHeaderCell[]);
 const spans=pivotAxisSpans(keys,depth);
 for(let i=0;i<keys.length;i++){
  const key=keys[i];
  if(!key||key.length<depth){
   rows[0].push({label:key?'جمع میانی: '+key.map(pivotKeyLabel).join(' / '):'جمع سطر',start:i*count,colspan:count,rowspan:depth});
  }else{
   for(let level=0;level<depth;level++){
    const span=spans[i][level];
    if(span)rows[level].push({label:pivotKeyLabel(key[level]),start:i*count,colspan:span*count,rowspan:1});
   }
  }
  if(showMeasures)measures.forEach((label,m)=>rows[depth].push({label,start:i*count+m,colspan:1,rowspan:1}));
 }
 return rows;
}
