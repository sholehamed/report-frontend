import {type PivotKey,pivotAxisSpans,pivotHeaderRows} from '../query-designer/pivot-presentation';
import {type ReportPrintTemplate,validPrintTemplate,printHeaderInk,printPaper,defaultPrintLayout,type PrintAlignment} from './report-print-template';
import {type PrintBlockKind,printBlockRect,printBlockLabels,printBand} from './report-print-placement';
import type {ChartData} from '../charts/report-chart.service';
import {paginatePrintChart,renderPrintChart,chartValueText} from './report-pdf-charts';
import {type ReportPrintFontPayload,loadReportPrintFont,defaultReportFontFamily} from './report-print-font';
import {type IndependentPrintSettings,freezePrintSettings} from '../query-designer/independent-print-settings';
export interface ExportPdfData {title:string;headers:string[];rows:string[][];pivotRowHeaders?:number;pivotSourceRows?:number;pivotSubtotalRows?:number[];pivotMeasureTitle?:string;pivotRowKeys?:PivotKey[];pivotColumnKeys?:PivotKey[];pivotColumnDepth?:number;pivotMeasureLabels?:string[];printTemplate?:ReportPrintTemplate|null;charts?:ChartData[]|null;printFont?:ReportPrintFontPayload|null;independentPrintSettings?:IndependentPrintSettings|null;chartOnly?:boolean}
export interface PdfImage {bytes:Uint8Array|Blob;width:number;height:number;widthPoints?:number;heightPoints?:number}

// A minimal PDF 1.4 image-page writer. Offsets count bytes, not JavaScript characters.
// PDF content is rasterized so the browser handles Persian glyph shaping and mixed-direction text.
export function imagePagesPdf(pages:PdfImage[]):Blob{
 if(!pages.length)throw new Error('هیچ صفحه‌ای برای PDF وجود ندارد.');
 const chunks:BlobPart[]=[];const offsets:number[]=[0];let length=0;
 const encoder=new TextEncoder();
 const add=(value:string|Uint8Array|Blob)=>{const bytes=typeof value==='string'?encoder.encode(value):value;chunks.push(bytes as BlobPart);length+=bytes instanceof Blob?bytes.size:bytes.byteLength;};
 const object=(id:number,body:()=>void)=>{offsets[id]=length;add(id+' 0 obj\n');body();add('\nendobj\n');};
 add('%PDF-1.4\n');add(new Uint8Array([37,226,227,207,211,10]));
 object(1,()=>add('<< /Type /Catalog /Pages 2 0 R >>'));
 object(2,()=>add('<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>'));
 pages.forEach((page,i)=>{
  const id=3+i*3,image=id+1,content=id+2;
  const w=page.widthPoints??841.89,h=page.heightPoints??595.28;
  object(id,()=>add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+w+' '+h+'] /Resources << /XObject << /Im0 '+image+' 0 R >> >> /Contents '+content+' 0 R >>'));
  object(image,()=>{add('<< /Type /XObject /Subtype /Image /Width '+page.width+' /Height '+page.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+imageSize(page)+' >>\nstream\n');add(page.bytes);add('\nendstream');});
  const commands='q\n'+w+' 0 0 '+h+' 0 0 cm\n/Im0 Do\nQ\n';
  object(content,()=>add('<< /Length '+encoder.encode(commands).length+' >>\nstream\n'+commands+'endstream'));
 });
 const xref=length;add('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
 for(let i=1;i<offsets.length;i++)add(String(offsets[i]).padStart(10,'0')+' 00000 n \n');
 add('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
 return new Blob(chunks,{type:'application/pdf'});
}
function aborted(signal?:AbortSignal){if(signal?.aborted)throw new DOMException('Aborted','AbortError');}
function wrap(ctx:CanvasRenderingContext2D,text:string,max:number):string[]{
 const lines:string[]=[];
 for(const paragraph of text.split(/\r\n|\r|\n/)){
  let line='';
  for(const token of paragraph.match(/\S+\s*|\s+/gu)??[]){
   if(ctx.measureText(line+token).width<=max){line+=token;continue;}
   if(line){lines.push(line.trimEnd());line='';}
   if(ctx.measureText(token).width<=max){line=token;continue;}
   // Split a long unbroken value rather than clipping it.
   for(const ch of Array.from(token)){if(line&&ctx.measureText(line+ch).width>max){lines.push(line);line='';}line+=ch;}
  }
  lines.push(line.trimEnd());
 }
 return lines.length?lines:[''];
}
const SCALE=1.5,PAD=8,MAX_PAGES=10000,MAX_BYTES=512_000_000;
const imageSize=(page:PdfImage)=>page.bytes instanceof Blob?page.bytes.size:page.bytes.byteLength;
async function jpeg(canvas:HTMLCanvasElement,quality:number):Promise<PdfImage>{
 const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('تولید تصویر PDF ناموفق بود.')),'image/jpeg',quality));
 return {bytes:blob,width:canvas.width,height:canvas.height};
}
export async function renderReportPdf(data:ExportPdfData,signal?:AbortSignal):Promise<Blob>{
 return renderReportPdfSections([data],signal);
}
// The ordinary report and query-report sections share exactly this page
// renderer, byte budget, physical PDF writer and continuous page numbering.
export async function renderReportPdfSections(sections:ExportPdfData[],signal?:AbortSignal):Promise<Blob>{
 if(!Array.isArray(sections)||!sections.length||sections.length>MAX_PAGES)throw new Error('ساختار داده PDF معتبر نیست.');
 const pages:PdfImage[]=[];
 const large=sections.reduce((sum,data)=>sum+(data?.rows?.length??0),0)>1000;
 for(const data of sections){
  aborted(signal);
  const ref=data?.independentPrintSettings?.font??data?.printTemplate?.font;
  const font=ref?await loadReportPrintFont(data.printFont,ref,signal):null;
  try{await renderPdf(data,signal,font?.family??defaultReportFontFamily,pages,large);}finally{font?.release();}
 }
 aborted(signal);return imagePagesPdf(pages);
}
function independentPaper(settings:IndependentPrintSettings){
 const sizes:Record<string,[number,number]>={A3:[297,420],A4:[210,297],A5:[148,210],Letter:[215.9,279.4],Legal:[215.9,355.6]};
 let [w,h]=settings.paper==='custom'?[settings.customWidthMm!,settings.customHeightMm!]:sizes[settings.paper];
 if((settings.orientation==='portrait'&&w>h)||(settings.orientation==='landscape'&&w<h))[w,h]=[h,w];
 return {w:w*4,h:h*4,ptW:w*72/25.4,ptH:h*72/25.4};
}
async function renderPdf(data:ExportPdfData,signal:AbortSignal|undefined,family:string,pages:PdfImage[],large:boolean):Promise<void>{
 if(!data||!Array.isArray(data.headers)||!data.headers.length||!Array.isArray(data.rows)||data.rows.some(r=>r.length!==data.headers.length))
  throw new Error('ساختار داده PDF معتبر نیست.');
 aborted(signal);
 const template=data.printTemplate;
 if(template&&!validPrintTemplate(template))throw new Error('قالب چاپ گزارش معتبر نیست.');
 const settings=freezePrintSettings(data.independentPrintSettings);
 const points=(pt:number)=>Math.round(pt*4*25.4/72);
 const layout={...(template?.layout??defaultPrintLayout()),...(settings?{bodySize:points(settings.bodySizePt),titleSize:points(settings.titleSizePt)}:{})};
 const headerSize=settings?points(settings.headerSizePt):layout.bodySize,footerSize=settings?points(settings.footerSizePt):layout.bodySize;
 const BODY=layout.bodySize+'px '+family,HEADER='bold '+headerSize+'px '+family,TITLE='bold '+layout.titleSize+'px '+family,FOOTER=footerSize+'px '+family;
 const LINE=Math.ceil(Math.max(layout.bodySize,headerSize,footerSize)*21/16),TITLE_LINE=Math.ceil(layout.titleSize*30/23),ROWNUM=Math.max(58,Math.ceil(58*layout.bodySize/16));
 const drawLines=(ctx:CanvasRenderingContext2D,lines:string[],x:number,y:number,width:number,center=false)=>{
  ctx.textAlign=center?'center':'right';ctx.textBaseline='top';
  lines.forEach((line,i)=>{ctx.direction=/[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff]/u.test(line)?'rtl':'ltr';ctx.fillText(line,center?x+width/2:x+width-PAD,y+PAD+i*LINE);});
 };
 // Use existing deployed CSS font for consistent Persian rendering.
 await Promise.all([document.fonts.load(BODY,'گزارش فارسی'),document.fonts.load(TITLE,'گزارش فارسی'),document.fonts.load(HEADER,'گزارش فارسی'),document.fonts.load(FOOTER,'گزارش فارسی')]);await document.fonts.ready;aborted(signal);
 let logo:HTMLImageElement|null=null;
 if(layout.logoPng){
  logo=new Image();logo.src=layout.logoPng;
  try{await logo.decode();}catch{throw new Error('تصویر لوگوی قالب چاپ معتبر نیست.');}
  aborted(signal);
  if(!logo.naturalWidth||!logo.naturalHeight||logo.naturalWidth>384||logo.naturalHeight>192)throw new Error('ابعاد لوگوی قالب چاپ معتبر نیست.');
 }
 const M=template?template.marginMm*4:36;
 const ml=settings?settings.margins.leftMm*4:M,mr=settings?settings.margins.rightMm*4:M;
 const mt=settings?settings.margins.topMm*4:M,mb=settings?settings.margins.bottomMm*4:M;
 const headerColor=template?.headerColor??'#176e69',headerInk=template?printHeaderInk(headerColor):'#ffffff';
 const axes=data.pivotRowHeaders??0,pivot=axes>0;
 if(!Number.isInteger(axes)||axes<0||axes>4||axes>=data.headers.length||
    (pivot&&(!Number.isSafeInteger(data.pivotSourceRows)||data.pivotSourceRows!<0||
     !data.rows.length||!Array.isArray(data.pivotSubtotalRows)||data.pivotSubtotalRows.some(i=>!Number.isInteger(i)||i<0||i>=data.rows.length-1))))
  throw new Error('ساختار جدول متقاطع PDF معتبر نیست.');
 const subtotalRows=new Set(data.pivotSubtotalRows??[]);
 const hierarchy=pivot&&data.pivotRowKeys!==undefined;
 const rowKeys=data.pivotRowKeys??[],columnKeys=data.pivotColumnKeys??[],depth=data.pivotColumnDepth??0,measures=data.pivotMeasureLabels??[];
 const validKey=(key:PivotKey,max:number)=>Array.isArray(key)&&key.length>0&&key.length<=max&&key.every(v=>v===null||typeof v==='string');
 if(hierarchy&&(!Array.isArray(rowKeys)||rowKeys.length!==data.rows.length-1||rowKeys.some((k,i)=>!validKey(k,axes)||(k.length<axes)!==subtotalRows.has(i))||
    !Array.isArray(columnKeys)||!Number.isInteger(depth)||depth<1||depth>4||columnKeys.some(k=>!validKey(k,depth))||
    !Array.isArray(measures)||measures.length<1||measures.length>8||measures.some(m=>typeof m!=='string')||
    axes+(columnKeys.length+1)*measures.length!==data.headers.length))throw new Error('ساختار گروه‌بندی PDF معتبر نیست.');
 // Keep moderate matrices on a single landscape page width. Larger
 // matrices use A3/A2, then complete, clearly numbered horizontal bands.
 const fontScale=Math.max(1,layout.bodySize/16),axisWidth=(axes===1?245:185)*fontScale,valueWidth=102*fontScale;
 const needed=ml+mr+axes*axisWidth+(data.headers.length-axes)*valueWidth;
 const paper=settings?independentPaper(settings):printPaper(template,needed,pivot);
 const W=paper.w,H=paper.h,contentWidth=W-ml-mr;
 const logoScale=logo?Math.min(132/logo.naturalWidth,66/logo.naturalHeight):0;
 const logoW=logo?logo.naturalWidth*logoScale:0,logoH=logo?logo.naturalHeight*logoScale:0;
 const logoCentered=!!logo&&layout.logoAlignment==='center';
 const logoX=layout.logoAlignment==='left'?ml:layout.logoAlignment==='right'?W-mr-logoW:(W-logoW)/2;
 const headerLeft=logo&&layout.logoAlignment==='left'?ml+logoW+16:ml;
 const headerRight=logo&&layout.logoAlignment==='right'?W-mr-logoW-16:W-mr;
 const headerTop=mt+(logoCentered?logoH+8:0);
 const alignedX=(align:PrintAlignment,left:number,right:number)=>align==='left'?left:align==='center'?(left+right)/2:right;
 const canvas=document.createElement('canvas');const scale=Math.min(large?1.15:SCALE,Math.sqrt(9_200_000/(W*H)));
 canvas.width=Math.max(1,Math.round(W*scale));canvas.height=Math.max(1,Math.round(H*scale));
 const ctx=canvas.getContext('2d');if(!ctx)throw new Error('مرورگر امکان ساخت PDF را ندارد.');
 ctx.scale(canvas.width/W,canvas.height/H);
 let totalBytes=pages.reduce((sum,page)=>sum+imageSize(page),0);
 const headerWidth=headerRight-headerLeft-2*PAD;
 const footerWidth=contentWidth-2*PAD;
 const pageNumber=template?.showPageNumbers!==false;
 const free=template?.elementPlacement;
 const freeHeader=free?free.headerHeightMm*4:0,freeFooter=free?free.footerHeightMm*4:0;
 const placedRect=(kind:PrintBlockKind)=>{
  const footer=printBand(kind)==='footer';
  return printBlockRect(free!.blocks.find(b=>b.kind===kind)!,contentWidth,footer?freeFooter:freeHeader,ml,footer?H-mb-freeFooter:mt);
 };
 const drawPlaced=(kind:PrintBlockKind,value:string,alignment:PrintAlignment,font:string,lineHeight:number,color:string)=>{
  if(!value.trim())return;
  const r=placedRect(kind),pad=3,width=r.width-2*pad;
  ctx.font=font;
  const lines=wrap(ctx,value,width);
  if(width<=0||lines.length*lineHeight>r.height-2*pad||lines.some(line=>ctx.measureText(line).width>width))
   throw new Error('فضای عنصر «'+printBlockLabels[kind]+'» برای متن کافی نیست؛ اندازه عنصر یا فونت را تغییر دهید.');
  ctx.fillStyle=color;ctx.direction='rtl';ctx.textAlign=alignment;ctx.textBaseline='top';
  const y=r.y+(r.height-lines.length*lineHeight)/2;
  lines.forEach((line,i)=>ctx.fillText(line,alignedX(alignment,r.x+pad,r.x+r.width-pad),y+i*lineHeight));
 };
 const paintHeader=(title:string[],subtitle:string[],summary:string)=>{
  ctx.fillStyle='#ffffff';ctx.fillRect(0,0,W,H);
  if(free){
   drawPlaced('title',template?.title.trim()||data.title,layout.titleAlignment,TITLE,TITLE_LINE,layout.titleColor);
   drawPlaced('header',template?.headerText.trim()??'',layout.headerAlignment,BODY,LINE,'#52606d');
   drawPlaced('summary',summary,layout.headerAlignment,BODY,LINE,'#52606d');
   if(logo){
    const r=placedRect('logo'),scale=Math.min(r.width/logo.naturalWidth,r.height/logo.naturalHeight);
    const w=logo.naturalWidth*scale,h=logo.naturalHeight*scale;
    const x=alignedX(layout.logoAlignment,r.x,r.x+r.width-w);
    ctx.drawImage(logo,x,r.y+(r.height-h)/2,w,h);
   }
   return;
  }
  if(logo)ctx.drawImage(logo,logoX,mt,logoW,logoH);
  ctx.fillStyle=layout.titleColor;ctx.font=TITLE;ctx.direction='rtl';ctx.textAlign=layout.titleAlignment;ctx.textBaseline='top';
  title.forEach((line,i)=>ctx.fillText(line,alignedX(layout.titleAlignment,headerLeft,headerRight),headerTop+i*TITLE_LINE));
  ctx.font=BODY;ctx.fillStyle='#52606d';ctx.direction='rtl';ctx.textAlign=layout.headerAlignment;
  subtitle.forEach((line,i)=>ctx.fillText(line,alignedX(layout.headerAlignment,headerLeft,headerRight),headerTop+title.length*TITLE_LINE+5+i*LINE));
 };
 const paintFooter=(footer:string[],footerHeight:number)=>{
  if(free){
   drawPlaced('footer',template?.footerText.trim()??'',layout.footerAlignment,BODY,LINE,'#52606d');
   if(pageNumber)drawPlaced('pageNumber','صفحه '+(pages.length+1),layout.footerAlignment,BODY,LINE,'#52606d');
   return;
  }
  ctx.font=FOOTER;ctx.fillStyle='#52606d';ctx.direction='rtl';ctx.textAlign=layout.footerAlignment;ctx.textBaseline='top';
  const footerX=alignedX(layout.footerAlignment,ml,W-mr);
  footer.forEach((line,i)=>ctx.fillText(line,footerX,H-mb-footerHeight+i*LINE));
  if(pageNumber)ctx.fillText('صفحه '+(pages.length+1),footerX,H-mb-LINE+6);
 };
 const appendPage=async()=>{
  aborted(signal);
  if(pages.length>=MAX_PAGES)throw new Error('تعداد صفحات PDF از ۱۰٬۰۰۰ بیشتر است؛ گزارش را محدود کنید.');
  const page=await jpeg(canvas,large?0.76:0.9);totalBytes+=imageSize(page);
  if(totalBytes>MAX_BYTES)throw new Error('حجم PDF بیش از ۵۱۲ مگابایت است؛ گزارش را محدود کنید.');
  pages.push({...page,widthPoints:paper.ptW,heightPoints:paper.ptH});
 };
 const placement=data.chartOnly?'before':template?.chartPlacement??'none';
 if(placement!=='none'&&(!Array.isArray(data.charts)||data.charts.length>20))
  throw new Error('اطلاعات نمودارهای چاپی در دسترس نیست؛ گزارش را بازخوانی کنید.');
 const renderCharts=async()=>{
  for(const chart of data.charts??[]){
   aborted(signal);
   if(!chart?.definition||typeof chart.definition.title!=='string')throw new Error('ساختار نمودار چاپی معتبر نیست.');
   for(const part of paginatePrintChart(chart)){
    aborted(signal);
    if(pages.length>=MAX_PAGES)throw new Error('تعداد صفحات PDF از ۱۰٬۰۰۰ بیشتر است؛ گزارش یا نمودارها را محدود کنید.');
    ctx.font=TITLE;const title=wrap(ctx,template?.title.trim()||data.title,headerWidth);
    ctx.font=BODY;
    const chartSummary=data.chartOnly||template?.showSummary===false?'':(pivot?'تعداد رکوردهای مبنا: '+data.pivotSourceRows!.toLocaleString('fa-IR'):'تعداد ردیف‌ها: '+data.rows.length.toLocaleString('fa-IR'));
    const subtitle=[...(template?.headerText.trim()?wrap(ctx,template.headerText,headerWidth):[]),...(chartSummary?wrap(ctx,chartSummary,headerWidth):[])];
    const footer=template?.footerText.trim()?wrap(ctx,template.footerText,footerWidth):[];
    const footerHeight=footer.length*LINE+(pageNumber?LINE:0);
    const bottom=H-mb-(free?freeFooter:footerHeight)-7;
    paintHeader(title,subtitle,chartSummary);
    let top=(free?mt+freeHeader:Math.max(headerTop+title.length*TITLE_LINE+subtitle.length*LINE,mt+logoH))+17;
    ctx.font=HEADER;ctx.fillStyle=layout.titleColor;ctx.textBaseline='top';ctx.textAlign='right';ctx.direction='rtl';
    const chartTitle=wrap(ctx,chart.definition.title,footerWidth);
    chartTitle.forEach((line,i)=>ctx.fillText(line,W-mr,top+i*LINE));top+=chartTitle.length*LINE+6;
    if(part.end>0&&part.end-part.start<part.total){
     ctx.font=BODY;ctx.fillStyle='#52606d';
     ctx.fillText('دسته‌های '+(part.start+1)+' تا '+part.end+' از '+part.total,W-mr,top);top+=LINE+8;
    }
    const height=bottom-top-10;
    if(height<160)throw new Error('فضای کافی برای نمودار در قالب چاپ وجود ندارد؛ سربرگ یا حاشیه را کاهش دهید.');
    let message=part.message;
    if(!message&&chart.definition.type==='kpi'){
     const value=part.chart.series[0]?.values[0]??null;
     ctx.font='bold '+Math.min(82,layout.titleSize*3)+'px '+family;ctx.textAlign='center';ctx.fillStyle=layout.titleColor;
     ctx.fillText(chartValueText(value),W/2,top+height*.32);
     ctx.font=BODY;ctx.fillStyle='#52606d';
     wrap(ctx,part.chart.series[0].label,footerWidth).forEach((line,i)=>ctx.fillText(line,W/2,top+height*.55+i*LINE));
    }else if(!message){
     try{
      const image=await renderPrintChart(part,contentWidth,height,layout.bodySize,family);
      aborted(signal);ctx.drawImage(image,ml,top,contentWidth,height);
     }catch{aborted(signal);message='تولید تصویر نمودار ناموفق بود؛ تنظیمات نمودار را بررسی کنید.';}
    }
    if(message){
     ctx.font=BODY;ctx.fillStyle='#52606d';ctx.textAlign='right';ctx.direction='rtl';
     wrap(ctx,message,footerWidth).forEach((line,i)=>ctx.fillText(line,W-mr,top+12+i*LINE));
    }
    paintFooter(footer,footerHeight);await appendPage();
   }
  }
 };
 if(placement==='before')await renderCharts();
 if(data.chartOnly){if(!data.charts?.length)throw new Error('ساختار نمودار چاپی معتبر نیست.');return;}
 const groupSize=hierarchy?measures.length:1;
 const available=Math.floor((contentWidth-axes*axisWidth)/valueWidth);
 const capacity=pivot?Math.max(groupSize,Math.floor(available/groupSize)*groupSize):(settings||template&&(template.paper!=='auto'||layout.bodySize>16))?Math.max(1,Math.floor((contentWidth-ROWNUM)/(140*fontScale))):6;
 const bands=Math.ceil((data.headers.length-axes)/capacity);
 for(let band=0;band<bands;band++){
  // Repeat all row axis headings in each horizontal band so the printout
  // retains the identity of the rows even for wide pivot matrices.
  const start=axes+band*capacity,end=Math.min(start+capacity,data.headers.length);
  const indices=[...Array.from({length:axes},(_,i)=>i),...Array.from({length:end-start},(_,i)=>start+i)];
  const count=indices.length,tableWidth=contentWidth-(pivot?0:ROWNUM),tableRight=W-mr-(pivot?0:ROWNUM);
  const axisShare=pivot?Math.min(.6,axes*axisWidth/tableWidth):0;
  const widths=indices.map((_,i)=>pivot?(i<axes?tableWidth*axisShare/axes:tableWidth*(1-axisShare)/(count-axes)):tableWidth/count);
  const cellX=(i:number)=>tableRight-widths.slice(0,i+1).reduce((a,b)=>a+b,0);
  const spanWidth=(i:number,n:number)=>widths.slice(i,i+n).reduce((a,b)=>a+b,0);
  ctx.font=HEADER;
  const headings=indices.map((index,i)=>wrap(ctx,data.headers[index],widths[i]-2*PAD));
  const headers=hierarchy?pivotHeaderRows([...columnKeys,null].slice((start-axes)/groupSize,(end-axes)/groupSize),depth,measures):[];
  const wrappedHeaders=headers.map(level=>level.map(cell=>({...cell,lines:wrap(ctx,cell.label,spanWidth(axes+cell.start,cell.colspan)-2*PAD)})));
  const levelHeights=wrappedHeaders.map(level=>Math.max(36,...level.filter(c=>c.rowspan===1).map(c=>c.lines.length*LINE+2*PAD)));
  if(hierarchy){
   const ensure=(level:number,span:number,lines:string[])=>{
    const extra=lines.length*LINE+2*PAD-levelHeights.slice(level,level+span).reduce((a,b)=>a+b,0);
    if(extra>0)levelHeights[level+span-1]+=extra;
   };
   wrappedHeaders.forEach((level,i)=>level.forEach(c=>ensure(i,c.rowspan,c.lines)));
   headings.slice(0,axes).forEach(lines=>ensure(0,headers.length,lines));
  }
  const headerHeight=hierarchy?levelHeights.reduce((a,b)=>a+b,0):Math.max(36,Math.max(...headings.map(x=>x.length))*LINE+2*PAD);
  ctx.font=TITLE;
  const title=wrap(ctx,template?.title.trim()||data.title,headerRight-headerLeft-2*PAD);
  ctx.font=BODY;
  const summary=pivot?'تعداد رکوردهای مبنا: '+data.pivotSourceRows!.toLocaleString('fa-IR')+
   (data.pivotMeasureTitle?' | '+data.pivotMeasureTitle:'')+(bands>1?' | بخش ستون‌ها: '+(band+1)+' از '+bands:''):
   'تعداد ردیف‌ها: '+data.rows.length+' | بخش ستون‌ها: '+(band+1)+' از '+bands;
  const visibleSummary=template?.showSummary===false?(bands>1?'بخش ستون‌ها: '+(band+1)+' از '+bands:''):summary;
  const subtitle=[...(template?.headerText.trim()?wrap(ctx,template.headerText,headerRight-headerLeft-2*PAD):[]),
   ...(visibleSummary?wrap(ctx,visibleSummary,headerRight-headerLeft-2*PAD):[])];
  const footer=template?.footerText.trim()?wrap(ctx,template.footerText,contentWidth-2*PAD):[];
  const footerHeight=footer.length*LINE+(pageNumber?LINE:0);
  const top=(free?mt+freeHeader:Math.max(headerTop+title.length*TITLE_LINE+subtitle.length*LINE,mt+logoH))+17;
  const bottom=H-mb-(free?freeFooter:footerHeight)-7;
  if(top+headerHeight+36>bottom)throw new Error('عنوان گزارش یا ستون‌ها برای صفحه PDF بیش از حد طولانی است.');
  let y=0;
  let pageRows:{index:number;y:number;height:number}[]=[];
  const newPage=()=>{
   paintHeader(title,subtitle,visibleSummary);
   ctx.fillStyle=headerColor;ctx.fillRect(ml,top,contentWidth,headerHeight);ctx.fillStyle=headerInk;ctx.font=HEADER;
   if(!pivot)drawLines(ctx,['ردیف'],tableRight,top,ROWNUM);
   if(hierarchy){
    ctx.strokeStyle='#48928e';ctx.lineWidth=1;
    const headerCell=(lines:string[],i:number,span:number,offset:number,height:number)=>{
     const width=spanWidth(i,span),x=cellX(i+span-1);
     ctx.strokeRect(x,top+offset,width,height);
     drawLines(ctx,lines,x,top+offset+(height-lines.length*LINE-2*PAD)/2,width,true);
    };
    headings.slice(0,axes).forEach((lines,i)=>headerCell(lines,i,1,0,headerHeight));
    wrappedHeaders.forEach((level,l)=>level.forEach(c=>headerCell(c.lines,axes+c.start,c.colspan,
     levelHeights.slice(0,l).reduce((a,b)=>a+b,0),levelHeights.slice(l,l+c.rowspan).reduce((a,b)=>a+b,0))));
   }else headings.forEach((lines,i)=>drawLines(ctx,lines,cellX(i),top,widths[i],pivot&&i>=axes));
   pageRows=[];y=top+headerHeight;
  };
  const finish=async()=>{
   aborted(signal);
   if(pages.length>=MAX_PAGES)throw new Error('تعداد صفحات PDF از ۱۰٬۰۰۰ بیشتر است؛ گزارش را محدود کنید.');
   if(hierarchy){
    // Merge within each physical page and repeat the label on continuation pages.
    const spans=pivotAxisSpans(pageRows.map(r=>rowKeys[r.index]??null),axes);
    pageRows.forEach((r,p)=>spans[p].forEach((span,i)=>{
     if(span<=1)return;
     const height=pageRows[p+span-1].y+pageRows[p+span-1].height-r.y,x=cellX(i);
     ctx.fillStyle='#f1f5f5';ctx.fillRect(x,r.y,widths[i],height);
     ctx.strokeStyle='#d7dfe0';ctx.strokeRect(x,r.y,widths[i],height);
     ctx.font=BODY;ctx.fillStyle='#172b32';
     const lines=wrap(ctx,data.rows[r.index][i],widths[i]-2*PAD);
     drawLines(ctx,lines,x,r.y+(height-lines.length*LINE-2*PAD)/2,widths[i]);
    }));
   }
   paintFooter(footer,footerHeight);await appendPage();
  };
  newPage();
  for(let r=0;r<data.rows.length;r++){
   aborted(signal);
   const grand=pivot&&r===data.rows.length-1,subtotal=pivot&&subtotalRows.has(r);
   const emphasized=grand||subtotal;
   ctx.font=emphasized?HEADER:BODY;
   const lines=indices.map((index,i)=>wrap(ctx,data.rows[r][index],widths[i]-2*PAD));
   const rowHeight=Math.max(35,Math.max(...lines.map(x=>x.length))*LINE+2*PAD);
   if(rowHeight>bottom-(top+headerHeight))throw new Error('متن یکی از سلول‌ها در یک صفحه PDF جا نمی‌شود؛ ستون را محدود کنید.');
   if(y+rowHeight>bottom){await finish();newPage();}
   ctx.fillStyle=grand?headerColor:subtotal?'#d1e7e4':r%2===0?'#f1f5f5':'#ffffff';ctx.fillRect(ml,y,contentWidth,rowHeight);
   ctx.strokeStyle='#d7dfe0';ctx.lineWidth=1;if(!pivot)ctx.strokeRect(tableRight,y,ROWNUM,rowHeight);
   for(let i=0;i<count;i++)ctx.strokeRect(cellX(i),y,widths[i],rowHeight);
   ctx.font=emphasized?HEADER:BODY;ctx.fillStyle=grand?headerInk:'#172b32';if(!pivot)drawLines(ctx,[String(r+1)],tableRight,y,ROWNUM);
   lines.forEach((part,i)=>drawLines(ctx,part,cellX(i),y,widths[i],pivot&&i>=axes));pageRows.push({index:r,y,height:rowHeight});y+=rowHeight;
  }
  if(!data.rows.length){ctx.font=BODY;ctx.fillStyle='#52606d';drawLines(ctx,['هیچ رکوردی مطابق فیلترها یافت نشد.'],ml,y,contentWidth);}
  await finish();
 }
 if(placement==='after')await renderCharts();
 aborted(signal);
}
