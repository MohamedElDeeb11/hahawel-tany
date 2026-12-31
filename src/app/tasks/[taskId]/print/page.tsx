import { Suspense } from "react";
import { notFound } from "next/navigation";
import { AuthError, getRoleHomePath, requireUser } from "@/lib/auth";
import { getTaskForPrint } from "@/lib/tasks";
import { formatCairoDateTime } from "@/lib/time";
import type { TaskStatus } from "@/lib/task-rules";
import { PrintButton } from "./print-button";

function statusArabic(status: TaskStatus, isOverdue: boolean): string {
  switch (status) {
    case "SENT":
      return isOverdue ? "مرسلة (متأخرة)" : "مرسلة";
    case "SUBMITTED":
      return "تم التسليم (بانتظار المراجعة)";
    case "REJECTED":
      return isOverdue ? "مرفوضة (متأخرة)" : "مرفوضة";
    case "APPROVED":
      return "معتمدة";
    case "CLOSED":
      return "مغلقة";
  }
}

async function PrintTaskContent({
  params,
}: {
  params: Promise<{ taskId: string }>;
}) {
  const user = await requireUser(["ADMIN", "ASSISTANT", "STUDENT"]);
  const { taskId } = await params;
  const parsedId = Number(taskId);

  if (!Number.isInteger(parsedId) || parsedId <= 0) {
    notFound();
  }

  let data;
  try {
    data = await getTaskForPrint(user, parsedId);
  } catch (err) {
    if (err instanceof AuthError && err.code === "NOT_FOUND") {
      notFound();
    }
    return (
      <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          ليس لديك صلاحية لعرض أو طباعة هذه المهمة.
        </p>
        <a
          href={getRoleHomePath(user.role)}
          className="text-sm font-semibold text-[#800020] underline"
        >
          العودة لصفحتي
        </a>
      </main>
    );
  }

  const { task, student, createdByName } = data;
  const closeReason = task.events.find((e) => e.toStatus === "CLOSED")?.reason;

  return (
    <main className="mx-auto min-h-screen w-full max-w-2xl bg-white px-6 py-8 text-zinc-900">
      <div className="mb-6 flex items-center justify-between gap-3 border-b border-zinc-200 pb-4 print:hidden">
        <a
          href={getRoleHomePath(user.role)}
          className="rounded-xl border border-zinc-300 px-3 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
        >
          رجوع
        </a>
        <PrintButton />
      </div>

      <article className="space-y-6 rounded-2xl border border-zinc-300 p-6 print:border-0 print:p-0">
        <header className="border-b border-zinc-200 pb-4">
          <p className="text-xs font-bold text-[#800020]">منصة هحاول تاني — بطاقة مهمة</p>
          <h1 className="mt-1 text-2xl font-bold text-zinc-900">{task.title}</h1>
          <div className="mt-3 grid gap-2 text-xs text-zinc-600 sm:grid-cols-2">
            <p>
              الطالب: <span className="font-semibold text-zinc-900">{student.name}</span> ({student.code})
            </p>
            <p>
              أرسلها: <span className="font-semibold text-zinc-900">{createdByName}</span>
            </p>
            <p>
              الحالة:{" "}
              <span className="font-semibold text-zinc-900">
                {statusArabic(task.status, task.isOverdue)}
              </span>
            </p>
            <p>
              موعد التسليم (القاهرة):{" "}
              <span className="font-semibold text-zinc-900">
                {formatCairoDateTime(task.dueAt)}
              </span>
            </p>
          </div>
        </header>

        <section className="space-y-2">
          <h2 className="text-sm font-bold text-[#800020]">تفاصيل المهمة</h2>
          <p className="whitespace-pre-wrap text-sm leading-7 text-zinc-800">
            {task.body}
          </p>
        </section>

        {task.latestRejectionReason ? (
          <section className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            <p className="font-bold">آخر سبب رفض:</p>
            <p className="mt-1 whitespace-pre-wrap">{task.latestRejectionReason}</p>
          </section>
        ) : null}

        {closeReason ? (
          <section className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-xs text-zinc-800">
            <p className="font-bold">سبب الإغلاق:</p>
            <p className="mt-1 whitespace-pre-wrap">{closeReason}</p>
          </section>
        ) : null}

        {task.submissions.length > 0 ? (
          <section className="space-y-2 border-t border-zinc-200 pt-4">
            <h2 className="text-sm font-bold text-zinc-900">
              التسليمات ({task.submissions.length})
            </h2>
            <div className="space-y-2">
              {task.submissions.map((sub) => (
                <div
                  key={sub.id}
                  className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-xs space-y-1"
                >
                  <p className="text-[11px] text-zinc-500">
                    {formatCairoDateTime(sub.createdAt)}
                  </p>
                  {sub.note ? (
                    <p className="whitespace-pre-wrap text-zinc-800">{sub.note}</p>
                  ) : null}
                  {sub.hasFile ? (
                    <p className="text-[11px] font-medium text-[#800020]">
                      يوجد مرفق صورة مع هذا التسليم
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          </section>
        ) : null}
      </article>
    </main>
  );
}

export default function PrintTaskPage(props: {
  params: Promise<{ taskId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center p-6 text-sm text-zinc-500">
          جاري التحميل...
        </main>
      }
    >
      <PrintTaskContent params={props.params} />
    </Suspense>
  );
}
