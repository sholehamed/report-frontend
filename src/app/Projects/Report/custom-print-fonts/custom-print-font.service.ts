import {Inject,Injectable} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {Report_BASE_URL} from '../../../Services/Report-client';
import {PrintFontReference,validFontReference,fontKey} from '../create-report/query-designer/independent-print-settings';

export interface ManagedFont{
 reference:PrintFontReference;displayName:string;licenseDeclaration:string;
 regularFormat:string;regularSha256:string;hasBold:boolean;boldFormat:string|null;boldSha256:string|null;
}
export interface FontUpload{displayName:string;licenseDeclaration:string;confirmsEmbeddingRights:boolean;regular:File;bold:File|null}
const hash=(v:unknown)=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
const format=(v:unknown)=>v==='ttf'||v==='otf';
export function managedFont(value:ManagedFont):ManagedFont{
 if(!value||!validFontReference(value.reference)||!/^custom-[0-9a-f]{32}$/.test(value.reference.familyId)||
  typeof value.displayName!=='string'||!value.displayName.trim()||typeof value.licenseDeclaration!=='string'||
  !value.licenseDeclaration.trim()||!format(value.regularFormat)||!hash(value.regularSha256)||
  typeof value.hasBold!=='boolean'||(value.hasBold?(!format(value.boldFormat)||!hash(value.boldSha256)):
   (value.boldFormat!==null||value.boldSha256!==null)))throw new Error('invalid managed font');
 return {...value,reference:{...value.reference}};
}
export function managedCatalog(value:{fonts:ManagedFont[]}):ManagedFont[]{
 if(!Array.isArray(value?.fonts))throw new Error('invalid catalog');
 const seen=new Set<string>();
 return value.fonts.map(item=>{
  const checked=managedFont(item),key=fontKey(checked.reference);
  if(seen.has(key))throw new Error('duplicate version');seen.add(key);return checked;
 });
}
export function uploadValid(input:FontUpload):boolean{
 const text=(v:string,max:number)=>typeof v==='string'&&!!v.trim()&&v.length<=max&&!/[\x00-\x1f\x7f-\x9f]/.test(v);
 const file=(v:File|null)=>!!v&&v.size>0&&v.size<=32_000_000&&/\.(ttf|otf|woff2?)$/i.test(v.name);
 return text(input.displayName,256)&&text(input.licenseDeclaration,2048)&&input.confirmsEmbeddingRights===true&&
  file(input.regular)&&(!input.bold||file(input.bold));
}
@Injectable({providedIn:'root'})
export class CustomPrintFontService{
 constructor(private http:HttpClient,@Inject(Report_BASE_URL) private base:string){}
 private get url(){return this.base.replace(/\/$/,'')+'/Report/CustomPrintFonts';}
 list(){return this.http.get<{fonts:ManagedFont[]}>(this.url+'/List');}
 upload(input:FontUpload,previous:PrintFontReference|null){
  if(!uploadValid(input))throw new Error('invalid upload');
  if(previous&&(!validFontReference(previous)||!/^custom-[0-9a-f]{32}$/.test(previous.familyId)))throw new Error('invalid reference');
  const body=new FormData();
  body.append('displayName',input.displayName.trim());
  body.append('licenseDeclaration',input.licenseDeclaration.trim());
  body.append('confirmsEmbeddingRights','true');
  body.append('regular',input.regular);
  if(input.bold)body.append('bold',input.bold);
  return this.http.post<ManagedFont>(this.url+(previous?'/'+previous.familyId+'/'+previous.versionId+'/Versions':'/Create'),body);
 }
}
