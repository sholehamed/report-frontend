import {ParameterDefinition,supportsTableOptions,validTableSource} from './parameter-profile.service';

// Validate persisted edges before rendering or using them for requests.
// A null return means the graph is malformed; an empty graph is valid.
export function cascadeOrder(parameters:ParameterDefinition[]):ParameterDefinition[]|null{
 if(!Array.isArray(parameters)||parameters.length>100)return null;
 const nodes=new Map<string,ParameterDefinition>();
 for(const p of parameters){
  if(!p||typeof p.id!=='string'||!p.id||nodes.has(p.id))return null;
  nodes.set(p.id,p);
 }
 for(const p of parameters){
  const edges=p.dependencies;
  if(edges==null)continue;
  if(!Array.isArray(edges)||edges.length>8)return null;
  if(!edges.length)continue;
  if(p.valueSource!=='table'||!validTableSource(p.tableSource,p.type)||p.cardinality!=='single'||p.default?.mode==='value')return null;
  const parents=new Set<string>(),fields=new Set<string>();
  for(const e of edges){
   if(!e||typeof e.parentParameterId!=='string'||typeof e.matchFieldGuid!=='string'||!e.matchFieldGuid||
    e.parentParameterId===p.id||parents.has(e.parentParameterId)||fields.has(e.matchFieldGuid)||
    e.matchFieldGuid===p.tableSource.fieldGuid||e.matchFieldGuid===p.tableSource.displayFieldGuid)return null;
   const parent=nodes.get(e.parentParameterId);
   if(!parent||parent.cardinality!=='single'||!supportsTableOptions(parent.type))return null;
   parents.add(e.parentParameterId);fields.add(e.matchFieldGuid);
  }
 }
 const visiting=new Set<string>(),visited=new Set<string>(),ordered:ParameterDefinition[]=[];
 function visit(p:ParameterDefinition):boolean{
  if(visited.has(p.id))return true;
  if(visiting.has(p.id))return false;
  visiting.add(p.id);
  for(const edge of p.dependencies??[])if(!visit(nodes.get(edge.parentParameterId)!))return false;
  visiting.delete(p.id);visited.add(p.id);ordered.push(p);return true;
 }
 return parameters.every(visit)?ordered:null;
}
export function ancestorIds(parameters:ParameterDefinition[],id:string):Set<string>{
 const nodes=new Map(parameters.map(p=>[p.id,p]));
 const seen=new Set<string>();
 function visit(key:string){
  for(const e of nodes.get(key)?.dependencies??[]){
   if(!seen.has(e.parentParameterId)){seen.add(e.parentParameterId);visit(e.parentParameterId);}
  }
 }
 visit(id);return seen;
}
export function descendantIds(parameters:ParameterDefinition[],id:string):Set<string>{
 const seen=new Set<string>(),queue=[id];
 while(queue.length){
  const parent=queue.shift()!;
  for(const p of parameters)if(p.id!==id&&!seen.has(p.id)&&p.dependencies?.some(e=>e.parentParameterId===parent)){
   seen.add(p.id);queue.push(p.id);
  }
 }
 return seen;
}
