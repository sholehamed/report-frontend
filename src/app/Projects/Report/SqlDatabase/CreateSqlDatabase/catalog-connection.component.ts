import { Component, Input, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PanelModule } from 'primeng/panel';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { Subscription } from 'rxjs';
import { CatalogConnectionService, CatalogConnectionSettings, CatalogConnectionInput } from './catalog-connection.service';
import {reportUiFeatures} from '../../../../../environments/report-ui-features';

@Component({
    selector:'app-catalog-connection',standalone:true,
    imports:[FormsModule,PanelModule,ButtonModule,InputTextModule],
    template:`
    @if (allowed) {
        <p-panel header="اتصال اختصاصی گزارش‌ساز" styleClass="mt-4">
            @if (loading) {
                <p>در حال دریافت تنظیمات اتصال...</p>
            } @else if (settings) {
                <div dir="rtl" class="flex flex-col gap-4">
                    <div class="flex flex-wrap gap-3 items-center">
                        <span class="font-medium">پایگاه داده: {{settings.databaseName}}</span>
                        <span class="text-sm">{{settings.mode==='stored'?'اتصال اختصاصی ذخیره شده':
                            settings.mode==='configuration'?'اتصال فعلی از تنظیمات سرور':'اتصال اختصاصی تعریف نشده'}}</span>
                    </div>
                    <div class="grid grid-cols-12 gap-4">
                        <label class="col-span-12 md:col-span-6 flex flex-col gap-2" for="catalog-server">آدرس سرور SQL (Data Source)
                            <input id="catalog-server" pInputText dir="ltr" [(ngModel)]="server" (ngModelChange)="changed()"
                                maxlength="253" placeholder=". / localhost / tcp:server,1433" [disabled]="busy">
                        </label>
                        <label class="col-span-12 md:col-span-3 flex flex-col gap-2" for="catalog-user">نام کاربری SQL
                            <input id="catalog-user" pInputText dir="ltr" [(ngModel)]="username" (ngModelChange)="changed()"
                                maxlength="128" autocomplete="off" [disabled]="busy">
                        </label>
                        <label class="col-span-12 md:col-span-3 flex flex-col gap-2" for="catalog-password">رمز عبور
                            <input id="catalog-password" pInputText type="password" dir="ltr" [(ngModel)]="password" (ngModelChange)="changed()"
                                maxlength="256" autocomplete="new-password" [placeholder]="settings.mode==='stored'?'بدون تغییر: خالی بگذارید':'رمز کاربر SQL'" [disabled]="busy">
                        </label>
                    </div>
                    <p class="text-sm text-muted-color">آدرس را همانند SSMS وارد کنید؛ در صورت نیاز پروتکل و پورت را خودتان در همین فیلد بنویسید.</p>
                    @if (developmentTrustAllowed) {
                        <label class="flex gap-2 items-center text-sm">
                            <input type="checkbox" [(ngModel)]="trustServerCertificate" (ngModelChange)="changed()" [disabled]="busy">
                            اعتماد به گواهی سرور (فقط Development)
                        </label>
                    }
                    <p class="text-sm text-muted-color">همه حساب‌های SQL دارای دسترسی به دیتابیس قابل استفاده‌اند. برای کاهش ریسک امنیتی حساب محدود خواندن توصیه می‌شود. دسترسی کاربران گزارش و فیلترهای سازمان برقرار می‌مانند.</p>
                    <div class="flex gap-2 flex-wrap">
                        <p-button type="button" label="تست اتصال" icon="pi pi-check-circle" severity="secondary" [disabled]="!valid||busy" [loading]="busy&&testing" (onClick)="test()"/>
                        <p-button type="button" label="ذخیره اتصال" icon="pi pi-save" severity="success" [disabled]="!valid||busy" [loading]="busy&&!testing" (onClick)="save()"/>
                    </div>
                </div>
            }
            @if (error) {<p role="alert" class="text-red-500 mt-3">{{error}}</p>}
            @if (notice) {<p role="status" class="text-green-600 mt-3">{{notice}}</p>}
        </p-panel>
    }`
})
export class CatalogConnectionComponent implements OnInit,OnDestroy {
    @Input({required:true}) catalogGuid!:string;
    allowed=false;loading=false;busy=false;testing=false;developmentTrustAllowed=false;
    settings:CatalogConnectionSettings|null=null;
    server='';username='';password='';trustServerCertificate=false;
    error='';notice='';
    private subs=new Subscription();
    constructor(private api:CatalogConnectionService){}
    ngOnInit(){
        if(!reportUiFeatures.catalogConnectionsEnabled)return;
        this.subs.add(this.api.access().subscribe({next:a=>{
            if(!a.enabled||!a.canManage)return;
            this.allowed=true;this.developmentTrustAllowed=a.developmentTrustAllowed;this.loading=true;
            this.subs.add(this.api.read(this.catalogGuid).subscribe({
                next:s=>{this.install(s);this.loading=false;},
                error:()=>{this.loading=false;this.error='تنظیمات اتصال در دسترس نیست؛ ساختار دیتابیس و تنظیمات بک‌اند را بررسی کنید.';}
            }));
        },error:()=>{/* Existing backend/gateway without this optional feature remains usable. */}}));
    }
    ngOnDestroy(){this.subs.unsubscribe();this.password='';}
    private install(s:CatalogConnectionSettings){
        this.settings=s;this.server=s.dataSource??s.server??'';this.username=s.username??'';
        this.trustServerCertificate=this.developmentTrustAllowed&&s.trustServerCertificate;
        this.password='';this.error='';
    }
    changed(){this.notice='';this.error='';}
    get valid():boolean{
        if(!this.settings||!this.server.trim()||!this.username.trim())return false;
        const s=this.settings;
        const unchanged=s.mode==='stored'&&(s.dataSource??s.server)===this.server.trim()&&s.username===this.username&&
            s.trustServerCertificate===this.trustServerCertificate;
        return this.password.length>0||unchanged;
    }
    private input():CatalogConnectionInput{
        return {server:this.server.trim(),port:null,username:this.username,password:this.password||null,
            trustServerCertificate:this.trustServerCertificate,expectedVersion:this.settings?.version??null};
    }
    private errorMessage(error:unknown,fallback:string):string{
        const payload=(error as {error?:{detail?:unknown;message?:unknown}}|null)?.error;
        const detail=payload?.detail??payload?.message;
        const known=[
            'سرور اتصال اختصاصی در فهرست مجاز نیست.',
            'کلید رمزنگاری اتصال کاتالوگ تنظیم نشده یا معتبر نیست.',
            'برای اتصال جدید یا تغییر مشخصات اتصال، رمز جدید را وارد کنید.',
            'تنظیمات اتصال تغییر کرده است؛ ابتدا صفحه را بازخوانی کنید.'
        ];
        return typeof detail==='string'&&known.includes(detail)?detail:fallback;
    }
    test(){
        if(!this.valid||this.busy)return;
        this.changed();this.busy=true;this.testing=true;
        this.subs.add(this.api.test(this.catalogGuid,this.input()).subscribe({
            next:r=>{this.busy=false;this.testing=false;this.notice=r.success?'اتصال به دیتابیس SQL تأیید شد. مجوز هر جدول هنگام اجرای گزارش کنترل می‌شود.':'';},
            error:e=>{this.busy=false;this.testing=false;this.error=this.errorMessage(e,'تست اتصال ناموفق بود. آدرس، رمز، گواهی و دسترسی SQL را بررسی کنید.');}
        }));
    }
    save(){
        if(!this.valid||this.busy)return;
        this.changed();this.busy=true;
        this.subs.add(this.api.save(this.catalogGuid,this.input()).subscribe({
            next:s=>{this.busy=false;this.install(s);this.notice='اتصال اختصاصی ذخیره شد.';},
            error:e=>{this.busy=false;this.error=this.errorMessage(e,'ذخیره اتصال ناموفق بود. تنظیمات، کلید رمزنگاری و تغییر همزمان را بررسی کنید.');}
        }));
    }
}
