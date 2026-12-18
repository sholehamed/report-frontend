# اتصال فرانت واقعی به دیتابیس واقعی، Identity محلی

ابتدا backend را طبق docs/RPT-44-local-real-database-FA.md در report-backend
با GUID واقعی کاربر/نقش/سازمان و رمز خصوصی تنظیم و اجرا کنید.

```powershell
npm ci
npm run start:local
```

http://localhost:4200، نام کاربری local-admin، رمز انتخاب‌شده در بک‌اند.
در این حالت فقط Identity موقت است و همه درخواست‌های Report به backend
واقعی روی 127.0.0.1:1006 ارسال می‌شوند. داده واقعی و تغییرات گزارش ذخیره
می‌شوند. حالت start:designer قبلی همچنان با SQL موقت و نمونه کار می‌کند،
start:mock و npm start و npm run mapna بدون تغییر هستند.

تنها role/org/user تنظیم‌شده در backend در dropdownهای Identity نمایش
داده می‌شوند تا GUIDهای ساختگی در دیتابیس واقعی وارد نشوند. خروجی‌های
مستقل PDF/Excel jobs در این پروفایل فعال نمی‌شوند؛ آماده‌سازی چاپ PDF
در backend جداگانه است.
