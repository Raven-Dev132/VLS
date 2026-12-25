# Voidline Studio

بوت Discord عربي مستقل مبني باستخدام Node.js و discord.js v14 و SQLite.

## المتطلبات
- Node.js 20 أو أحدث
- تطبيق Bot من Discord Developer Portal

## التشغيل الأول
1. فك ضغط الملف.
2. افتح PowerShell داخل مجلد المشروع.
3. نفّذ: `npm install`
4. انسخ `.env.example` إلى ملف باسم `.env`.
5. ضع توكن البوت في `DISCORD_TOKEN` داخل `.env`.
6. شغّل: `npm start`

## تفعيل صلاحيات البوت
من Discord Developer Portal > Bot، فعّل عند الحاجة:
- Server Members Intent
- Message Content Intent

امنح البوت في السيرفر الصلاحيات التي يحتاجها فقط، مثل View Channels و Send Messages و Embed Links و Manage Messages، ثم أضف صلاحيات الإدارة المناسبة للميزات التي سنبنيها لاحقاً.

## هوية المشروع
- الاسم: Voidline Studio
- اللون: `#B0122B`
- اللغة: العربية
- قاعدة البيانات: `data/voidline.sqlite`

## تنبيه أمني
لا تشارك ملف `.env` أو توكن البوت مع أي شخص. إذا انكشف التوكن، أعد ضبطه فوراً من Discord Developer Portal.

هذا إصدار تأسيسي لتجهيز المشروع وقاعدة البيانات. سنضيف أنظمة اللوجات والحماية والتذاكر والتقييمات وأوامر الإدارة على مراحل ونختبر كل مرحلة.
