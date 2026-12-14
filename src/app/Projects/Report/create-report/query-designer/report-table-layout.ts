import type {IndependentDatasetSchema} from './independent-report.service';
import type {CustomQueryVerifiedColumn} from './custom-query-author.service';

export interface TableLayoutField{ordinal:number;sqlType:number;maxLength:number;precision:number;scale:number;nullable:boolean}
export type TableAlignment='start'|'center'|'end';
export interface TableLayoutColumn{columnGuid:string;field:TableLayoutField;width:number;alignment:TableAlignment}
export interface TableHeaderNode{headerGuid:string;label:string;columnGuid:string|null;children:TableHeaderNode[]}
export interface ReportTableLayout{contractVersion:1;tableGuid:string;datasetGuid:string;columns:TableLayoutColumn[];headers:TableHeaderNode[];repeatHeader:boolean}
export interface TableHeaderCell{headerGuid:string;label:string;columnGuid:string|null;row:number;column:number;rowSpan:number;colSpan:number}
export interface CompiledTableLayout{layout:ReportTableLayout;headerRows:number;headerCells:TableHeaderCell[]}

const invalid=()=>new Error('ساختار جدول یا سربرگ معتبر نیست.');
const guid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)&&v!=='00000000-0000-0000-0000-000000000000';
const label=(v:unknown):v is string=>typeof v==='string'&&v.trim().length>0&&v.trim().length<=256&&!/[\x00-\x1f\x7f-\x9f]/.test(v);
function id(){
 const bytes=crypto.getRandomValues(new Uint8Array(16));bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
 const h=Array.from(bytes,v=>v.toString(16).padStart(2,'0')).join('');
 return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);
}
const shape=(c:CustomQueryVerifiedColumn):TableLayoutField=>({ordinal:c.ordinal,sqlType:c.sqlType,maxLength:c.maxLength,precision:c.precision,scale:c.scale,nullable:c.nullable});
const same=(a:TableLayoutField,b:TableLayoutField)=>!!a&&a.ordinal===b.ordinal&&a.sqlType===b.sqlType&&a.maxLength===b.maxLength&&a.precision===b.precision&&a.scale===b.scale&&a.nullable===b.nullable;
const key=(v:string)=>v.toLowerCase();
function validateSchema(s:IndependentDatasetSchema){
 if(!s||!guid(s.datasetGuid)||!Array.isArray(s.columns)||s.columns.length<1||s.columns.length>64||
  !s.columns.every((c,i)=>c&&c.ordinal===i+1&&label(c.label)&&Number.isInteger(c.sqlType)&&Number.isInteger(c.maxLength)&&
   c.maxLength>=-32768&&c.maxLength<=32767&&Number.isInteger(c.precision)&&c.precision>=0&&c.precision<=255&&
   Number.isInteger(c.scale)&&c.scale>=0&&c.scale<=255&&typeof c.nullable==='boolean'))throw invalid();
}
export function compileTable(layout:ReportTableLayout,schema:IndependentDatasetSchema):CompiledTableLayout{
 validateSchema(schema);
 if(!layout||layout.contractVersion!==1||!guid(layout.tableGuid)||!guid(layout.datasetGuid)||key(layout.datasetGuid)!==key(schema.datasetGuid)||
  typeof layout.repeatHeader!=='boolean'||!Array.isArray(layout.columns)||layout.columns.length<1||layout.columns.length>64||
  !Array.isArray(layout.headers)||layout.headers.length<1||layout.headers.length>layout.columns.length)throw invalid();
 const columnIds=new Set<string>();
 const columns=layout.columns.map(c=>{
  if(!c||!guid(c.columnGuid)||columnIds.has(key(c.columnGuid))||!Number.isInteger(c.width)||c.width<24||c.width>1200||
   !['start','center','end'].includes(c.alignment)||!c.field||!Number.isInteger(c.field.ordinal)||
   c.field.ordinal<1||c.field.ordinal>schema.columns.length||!same(c.field,shape(schema.columns[c.field.ordinal-1])))throw invalid();
  columnIds.add(key(c.columnGuid));return {columnGuid:key(c.columnGuid),field:shape(schema.columns[c.field.ordinal-1]),width:c.width,alignment:c.alignment};
 });
 const ids=new Set<string>(),cells:TableHeaderCell[]=[];let cursor=0,depth=0;
 function visit(n:TableHeaderNode,row:number):TableHeaderNode{
  if(!n||row>=8||ids.size>=512||!guid(n.headerGuid)||ids.has(key(n.headerGuid))||!label(n.label)||
   !Array.isArray(n.children)||n.children.length>columns.length)throw invalid();
  const headerGuid=key(n.headerGuid),title=n.label.trim(),start=cursor;ids.add(headerGuid);depth=Math.max(depth,row+1);
  let children:TableHeaderNode[],columnGuid:string|null;
  if(n.columnGuid!==null){
   if(!guid(n.columnGuid)||n.children.length||cursor>=columns.length||columns[cursor].columnGuid!==key(n.columnGuid))throw invalid();
   columnGuid=key(n.columnGuid);cursor++;children=[];
  }else{
   if(n.children.length<2)throw invalid();
   columnGuid=null;children=n.children.map(c=>visit(c,row+1));
  }
  cells.push({headerGuid,label:title,columnGuid,row,column:start,rowSpan:1,colSpan:cursor-start});
  return {headerGuid,label:title,columnGuid,children};
 }
 const headers=layout.headers.map(h=>visit(h,0));
 if(cursor!==columns.length)throw invalid();
 for(const c of cells)if(c.columnGuid!==null)c.rowSpan=depth-c.row;
 cells.sort((a,b)=>a.row-b.row||a.column-b.column);
 return {layout:{contractVersion:1,tableGuid:key(layout.tableGuid),datasetGuid:key(layout.datasetGuid),columns,headers,repeatHeader:layout.repeatHeader},headerRows:depth,headerCells:cells};
}
function fieldColumn(field:CustomQueryVerifiedColumn):[TableLayoutColumn,TableHeaderNode]{
 const columnGuid=id();return [{columnGuid,field:shape(field),width:120,alignment:'start'},{headerGuid:id(),label:field.label,columnGuid,children:[]}];
}
export function createTable(schema:IndependentDatasetSchema){
 validateSchema(schema);const pairs=schema.columns.map(fieldColumn);
 return compileTable({contractVersion:1,tableGuid:id(),datasetGuid:schema.datasetGuid,columns:pairs.map(p=>p[0]),headers:pairs.map(p=>p[1]),repeatHeader:true},schema).layout;
}
export function findHeader(nodes:TableHeaderNode[],headerGuid:string):TableHeaderNode|undefined{
 for(const n of nodes){if(n.headerGuid===headerGuid)return n;const child=findHeader(n.children,headerGuid);if(child)return child;}return undefined;
}
function reorder(layout:ReportTableLayout,headers:TableHeaderNode[],schema:IndependentDatasetSchema){
 const byId=new Map(layout.columns.map(c=>[c.columnGuid,c]));
 const columns:TableLayoutColumn[]=[];
 function visit(n:TableHeaderNode){if(n.columnGuid){const c=byId.get(n.columnGuid);if(!c)throw invalid();columns.push(c);}else n.children.forEach(visit);}
 headers.forEach(visit);return compileTable({...layout,headers,columns},schema).layout;
}
// Edit only a single sibling list. No mutation; all results pass the same compiler.
function siblings(nodes:TableHeaderNode[],selected:Set<string>,edit:(nodes:TableHeaderNode[],indices:number[])=>TableHeaderNode[]):TableHeaderNode[]|null{
 const indices=nodes.flatMap((n,i)=>selected.has(n.headerGuid)?[i]:[]);
 if(indices.length===selected.size)return edit(nodes,indices);
 if(indices.length)return null;
 for(let i=0;i<nodes.length;i++){
  const n=nodes[i];if(!n.children.length)continue;
  const changed=siblings(n.children,selected,edit);
  if(changed){const result=[...nodes];result[i]={...n,children:changed};return result;}
 }
 return null;
}
export function groupHeaders(layout:ReportTableLayout,schema:IndependentDatasetSchema,selected:string[],title:string){
 const set=new Set(selected);if(set.size<2||set.size!==selected.length||!label(title))throw invalid();
 const headers=siblings(layout.headers,set,(nodes,indices)=>{
  const start=indices[0];if(indices.some((n,i)=>n!==start+i))throw invalid();
  return [...nodes.slice(0,start),{headerGuid:id(),label:title,columnGuid:null,children:nodes.slice(start,start+indices.length)},...nodes.slice(start+indices.length)];
 });if(!headers)throw invalid();return reorder(layout,headers,schema);
}
export function splitHeader(layout:ReportTableLayout,schema:IndependentDatasetSchema,headerGuid:string){
 const headers=siblings(layout.headers,new Set([headerGuid]),(nodes,[i])=>{
  if(!nodes[i].children.length)throw invalid();return [...nodes.slice(0,i),...nodes[i].children,...nodes.slice(i+1)];
 });if(!headers)throw invalid();return reorder(layout,headers,schema);
}
export function moveHeader(layout:ReportTableLayout,schema:IndependentDatasetSchema,headerGuid:string,delta:-1|1){
 const headers=siblings(layout.headers,new Set([headerGuid]),(nodes,[i])=>{
  const j=i+delta;if(j<0||j>=nodes.length)throw invalid();const next=[...nodes];[next[i],next[j]]=[next[j],next[i]];return next;
 });if(!headers)throw invalid();return reorder(layout,headers,schema);
}
export function renameHeader(layout:ReportTableLayout,schema:IndependentDatasetSchema,headerGuid:string,title:string){
 const headers=siblings(layout.headers,new Set([headerGuid]),(nodes,[i])=>nodes.map((n,j)=>i===j?{...n,label:title}:n));
 if(!headers)throw invalid();return reorder(layout,headers,schema);
}
export function addColumn(layout:ReportTableLayout,schema:IndependentDatasetSchema,ordinal:number){
 const field=schema.columns.find(c=>c.ordinal===ordinal);if(!field)throw invalid();
 const [column,header]=fieldColumn(field);return compileTable({...layout,columns:[...layout.columns,column],headers:[...layout.headers,header]},schema).layout;
}
export function removeColumn(layout:ReportTableLayout,schema:IndependentDatasetSchema,columnGuid:string){
 if(layout.columns.length<=1||!layout.columns.some(c=>c.columnGuid===columnGuid))throw invalid();
 function prune(nodes:TableHeaderNode[]):TableHeaderNode[]{
  return nodes.flatMap(n=>{if(n.columnGuid)return n.columnGuid===columnGuid?[]:[n];
   const children=prune(n.children);return children.length<2?children:[{...n,children}];});
 }
 return reorder(layout,prune(layout.headers),schema);
}
export function updateColumn(layout:ReportTableLayout,schema:IndependentDatasetSchema,columnGuid:string,width:number,alignment:TableAlignment){
 if(!layout.columns.some(c=>c.columnGuid===columnGuid))throw invalid();
 return compileTable({...layout,columns:layout.columns.map(c=>c.columnGuid===columnGuid?{...c,width,alignment}:c)},schema).layout;
}

export function headerSiblings(nodes:TableHeaderNode[],headerGuid:string):TableHeaderNode[]|undefined{
 if(nodes.some(n=>n.headerGuid===headerGuid))return nodes;
 for(const n of nodes){const list=headerSiblings(n.children,headerGuid);if(list)return list;}
 return undefined;
}
export function moveHeaderTo(layout:ReportTableLayout,schema:IndependentDatasetSchema,source:string,target:string,side:'before'|'after'){
 if(source===target||!['before','after'].includes(side))throw invalid();
 const headers=siblings(layout.headers,new Set([source,target]),(nodes)=>{
  const item=nodes.find(n=>n.headerGuid===source)!;
  const next=nodes.filter(n=>n.headerGuid!==source);
  const position=next.findIndex(n=>n.headerGuid===target)+(side==='after'?1:0);
  return [...next.slice(0,position),item,...next.slice(position)];
 });
 if(!headers)throw invalid();return reorder(layout,headers,schema);
}
export function clampColumnWidth(width:number){
 if(!Number.isFinite(width))throw invalid();return Math.max(24,Math.min(1200,Math.round(width)));
}
