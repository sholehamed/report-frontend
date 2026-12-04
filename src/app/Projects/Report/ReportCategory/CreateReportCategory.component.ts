import {DropdownComponent} from '../../../Shared/Components/dropdown/dropdown.component';
import {Component,OnInit} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {ActivatedRoute,Router} from '@angular/router';
import {MessageService} from 'primeng/api';
import {PanelModule} from 'primeng/panel';
import {ButtonModule} from 'primeng/button';
import {InputNumberModule} from 'primeng/inputnumber';
import {InputStringComponent} from '../../../Shared/Components/input-string/input-string.component';
import {CreateReportCategoryCommand,UpdateReportCategoryCommand,ReportCategoryClient} from '../../../Services/Report-client';
import {StaticFunctions} from '../../../Shared/Services/StaticFunctions';
import {firstValueFrom,Observable} from 'rxjs';
import {CategoryItem,parentOptions} from './category-hierarchy';

@Component({
    selector:'app-create-report-category',standalone:true,
    imports:[DropdownComponent,FormsModule,PanelModule,ButtonModule,InputNumberModule,InputStringComponent],
    providers:[ReportCategoryClient],templateUrl:'./CreateReportCategory.component.html'
})
export class CreateReportCategoryComponent implements OnInit {
    categoryId?:string;
    title='';
    parentGuid:string|null=null;
    sortOrder:number|null=null;
    parents:CategoryItem[]=[];
    loading=true;
    saving=false;
    loadError='';
    saveError='';
    constructor(private client:ReportCategoryClient,private route:ActivatedRoute,private router:Router,private messages:MessageService){}
    get editing():boolean{return !!this.categoryId;}
    get valid():boolean{
        return !this.loading && !this.loadError && !this.saving && !!this.title.trim() && this.title.trim().length<=100
            && (this.sortOrder==null || (Number.isInteger(this.sortOrder)&&this.sortOrder>=0&&this.sortOrder<=2147483647))
            && (this.parentGuid==null || this.parents.some(p=>p.guid===this.parentGuid));
    }
    ngOnInit():void {this.categoryId=this.route.snapshot.paramMap.get('CategoryGUID')??undefined;void this.load();}
    async load():Promise<void>{
        this.loading=true;this.loadError='';
        try{
            const [items,detail]=await Promise.all([
                firstValueFrom(this.client.reportCategoryFindAll()),
                this.categoryId?firstValueFrom(this.client.getReportCategoryById(this.categoryId)):Promise.resolve(undefined)
            ]);
            this.parents=parentOptions(items,this.categoryId);
            if(detail){this.title=detail.title??'';this.parentGuid=detail.parentGuid??null;this.sortOrder=detail.sortOrder??null;}
        }catch{this.loadError='دریافت دسته‌بندی‌ها ناموفق بود.';}
        finally{this.loading=false;}
    }
    save():void {
        if(!this.valid)return;
        // Omitted nullable properties bind to null on the existing .NET update command.
        const data={title:this.title.trim(),parentGuid:this.parentGuid??undefined,sortOrder:this.sortOrder??undefined};
        this.saving=true;this.saveError='';
        const req:Observable<unknown>=this.categoryId
            ?this.client.updateReportCategory(new UpdateReportCategoryCommand({...data,guid:this.categoryId}))
            :this.client.createReportCategory(new CreateReportCategoryCommand(data));
        req.subscribe({
            next:()=>{this.saving=false;StaticFunctions.ShowSuccess(this.messages);this.back();},
            error:()=>{this.saving=false;this.saveError='ذخیره دسته‌بندی ناموفق بود. اطلاعات فرم حفظ شده است.';}
        });
    }
    back():void{void this.router.navigate(['/Report/ReportCategories']);}
}
