# HereTalk

محادثة صوتية مستمرة حول المشروع المفتوح حاليًا في **Cursor** أو **Kiro**، باستخدام **حسابك أنت**. بدون لصق مفتاح API في الواجهة.

[English](../README.md) · [Français](README.fr.md) · [Español](README.es.md) · [العربية](README.ar.md) · [中文](README.zh.md)

## لماذا

معظم أدوات الصوت للبرمجة تلصق نصًا في دردشة بيئة التطوير، أو تطلب مفتاح مزوّد. HereTalk يرتبط بالمجلد المفتوح أصلًا في Cursor / Kiro ويعمل بأسلوب ChatGPT: استمع → فكّر في *هذا* المستودع → تكلّم → قاطع في أي وقت.

## الميزات

- يكتشف المشاريع المحلية المفتوحة في Cursor وKiro
- محادثة مستمرة مع إمكانية المقاطعة (barge-in)
- زر كروي واحد يتغيّر بين الخمول / الاستماع / التفكير / الكلام
- للقراءة فقط افتراضيًا؛ وضع **Write** الصريح للتعديل
- تسجيل دخول Cursor عبر `@cursor/sdk`، وKiro عبر `kiro-cli`
- التعرف على الكلام على الجهاز؛ TTS عصبي اختياري عبر `edge-tts`
- يمكن ربط مجلدات SSH البعيدة بنسخة محلية
- تطبيق macOS و`install.sh`

## المتطلبات

- macOS 13+
- Node.js 22.13+
- Google Chrome
- ffmpeg
- Cursor: حساب Cursor
- Kiro: [kiro-cli](https://kiro.dev/docs/cli/) ثم `kiro-cli login`

## التثبيت

```bash
git clone https://github.com/Tes-bo/heretalk.git
cd heretalk
./install.sh
open ~/Applications/HereTalk.app
```

## الاستخدام

1. افتح مجلدًا محليًا في Cursor أو Kiro.
2. شغّل HereTalk.
3. اختر **Cursor** أو **Kiro** وسجّل الدخول مرة إن لزم.
4. المس الكرة للتحدث، ومرة أخرى لإنهاء المكالمة. Esc أيضًا ينهي.
5. تابع الكلام أثناء التفكير أو الرد للمقاطعة وإضافة سياق.
6. فعّل **Write** فقط عندما تريد السماح بتعديل الملفات.

## الرخصة

MIT
