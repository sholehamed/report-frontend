import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { Report_BASE_URL } from '../../../Services/Report-client';

interface DashboardStatistics {
    reports: number;
    databases: number;
    tables: number;
    views: number;
    unknownSources: number;
    fields: number;
    allowedFields: number;
}

@Component({
    selector: 'app-dashboard',
    standalone: true,
    imports: [],
    template: `
        <section dir="rtl" class="dashboard" aria-labelledby="dashboard-title">
            <header class="dashboard-header">
                <div>
                    <h1 id="dashboard-title">داشبورد گزارش‌ساز</h1>
                    <p class="muted">خلاصه گزارش‌ها، ساختار منابع داده و دسترسی نقش جاری</p>
                </div>
                <button type="button" class="p-button p-component p-button-outlined refresh"
                    [disabled]="loading()" (click)="load()" aria-label="به‌روزرسانی داشبورد">
                    <i class="pi" [class.pi-spin]="loading()" [class.pi-spinner]="loading()"
                        [class.pi-refresh]="!loading()" aria-hidden="true"></i>
                    به‌روزرسانی
                </button>
            </header>

            @if (loading()) {
                <div class="state" role="status"><i class="pi pi-spin pi-spinner" aria-hidden="true"></i>
                    در حال دریافت آمار داشبورد...</div>
            } @else if (error()) {
                <div class="state error" role="alert">{{ error() }}</div>
            } @else {
                @if (statistics(); as s) {
                <div class="metrics">
                    @for (metric of metrics(s); track metric.label) {
                        <article class="metric">
                            <div class="metric-icon" [class.granted]="metric.granted"><i [class]="metric.icon" aria-hidden="true"></i></div>
                            <div>
                                <div class="muted metric-label">{{ metric.label }}</div>
                                <div class="metric-value">{{ format(metric.value) }}</div>
                            </div>
                        </article>
                    }
                </div>
                @if (s.unknownSources > 0) {
                    <div class="note" role="status"><i class="pi pi-info-circle" aria-hidden="true"></i>
                        نوع {{ format(s.unknownSources) }} منبع ثبت‌شده قابل تشخیص نیست؛ این منابع در آمار جدول و نما محاسبه نشده‌اند.
                    </div>
                }
                <div class="details">
                    <article class="detail">
                        <h2>وضعیت دسترسی فیلدها</h2>
                        <p class="muted">فیلدهای مجاز برای نقش جاری از کل فیلدهای ثبت‌شده</p>
                        <div class="summary"><strong>{{ format(permissionPercent(s)) }}٪</strong>
                            <span class="muted">{{ format(s.allowedFields) }} از {{ format(s.fields) }} فیلد</span></div>
                        <progress [value]="permissionPercent(s)" max="100" aria-label="درصد فیلدهای مجاز"></progress>
                        <div class="legend"><span><span class="dot allowed"></span>مجاز: {{ format(s.allowedFields) }}</span>
                            <span><span class="dot rest"></span>غیرمجاز: {{ format(s.fields - s.allowedFields) }}</span></div>
                    </article>
                    <article class="detail">
                        <h2>ترکیب منابع داده</h2>
                        <p class="muted">تعداد منابع ثبت‌شده در گزارش‌ساز</p>
                        <div class="summary"><strong>{{ format(s.tables + s.views + s.unknownSources) }}</strong><span class="muted">کل منابع</span></div>
                        @if (s.tables + s.views + s.unknownSources > 0) {
                            <div class="source-bar" role="img" [attr.aria-label]="'جدول: ' + format(s.tables) + '، نما: ' + format(s.views) + '، نامشخص: ' + format(s.unknownSources)">
                                <span class="table-fill" [style.flex-grow]="s.tables"></span>
                                <span class="view-fill" [style.flex-grow]="s.views"></span>
                                <span class="unknown-fill" [style.flex-grow]="s.unknownSources"></span>
                            </div>
                        }
                        <div class="legend">
                            <span><span class="dot table-fill"></span>جدول: {{ format(s.tables) }}</span>
                            <span><span class="dot view-fill"></span>نما: {{ format(s.views) }}</span>
                            @if (s.unknownSources > 0) { <span><span class="dot unknown-fill"></span>نامشخص: {{ format(s.unknownSources) }}</span> }
                        </div>
                    </article>
                </div>
                }
            }
        </section>
    `,
    styles: [`
        :host { display: block; }
        .dashboard { display: grid; gap: 1.25rem; }
        .dashboard-header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 1rem; }
        h1 { margin: 0 0 .4rem; font-size: 1.5rem; font-weight: 700; }
        h2 { margin: 0 0 .45rem; font-size: 1.08rem; font-weight: 600; }
        p { margin: 0; }
        .muted { color: var(--p-text-muted-color, #64748b); }
        .refresh { gap: .5rem; }
        .metrics { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1rem; }
        .metric, .detail, .state { border: 1px solid var(--p-content-border-color, #e2e8f0);
            background: var(--p-content-background, var(--surface-card, #fff)); border-radius: .85rem; padding: 1.25rem; }
        .metric { display: flex; align-items: center; gap: .9rem; min-width: 0; }
        .metric-icon { display: grid; place-items: center; width: 3rem; height: 3rem; flex-shrink: 0;
            border-radius: .65rem; background: var(--p-highlight-background, #e0f2fe); color: var(--p-highlight-color, #0369a1); }
        .metric-icon i { font-size: 1.25rem; }
        .metric-icon.granted { color: var(--p-primary-color, #16a34a); }
        .metric-label { font-size: .88rem; }
        .metric-value { font-size: 1.8rem; line-height: 1.5; font-weight: 700; font-variant-numeric: tabular-nums; }
        .details { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; }
        .summary { display: flex; align-items: baseline; justify-content: space-between; gap: .75rem; margin: 1.5rem 0 .75rem; flex-wrap: wrap; }
        .summary strong { font-size: 1.5rem; }
        .legend { display: flex; align-items: center; gap: .75rem 1.25rem; flex-wrap: wrap; font-size: .85rem; margin-top: .9rem; }
        .legend > span { display: flex; align-items: center; gap: .4rem; }
        .dot { width: .65rem; height: .65rem; border-radius: 50%; display: inline-block; flex-shrink: 0; }
        .allowed, .table-fill { background: var(--p-primary-color, #0d9488); }
        .rest, .unknown-fill { background: var(--p-surface-400, #94a3b8); }
        .view-fill { background: #6366f1; }
        progress, .source-bar { width: 100%; height: .65rem; border-radius: 999px; overflow: hidden; }
        progress { display: block; appearance: none; border: 0; accent-color: var(--p-primary-color, #0d9488); background: var(--p-content-border-color, #e2e8f0); }
        progress::-webkit-progress-bar { background: var(--p-content-border-color, #e2e8f0); border-radius: 999px; }
        progress::-webkit-progress-value { background: var(--p-primary-color, #0d9488); border-radius: 999px; }
        progress::-moz-progress-bar { background: var(--p-primary-color, #0d9488); border-radius: 999px; }
        .source-bar { display: flex; }
        .source-bar span { flex-basis: 0; }
        .state { display: flex; gap: .75rem; align-items: center; }
        .state.error { color: var(--p-red-500, #dc2626); }
        .note { display: flex; gap: .6rem; align-items: baseline; color: var(--p-text-muted-color, #64748b); font-size: .9rem; }
        @media (max-width: 900px) { .metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
        @media (max-width: 600px) { .metrics, .details { grid-template-columns: minmax(0, 1fr); } .metric { padding: 1rem; } }
    `]
})
export class DashboardComponent implements OnInit {
    private readonly http = inject(HttpClient);
    private readonly base = inject(Report_BASE_URL);
    private readonly destroyRef = inject(DestroyRef);
    readonly statistics = signal<DashboardStatistics | null>(null);
    readonly loading = signal(false);
    readonly error = signal('');
    private readonly formatter = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 });

    ngOnInit(): void { this.load(); }

    load(): void {
        if (this.loading()) return;
        this.loading.set(true);
        this.error.set('');
        this.statistics.set(null);
        this.http.get<DashboardStatistics>(this.base.replace(/\/$/, '') + '/Report/Dashboard/Statistics')
            .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false)))
            .subscribe({
                next: data => this.statistics.set(data),
                error: (e: HttpErrorResponse) => this.error.set(e.status === 403
                    ? 'نقش جاری دسترسی مشاهده داشبورد را ندارد.'
                    : e.status === 404 ? 'سرویس داشبورد در سرور در دسترس نیست.'
                    : 'دریافت آمار ناموفق بود. دوباره تلاش کنید.')
            });
    }

    format(value: number): string { return this.formatter.format(value); }
    permissionPercent(s: DashboardStatistics): number {
        return s.fields === 0 ? 0 : Math.min(100, Math.round(s.allowedFields / s.fields * 1000) / 10);
    }

    metrics(s: DashboardStatistics) {
        return [
            { label: 'گزارش‌ها', value: s.reports, icon: 'pi pi-file', granted: false },
            { label: 'دیتابیس‌ها', value: s.databases, icon: 'pi pi-database', granted: false },
            { label: 'جدول‌ها', value: s.tables, icon: 'pi pi-table', granted: false },
            { label: 'نماها (View)', value: s.views, icon: 'pi pi-eye', granted: false },
            { label: 'کل فیلدها', value: s.fields, icon: 'pi pi-list', granted: false },
            { label: 'فیلدهای مجاز', value: s.allowedFields, icon: 'pi pi-shield', granted: true }
        ];
    }
}
