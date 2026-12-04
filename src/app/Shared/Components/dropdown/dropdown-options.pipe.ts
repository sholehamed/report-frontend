import {Pipe,PipeTransform} from '@angular/core';

export interface DropdownOption {value:any;label:string;disabled?:boolean}

/** Maps semantic DTOs to the shared dropdown contract without mutating their values. */
@Pipe({name:'dropdownOptions',standalone:true,pure:true})
export class DropdownOptionsPipe implements PipeTransform {
 private previous:DropdownOption[]=[];
 transform(items:readonly any[]|null|undefined, valueKey='value', labelPattern='{label}', prefix:readonly DropdownOption[]=[]):DropdownOption[]{
  const next=[...prefix,...(items??[]).map(item=>({
   value:valueKey==='$item'?item:item?.[valueKey],
   label:labelPattern.replace(/\{([^}]+)\}/g,(_,keys:string)=>{
    const value=keys.split('|').map(key=>key==='$item'?item:item?.[key]).find(v=>v!==undefined&&v!==null&&v!=='');
    return value==null?'':String(value);
   }),
   ...(item?.disabled?{disabled:true}:{})
  }))];
  // Avoid replacing the PrimeNG list when a derived getter returns equivalent options.
  if(next.length===this.previous.length&&next.every((o,i)=>Object.is(o.value,this.previous[i].value)&&o.label===this.previous[i].label&&!!o.disabled===!!this.previous[i].disabled))return this.previous;
  return this.previous=next;
 }
}
