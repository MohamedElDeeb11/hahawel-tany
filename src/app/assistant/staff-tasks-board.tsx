"use client";

import { useActionState, useState } from "react";
import {
  FOLLOW_UP_FILTERS,
  matchesFollowUpFilter,
  type FollowUpFilter,
} from "@/lib/task-rules";
import {
  closeTaskAction,
  createTaskAction,
  reviewTaskAction,
  type TaskActionResult,
} from "@/lib/task-actions";
import type { StudentWithTaskSummary, TaskDto } from "@/lib/tasks";
import { formatCairoDateTime } from "@/lib/time";
import { buildWhatsAppLink } from "@/lib/whatsapp";
import { TaskCountdown } from "@/components/task-countdown";

interface StaffTasksBoardProps {
  students: StudentWithTaskSummary[];
  defaultDueAtCairo: string;
  serverNowMs: number;
  appUrl?: string;
}

function ActionBanner({ result }: { result: TaskActionResult | null }) {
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

function statusBadge(task: TaskDto): { label: string; className: string } {
  switch (task.status) {
    case "SENT":
      return {
        label: task.isOverdue ? "مرسلة (متأخرة)" : "مرسلة",
        className: task.isOverdue
          ? "bg-amber-100 text-amber-800"
          : "bg-blue-100 text-blue-800",
      };
    case "SUBMITTED":
      return {
        label: "بانتظار المراجعة",
        className: "bg-purple-100 text-purple-800",
      };
    case "REJECTED":
      return {
        label: task.isOverdue ? "مرفوضة (متأخرة)" : "مرفوضة",
        className: "bg-red-100 text-red-700",
      };
    case "APPROVED":
      return {
        label: "معتمدة",
        className: "bg-emerald-100 text-emerald-800",
      };
    case "CLOSED":
      return {
        label: "مغلقة",
        className: "bg-zinc-200 text-zinc-700",
      };
  }
}

export function StaffTasksBoard({
  students,
  defaultDueAtCairo,
  serverNowMs,
  appUrl,
}: StaffTasksBoardProps) {
  const [activeFilter, setActiveFilter] = useState<FollowUpFilter>("all");

  if (students.length === 0) {
    return (
      <section className="rounded-2xl border border-zinc-200 bg-zinc-50 p-6 text-center text-sm text-zinc-600">
        لا يوجد طلاب نشطون مسندون إليك حاليًا.
      </section>
    );
  }

  const now = new Date();
  const filteredStudents = students.filter((s) =>
    matchesFollowUpFilter(s.openTask, activeFilter, now),
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {FOLLOW_UP_FILTERS.map((f) => {
          const count = students.filter((s) =>
            matchesFollowUpFilter(s.openTask, f.key, now),
          ).length;
          const isActive = activeFilter === f.key;
          return (
            <button
              key={f.key}
              type="button"
              onClick={() => setActiveFilter(f.key)}
              className={`min-h-[40px] rounded-xl px-3 py-2 text-xs font-semibold transition ${
                isActive
                  ? "bg-[#800020] text-white"
                  : "border border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50"
              }`}
            >
              {f.label} ({count})
            </button>
          );
        })}
      </div>

      {filteredStudents.length === 0 ? (
        <section className="rounded-2xl border border-zinc-200 bg-zinc-50 p-6 text-center text-sm text-zinc-600">
          لا يوجد طلاب ضمن هذا الفلتر حاليًا.
        </section>
      ) : (
        filteredStudents.map((student) => (
          <StudentTaskCard
            key={student.id}
            student={student}
            defaultDueAtCairo={defaultDueAtCairo}
            serverNowMs={serverNowMs}
            appUrl={appUrl}
          />
        ))
      )}
    </div>
  );
}

function StudentTaskCard({
  student,
  defaultDueAtCairo,
  serverNowMs,
  appUrl,
}: {
  student: StudentWithTaskSummary;
  defaultDueAtCairo: string;
  serverNowMs: number;
  appUrl?: string;
}) {
  const [showHistory, setShowHistory] = useState(false);
  const [showCloseForm, setShowCloseForm] = useState(false);
  const [showRejectForm, setShowRejectForm] = useState(false);

  const [createState, createFormAction, createPending] = useActionState(
    createTaskAction,
    null,
  );
  const [reviewState, reviewFormAction, reviewPending] = useActionState(
    reviewTaskAction,
    null,
  );
  const [closeState, closeFormAction, closePending] = useActionState(
    closeTaskAction,
    null,
  );

  const openTask = student.openTask;
  const whatsappResult = buildWhatsAppLink({
    phone: student.phone,
    studentName: student.name,
    openTask: openTask
      ? {
          title: openTask.title,
          status: openTask.status,
          dueAt: new Date(openTask.dueAt),
        }
      : null,
    appUrl,
  });

  return (
    <article className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-zinc-900">
            {student.name}{" "}
            <span className="font-mono text-xs font-normal text-zinc-500">
              ({student.code})
            </span>
          </h3>
          {!student.isActive ? (
            <span className="inline-block rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-medium text-red-700">
              حساب الطالب معطل
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {whatsappResult.ok ? (
            <a
              href={whatsappResult.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[40px] items-center rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              واتساب
            </a>
          ) : (
            <span className="text-[11px] text-zinc-500">
              واتساب غير متاح: {whatsappResult.reason}
            </span>
          )}

          {student.historyTasks.length > 0 ? (
            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              className="min-h-[40px] rounded-xl border border-zinc-300 px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              {showHistory
                ? "إخفاء السجل"
                : `السجل السابق (${student.historyTasks.length})`}
            </button>
          ) : null}
        </div>
      </div>

      <ActionBanner result={createState} />
      <ActionBanner result={reviewState} />
      <ActionBanner result={closeState} />

      {openTask ? (
        <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-zinc-900">{openTask.title}</h4>
            <div className="flex flex-wrap items-center gap-1.5">
              <TaskCountdown
                status={openTask.status}
                createdAt={openTask.createdAt}
                dueAt={openTask.dueAt}
                serverNowMs={serverNowMs}
              />
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  statusBadge(openTask).className
                }`}
              >
                {statusBadge(openTask).label}
              </span>
            </div>
          </div>

          <p className="whitespace-pre-wrap text-sm text-zinc-700">
            {openTask.body}
          </p>

          <p className="text-xs text-zinc-500">
            موعد التسليم (توقيت القاهرة):{" "}
            <span className="font-medium text-zinc-700">
              {formatCairoDateTime(new Date(openTask.dueAt))}
            </span>
          </p>

          {openTask.latestRejectionReason && openTask.status === "REJECTED" ? (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              سبب الرفض السابق: {openTask.latestRejectionReason}
            </p>
          ) : null}

          {openTask.submissions.length > 0 ? (
            <div className="space-y-2 border-t border-zinc-200 pt-2">
              <p className="text-xs font-semibold text-zinc-700">
                التسليمات ({openTask.submissions.length}):
              </p>
              {openTask.submissions.map((sub) => (
                <div
                  key={sub.id}
                  className="rounded-lg border border-zinc-200 bg-white p-2.5 text-xs space-y-1.5"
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

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {openTask.status === "SUBMITTED" ? (
              <>
                <form action={reviewFormAction}>
                  <input type="hidden" name="taskId" value={openTask.id} />
                  <input type="hidden" name="decision" value="APPROVED" />
                  <button
                    type="submit"
                    disabled={reviewPending}
                    className="rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                  >
                    اعتماد
                  </button>
                </form>

                <button
                  type="button"
                  onClick={() => {
                    setShowRejectForm((v) => !v);
                    setShowCloseForm(false);
                  }}
                  className="rounded-xl border border-red-300 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                >
                  رفض بسبب
                </button>
              </>
            ) : null}

            <button
              type="button"
              onClick={() => {
                setShowCloseForm((v) => !v);
                setShowRejectForm(false);
              }}
              className="rounded-xl border border-zinc-400 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-100"
            >
              إغلاق المهمة بسبب
            </button>

            <a
              href={`/tasks/${openTask.id}/print`}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-xl border border-[#800020] px-3 py-1.5 text-xs font-semibold text-[#800020] hover:bg-[#800020] hover:text-white"
            >
              طباعة المهمة
            </a>
          </div>

          {showRejectForm && openTask.status === "SUBMITTED" ? (
            <form
              action={reviewFormAction}
              className="space-y-2 rounded-xl border border-red-200 bg-white p-3"
            >
              <input type="hidden" name="taskId" value={openTask.id} />
              <input type="hidden" name="decision" value="REJECTED" />
              <label className="block text-xs font-medium text-zinc-700">
                سبب الرفض (إلزامي)
              </label>
              <textarea
                name="reason"
                required
                rows={2}
                placeholder="اكتب ملاحظاتك للطالب..."
                className="w-full rounded-xl border border-zinc-300 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={reviewPending}
                className="rounded-xl bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {reviewPending ? "جاري الرفض..." : "تأكيد الرفض"}
              </button>
            </form>
          ) : null}

          {showCloseForm ? (
            <form
              action={closeFormAction}
              className="space-y-2 rounded-xl border border-zinc-300 bg-white p-3"
            >
              <input type="hidden" name="taskId" value={openTask.id} />
              <label className="block text-xs font-medium text-zinc-700">
                سبب الإغلاق (إلزامي)
              </label>
              <textarea
                name="reason"
                required
                rows={2}
                placeholder="سبب إغلاق المهمة الحالية..."
                className="w-full rounded-xl border border-zinc-300 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={closePending}
                className="rounded-xl bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-900 disabled:opacity-60"
              >
                {closePending ? "جاري الإغلاق..." : "تأكيد الإغلاق"}
              </button>
            </form>
          ) : null}
        </div>
      ) : student.isActive ? (
        <form
          action={createFormAction}
          className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50 p-3"
        >
          <input type="hidden" name="studentId" value={student.id} />
          <p className="text-xs font-semibold text-[#800020]">إرسال مهمة جديدة</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-zinc-700">العنوان</label>
              <input
                name="title"
                type="text"
                required
                minLength={2}
                placeholder="عنوان المهمة"
                className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-700">
                موعد التسليم (توقيت القاهرة)
              </label>
              <input
                name="dueAtCairo"
                type="datetime-local"
                required
                defaultValue={defaultDueAtCairo}
                className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs text-zinc-700">التفاصيل</label>
            <textarea
              name="body"
              required
              minLength={2}
              rows={2}
              placeholder="اكتب تفاصيل المهمة للطالب..."
              className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={createPending}
            className="rounded-xl bg-[#800020] px-4 py-2 text-xs font-semibold text-white hover:bg-[#660019] disabled:opacity-60"
          >
            {createPending ? "جاري الإرسال..." : "إرسال المهمة"}
          </button>
        </form>
      ) : (
        <p className="text-xs text-zinc-500">
          لا يمكن إرسال مهمة جديدة لأن حساب الطالب معطل.
        </p>
      )}

      {showHistory && student.historyTasks.length > 0 ? (
        <div className="space-y-2 border-t border-zinc-200 pt-2">
          <p className="text-xs font-semibold text-zinc-700">المهام السابقة:</p>
          {student.historyTasks.map((t) => (
            <div
              key={t.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs"
            >
              <div>
                <span className="font-semibold text-zinc-900">{t.title}</span>
                <span className="mr-2 text-zinc-500">
                  ({formatCairoDateTime(new Date(t.dueAt))})
                </span>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={`/tasks/${t.id}/print`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] font-semibold text-[#800020] underline"
                >
                  طباعة
                </a>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                    statusBadge(t).className
                  }`}
                >
                  {statusBadge(t).label}
                </span>
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </article>
  );
}
