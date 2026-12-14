import {Injectable,Inject} from '@angular/core';
import type {RelatedSelection,RelatedSelectionDto,RelatedSummary} from './related-selection';
import {HttpClient} from '@angular/common/http';
import {Report_BASE_URL} from '../../../../Services/Report-client';
export interface SemanticItem {guid:string;name:string}
export type SemanticSourceKind='table'|'view'|'query';
export interface SemanticSourceField {guid:string;name:string;fieldType:string;available:boolean;nullable:boolean|null;lookupTypes?:import('./custom-query-draft').QueryParameterType[];lookupDisplayAllowed?:boolean}
export interface SemanticSourceDescriptor {contractVersion:1;guid:string;name:string;kind:SemanticSourceKind;fields:SemanticSourceField[]}
export interface SemanticPath {hash:string;title:string;level:number}
export interface DiagramNode {guid:string;parentGuid:string|null;title:string;path:string;level:number;isRoot:boolean;hasFields:boolean;parentFieldGuid:string|null;childFieldGuid:string|null;parentFieldTitle:string|null;childFieldTitle:string|null;conditionCount:number;sourceTitle?:string}
export interface DiagramSettings {positions:Record<string,{x:number;y:number;width?:number;height?:number}>;joinModes:Record<string,'inner'|'left'>}
export interface RelationMutation {operation:'connect'|'delete'|'detach';joinGuid?:string;fromFieldGuid?:string;toFieldGuid?:string;targetTableGuid?:string;joinMode?:'inner'|'left'}
export interface DiagramSettingsDto {revision:string;settings:DiagramSettings;relatedSummary?:Record<string,RelatedSummary>}
@Injectable({providedIn:'root'})
export class SemanticSourceService {
 constructor(private http:HttpClient,@Inject(Report_BASE_URL) private base:string){}
 private get url(){return this.base.replace(/\/$/,'')+'/Report/Report/Designer';}
 settings(report:string){return this.http.get<DiagramSettingsDto>(this.url+'/Settings/'+encodeURIComponent(report));}
 saveSettings(report:string,revision:string,change:{positions?:DiagramSettings['positions'];joinGuid?:string;joinMode?:'inner'|'left'}){return this.http.put<DiagramSettingsDto>(this.url+'/Settings',{reportGuid:report,revision,...change});}
 relatedSelection(report:string,join:string){return this.http.get<RelatedSelectionDto>(this.url+'/RelatedSelection/'+encodeURIComponent(report)+'/'+encodeURIComponent(join));}
 saveRelatedSelection(report:string,join:string,revision:string,selection:RelatedSelection){return this.http.put<RelatedSelectionDto>(this.url+'/RelatedSelection',{reportGuid:report,joinGuid:join,revision,selection});}
 relationFields(report:string,target:string){return this.http.get<SemanticItem[]>(this.url+'/RelationFields/'+encodeURIComponent(report)+'/'+encodeURIComponent(target));}
 mutateRelation(report:string,revision:string,change:RelationMutation){return this.http.post<{detachedSource:SemanticItem|null}>(this.url+'/Relations',{reportGuid:report,revision,...change});}
 catalogs(){return this.http.get<SemanticItem[]>(this.url+'/Catalogs');}
 sources(id:string){return this.http.get<SemanticItem[]>(this.url+'/Sources/'+encodeURIComponent(id));}
 descriptor(source:string){return this.http.get<SemanticSourceDescriptor>(this.url+'/SourceDescriptor/'+encodeURIComponent(source));}
 paths(report:string,target:string){return this.http.get<SemanticPath[]>(this.url+'/Paths/'+encodeURIComponent(report)+'/'+encodeURIComponent(target));}
}
