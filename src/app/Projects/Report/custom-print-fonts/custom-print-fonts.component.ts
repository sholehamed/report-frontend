import {Component,OnInit,OnDestroy} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {PanelModule} from 'primeng/panel';
import {Subscription} from 'rxjs';
import {CustomPrintFontService,ManagedFont,FontUpload,managedCatalog,managedFont,uploadValid} from './custom-print-font.service';
import {fontKey} from '../create-report/query-designer/independent-print-settings';

@Component({selector:'app-custom-print-fonts',standalone:true,imports:[FormsModule,PanelModule],
 templateUrl:'./custom-print-fonts.component.html',styleUrl:'./custom-print-fonts.component.scss'})
export class CustomPrintFontsComponent implements OnInit,OnDestroy{
 fonts:ManagedFont[]=[];previous:ManagedFont|null=null;
 displayName='';licenseDeclaration='';confirmsEmbeddingRights=false;
 regular:File|null=null;bold:File|null=null;
 busy=false;available=false;uncertain=false;error='';notice='';
 private pending?:Subscription;
 private destroyed=false;
 readonly key=fontKey;
 constructor(private api:CustomPrintFontService){}
 ngOnInit(){this.reload();}
 ngOnDestroy(){this.destroyed=true;this.pending?.unsubscribe();}
 get editable(){return this.available&&!this.busy&&!this.uncertain;}
 private input():FontUpload|null{
  return this.regular?{displayName:this.displayName,licenseDeclaration:this.licenseDeclaration,
   confirmsEmbeddingRights:this.confirmsEmbeddingRights,regular:this.regular,bold:this.bold}:null;
 }
 get canUpload(){const input=this.input();return this.editable&&!!input&&uploadValid(input);}
 reload(){
  if(this.busy||this.destroyed)return;
  this.busy=true;this.available=false;this.error='';this.notice='';
  this.pending=this.api.list().subscribe({
   next:value=>{
    if(this.destroyed)return;
    try{
     this.fonts=managedCatalog(value);this.available=true;
     if(this.uncertain)this.notice='فهرست سرور بازخوانی شد. نتیجه ثبت قبلی را بررسی کنید؛ ارسال مجدد خودکار انجام نمی‌شود.';
     if(this.previous&&!this.fonts.some(f=>fontKey(f.reference)===fontKey(this.previous!.reference)))this.previous=null;
    }catch{this.fonts=[];this.error='فهرست فونت‌های سرور معتبر نیست.';}
    this.busy=false;
   },
   error:()=>{if(!this.destroyed){this.busy=false;this.fonts=[];this.error='مدیریت فونت‌ها فعال نیست یا دسترسی لازم را ندارید.';}}
  });
 }
 startVersion(item:ManagedFont,regularInput:HTMLInputElement,boldInput:HTMLInputElement){
  if(!this.editable||!this.fonts.some(f=>fontKey(f.reference)===fontKey(item.reference)))return;
  this.clearForm(regularInput,boldInput);
  this.previous=item;this.displayName=item.displayName;this.licenseDeclaration=item.licenseDeclaration;
 }
 newFamily(regularInput:HTMLInputElement,boldInput:HTMLInputElement){
  if(this.busy||!this.available)return;
  this.uncertain=false;this.error='';this.notice='';this.clearForm(regularInput,boldInput);
 }
 private clearForm(regularInput:HTMLInputElement,boldInput:HTMLInputElement){
  this.previous=null;this.displayName='';this.licenseDeclaration='';this.confirmsEmbeddingRights=false;
  this.regular=null;this.bold=null;regularInput.value='';boldInput.value='';
 }
 choose(event:Event,bold:boolean){
  if(!this.editable)return;
  const target=event.target as HTMLInputElement;
  const selected=target.files?.[0]??null;
  if(bold)this.bold=selected;else this.regular=selected;
 }
 submit(regularInput:HTMLInputElement,boldInput:HTMLInputElement){
  const input=this.input();if(!input||!this.canUpload||this.destroyed)return;
  const previous=this.previous?.reference??null;
  this.busy=true;this.error='';this.notice='';
  const failure=()=>{if(!this.destroyed){
   this.busy=false;this.uncertain=true;
   this.error='نتیجه ثبت قطعی نیست یا درخواست رد شده است. فهرست را بازخوانی کنید و قبل از ثبت جدید نتیجه را بررسی کنید.';
  }};
  try{
   this.pending=this.api.upload(input,previous).subscribe({
    next:value=>{
     if(this.destroyed)return;
     try{
      const item=managedFont(value);
      if(previous&&item.reference.familyId!==previous.familyId)throw new Error('unexpected family');
      const key=fontKey(item.reference);
      this.fonts=[...this.fonts.filter(f=>fontKey(f.reference)!==key),item];
      this.clearForm(regularInput,boldInput);
      this.busy=false;this.notice='نسخه فونت با موفقیت ثبت شد.';
     }catch{failure();}
    },error:failure
   });
  }catch{failure();}
 }
}
