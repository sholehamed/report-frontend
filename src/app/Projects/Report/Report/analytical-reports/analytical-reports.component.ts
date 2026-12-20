import {Component,EventEmitter,Input,OnDestroy,OnInit,Output} from '@angular/core';
import {Router} from '@angular/router';
import {ButtonModule} from 'primeng/button';
import {Subscription} from 'rxjs';
import {CustomQueryAuthorService,CustomQueryAuthorAccess} from '../../create-report/query-designer/custom-query-author.service';
import {IndependentDraftWorkspaceComponent} from '../../create-report/query-designer/independent-draft-workspace.component';

// Embedded runtime for the existing CreateReport page, not a separate report list or creation route.
@Component({
 selector:'app-analytical-reports',standalone:true,imports:[ButtonModule,IndependentDraftWorkspaceComponent],
 templateUrl:'./analytical-reports.component.html'
})
export class AnalyticalReportsComponent implements OnInit,OnDestroy{
 @Input() viewOnly=false;
 @Input({required:true}) reportGuid='';
 @Output() opened=new EventEmitter<string>();
 access:CustomQueryAuthorAccess|null=null;
 accessReady=false;
 error='';
 private request?:Subscription;
 constructor(private author:CustomQueryAuthorService,private router:Router){}
 get canDesign(){return this.access?.canAuthor===true&&this.access.executionAllowed===false&&this.access.canPreview===true&&this.access.canDesign===true;}
 get canCompose(){return this.access?.canAuthor===true&&this.access.executionAllowed===false&&this.access.canPreview===true&&this.access.canCompose===true;}
 get available(){return this.access?.canUseIndependentReports===true&&(this.canDesign||this.canCompose);}
 ngOnInit(){
  this.request=this.author.access().subscribe({next:a=>{this.access=a;this.accessReady=true;},
   error:()=>{this.accessReady=true;this.error='دسترسی گزارش دریافت نشد.';}});
 }
 ngOnDestroy(){this.request?.unsubscribe();}
 back(){void this.router.navigate(['/Report/Reports']);}
}
