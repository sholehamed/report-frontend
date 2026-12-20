export interface ReportPrintTemplate {
 paper:'auto'|'A4'|'A3'|'A2';orientation:'portrait'|'landscape';marginMm:number;
 title:string;headerText:string;footerText:string;headerColor:string;showSummary:boolean;showPageNumbers:boolean;
}
export const defaultPrintTemplate=():ReportPrintTemplate=>({paper:'auto',orientation:'landscape',marginMm:9,title:'',headerText:'',footerText:'',headerColor:'#176e69',showSummary:true,showPageNumbers:true});
export function validPrintTemplate(t:ReportPrintTemplate):boolean{
 const validText=(v:string,max:number)=>typeof v==='string'&&v.length<=max&&!/[\u0000-\u001f\u007f-\u009f]/u.test(v);
 return !!t&&['auto','A4','A3','A2'].includes(t.paper)&&['portrait','landscape'].includes(t.orientation)&&
  (t.paper!=='auto'||t.orientation==='landscape')&&Number.isInteger(t.marginMm)&&t.marginMm>=6&&t.marginMm<=20&&
  validText(t.title,160)&&validText(t.headerText,160)&&validText(t.footerText,120)&&/^#[a-f0-9]{6}$/i.test(t.headerColor)&&
  typeof t.showSummary==='boolean'&&typeof t.showPageNumbers==='boolean';
}
export function printHeaderInk(color:string):string {
 const channels=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)/255).map(c=>c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4);
 const luminance=channels[0]*0.2126+channels[1]*0.7152+channels[2]*0.0722;
 return luminance>0.179?'#000000':'#ffffff';
}
export function printPaper(t:ReportPrintTemplate|null|undefined,needed:number,pivot:boolean){
 const size=t&&t.paper!=='auto'?t.paper:pivot&&needed>1684?'A2':pivot&&needed>1190?'A3':'A4';
 const paper=size==='A2'?{w:2380,h:1684,ptW:1683.78,ptH:1190.55}:size==='A3'?{w:1684,h:1190,ptW:1190.55,ptH:841.89}:{w:1190,h:842,ptW:841.89,ptH:595.28};
 return t?.orientation==='portrait'?{w:paper.h,h:paper.w,ptW:paper.ptH,ptH:paper.ptW}:paper;
}
