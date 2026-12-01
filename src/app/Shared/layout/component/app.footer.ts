import { Component } from '@angular/core';
import { environment } from '../../../../environments/environment';

@Component({
    standalone: true,
    selector: 'app-footer',
    template: `<div class="layout-footer">
       {{AppName}}
        <a href="https://asd.ir" target="_blank" rel="noopener noreferrer" class="text-primary font-bold hover:underline">توسعه گران نرم افزار آذربایجان</a>
    </div>`
})
export class AppFooter {
    AppName=environment.AppName
}
