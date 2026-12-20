export interface ExportPdfData {title:string;headers:string[];rows:string[][];pivotRowHeaders?:number;pivotSourceRows?:number;pivotSubtotalRows?:number[];pivotMeasureTitle?:string}
export interface PdfImage {bytes:Uint8Array;width:number;height:number}

// A minimal PDF 1.4 image-page writer. Offsets count bytes, not JavaScript characters.
// PDF content is rasterized so the browser handles Persian glyph shaping and mixed-direction text.
export function imagePagesPdf(pages:PdfImage[]):Blob{
 if(!pages.length)throw new Error('هیچ صفحه‌ای برای PDF وجود ندارد.');
 const chunks:Uint8Array[]=[];const offsets:number[]=[0];let length=0;
 const encoder=new TextEncoder();
 const add=(value:string|Uint8Array)=>{const bytes=typeof value==='string'?encoder.encode(value):value;chunks.push(bytes);length+=bytes.byteLength;};
 const object=(id:number,body:()=>void)=>{offsets[id]=length;add(id+' 0 obj\n');body();add('\nendobj\n');};
 add('%PDF-1.4\n');add(new Uint8Array([37,226,227,207,211,10]));
 object(1,()=>add('<< /Type /Catalog /Pages 2 0 R >>'));
 object(2,()=>add('<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>'));
 pages.forEach((page,i)=>{
  const id=3+i*3,image=id+1,content=id+2;
  object(id,()=>add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 841.89 595.28] /Resources << /XObject << /Im0 '+image+' 0 R >> >> /Contents '+content+' 0 R >>'));
  object(image,()=>{add('<< /Type /XObject /Subtype /Image /Width '+page.width+' /Height '+page.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+page.bytes.length+' >>\nstream\n');add(page.bytes);add('\nendstream');});
  const commands='q\n841.89 0 0 595.28 0 0 cm\n/Im0 Do\nQ\n';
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
const W=1190,H=842,M=36,SCALE=1.5,LINE=21,PAD=8,ROWNUM=58,MAX_PAGES=100;
const BODY='16px Vazir, Arial, sans-serif',HEADER='bold 16px Vazir, Arial, sans-serif';
function drawLines(ctx:CanvasRenderingContext2D,lines:string[],x:number,y:number,width:number,center=false){
 ctx.textAlign=center?'center':'right';ctx.textBaseline='top';
 lines.forEach((line,i)=>{ctx.direction=/[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff]/u.test(line)?'rtl':'ltr';ctx.fillText(line,center?x+width/2:x+width-PAD,y+PAD+i*LINE);});
}
async function jpeg(canvas:HTMLCanvasElement):Promise<PdfImage>{
 const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('تولید تصویر PDF ناموفق بود.')),'image/jpeg',0.9));
 return {bytes:new Uint8Array(await blob.arrayBuffer()),width:canvas.width,height:canvas.height};
}
export async function renderReportPdf(data:ExportPdfData,signal?:AbortSignal):Promise<Blob>{
 if(!data||!Array.isArray(data.headers)||!data.headers.length||!Array.isArray(data.rows)||data.rows.some(r=>r.length!==data.headers.length))
  throw new Error('ساختار داده PDF معتبر نیست.');
 aborted(signal);
 // Use existing deployed CSS font, not a separately distributed font file.
 await document.fonts.load(BODY,'گزارش فارسی');await document.fonts.ready;aborted(signal);
 const canvas=document.createElement('canvas');canvas.width=Math.round(W*SCALE);canvas.height=Math.round(H*SCALE);
 const ctx=canvas.getContext('2d');if(!ctx)throw new Error('مرورگر امکان ساخت PDF را ندارد.');
 ctx.scale(canvas.width/W,canvas.height/H);
 const pages:PdfImage[]=[];let totalBytes=0;
 const axes=data.pivotRowHeaders??0,pivot=axes>0;
 if(!Number.isInteger(axes)||axes<0||axes>4||axes>=data.headers.length||
    (pivot&&(!Number.isSafeInteger(data.pivotSourceRows)||data.pivotSourceRows!<0||
     !data.rows.length||!Array.isArray(data.pivotSubtotalRows)||data.pivotSubtotalRows.some(i=>!Number.isInteger(i)||i<0||i>=data.rows.length-1))))
  throw new Error('ساختار جدول متقاطع PDF معتبر نیست.');
 const subtotalRows=new Set(data.pivotSubtotalRows??[]);
 const capacity=pivot?Math.max(1,6-axes):6;
 const bands=Math.ceil((data.headers.length-axes)/capacity);
 for(let band=0;band<bands;band++){
  // Repeat all row axis headings in each horizontal band so the printout
  // retains the identity of the rows even for wide pivot matrices.
  const start=axes+band*capacity,end=Math.min(start+capacity,data.headers.length);
  const indices=[...Array.from({length:axes},(_,i)=>i),...Array.from({length:end-start},(_,i)=>start+i)];
  const count=indices.length,tableWidth=W-2*M-(pivot?0:ROWNUM),tableRight=W-M-(pivot?0:ROWNUM);
  const axisShare=pivot?(axes===1 ? 0.43 :Math.min(.60,.28+axes*.08)):0;
  const widths=indices.map((_,i)=>pivot?(i<axes?tableWidth*axisShare/axes:tableWidth*(1-axisShare)/(count-axes)):tableWidth/count);
  const cellX=(i:number)=>tableRight-widths.slice(0,i+1).reduce((a,b)=>a+b,0);
  ctx.font=HEADER;
  const headings=indices.map((index,i)=>wrap(ctx,data.headers[index],widths[i]-2*PAD));
  const headerHeight=Math.max(36,Math.max(...headings.map(x=>x.length))*LINE+2*PAD);
  ctx.font='bold 23px Vazir, Arial, sans-serif';
  const title=wrap(ctx,data.title,W-2*M-2*PAD);
  ctx.font=BODY;
  const summary=pivot?'تعداد رکوردهای مبنا: '+data.pivotSourceRows!.toLocaleString('fa-IR')+
   (data.pivotMeasureTitle?' | '+data.pivotMeasureTitle:'')+(bands>1?' | بخش ستون‌ها: '+(band+1)+' از '+bands:''):
   'تعداد ردیف‌ها: '+data.rows.length+' | بخش ستون‌ها: '+(band+1)+' از '+bands;
  const subtitle=wrap(ctx,summary,W-2*M-2*PAD);
  const top=M+title.length*30+subtitle.length*LINE+17;
  const bottom=H-M-28;
  if(top+headerHeight+36>bottom)throw new Error('عنوان گزارش یا ستون‌ها برای صفحه PDF بیش از حد طولانی است.');
  let y=0;
  const newPage=()=>{
   ctx.fillStyle='#ffffff';ctx.fillRect(0,0,W,H);
   ctx.fillStyle='#153d40';ctx.font='bold 23px Vazir, Arial, sans-serif';ctx.direction='rtl';ctx.textAlign='right';ctx.textBaseline='top';
   title.forEach((line,i)=>ctx.fillText(line,W-M,M+i*30));
   ctx.font=BODY;ctx.fillStyle='#52606d';ctx.direction='rtl';subtitle.forEach((line,i)=>ctx.fillText(line,W-M,M+title.length*30+5+i*LINE));
   ctx.fillStyle='#176e69';ctx.fillRect(M,top,W-2*M,headerHeight);ctx.fillStyle='#ffffff';ctx.font=HEADER;
   if(!pivot)drawLines(ctx,['ردیف'],tableRight,top,ROWNUM);
   headings.forEach((lines,i)=>drawLines(ctx,lines,cellX(i),top,widths[i],pivot&&i>=axes));
   y=top+headerHeight;
  };
  const finish=async()=>{
   aborted(signal);
   if(pages.length>=MAX_PAGES)throw new Error('تعداد صفحات PDF از ۱۰۰ بیشتر است؛ گزارش را محدود کنید.');
   ctx.font=BODY;ctx.fillStyle='#52606d';ctx.direction='rtl';ctx.textAlign='right';ctx.textBaseline='top';
   ctx.fillText('صفحه '+(pages.length+1),W-M,H-M-15);
   const page=await jpeg(canvas);totalBytes+=page.bytes.length;
   if(totalBytes>50_000_000)throw new Error('حجم PDF بیش از ۵۰ مگابایت است؛ گزارش را محدود کنید.');
   pages.push(page);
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
   ctx.fillStyle=grand?'#176e69':subtotal?'#d1e7e4':r%2===0?'#f1f5f5':'#ffffff';ctx.fillRect(M,y,W-2*M,rowHeight);
   ctx.strokeStyle='#d7dfe0';ctx.lineWidth=1;if(!pivot)ctx.strokeRect(tableRight,y,ROWNUM,rowHeight);
   for(let i=0;i<count;i++)ctx.strokeRect(cellX(i),y,widths[i],rowHeight);
   ctx.font=emphasized?HEADER:BODY;ctx.fillStyle=grand?'#ffffff':'#172b32';if(!pivot)drawLines(ctx,[String(r+1)],tableRight,y,ROWNUM);
   lines.forEach((part,i)=>drawLines(ctx,part,cellX(i),y,widths[i],pivot&&i>=axes));y+=rowHeight;
  }
  if(!data.rows.length){ctx.font=BODY;ctx.fillStyle='#52606d';drawLines(ctx,['هیچ رکوردی مطابق فیلترها یافت نشد.'],M,y,W-2*M);}
  await finish();
 }
 aborted(signal);return imagePagesPdf(pages);
}
