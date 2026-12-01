

import {MessageService} from 'primeng/api';
import {AfterViewInit, Component, Input, ViewChild, viewChild} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {PanelModule} from 'primeng/panel';
import {ButtonModule} from 'primeng/button';
import {ActivatedRoute,Router} from '@angular/router';
import {InputStringComponent} from '../../../../Shared/Components/input-string/input-string.component';
import {CreateFieldCommand,FieldClient} from '../../../../Services/Report-client';
import {StaticFunctions} from '../../../../Shared/Services/StaticFunctions';
import {Location} from '@angular/common';
import {DropdownComponent} from '../../../../Shared/Components/dropdown/dropdown.component';


@Component({
    selector: 'CreateField',
    imports: [PanelModule,FormsModule,ButtonModule,DropdownComponent,InputStringComponent],
    providers:[FieldClient],
    templateUrl: './CreateField.component.html',
    styleUrl: './CreateField.component.scss',
    standalone:true
})
export class CreateFieldComponent implements AfterViewInit {
    @Input() TableGUID:string
    @Input() SqlDatabaseGUID:string
    @ViewChild(DropdownComponent) tables: DropdownComponent;
    CreateFieldCommand:CreateFieldCommand=new CreateFieldCommand();
    ChangePage: boolean = false;
    constructor(private FieldClient:FieldClient,private _loc:Location,
        private MessageService: MessageService,
        private ActivatedRoute: ActivatedRoute,
        private Router: Router) {
            debugger
        var r='/Report/Databases/:SqlDatabaseGUID/Tables/:TableGUID/Fields/Change/:FieldGUID'
        var s=StaticFunctions.GetFormUrl();
        if (StaticFunctions.GetFormUrl()==r) {
            this.ChangePage = true;
            this.ActivatedRoute.paramMap.subscribe(params => {
                let guid = params.get('FieldGUID') || '';
                this.LoadData(guid)
            });
        }
    }
    ngAfterViewInit(): void {
            debugger
            this.CreateFieldCommand.tableGUID=this.TableGUID
            var params:any={}
           params ['SqlDatabaseGUID']=this.SqlDatabaseGUID
            this.tables.Params=params
            this.tables.LoadOptions()
       }
    LoadData(guid: string) {
        this.FieldClient.getFieldById(guid).subscribe(Data => {
            this.CreateFieldCommand = Data;
        })
    }

    Insert() {
        this.FieldClient.createField(this.CreateFieldCommand).subscribe(Data => {
            StaticFunctions.ShowSuccess(this.MessageService);
            this.Back();
        })
    }
    Update() {
        this.FieldClient.updateField(this.CreateFieldCommand).subscribe(Data => {
            StaticFunctions.ShowSuccess(this.MessageService);
            this.Back();
        })
    }

   Back() {this._loc.back()}
}


