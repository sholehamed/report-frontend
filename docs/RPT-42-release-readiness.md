# RPT-42 — راهنمای تحویل فرانت و پذیرش کاربر

RPT-41 frontend #106 و backend #194 ادغام شده‌اند. CI مبنا:
222/222 mock (50047621828)، 22/22 live Angular/API/SQL (50047621883).
RPT-42 مجدداً همین مسیرها را اجرا می‌کند و build واقعی شرکتی را نیز به CI
اضافه می‌کند. مستند هم‌نام backend شامل ارتقای دیتابیس، تنظیمات، پذیرش امنیت
و rollback است. نسخه Production هنوز تأیید نشده است. CI جفت‌شده به head بک‌اند #195 (`fc2522488ca0ad406d060c7f12114f3a99a43627`) پین شده است.

## Build
- Node 22 و npm ci؛ محیط توسعه: npm start؛ برای demo صرفاً npm run start:mock.
- نسخه شرکتی: npm run mapna (base href و deploy URL برابر /Report/؛
  فایل خروجی dist/sakai-ng/browser طبق Angular application builder).
- تنظیم apiUrl/devUrl در environment مربوط به محیط مقصد بررسی شود؛ URL
  محیط آزمایشی و mock Identity نباید به محیط واقعی منتقل شوند.
- verify release defaults در CI بررسی می‌کند mock Identity و پنج flag
  اختیاری در نسخه‌های عادی/شرکتی خاموش باشند و replacement mock به production
  وارد نشود؛ این فقط کنترل build است و جایگزین مجوز سمت سرور نیست.
- پس از آمادگی backend و Identity و مرحله پذیرش، فقط flagهای متناظر
  independentExportJobsEnabled، independentPivotPreviewEnabled،
  independentExpressionEditorEnabled، independentVisualLayoutEnabled،
  independentPivotExportEnabled را در build اختصاصی مقصد روشن کنید.
  Jobs و Pivot export تا ثبت endpoint و worker/identity واقعی غیرفعال بمانند.

## راهنمای سریع کاربران

1. **مدیر:** پس از اتصال Identity، نقش/سازمان، دیتابیس مجاز، view/table،
   مجوز field، ستون سازمان/soft-delete و نقش author را بررسی کند. دسترسی مستقیم
   با کاربر غیرمجاز هم آزمایش شود.
2. **طراح:** ابتدا گزارش ساده Quick بسازید، عنوان‌های معنایی و فیلدهای مجاز
   را انتخاب کنید. روابط را در دیاگرام تنظیم کنید؛ preview و save.
   برای مسیر مستقل پیشرفته یک query revision تأییدشده یا composition انتخاب
   کنید؛ datasetها را اضافه کنید. پارامتر مشترک/وابسته و مقدار نمونه را
   مشخص کنید و validate/save را انجام دهید.
3. در workspace چیدمان، گروه header و footer تعریف کنید، scope جمع را
   آگاهانه از کل داده/گروه/ردیف قابل مشاهده انتخاب کنید. در Pivot محورهای
   سطر/ستون و measure و در فرمول ستون/پارامتر مجاز را انتخاب کنید؛
   visual layout شامل جدول‌های مستقل، متن، Pivot/نمودار، فرمول، جداکننده،
   شکست صفحه و محل امضا به‌ترتیب ذخیره می‌شود.
4. **کاربر نهایی:** گزارش ذخیره‌شده را باز کنید، پارامترها را انتخاب و preview
   کنید. preview می‌تواند نمونه باشد؛ جمع کل از scope صحیح و صادرات کامل از
   داده مجاز است. PDF برای چاپ و Excel/CSV برای داده جدولی؛ در Jobs پس از
   موفقیت دانلود کنید و در صورت لغو/خطا وضعیت را بررسی کنید.
5. تست پذیرش: Quick و Advanced، ردیف صفر/داده خالی، پارامتر والد/فرزند،
   چند جدول، header چندسطحی، footer درصد، Pivot و نمودار گروهی/انبشته،
   فارسی/RTL و dark/light، ویرایش/بازگشایی/تداخل نسخه، permission denial،
   و فایل واقعی PDF/Excel/CSV. زمان ساخت گزارش ساده و زمان preview/export
   را در محیط واقعی ثبت کنید؛ CI ادعای تحقق هدف 60 ثانیه را نمی‌کند.

## گیت انتشار
- [ ] CI جدید هر دو مخزن سبز و نسخه backend در paired CI مشخص.
- [ ] بررسی دستی رابط و فایل‌ها روی مرورگر و Windows مقصد.
- [ ] قرارداد Identity واقعی، نقش‌ها و اعتبارسنجی JWT؛ کاربر با token منقضی
  مجدداً login کند (exp استاندارد لازم است).
- [ ] قالب‌های واقعی با schema و فرمول مالک فرآیند، نه صرفاً PDF اسکن‌شده.
- [ ] تأیید نصب، پشتیبان و rollback جفت‌شده با backend.

تغییرات این PR تولید feature جدید، فعال‌سازی flag یا تغییر طراحی نیست.
