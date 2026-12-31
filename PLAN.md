# خطة تنفيذ hahawel-tany

القواعد في `AGENTS.md`. ابدأ بأول مرحلة غير معلمة، ولا تبدأ التالية قبل نجاح اختبار القبول.

## المرحلة 0: التجهيز
- [x] تأكد من وجود Node.js (إصدار LTS) وgit وPostgreSQL (محليًا أو بـ Docker). اشرح تثبيت الناقص حسب نظام التشغيل.
- [x] أنشئ مشروع Next.js في الفولدر الحالي (TypeScript, App Router, Tailwind, ESLint, `src/`) مع الحفاظ على `AGENTS.md` و`PLAN.md`.
- [x] أضف Prisma وZod وbcrypt وVitest.
- [x] `.env` و`.env.example` و`.gitignore` وفولدر `uploads/` المستبعد من git.

**القبول:** `npm run dev` يفتح الصفحة، و`npm run build` ينجح، وPrisma يتصل بقاعدة البيانات.

## المرحلة 1: قاعدة البيانات
- [x] `User(id, name, phone?, code unique, passwordHash, role, isActive, assistantId?, createdAt)`، و`assistantId` للطلاب فقط.
- [x] `Session(id, tokenHash unique, userId, expiresAt)`
- [x] `Task(id, studentId, createdById, title, body, dueAt, status, createdAt, updatedAt)`
- [x] `Submission(id, taskId, note?, filePath?, createdAt)`
- [x] `TaskEvent(id, taskId, actorId, fromStatus?, toStatus, reason?, createdAt)`
- [x] migration فيها partial unique index على `Task(studentId)` للحالات SENT وSUBMITTED وREJECTED.
- [x] seed: أدمن واحد، 2 Assistants، و6 طلاب وهميين. كلمة سر التجربة من `.env`.

**القبول:** البيانات تظهر في Prisma Studio، وإدخال مهمتين مفتوحتين لنفس الطالب يفشل.

## المرحلة 2: الدخول والصلاحيات
- [x] دخول بالكود وكلمة السر، وخروج، وتحديد عدد المحاولات الفاشلة.
- [x] `requireUser(roles)` و`requireStudentAccess(user, studentId)` في ملف واحد.
- [x] تحويل كل دور لصفحته: `/admin`، `/assistant`، `/student`.

**القبول:** كل دور يدخل صفحته فقط، والحساب المعطل لا يدخل حتى لو عنده جلسة قديمة.

## المرحلة 3: لوحة الأدمن
- [x] إضافة وتعديل وتعطيل Assistants وطلاب.
- [x] توزيع الطالب على Assistant ونقله.
- [x] بحث بالاسم أو الكود.

**القبول:** بعد نقل طالب، الـ Assistant القديم لا يراه حتى لو فتح الرابط مباشرة.

## المرحلة 4: دورة المهمة
- [x] ملف `task-rules.ts` فيه كل الانتقالات من جدول `AGENTS.md`، مع اختبارات Vitest للمسموح والممنوع.
- [x] كل تغيير حالة داخل transaction، مشروط بالحالة الحالية، ويسجل `TaskEvent`.
- [x] Assistant: قائمة طلابه، إرسال مهمة، مراجعة (قبول / رفض بسبب)، إغلاق بسبب ثم فتح مهمة جديدة.
- [x] Student: المهمة الحالية، التسليم بملاحظة أو صورة، سبب الرفض، والسجل السابق.
- [x] رفع الصور وعرضها حسب قواعد الأمان.

**القبول:** دورة كاملة (إرسال ← تسليم ← رفض ← إعادة تسليم ← قبول)، ودورة إغلاق بسبب ثم مهمة جديدة. طالب آخر أو Assistant آخر لا يصل للمهمة أو الصورة.

## المرحلة 5: المتابعة وWhatsApp
- [x] فلاتر للـ Assistant: لم يسلم، ينتظر المراجعة، متأخر، بدون مهمة.
- [x] زر `wa.me` برسالة عربية جاهزة ورابط الموقع (تحويل `01...` إلى `201...`). الإرسال يدوي.
- [x] صفحة طباعة للمهمة (حفظ PDF من المتصفح).

**القبول:** الفلاتر تطابق البيانات، والرسالة والطباعة تظهر بالعربي صح على الموبايل.

## المرحلة 6: الشكل والمراجعة
- [x] RTL وألوان الهوية، ورسائل خطأ عربية، وحالات فارغة وتحميل.
- [x] مراجعة كل route وaction مقابل قواعد الأمان وكتابة النتيجة.

**القبول:** تجربة الأدوار الثلاثة على شاشة موبايل بدون كسر، وكل الاختبارات ناجحة.

## المرحلة 7: النشر والتجربة
- [ ] اعرض خيارات استضافة حالية مع حدود الخطة المجانية وشروط الاستخدام التجاري، وانتظر اختياري. الصور تحتاج تخزينًا دائمًا.
- [ ] نسخ احتياطي لقاعدة البيانات والصور، وتجربة استرجاع.
- [ ] تغيير كلمات سر التجربة، وHTTPS.
- [ ] تجربة مع Assistant واحد وعدد قليل من الطلاب.

**القبول:** يوم كامل من الاستخدام الفعلي بدون فقد بيانات.

## لاحقًا (لا تنفذ الآن)
الاشتراكات والمدفوعات، ولي الأمر، توليد المهام التلقائي، المعسكرات، الاختبارات، التحليلات.

## سجل التقدم
(التاريخ، المرحلة، ما تم، وما تبقى)
- 2026-12-31 | المرحلة 0 | تم فحص البيئة، إنشاء مشروع Next.js 16 (App Router + TypeScript + Tailwind + ESLint + `src/`)، تثبيت Prisma 8.0.1 وZod وbcrypt وVitest، تشغيل PostgreSQL 16 عبر Docker بـ volume دائم (`hahawel_tany_pgdata`)، إعداد `.env` و`.env.example` و`.gitignore` و`uploads/`، ونجح `dev` و`build` وVitest واتصال القاعدة. | المتبقي: المرحلة 1 (قاعدة البيانات).
- 2026-12-31 | المرحلة 1 | تم تعريف النماذج والـ enums والـ partial unique index في `src/prisma/contract.prisma` بدون `ON DELETE CASCADE`، وتوليد وتطبيق الـ migration على قاعدتي التطوير والاختبار (`hahawel_tany_test`)، وكتابة `seed.ts` المتكرر بدون تكرار، والتحقق من قيود المهمة المفتوحة والتوقيتات عبر Vitest، وتفعيل `"type": "module"` وإزالة `?schema=public`. | المتبقي: المرحلة 2 (الدخول والصلاحيات).
- 2026-12-31 | المرحلة 2 | تم تنفيذ الدخول بالكود وكلمة السر بزمن ثابت ورسالة خطأ موحدة، جلسات 7 أيام بـ `HttpOnly` cookie و`revokeUserSessions`، `requireUser` و`requireStudentAccess` في `src/lib/auth.ts`، وصفحات `/login` و`/admin` و`/assistant` و`/student` بـ RTL، واختبارات Vitest على `hahawel_tany_test`. ملاحظة للمراجعة في المرحلة 7: تخزين محدد المحاولات في الذاكرة يتصفر مع إعادة التشغيل، كما أن القفل حسب الكود يسمح لأي شخص يعرف كود غيره بقفل حسابه 15 دقيقة. | المتبقي: المرحلة 3 (لوحة الأدمن).
- 2026-12-31 | المرحلة 3 | تم تنفيذ لوحة الأدمن (`src/lib/admin-users.ts` و`src/lib/admin-actions.ts` و`/admin`): إضافة وتعديل Assistants وطلاب بـ Zod بدون تغيير الدور وبدون إرجاع `passwordHash`، تعطيل وتغيير كلمة سر مع إلغاء الجلسات داخل `transaction` واحدة، منع تعطيل النفس، تنبيه نقل طلاب الـ Assistant المعطّل، تأكيد قبل التعطيل، وبحث بالاسم والكود، مع اختبارات Vitest على `hahawel_tany_test`. | المتبقي: المرحلة 4 (دورة المهمة).
- 2026-12-31 | المرحلة 4 | تم تنفيذ دورة المهمة الكاملة (`task-rules.ts`, `time.ts`, `uploads.ts`, `tasks.ts`, `task-actions.ts`, وroute الصور المحمي `/api/submissions/[submissionId]/file` بـ `Cache-Control: private, no-store`) وواجهات `/assistant` و`/student` و`/admin`، مع transactions مشروطة بالحالة القديمة وتسجيل `TaskEvent` وفحص magic bytes و5MB وحذف الملف عند فشل الـ transaction وتوقيت `Africa/Cairo` الصيفي والشتوي، واختبارات Vitest (18/18). | المتبقي: المرحلة 5 (المتابعة وWhatsApp).
- 2027-01-01 | المرحلة 5 | تم تنفيذ فلاتر المتابعة انطلاقًا من `task-rules.ts` واستبعاد الطلاب المعطلين، وزر `wa.me` (`src/lib/whatsapp.ts`) بتحويل الأرقام المصرية والعربية إلى `201...` ورسالة عربية مشفرة بـ `encodeURIComponent` مع رابط `APP_URL` وإخفاء الزر عند غياب الرابط أو عدم صلاحية الرقم، وصفحة طباعة المهمة المحمية `/tasks/[taskId]/print` مع زر الطباعة للـ Assistant والأدمن والطالب، ونجحت اختبارات Vitest (24/24) والبناء. | المتبقي: المرحلة 6 (الشكل والمراجعة).
- 2027-01-01 | المرحلة 6 | تم تحسين الواجهة للموبايل أولًا (`min-h-[40px]`/`44px`) وإضافة `loading.tsx` و`not-found.tsx` و`error.tsx` بالعربية بدون كشف تفاصيل تقنية، وحفظ جدول المراجعة الأمنية في `docs/security-review.md`، وإزالة `@prisma/client` غير المستخدم ليصبح `npm audit --omit=dev` بـ 0 ثغرات (مع إبقاء `prisma` في `devDependencies`)، ونجح `lint` و`test` (24/24) و`build`. | المتبقي: المرحلة 7 (النشر والتجربة).
