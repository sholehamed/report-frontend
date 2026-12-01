import { NgForm, ControlContainer, FormsModule } from '@angular/forms';
import { Component, OnInit, Input, EventEmitter, Output, SimpleChanges } from '@angular/core';
import { MultiSelect } from 'primeng/multiselect';
import { NgIf } from '@angular/common';
import { PrimeTemplate } from 'primeng/api';
import { StaticFunctions } from '../../Services/StaticFunctions';
import { environment } from '../../../../environments/environment';
import { HttpClient } from '@angular/common/http';
import { OverlayOptions } from 'primeng/api';

@Component({
    selector: 'app-multi-select-input',
    templateUrl: './multi-select-input.component.html',
    viewProviders: [{ provide: ControlContainer, useExisting: NgForm }],
    styleUrls: ['./multi-select-input.component.css'],
    imports: [
        MultiSelect,
        FormsModule,
        NgIf,
        PrimeTemplate
    ],
    standalone: true
})
export class MultiSelectInputComponent {
    @Input() Submitted: boolean = false
    @Input() Required: boolean = false
    Name: string = "";
    @Input() filter: boolean = true;
    @Input() RestartInDataCountZero: boolean = true;
    @Input() Data: any;
    @Output() DataValueChange = new EventEmitter();
    @Output() DataChange = new EventEmitter();
    @Input() DataIdName: string = "guid";
    @Input() OptionName: string = "name";
    @Input() OptionsUrl: string = "";
    @Input() Label: string = "";
    @Input() Options: any[] = [];
    @Input() UseDevUrl: boolean = true;

    SelectedData: any[] = [];

    constructor(private http: HttpClient) {

    }

    ngModelChange(val: any[]) {

        let IDList = val.map(item => item[this.DataIdName])
        this.DataValueChange.emit(IDList)
        this.DataChange.emit(val)


    }
    ngOnInit(): void {
        this.Name = StaticFunctions.GetUUID();
        if (this.OptionsUrl != '') {
            this.LoadOptions(this.OptionsUrl)
        }
    }
    LoadOptions(url: string) {
        if (!url.startsWith('http')) {
            if (!url.startsWith('/')) {
                url = '/' + url
            }
            url = (this.UseDevUrl ? environment.devUrl : environment.apiUrl) + url;
        }
        this.http.get<any[]>(url).subscribe(Data => {
            this.Options = Data;
            if (this.Options.length == 0) {
                this.Clear()
            } else {
                this.setData();
            }
        })
    }
    Clear() {
        this.SelectedData = [];
        this.DataValueChange.emit(null);
        this.DataChange.emit(null);
    }


    setData() {
        
        if (this.Data != null && this.Data != '' && this.Options.length > 0) {
            
            try {
                
                this.SelectedData = []
                this.Data?.forEach((Item: any) => {
                    let ItemValue = this.Options.find((element) => { return element[this.DataIdName] == Item.toLowerCase() })
                    if (ItemValue != null) {
                      this.SelectedData.push(ItemValue)
                    }
                  });

            } catch (error) {
                this.SelectedData = []
                this.Data?.forEach((Item: any) => {
                    let ItemValue = this.Options.find((element) => { return element[this.DataIdName] == Item })
                    if (ItemValue != null) {
                      this.SelectedData.push(ItemValue)
                    }
                  });
            }
        }
    }

    ngOnChanges(changes: any) {
        if (changes.OptionsUrl != null) {
            this.LoadOptions(changes.OptionsUrl.currentValue)

        }
        if (changes.Data != null) {

            this.setData()
        }



    }
}
