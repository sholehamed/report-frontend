import {DiagramNode} from './semantic-source.service';
export interface Point {x:number;y:number;width?:number;height?:number}
export type Layout=Record<string,Point>;
export const NODE_WIDTH=360,NODE_HEIGHT=330,CLOSED_HEIGHT=54;
export function autoLayout(nodes:DiagramNode[],sizes:Layout={}):Layout{
 const result:Layout={};const levels=new Map<number,DiagramNode[]>();
 for(const n of nodes){const level=Math.max(0,n.level-1);const group=levels.get(level)??[];group.push(n);levels.set(level,group);}
 let x=32,previousLevel=0;
 for(const [level,group] of [...levels].sort((a,b)=>a[0]-b[0])){
  x+=Math.max(0,level-previousLevel)*(NODE_WIDTH+100);let y=32,maxWidth=NODE_WIDTH;
  for(const n of group){const size=sizes[n.guid];const width=size?.width??NODE_WIDTH,height=size?.height??NODE_HEIGHT;
   result[n.guid]={x,y,...(size?.width!=null?{width}:{}),...(size?.height!=null?{height}:{})};
   y+=height+50;maxWidth=Math.max(maxWidth,width);
  }
  x+=maxWidth-NODE_WIDTH;previousLevel=level;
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

// Search is scoped to the source instance, including repeated uses of one registered source.
export function filterNodeFields<T extends {name:string}>(fields:readonly T[],query:string):T[]{
 const normalize=(s:string)=>s.toLocaleLowerCase().replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/\u200c/g,' ').replace(/\s+/g,' ').trim();
 const q=normalize(query);return fields.filter(f=>!q||normalize(f.name).includes(q));
}
