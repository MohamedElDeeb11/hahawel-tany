# المراجعة الأمنية (Security Review) — المرحلة 6

تمت مراجعة كل صفحة وServer Action وRoute Handler في المشروع للتأكد من تطبيق قواعد الأمان في `AGENTS.md`:
- فحص الصلاحيات في السيرفر داخل **كل** صفحة وServer Action وRoute Handler دون الاعتماد على `layout` أو `middleware`.
- فحص ملكية الطالب من قاعدة البيانات عبر `requireStudentAccess` وليس من المعرف القادم في الرابط.
- حفظ الصور خارج `public/` وعرضها عبر Route محمي يرجع `401`/`403`/`404` مع `Cache-Control: private, no-store`.
- عدم إرجاع `passwordHash` أو تفاصيل تقنية للمستخدم.

## جدول المراجعة الشامل

| النوع | المسار / الدالة | من المسموح له | مكان فحص الصلاحية والملكية | التغطية بالاختبارات |
|---|---|---|---|---|
| Page | `/` (`src/app/page.tsx`) | الجميع (توجيه حسب الجلسة) | `getCurrentUser()` في `src/app/page.tsx:6` | مغطى عبر `getSessionUserByToken` و`getRoleHomePath` في `src/lib/auth.test.ts` |
| Page | `/login` (`src/app/login/page.tsx`) | غير المسجلين (والمسجل يُوجّه لصفحته) | `getCurrentUser()` في `src/app/login/page.tsx:7` | مغطى عبر `authenticateWithCredentials` في `src/lib/auth.test.ts` |
| Page | `/admin` (`src/app/admin/page.tsx`) | `ADMIN` فقط | `requireUser(["ADMIN"])` في `src/app/admin/page.tsx:15` + `listAdminUsers` و`listStudentsWithTasksForStaff` | مغطى في `src/lib/auth.test.ts` و`src/lib/admin-users.test.ts` و`src/lib/tasks.test.ts` |
| Page | `/assistant` (`src/app/assistant/page.tsx`) | `ASSISTANT` فقط | `requireUser(["ASSISTANT"])` في `src/app/assistant/page.tsx:9` + `listStudentsWithTasksForStaff` (طلابه النشطون فقط) | مغطى في `src/lib/auth.test.ts` و`src/lib/tasks.test.ts` |
| Page | `/student` (`src/app/student/page.tsx`) | `STUDENT` فقط | `requireUser(["STUDENT"])` في `src/app/student/page.tsx:8` + `getStudentDashboardData` (`studentId: user.id`) | مغطى في `src/lib/auth.test.ts` |
| Page | `/tasks/[taskId]/print` (`src/app/tasks/[taskId]/print/page.tsx`) | `ADMIN`، `ASSISTANT` (طلابه فقط)، `STUDENT` (مهامه فقط) | `requireUser(["ADMIN", "ASSISTANT", "STUDENT"])` في `page.tsx:29` + `getTaskForPrint` (`requireStudentAccess` في `src/lib/tasks.ts:715`) | مغطى في `src/lib/tasks.test.ts` |
| Route | `GET /api/submissions/[submissionId]/file` (`src/app/api/submissions/[submissionId]/file/route.ts`) | `ADMIN`، `ASSISTANT` (طلابه فقط)، `STUDENT` (مهامه فقط) | `getCurrentUser()` (`401`) في `route.ts:10` + `authorizeAndGetSubmissionFilePath` (`requireStudentAccess` في `src/lib/tasks.ts:671` -> `403`/`404`) + `Cache-Control: private, no-store` | مغطى في `src/lib/tasks.test.ts` |
| Server Action | `loginAction` (`src/lib/auth-actions.ts`) | الجميع | تحقق Zod + `authenticateWithCredentials` (rate-limit بالكود + `bcrypt.compare` بزمن ثابت + فحص `isActive`) | مغطى في `src/lib/auth.test.ts` |
| Server Action | `logoutAction` (`src/lib/auth-actions.ts`) | المسجلون | يحذف الجلسة المرتبطة بالـ cookie عبر `revokeSessionByToken` ويمسح الـ cookie | مغطى في `src/lib/auth.test.ts` |
| Server Action | `createUserAction` (`src/lib/admin-actions.ts`) | `ADMIN` فقط | `requireUser(["ADMIN"])` في `admin-actions.ts:40` + `authorizeUser` في `admin-users.ts:176` + Zod (`ASSISTANT`/`STUDENT` فقط) | مغطى في `src/lib/admin-users.test.ts` |
| Server Action | `updateUserAction` (`src/lib/admin-actions.ts`) | `ADMIN` فقط | `requireUser(["ADMIN"])` في `admin-actions.ts:64` + `authorizeUser` في `admin-users.ts:218` + عدم تعديل `role` | مغطى في `src/lib/admin-users.test.ts` |
| Server Action | `toggleUserActiveAction` (`src/lib/admin-actions.ts`) | `ADMIN` فقط | `requireUser(["ADMIN"])` في `admin-actions.ts:86` + `authorizeUser` في `admin-users.ts:267` + منع تعطيل النفس + `revokeUserSessions` في `transaction` | مغطى في `src/lib/admin-users.test.ts` |
| Server Action | `resetUserPasswordAction` (`src/lib/admin-actions.ts`) | `ADMIN` فقط | `requireUser(["ADMIN"])` في `admin-actions.ts:116` + `authorizeUser` في `admin-users.ts:320` + `revokeUserSessions` في `transaction` | مغطى في `src/lib/admin-users.test.ts` |
| Server Action | `reassignStudentAction` (`src/lib/admin-actions.ts`) | `ADMIN` فقط | `requireUser(["ADMIN"])` في `admin-actions.ts:138` + `authorizeUser` في `admin-users.ts:356` + فحص `ASSISTANT` نشط | مغطى في `src/lib/admin-users.test.ts` |
| Server Action | `createTaskAction` (`src/lib/task-actions.ts`) | `ASSISTANT` (طلابه فقط)، `ADMIN` | `requireUser(["ASSISTANT", "ADMIN"])` في `task-actions.ts:29` + `authorizeUser` و`requireStudentAccess` في `tasks.ts:216,238` + `createdById` من الجلسة | مغطى في `src/lib/tasks.test.ts` |
| Server Action | `submitTaskAction` (`src/lib/task-actions.ts`) | `STUDENT` (مهامه فقط) | `requireUser(["STUDENT"])` في `task-actions.ts:52` + `authorizeUser` و`requireStudentAccess` في `tasks.ts:294,317` + فحص JPG/PNG و5MB و`transaction` | مغطى في `src/lib/tasks.test.ts` |
| Server Action | `reviewTaskAction` (`src/lib/task-actions.ts`) | `ASSISTANT` (طلابه فقط)، `ADMIN` | `requireUser(["ASSISTANT", "ADMIN"])` في `task-actions.ts:77` + `authorizeUser` و`requireStudentAccess` في `tasks.ts:399,418` + تحديث مشروط | مغطى في `src/lib/tasks.test.ts` |
| Server Action | `closeTaskAction` (`src/lib/task-actions.ts`) | `ASSISTANT` (طلابه فقط)، `ADMIN` | `requireUser(["ASSISTANT", "ADMIN"])` في `task-actions.ts:107` + `authorizeUser` و`requireStudentAccess` في `tasks.ts:474,493` + تحديث مشروط | مغطى في `src/lib/tasks.test.ts` |

> **نطاق التغطية بالاختبارات:** اختبارات Vitest تغطي دوال المنطق والصلاحيات في `src/lib/` (`auth.ts`, `admin-users.ts`, `tasks.ts`, `task-rules.ts`, `whatsapp.ts`)، ولا تستدعي Next.js Server Actions مباشرة؛ كل Server Action يبدأ باستدعاء `requireUser` ثم يفوض لتلك الدوال المختبرة.

## ملاحظات `npm audit` والاعتماديات
- **`npm audit --omit=dev`**: **0 ثغرات (`found 0 vulnerabilities`)** في حزم وقت التشغيل بعد إزالة `@prisma/client` غير المستخدم وإبقاء `prisma` (`8.0.2`) في `devDependencies` فقط.
- **`npm audit` (شامل `devDependencies`)**: **6 ثغرات** (`5 moderate` في `glob` و`1 high` في `tar@7.5.24`) وجميعها متفرعة حصريًا من حزمة `prisma@8.0.2` (`@prisma/compute-sdk` -> `@vercel/nft` -> `glob` / `@mapbox/node-pre-gyp` -> `tar`).
- لم يتم تشغيل `npm audit fix --force` لأنه كان سيخفض `prisma` إلى `7.10.1` (تغيير غير متوافق مع Prisma 8).
- **ملاحظة للنشر**: أوامر الترحيل مثل `npx prisma db migrate` في مرحلة النشر تحتاج وجود `prisma` (`devDependencies`) أثناء خطوة الإطلاق/الترحيل، ولا يحتاجها كود وقت التشغيل.
- **ملاحظات مؤجلة للمرحلة 7** (من سجل التقدم): تخزين محدد محاولات الدخول في الذاكرة يتصفر عند إعادة التشغيل، والقفل حسب الكود قد يستغله من يعرف كود غيره لقفل حسابه 15 دقيقة.
