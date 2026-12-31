import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Report_BASE_URL } from '../../../Services/Report-client';
import { DashboardComponent } from './dashboard.component';

describe('DashboardComponent', () => {
    let fixture: ComponentFixture<DashboardComponent>;
    let http: HttpTestingController;
    const url = '/api/Report/Dashboard/Statistics';

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [DashboardComponent],
            providers: [provideHttpClient(), provideHttpClientTesting(),
                { provide: Report_BASE_URL, useValue: '/api/' }]
        }).compileComponents();
        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(DashboardComponent);
        fixture.detectChanges();
    });

    afterEach(() => http.verify());

    it('loads real counts, calculates permissions and displays unclassified sources', () => {
        expect(fixture.componentInstance.loading()).toBeTrue();
        http.expectOne(url).flush({ reports: 10, databases: 2, tables: 7, views: 3,
            unknownSources: 1, fields: 40, allowedFields: 10 });
        fixture.detectChanges();
        expect(fixture.componentInstance.permissionPercent(fixture.componentInstance.statistics()!)).toBe(25);
        expect(fixture.nativeElement.querySelectorAll('.metric').length).toBe(6);
        expect(fixture.nativeElement.querySelector('.note').textContent).toContain('قابل تشخیص نیست');
    });

    it('shows a permission failure and supports retry with zero counts', () => {
        http.expectOne(url).flush({}, { status: 403, statusText: 'Forbidden' });
        fixture.detectChanges();
        expect(fixture.componentInstance.statistics()).toBeNull();
        expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('دسترسی');
        fixture.componentInstance.load();
        http.expectOne(url).flush({ reports: 0, databases: 0, tables: 0, views: 0,
            unknownSources: 0, fields: 0, allowedFields: 0 });
        fixture.detectChanges();
        expect(fixture.componentInstance.permissionPercent(fixture.componentInstance.statistics()!)).toBe(0);
        expect(fixture.nativeElement.querySelectorAll('.metric').length).toBe(6);
        expect(fixture.nativeElement.querySelector('.note')).toBeNull();
    });
});
