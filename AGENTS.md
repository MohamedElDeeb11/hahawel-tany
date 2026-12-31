# هحاول تاني (hahawel-tany)

اقرأ هذا الملف ثم `PLAN.md` قبل أي تعديل.

## الفكرة
منصة عربية لمتابعة المهام اليومية للطلاب، بدل Excel وCanva ورسائل WhatsApp اليدوية.

## الأدوار
- **ADMIN**: يضيف المستخدمين، ويوزع الطلاب على الـ Assistants، ويرى كل شيء.
- **ASSISTANT**: يرى طلابه المسندين إليه فقط، ويرسل المهام ويراجعها.
- **STUDENT**: يرى مهامه فقط ويسلمها.

ولي الأمر ليس له حساب في هذه النسخة.

## دورة المهمة
| من | إلى | من ينفذ | الشرط |
|---|---|---|---|
| (جديدة) | SENT | Assistant / Admin | لا توجد مهمة مفتوحة للطالب |
| SENT | SUBMITTED | Student | صورة أو ملاحظة |
| REJECTED | SUBMITTED | Student | صورة أو ملاحظة |
| SUBMITTED | APPROVED | Assistant / Admin | |
| SUBMITTED | REJECTED | Assistant / Admin | سبب إلزامي |
| SENT, SUBMITTED, REJECTED | CLOSED | Assistant / Admin | سبب إلزامي |

- المهمة **المفتوحة** هي SENT أو SUBMITTED أو REJECTED. APPROVED وCLOSED نهائيتان.
- لكل طالب مهمة مفتوحة واحدة على الأكثر. لفتح مهمة جديدة: يعتمد الـ Assistant القديمة أو يقفلها بسبب.
- **التأخير** ليس حالة مخزنة: المهمة متأخرة إذا كانت SENT أو REJECTED وتجاوزت `dueAt`. الطالب المتأخر يقدر يسلم.

## التقنية
- Next.js (App Router) + TypeScript + Prisma + PostgreSQL
- مشروع واحد. بدون Redis أو طوابير أو microservices.
- Zod للتحقق من المدخلات، bcrypt لكلمات السر، وجلسات في قاعدة البيانات مع cookie من نوع HttpOnly.
- واجهة `dir="rtl"`، ألوان Burgundy (`#800020`) وأبيض، وتعمل على الموبايل أولًا.
- الوقت يخزن UTC ويعرض بتوقيت `Africa/Cairo`.

### Prisma 8
- نستخدم `src/prisma/contract.prisma` وعميل `@prisma/orm-postgres` (`src/prisma/db.ts`).
- سير العمل: `npx prisma contract emit` ثم `npx prisma migration plan` ثم `npx prisma db migrate`.
- ممنوع استخدام أوامر أو كود Prisma 7 (مثل `prisma generate` أو `@prisma/client` القديم أو `schema.prisma` التقليدي).
- ارجع للتوثيق الرسمي و`prisma-8.md` قبل كتابة أي كود لقاعدة البيانات.

## قواعد الأمان (إلزامية)
1. الصلاحيات تُفحص في السيرفر في **كل** صفحة وaction وroute، وليس في الواجهة فقط. ولا تعتمد على `layout` أو `middleware` لحماية الصفحات أو الـ Server Actions — كل صفحة وكل Server Action يفحص الصلاحية بنفسه.
2. أي وصول لمهمة أو ملف يتحقق من ملكية الطالب صاحبها، وليس من الـ id القادم في الرابط.
3. الصور المرفوعة خارج `public/`، وتُعرض من route يفحص الصلاحية. JPG/PNG فقط، بحد 5MB، مع فحص محتوى الملف.
4. لا أسرار في الكود. `.env` في `.gitignore`.
5. بيانات وهمية فقط أثناء التطوير.
6. لا حذف للمهام أو التسليمات. المستخدم يتعطل ولا يُحذف.

## طريقة العمل
- نفذ **مرحلة واحدة** من `PLAN.md` ثم توقف.
- قبل الكود: اعرض الملفات التي ستنشئها أو تعدلها.
- بعد الكود: شغل الاختبارات وbuild، ثم قل لي بالعربي المصري كيف أجرب، واشرح كل ملف في سطر.
- بعد موافقتي: علّم المرحلة في `PLAN.md`، اكتب ملاحظة في "سجل التقدم"، واعمل `git commit`.
- لا تضف ميزات خارج الخطة، ولا تغير التقنية أو دورة المهمة بدون سؤالي.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
