# اجرای دیزاینر روی سیستم توسعه‌دهنده

این حالت از موتور واقعی و دیتابیس موقت fixture استفاده می‌کند؛ با
start:mock متفاوت است. دیتابیس، login محدود خواندن و نمونه گزارش‌ها روی
SQL Server آزمایشی ساخته و در پایان حذف می‌شوند. حالت production و مسیر
Identity اصلی دست نخورده است.

## پیش‌نیاز
- هر دو مخزن روی نسخه PR متناظر RPT-43؛ Node 22، .NET SDK 9، node_modules
  (npm ci)، SQL Server محلی آزمایشی با مجوز ایجاد/حذف دیتابیس و login.
- SQL Server باید واقعاً برای آزمایش باشد؛ production ممنوع. نام سرور
  localhost، 127.0.0.1، . یا (local) با instance/port محلی پذیرفته می‌شود.

## PowerShell (داخل report-frontend)

```powershell
$env:REPORT_TEST_SQL = 'Server=localhost;Database=tempdb;Integrated Security=true;TrustServerCertificate=True'
npm ci
npm run start:designer -- ../report-backend
```

ConnectionString نمونه را با تنظیمات **سرور تست محلی** عوض کنید. اگر Integrated
Security در محیط شما کار نمی‌کند، connection string مختص SQL test را از
secret محیط خود تأمین کنید. هیچ رمز واقعی در repo قرار ندهید.

پس از آماده‌شدن fixture (چند دقیقه؛ مجموعه واقعی تست‌ها و sample data اجرا
می‌شود) آدرس http://127.0.0.1:9876 را باز کنید؛ نیازی به ورود Identity شرکت نیست.
«طراحی گزارش چند مجموعه داده» → «دریافت / بازخوانی فهرست» → نمونه ذخیره‌شده →
«پیش‌نمایش گزارش» → «طراحی و ذخیره ساختار گزارش». می‌توان Pivot، فرمول، چیدمان،
سربرگ و پابرگ را نیز طراحی کرد. نمونه آماده، الزاماً همه چیدمان‌های پیشرفته
از پیش طراحی‌شده ندارد؛ آن‌ها را در همین کامپوننت واقعی بسازید.

برای PDF، متغیر REPORT_PDF_BUNDLE_ROOT باید مسیر مطلق بسته بازبینی‌شده
Chromium/فونت (pdf-bundle.json) باشد. برای CSV/XLSX/PDF کامل و Pivot export علاوه
بر آن REPORT_TEST_PDFUNITE و REPORT_TEST_PDFINFO باید مسیر مطلق ابزارهای Native
معتبر باشند. بدون این موارد ساختار گزارش/فرمول/Pivot قابل استفاده است ولی
دکمه‌های خروجی jobs فعال نمی‌شوند و چاپ PDF نیاز به provisioning دارد.
توضیحات provisioning در backend RPT-36E14b موجود است. حالت آزمایشی برای
فعال‌سازی production کافی نیست.

Ctrl+C جلسه را متوقف می‌کند؛ برای cleanup دیتابیس و login موقت صبر کنید.
جلسه حداکثر 60 دقیقه پس از آماده‌شدن باز می‌ماند. توقف اجباری یا قطع سیستم
ممکن است نیاز به cleanup اشیای Rpt31Meta_* و rpt31_reader_* همان جلسه داشته
باشد؛ اشیای سایر جلسات را حذف نکنید. داده واقعی را در محیط آزمایشی وارد نکنید.

CI همچنان حالت‌های mock و Mapnaproduction و پذیرش واقعی Angular/API/SQL را
دارد. build:designer فقط entrypoint آزمایشی را کامپایل می‌کند؛ اجرا به
launcher و session محلی نیاز دارد. نمایش آزمایشی جایگزین پذیرش دستی محیط
شرکت یا اتصال Identity واقعی نیست.
