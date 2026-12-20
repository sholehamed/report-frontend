import type {ChartConfiguration,Plugin} from 'chart.js';
import type {ChartData,ChartKind} from '../charts/report-chart.service';
export interface PdfChartPage {chart:ChartData;start:number;end:number;total:number;message?:string;range?:{min:number;max:number}}
const palette=['#168c88','#557fc8','#b678ac','#c58c38','#727bc8','#5e9b62','#d16a67','#8192a4'];
const color=(i:number)=>i<palette.length?palette[i]:`hsl(${(i*137.508)%360}, 58%, 48%)`;
const pieKind=(kind:ChartKind)=>kind==='pie'||kind==='doughnut';
const kinds:ChartKind[]=['bar','horizontal','line','pie','doughnut','stacked','kpi'];
const numeric=(value:number|null)=>value==null?'—':new Intl.NumberFormat('fa-IR',{maximumFractionDigits:4}).format(value);
export const chartValueText=numeric;

// Split categories, not series, so a grouped/stacked chart keeps its meaning.
// A pie is never split because its slices would no longer represent the whole.
export function paginatePrintChart(chart:ChartData):PdfChartPage[]{
 const total=chart.labels?.length??0,kind=chart.definition?.type;
 const info=(message:string):PdfChartPage[]=>[{chart,start:0,end:0,total,message}];
 if(chart.error)return info(chart.error);
 if(!kinds.includes(kind)||!Array.isArray(chart.labels)||!Array.isArray(chart.series)||
  chart.labels.some(x=>typeof x!=='string')||chart.series.some(s=>typeof s.label!=='string'||!Array.isArray(s.values)||s.values.length!==total||
   s.values.some(v=>v!==null&&(typeof v!=='number'||!Number.isFinite(v)))))return info('ساختار داده نمودار معتبر نیست.');
 if(!total||!chart.series.length||chart.series.every(s=>s.values.every(v=>v===null)))return info('داده‌ای برای نمودار وجود ندارد.');
 if(chart.series.length>12||chart.labels.some(x=>x.length>72)||chart.series.some(s=>s.label.length>72))
  return info('تعداد سری‌ها یا طول عنوان دسته‌ها برای چاپ خوانا بیش از حد مجاز است؛ نمودار را محدود کنید.');
 if(pieKind(kind)){
  if(total>16||chart.series.length!==1||chart.series[0].values.some(v=>v!==null&&v<0))
   return info('نمودار دایره‌ای یا حلقه‌ای برای چاپ باید حداکثر ۱۶ دسته و یک سری غیرمنفی داشته باشد.');
  if(!chart.series[0].values.some(v=>v!==null&&v>0))return info('داده مثبت برای نمایش نمودار دایره‌ای وجود ندارد.');
  return [{chart,start:0,end:total,total}];
 }
 if(kind==='kpi')return total===1&&chart.series.length===1?[{chart,start:0,end:1,total}]:info('شاخص عددی نیاز به یک مقدار دارد.');
 let min=0,max=0;
 for(let i=0;i<total;i++){
  const values=chart.series.map(s=>s.values[i]??0);
  if(kind==='stacked'){
   min=Math.min(min,values.reduce((a,b)=>a+Math.min(0,b),0));max=Math.max(max,values.reduce((a,b)=>a+Math.max(0,b),0));
  }else{min=Math.min(min,...values);max=Math.max(max,...values);}
 }
 if(!Number.isFinite(min)||!Number.isFinite(max))return info('مقادیر نمودار برای چاپ معتبر نیست.');
 if(min===max)max=min+1;
 const range={min,max},size=kind==='horizontal'?Math.min(10,Math.max(2,Math.floor(36/chart.series.length))):Math.min(12,Math.max(2,Math.floor(36/chart.series.length)));
 const pages:PdfChartPage[]=[];
 for(let start=0;start<total;start+=size){
  const end=Math.min(total,start+size);
  pages.push({chart:{...chart,labels:chart.labels.slice(start,end),series:chart.series.map(s=>({...s,values:s.values.slice(start,end)}))},start,end,total,range});
 }
 return pages;
}
function labelLines(label:string):string[]{
 const result:string[]=[];let line='';
 for(const word of label.split(/\s+/u)){
  if(line&&line.length+word.length+1>18){result.push(line);line='';}
  for(const ch of word){if(line.length>=18){result.push(line);line='';}line+=ch;}
  line+=' ';
 }
 if(line.trim())result.push(line.trim());return result.length?result:[''];
}
export async function renderPrintChart(page:PdfChartPage,width:number,height:number,fontSize:number,family='Vazir, Arial, sans-serif'):Promise<HTMLCanvasElement>{
 const value=page.chart,kind=value.definition.type,pie=pieKind(kind),horizontal=kind==='horizontal';
 const canvas=document.createElement('canvas');canvas.width=Math.floor(width);canvas.height=Math.floor(height);
 const {default:Chart}=await import('chart.js/auto');
 const labelFont={family,size:Math.max(11,Math.min(16,fontSize))};
 const type=kind==='line'||kind==='pie'||kind==='doughnut'?kind:'bar';
 const plugins:Plugin[]=value.definition.showValues?[{id:'printValues',afterDatasetsDraw(chart){
  const ctx=chart.ctx;ctx.save();ctx.font=labelFont.size+'px '+labelFont.family;ctx.fillStyle='#172b32';ctx.textAlign='center';ctx.textBaseline='bottom';
  chart.data.datasets.forEach((set,i)=>chart.getDatasetMeta(i).data.forEach((el,j)=>{
   const n=set.data[j];if(typeof n!=='number'||!Number.isFinite(n))return;
   const pos=el.tooltipPosition(true);ctx.fillText(numeric(n),pos.x,pos.y-3);
  }));ctx.restore();
 }}]:[];
 const scale={stacked:kind==='stacked',ticks:{color:'#52606d',font:labelFont},grid:{color:'#dde4e7'}};
 const category={...scale,ticks:{...scale.ticks,autoSkip:false,maxRotation:0,minRotation:0}};
 const amount={...scale,min:page.range?.min,max:page.range?.max,beginAtZero:true};
 const config:ChartConfiguration={
  type,data:{labels:pie?value.labels:value.labels.map(labelLines),datasets:value.series.map((s,i)=>({
   label:s.label,data:s.values,backgroundColor:pie?value.labels.map((_,j)=>color(j)):color(i),borderColor:color(i),borderWidth:kind==='line'?2:0,tension:0,fill:false,spanGaps:false
  }))},
  options:{responsive:false,maintainAspectRatio:false,animation:false,devicePixelRatio:1.5,indexAxis:horizontal?'y':'x',layout:{padding:16},
   plugins:{legend:{display:pie||value.definition.showLegend,rtl:true,textDirection:'rtl',labels:{font:labelFont,color:'#172b32'}},tooltip:{enabled:false}},
   ...(pie?{}:{scales:{x:horizontal?amount:category,y:horizontal?category:amount}})},
  plugins
 };
 const graph=new Chart(canvas,config);
 try{
  graph.update('none');
  // destroy() clears the source canvas. Copy its pixels first.
  const copy=document.createElement('canvas');copy.width=canvas.width;copy.height=canvas.height;
  const ctx=copy.getContext('2d');if(!ctx)throw new Error('تولید نمودار PDF ناموفق بود.');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,copy.width,copy.height);ctx.drawImage(canvas,0,0);return copy;
 }finally{graph.destroy();}
}
