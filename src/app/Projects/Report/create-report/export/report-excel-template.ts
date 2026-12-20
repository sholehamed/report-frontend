export interface ReportExcelTemplate {
 headerColor:string;alternateColor:string;fontName:'Calibri'|'Arial'|'Tahoma';fontSize:number;columnWidth:number;axisWidth:number;
 wrapText:boolean;bandedRows:boolean;borders:boolean;freezeHeaders:boolean;autoFilter:boolean;showTitle:boolean;title:string;
}
export function defaultExcelTemplate():ReportExcelTemplate{
 return {headerColor:'#176e69',alternateColor:'#e9f3f2',fontName:'Tahoma',fontSize:11,columnWidth:22,axisWidth:38,wrapText:true,bandedRows:true,borders:true,freezeHeaders:true,autoFilter:true,showTitle:true,title:''};
}
export function validExcelTemplate(value:ReportExcelTemplate):boolean{
 const color=(v:unknown)=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
 const range=(v:number,min:number,max:number)=>Number.isInteger(v)&&v>=min&&v<=max;
 return !!value&&color(value.headerColor)&&color(value.alternateColor)&&['Calibri','Arial','Tahoma'].includes(value.fontName)&&
  range(value.fontSize,9,18)&&range(value.columnWidth,12,60)&&range(value.axisWidth,16,80)&&
  [value.wrapText,value.bandedRows,value.borders,value.freezeHeaders,value.autoFilter,value.showTitle].every(v=>typeof v==='boolean')&&
  typeof value.title==='string'&&value.title.length<=160&&!/[\u0000-\u001f\u007f-\u009f]/u.test(value.title);
}
