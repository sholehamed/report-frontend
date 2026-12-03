import {Component,Input,Output,EventEmitter,OnChanges,SimpleChanges,ViewChild,ElementRef} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {DragDropModule,CdkDragMove,CdkDragEnd} from '@angular/cdk/drag-drop';
import {ButtonModule} from 'primeng/button';
import {DiagramNode} from './semantic-source.service';
import {SourceField,OutputColumn} from '../output-design/output-design.service';
import {Layout,Point,autoLayout,mergeLayout,edgePath,NODE_WIDTH,NODE_HEIGHT,CLOSED_HEIGHT} from './diagram-layout';

@Component({selector:'app-diagram-canvas',standalone:true,imports:[FormsModule,DragDropModule,ButtonModule],templateUrl:'./diagram-canvas.component.html',styleUrl:'./diagram-canvas.component.scss'})
export class DiagramCanvasComponent implements OnChanges{
 @Input() reportId='';@Input() nodes:DiagramNode[]=[];@Input() fields:SourceField[]=[];@Input() columns:OutputColumn[]=[];@Input() disabled=false;
 @Output() toggleField=new EventEmitter<string>();@Output() addField=new EventEmitter<string>();
 @ViewChild('viewport') viewport?:ElementRef<HTMLDivElement>;
 positions:Layout={};live:Layout={};closed=new Set<string>();zoom=1;search='';expanded=false;selectedEdge='';panStart?:{id:number;x:number;y:number;left:number;top:number};
 private fieldGroups=new Map<string,SourceField[]>();
 get key(){return 'report.semantic.layout.v1.'+this.reportId;}
 ngOnChanges(c:SimpleChanges){
  if(c['reportId']||c['nodes']){
   let previous=this.positions;
   if(c['reportId']){this.closed=new Set();this.selectedEdge='';this.zoom=1;previous={};try{previous=JSON.parse(localStorage.getItem(this.key)??'{}')??{};}catch{}}
   this.positions=mergeLayout(this.nodes,previous);this.live={};
   if(!this.nodes.some(n=>n.guid===this.selectedEdge))this.selectedEdge='';
  }
  if(c['fields']||c['nodes']){
   this.fieldGroups=new Map();
   const root=this.nodes.find(n=>n.isRoot)?.guid??'';
   for(const f of this.fields){const id=f.reportTableGuid??root;const group=this.fieldGroups.get(id)??[];group.push(f);this.fieldGroups.set(id,group);}
  }
 }
 nodeFields(id:string){const q=this.search.trim().toLocaleLowerCase();return (this.fieldGroups.get(id)??[]).filter(f=>!q||f.name.toLocaleLowerCase().includes(q)||f.sourceName.toLocaleLowerCase().includes(q));}
 plain(id:string){return this.columns.some(c=>c.reportFieldGuid===id&&c.mode==='raw'&&!c.caseDefinition);}
 count(id:string){return this.columns.filter(c=>c.reportFieldGuid===id).length;}
 kind(f:SourceField){return ({number:'عدد',text:'متن',date:'تاریخ',boolean:'بله / خیر',identifier:'شناسه',other:'سایر'} as Record<string,string>)[f.fieldType]??'سایر';}
 point(id:string):Point{return this.positions[id]??{x:32,y:32};}
 visiblePoint(id:string):Point{return this.live[id]??this.point(id);}
 height(id:string){return this.closed.has(id)?CLOSED_HEIGHT:NODE_HEIGHT;}
 get width(){return Math.max(720,...this.nodes.map(n=>this.visiblePoint(n.guid).x+NODE_WIDTH+64));}
 get heightAll(){return Math.max(400,...this.nodes.map(n=>this.visiblePoint(n.guid).y+this.height(n.guid)+64));}
 get edges(){return this.nodes.filter(n=>!!n.parentGuid&&this.nodes.some(p=>p.guid===n.parentGuid));}
 get selected(){return this.nodes.find(n=>n.guid===this.selectedEdge);}
 parent(n:DiagramNode){return this.nodes.find(p=>p.guid===n.parentGuid);}
 path(n:DiagramNode){return edgePath(this.visiblePoint(n.parentGuid!),this.visiblePoint(n.guid),this.height(n.parentGuid!),this.height(n.guid));}
 moved(id:string,event:CdkDragMove){const p=event.source.getFreeDragPosition();this.live={...this.live,[id]:{x:Math.max(0,p.x),y:Math.max(0,p.y)}};}
 ended(id:string,event:CdkDragEnd){const p=event.source.getFreeDragPosition();const next={x:Math.max(0,p.x),y:Math.max(0,p.y)};event.source.setFreeDragPosition(next);this.positions={...this.positions,[id]:next};this.live={};this.persist();}
 persist(){if(!this.reportId)return;try{localStorage.setItem(this.key,JSON.stringify(this.positions));}catch{}}
 arrange(){this.positions=autoLayout(this.nodes);this.live={};this.persist();this.zoom=1;this.viewport?.nativeElement.scrollTo(0,0);}
 changeZoom(delta:number){this.zoom=Math.round(Math.max(.35,Math.min(1.75,this.zoom+delta))*100)/100;}
 fit(){const v=this.viewport?.nativeElement;if(!v)return;this.zoom=Math.max(.35,Math.min(1,(v.clientWidth-12)/this.width,(v.clientHeight-12)/this.heightAll));v.scrollTo(0,0);}
 toggleClosed(id:string){const next=new Set(this.closed);if(next.has(id))next.delete(id);else next.add(id);this.closed=next;}
 panDown(e:PointerEvent){if(e.button!==0||!(e.target instanceof Element)||e.target.closest('.diagram-node,.edge-hit'))return;const el=this.viewport?.nativeElement;if(!el)return;this.panStart={id:e.pointerId,x:e.clientX,y:e.clientY,left:el.scrollLeft,top:el.scrollTop};el.setPointerCapture(e.pointerId);}
 panMove(e:PointerEvent){const p=this.panStart,el=this.viewport?.nativeElement;if(!p||!el||p.id!==e.pointerId)return;el.scrollLeft=p.left-(e.clientX-p.x);el.scrollTop=p.top-(e.clientY-p.y);}
 panEnd(e:PointerEvent){const el=this.viewport?.nativeElement;if(this.panStart?.id===e.pointerId){this.panStart=undefined;if(el?.hasPointerCapture(e.pointerId))el.releasePointerCapture(e.pointerId);}}
}
