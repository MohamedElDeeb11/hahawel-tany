"use client";

import { useActionState } from "react";
import { submitTaskAction, type TaskActionResult } from "@/lib/task-actions";
import type { TaskDto } from "@/lib/tasks";
import { formatCairoDateTime } from "@/lib/time";
import { TaskCountdown } from "@/components/task-countdown";

interface StudentDashboardProps {
  openTask: TaskDto | null;
  historyTasks: TaskDto[];
  serverNowMs: number;
}

function StatusBanner({ result }: { result: TaskActionResult | null }) {
  if (!result) return null;
  return (
    <p
      role="status"
      className={`rounded-xl border px-3 py-2 text-xs font-medium ${
        result.ok
          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
          : "border-red-200 bg-red-50 text-red-700"
      }`}
    >
      {result.message}
    </p>
  );
}

function taskStatusLabel(task: TaskDto): { label: string; className: string } {
  switch (task.status) {
    case "SENT":
      return {
        label: task.isOverdue ? "مطلوب التسليم (متأخرة)" : "مطلوب التسليم",
        className: task.isOverdue
          ? "bg-amber-100 text-amber-800"
          : "bg-blue-100 text-blue-800",
      };
    case "SUBMITTED":
      return {
        label: "تم التسليم — بانتظار المراجعة",
        className: "bg-purple-100 text-purple-800",
      };
    case "REJECTED":
      return {
        label: task.isOverdue ? "مطلوب إعادة التسليم (متأخرة)" : "مرفوضة — أعد التسليم",
        className: "bg-red-100 text-red-700",
      };
    case "APPROVED":
      return { label: "معتمدة", className: "bg-emerald-100 text-emerald-800" };
    case "CLOSED":
      return { label: "مغلقة", className: "bg-zinc-200 text-zinc-700" };
  }
}

export function StudentDashboard({
  openTask,
  historyTasks,
  serverNowMs,
}: StudentDashboardProps) {
  const [submitState, submitFormAction, submitPending] = useActionState(
    submitTaskAction,
    null,
  );

  const canSubmit =
    openTask !== null &&
    (openTask.status === "SENT" || openTask.status === "REJECTED");

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4">
        <h2 className="text-base font-bold text-[#800020]">المهمة الحالية</h2>

        {!openTask ? (
          <p className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-sm text-zinc-600">
            لا توجد مهمة مفتوحة حاليًا.
          </p>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-zinc-900">
                {openTask.title}
              </h3>
              <div className="flex flex-wrap items-center gap-1.5">
                <TaskCountdown
                  status={openTask.status}
                  createdAt={openTask.createdAt}
                  dueAt={openTask.dueAt}
                  serverNowMs={serverNowMs}
                />
                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    taskStatusLabel(openTask).className
                  }`}
                >
                  {taskStatusLabel(openTask).label}
                </span>
              </div>
            </div>

            <p className="whitespace-pre-wrap text-sm text-zinc-700">
              {openTask.body}
            </p>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-zinc-500">
                موعد التسليم (توقيت القاهرة):{" "}
                <span className="font-medium text-zinc-800">
                  {formatCairoDateTime(new Date(openTask.dueAt))}
                </span>
              </p>
              <a
                href={`/tasks/${openTask.id}/print`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] items-center rounded-xl border border-[#800020] px-3.5 py-2 text-xs font-semibold text-[#800020] hover:bg-[#800020] hover:text-white"
              >
                طباعة المهمة
              </a>
            </div>

            {openTask.status === "REJECTED" && openTask.latestRejectionReason ? (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                <p className="font-bold">سبب الرفض:</p>
                <p className="mt-1 whitespace-pre-wrap">
                  {openTask.latestRejectionReason}
                </p>
              </div>
            ) : null}

            <StatusBanner result={submitState} />

            {canSubmit ? (
              <form
                action={submitFormAction}
                className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50 p-3"
              >
                <input type="hidden" name="taskId" value={openTask.id} />
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-700">
                    ملاحظة التسليم (أو أرفق صورة)
                  </label>
                  <textarea
                    name="note"
                    rows={3}
                    placeholder="اكتب ملاحظتك أو ما أنجزته..."
                    className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-700">
                    صورة (JPG أو PNG بحد أقصى 5 ميجابايت)
                  </label>
                  <input
                    name="file"
                    type="file"
                    accept="image/jpeg,image/png,.jpg,.jpeg,.png"
                    className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitPending}
                  className="min-h-[44px] w-full rounded-xl bg-[#800020] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#660019] disabled:opacity-60"
                >
                  {submitPending ? "جاري التسليم..." : "تسليم المهمة"}
                </button>
              </form>
            ) : null}

            {openTask.submissions.length > 0 ? (
              <div className="space-y-2 border-t border-zinc-200 pt-3">
                <p className="text-xs font-semibold text-zinc-700">
                  تسليماتي على هذه المهمة:
                </p>
                {openTask.submissions.map((sub) => (
                  <div
                    key={sub.id}
                    className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-xs space-y-1"
                  >
                    <p className="text-[11px] text-zinc-500">
                      {formatCairoDateTime(new Date(sub.createdAt))}
                    </p>
                    {sub.note ? (
                      <p className="whitespace-pre-wrap text-zinc-800">{sub.note}</p>
                    ) : null}
                    {sub.hasFile ? (
                      <a
                        href={`/api/submissions/${sub.id}/file`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-block font-semibold text-[#800020] underline"
                      >
                        عرض الصورة المرفقة
                      </a>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3">
        <h2 className="text-base font-bold text-zinc-900">
          السجل السابق ({historyTasks.length})
        </h2>
        {historyTasks.length === 0 ? (
          <p className="text-xs text-zinc-500">لا توجد مهام سابقة بعد.</p>
        ) : (
          <div className="space-y-3">
            {historyTasks.map((task) => {
              const badge = taskStatusLabel(task);
              const closeReason = task.events.find(
                (e) => e.toStatus === "CLOSED",
              )?.reason;

              return (
                <article
                  key={task.id}
                  className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 space-y-2 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-zinc-900">
                      {task.title}
                    </h3>
                    <div className="flex items-center gap-2">
                      <a
                        href={`/tasks/${task.id}/print`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] font-semibold text-[#800020] underline"
                      >
                        طباعة
                      </a>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                  </div>
                  <p className="text-zinc-600">{task.body}</p>
                  <p className="text-[11px] text-zinc-500">
                    الموعد: {formatCairoDateTime(new Date(task.dueAt))}
                  </p>
                  {closeReason ? (
                    <p className="text-zinc-700">سبب الإغلاق: {closeReason}</p>
                  ) : null}
                  {task.submissions.length > 0 ? (
                    <div className="space-y-1 border-t border-zinc-200 pt-2">
                      {task.submissions.map((sub) => (
                        <div key={sub.id} className="text-[11px] text-zinc-700">
                          <span>
                            {formatCairoDateTime(new Date(sub.createdAt))}
                            {sub.note ? ` — ${sub.note}` : ""}
                          </span>{" "}
                          {sub.hasFile ? (
                            <a
                              href={`/api/submissions/${sub.id}/file`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-semibold text-[#800020] underline"
                            >
                              [صورة]
                            </a>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
