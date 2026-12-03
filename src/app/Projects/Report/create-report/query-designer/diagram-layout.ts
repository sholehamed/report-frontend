import {DiagramNode} from './semantic-source.service';
export interface Point {x:number;y:number}
export type Layout=Record<string,Point>;
export const NODE_WIDTH=256,NODE_HEIGHT=248,CLOSED_HEIGHT=54;
export function autoLayout(nodes:DiagramNode[]):Layout{
 const counts=new Map<number,number>();const result:Layout={};
 for(const n of [...nodes].sort((a,b)=>a.level-b.level)){
  const level=Math.max(0,n.level-1),index=counts.get(level)??0;counts.set(level,index+1);
  result[n.guid]={x:32+level*340,y:32+index*292};
 }
 return result;
}
export function mergeLayout(nodes:DiagramNode[],previous:Layout):Layout{
 const generated=autoLayout(nodes),kept=new Set<string>();
 for(const n of nodes){const p=previous[n.guid];if(p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.y>=0&&p.x<=100000&&p.y<=100000){generated[n.guid]={x:p.x,y:p.y};kept.add(n.guid);}}
 for(const n of nodes){if(kept.has(n.guid))continue;const p=generated[n.guid];
   while([...kept].some(id=>{const q=generated[id];return Math.abs(q.x-p.x)<NODE_WIDTH+20&&Math.abs(q.y-p.y)<NODE_HEIGHT+20;}))p.y+=292;
   kept.add(n.guid);
 }
 return generated;
}
export function edgePath(a:Point,b:Point,aHeight=NODE_HEIGHT,bHeight=NODE_HEIGHT,aOffset?:number,bOffset?:number):string{
 const right=b.x>=a.x,ax=a.x+(right?NODE_WIDTH:0),bx=b.x+(right?0:NODE_WIDTH);
 const ay=a.y+(aOffset??Math.min(aHeight/2,80)),by=b.y+(bOffset??Math.min(bHeight/2,80));
 const bend=Math.max(28,Math.abs(bx-ax)*.45)*(right?1:-1);
 return 'M '+ax+' '+ay+' C '+(ax+bend)+' '+ay+', '+(bx-bend)+' '+by+', '+bx+' '+by;
}
