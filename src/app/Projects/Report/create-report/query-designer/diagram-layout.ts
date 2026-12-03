import {DiagramNode} from './semantic-source.service';
export interface Point {x:number;y:number;width?:number;height?:number}
export type Layout=Record<string,Point>;
export const NODE_WIDTH=360,NODE_HEIGHT=330,CLOSED_HEIGHT=54;
export function autoLayout(nodes:DiagramNode[]):Layout{
 const counts=new Map<number,number>();const result:Layout={};
 for(const n of [...nodes].sort((a,b)=>a.level-b.level)){
  const level=Math.max(0,n.level-1),index=counts.get(level)??0;counts.set(level,index+1);
  result[n.guid]={x:32+level*460,y:32+index*380};
 }
 return result;
}
export function mergeLayout(nodes:DiagramNode[],previous:Layout):Layout{
 const generated=autoLayout(nodes),kept=new Set<string>();
 for(const n of nodes){const p=previous[n.guid];if(p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.y>=0&&p.x<=100000&&p.y<=100000){generated[n.guid]={x:p.x,y:p.y,...(p.width!==undefined&&Number.isFinite(p.width)&&p.width>=300&&p.width<=1200?{width:p.width}:{}),...(p.height!==undefined&&Number.isFinite(p.height)&&p.height>=220&&p.height<=1000?{height:p.height}:{})};kept.add(n.guid);}}
 for(const n of nodes){if(kept.has(n.guid))continue;const p=generated[n.guid];
   while([...kept].some(id=>{const q=generated[id];return p.x<q.x+(q.width??NODE_WIDTH)+20&&q.x<p.x+(p.width??NODE_WIDTH)+20&&p.y<q.y+(q.height??NODE_HEIGHT)+20&&q.y<p.y+(p.height??NODE_HEIGHT)+20;}))p.y+=380;
   kept.add(n.guid);
 }
 return generated;
}
export function edgePath(a:Point,b:Point,aHeight=NODE_HEIGHT,bHeight=NODE_HEIGHT,aOffset?:number,bOffset?:number,aWidth=a.width??NODE_WIDTH,bWidth=b.width??NODE_WIDTH):string{
 const right=b.x>=a.x,ax=a.x+(right?aWidth:0),bx=b.x+(right?0:bWidth);
 const ay=a.y+(aOffset??Math.min(aHeight/2,80)),by=b.y+(bOffset??Math.min(bHeight/2,80));
 const bend=Math.max(28,Math.abs(bx-ax)*.45)*(right?1:-1);
 return 'M '+ax+' '+ay+' C '+(ax+bend)+' '+ay+', '+(bx-bend)+' '+by+', '+bx+' '+by;
}
