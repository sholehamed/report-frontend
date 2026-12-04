import { NgForm, ControlContainer, FormsModule } from '@angular/forms';
import { Component, OnInit, Input, EventEmitter, Output, SimpleChanges, inject } from '@angular/core';
import { DropdownModule } from 'primeng/dropdown';
import { NgIf } from '@angular/common';
import { HttpClient,HttpParams } from '@angular/common/http';
import { environment } from '../../../../environments/environment';
import { StaticFunctions } from '../../Services/StaticFunctions';

@Component({
    selector: 'app-dropdown',
    host: {'[class.controlled-value]':'ValueMode'},
    templateUrl: './dropdown.component.html',
    // Report designers use standalone controls; older template-driven forms keep their NgForm.
    viewProviders: [{ provide: ControlContainer, useFactory: () => inject(NgForm, {optional:true, skipSelf:true}) }],
    styleUrls: ['./dropdown.component.css'],
    imports: [
        DropdownModule,
        FormsModule,
        NgIf
    ],
    standalone: true
})
export class DropdownComponent implements OnInit {
    // Opt-in controlled-value mode for local option lists. Legacy API-backed forms remain unchanged.
    @Input() ValueMode = false;
    @Input() Standalone = true;
    @Input() ControlName = '';
    @Input() InputId = '';
    @Input() AriaLabel = '';
    @Input() Placeholder = '';
    @Input() ShowClear = false;
    @Input() Loading = false;
    @Input() OptionDisabled = 'disabled';
    @Input() Submitted: boolean = false
    @Input() appendTo: any = null
    @Input() Required: boolean = false
    @Input() SelectFirstItem: boolean = false
    Name: string = "";
    @Input() filter: boolean = true;
    @Input() RestartInDataCountZero: boolean = true;
    @Input() Data: any;
    @Output() DataValueChange = new EventEmitter();
    @Output() DataChange = new EventEmitter();
    @Input() DataIdName: string = "guid";
    @Input() OptionName: string = "name";
    @Input() Label: string = "";
    @Input() Options: any[] = [];
    @Input() OptionsUrl: string = "";
    @Input() Direction: string = 'rtl';
    @Input() ReadOnly: boolean = false;
    @Input() UseDevelopmentUrl: boolean = true;
    @Input() Params:any;
    SelectedData: any = null;
    ViewInit = false;
    ngAfterViewInit() {
        this.ViewInit = true;

    }
    constructor(private http: HttpClient) {
    }
    ngModelChange(value: any) {
        this.DataValueChange.emit(value[this.DataIdName]);
        this.DataChange.emit(value);
    }


    ngOnInit(): void {
        this.Name = StaticFunctions.GetUUID();
        if (!this.ValueMode) this.LoadOptions()
    }

    valueChanged(value: any) {
        if (this.ReadOnly || this.Loading) return;
        const item = this.Options.find(option => Object.is(option?.[this.DataIdName], value));
        if (item?.[this.OptionDisabled] || (!item && !(this.ShowClear && value==null))) return;
        // Never coerce 0, false, empty string or null. A null value may be an explicit option.
        this.DataValueChange.emit(value);
        this.DataChange.emit(item ?? null);
    }

    setData() {
        if (this.Data != null && this.Data != '' && this.Options.length > 0) {

           try {
            this.SelectedData = this.Options.find(item => { return item[this.DataIdName].toLowerCase() == this.Data.toLowerCase() })
           } catch (error) {
            this.SelectedData = this.Options.find(item => { return item[this.DataIdName] == this.Data })
           }
        } else if ((this.Data == null || this.Data == '') && this.Options.length > 0 && this.SelectFirstItem == true) {
            this.SelectedData = this.Options[0];
            this.ngModelChange(this.SelectedData);
        }
    }

    LoadOptions() {
        debugger
       let url= this.OptionsUrl
        if (url != null && url != '') {
            if (!url.startsWith('http')) {
                if (!url.startsWith('/')) {
                    url = '/' + url
                }
                url =(this.UseDevelopmentUrl? environment.devUrl: environment.apiUrl) + url;
            }

            if(this.Params !=undefined){

                let p=new HttpParams()
                for (const[key,value] of Object.entries(this.Params)){
                    p.append(key,value as string)
                }
                const config={params:p}

               this.http.get<any[]>(url,{params:this.Params}).subscribe(Data => {
                debugger
                    this.Options = Data;

                    if (this.Options.length == 0) {
                        this.Clear()
                    } else {
                        this.setData();
                    }
                })
            }
            else{

                this.http.get<any[]>(url).subscribe(Data => {
                    this.Options = Data;

                    if (this.Options.length == 0) {
                        this.Clear()
                    } else {
                        this.setData();
                    }
                })
            }

        }

    }
    Clear() {
        this.SelectedData = null;
        this.DataValueChange.emit(null);
        this.DataChange.emit(null);
    }

    ngOnChanges(changes: any) {
        // if (changes.OptionsUrl != null) {
        //     this.LoadOptions(changes.OptionsUrl.currentValue);
        // }
        // if (changes.Data != null) {

        //     if (changes.Data.currentValue != null && changes.Data.currentValue != '') {
        //         this.setData()
        //     }
        // }
    }



}


