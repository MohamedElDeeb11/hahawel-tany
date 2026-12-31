"use client";

import { useActionState, useState } from "react";
import {
  createUserAction,
  reassignStudentAction,
  resetUserPasswordAction,
  toggleUserActiveAction,
  updateUserAction,
  type AdminActionResult,
} from "@/lib/admin-actions";
import type { AdminUserDto } from "@/lib/admin-users";

interface AdminDashboardProps {
  currentAdminId: number;
  initialQuery: string;
  users: AdminUserDto[];
  activeAssistants: AdminUserDto[];
  orphanedStudents: AdminUserDto[];
}

function StatusBanner({ result }: { result: AdminActionResult | null }) {
  if (!result) return null;
  return (
    <div
      role="status"
      className={`rounded-xl border px-4 py-3 text-sm font-medium ${
        result.ok
          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
          : "border-red-200 bg-red-50 text-red-700"
      }`}
    >
      <p>{result.message}</p>
      {result.assignedStudents && result.assignedStudents.length > 0 ? (
        <ul className="mt-2 list-inside list-disc text-xs text-emerald-900">
          {result.assignedStudents.map((s) => (
            <li key={s.id}>
              {s.name} ({s.code})
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function roleLabel(role: AdminUserDto["role"]): string {
  switch (role) {
    case "ADMIN":
      return "أدمن";
    case "ASSISTANT":
      return "مساعد";
    case "STUDENT":
      return "طالب";
  }
}

export function AdminDashboard({
  currentAdminId,
  initialQuery,
  users,
  activeAssistants,
  orphanedStudents,
}: AdminDashboardProps) {
  const [createRole, setCreateRole] = useState<"ASSISTANT" | "STUDENT">("STUDENT");
  const [createState, createFormAction, createPending] = useActionState(
    createUserAction,
    null,
  );
  const [reassignState, reassignFormAction, reassignPending] = useActionState(
    reassignStudentAction,
    null,
  );

  const assistantNameById = new Map(
    users.filter((u) => u.role === "ASSISTANT").map((a) => [a.id, a.name]),
  );

  return (
    <div className="space-y-6">
      {/* Orphaned students alert (e.g., after disabling an Assistant) */}
      {orphanedStudents.length > 0 ? (
        <section className="rounded-2xl border border-amber-300 bg-amber-50 p-4 space-y-3">
          <div>
            <h2 className="text-sm font-bold text-amber-900">
              طلاب يحتاجون للنقل ({orphanedStudents.length})
            </h2>
            <p className="text-xs text-amber-800">
              هؤلاء الطلاب غير مسندين لمساعد نشط حاليًا. انقلهم لمساعد نشط ليتمكن من متابعتهم:
            </p>
          </div>
          <StatusBanner result={reassignState} />
          <div className="space-y-2">
            {orphanedStudents.map((student) => (
              <form
                key={student.id}
                action={reassignFormAction}
                className="flex flex-col gap-2 rounded-xl border border-amber-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <input type="hidden" name="studentId" value={student.id} />
                <div className="text-sm font-medium text-zinc-900">
                  {student.name}{" "}
                  <span className="text-xs text-zinc-500">({student.code})</span>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    name="assistantId"
                    required
                    defaultValue=""
                    className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="" disabled>
                      اختر مساعدًا نشطًا
                    </option>
                    {activeAssistants.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.code})
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    disabled={reassignPending || activeAssistants.length === 0}
                    className="rounded-xl bg-[#800020] px-3 py-2 text-xs font-semibold text-white hover:bg-[#660019] disabled:opacity-50"
                  >
                    نقل
                  </button>
                </div>
              </form>
            ))}
          </div>
        </section>
      ) : null}

      {/* Create User Form */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-4">
        <h2 className="text-base font-bold text-[#800020]">إضافة مستخدم جديد</h2>
        <StatusBanner result={createState} />

        <form action={createFormAction} className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              الاسم
            </label>
            <input
              name="name"
              type="text"
              required
              minLength={2}
              placeholder="الاسم الكامل"
              className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 text-sm outline-none focus:border-[#800020]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              الكود (فريد)
            </label>
            <input
              name="code"
              type="text"
              required
              minLength={2}
              dir="ltr"
              placeholder="مثال: STD07"
              className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 text-right text-sm outline-none focus:border-[#800020]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              رقم الهاتف (اختياري)
            </label>
            <input
              name="phone"
              type="text"
              dir="ltr"
              placeholder="010..."
              className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 text-right text-sm outline-none focus:border-[#800020]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              كلمة السر (8 حروف على الأقل)
            </label>
            <input
              name="password"
              type="password"
              required
              minLength={8}
              className="w-full rounded-xl border border-zinc-300 px-3 py-2.5 text-sm outline-none focus:border-[#800020]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              الدور
            </label>
            <select
              name="role"
              value={createRole}
              onChange={(e) =>
                setCreateRole(e.target.value as "ASSISTANT" | "STUDENT")
              }
              className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#800020]"
            >
              <option value="STUDENT">طالب (Student)</option>
              <option value="ASSISTANT">مساعد (Assistant)</option>
            </select>
          </div>

          {createRole === "STUDENT" ? (
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                المساعد المسؤول
              </label>
              <select
                name="assistantId"
                defaultValue=""
                className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#800020]"
              >
                <option value="">بدون مساعد حاليًا</option>
                {activeAssistants.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.code})
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={createPending}
              className="min-h-[44px] w-full rounded-xl bg-[#800020] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#660019] disabled:opacity-60"
            >
              {createPending ? "جاري الإضافة..." : "إضافة المستخدم"}
            </button>
          </div>
        </form>
      </section>

      {/* Search + Users List */}
      <section className="space-y-4">
        <form method="GET" action="/admin" className="flex gap-2">
          <input
            name="q"
            type="search"
            defaultValue={initialQuery}
            placeholder="ابحث بالاسم أو الكود..."
            className="flex-1 rounded-xl border border-zinc-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#800020]"
          />
          <button
            type="submit"
            className="rounded-xl bg-[#800020] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#660019]"
          >
            بحث
          </button>
          {initialQuery ? (
            <a
              href="/admin"
              className="rounded-xl border border-zinc-300 bg-white px-3 py-2.5 text-sm text-zinc-700 hover:bg-zinc-50"
            >
              مسح
            </a>
          ) : null}
        </form>

        <div className="space-y-3">
          {users.length === 0 ? (
            <p className="rounded-2xl border border-zinc-200 bg-zinc-50 p-6 text-center text-sm text-zinc-600">
              لا توجد نتائج مطابقة للبحث.
            </p>
          ) : (
            users.map((user) => (
              <UserCard
                key={user.id}
                user={user}
                isSelf={user.id === currentAdminId}
                activeAssistants={activeAssistants}
                assistantName={
                  user.assistantId
                    ? assistantNameById.get(user.assistantId) ?? "غير معروف"
                    : null
                }
              />
            ))
          )}
        </div>
      </section>
    </div>
  );
}

function UserCard({
  user,
  isSelf,
  activeAssistants,
  assistantName,
}: {
  user: AdminUserDto;
  isSelf: boolean;
  activeAssistants: AdminUserDto[];
  assistantName: string | null;
}) {
  const [openPanel, setOpenPanel] = useState<"edit" | "password" | null>(null);
  const [confirmDisable, setConfirmDisable] = useState(false);

  const [updateState, updateFormAction, updatePending] = useActionState(
    updateUserAction,
    null,
  );
  const [toggleState, toggleFormAction, togglePending] = useActionState(
    toggleUserActiveAction,
    null,
  );
  const [pwState, pwFormAction, pwPending] = useActionState(
    resetUserPasswordAction,
    null,
  );

  return (
    <article className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-bold text-zinc-900">{user.name}</h3>
            <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-700">
              {roleLabel(user.role)}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                user.isActive
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-red-100 text-red-700"
              }`}
            >
              {user.isActive ? "نشط" : "معطل"}
            </span>
          </div>
          <p className="mt-1 text-xs text-zinc-500">
            الكود: <span className="font-mono">{user.code}</span>
            {user.phone ? ` | الهاتف: ${user.phone}` : ""}
            {user.role === "STUDENT"
              ? ` | المساعد: ${assistantName ?? "غير مسند"}`
              : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setOpenPanel((cur) => (cur === "edit" ? null : "edit"))
            }
            className="rounded-xl border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
          >
            تعديل
          </button>
          <button
            type="button"
            onClick={() =>
              setOpenPanel((cur) => (cur === "password" ? null : "password"))
            }
            className="rounded-xl border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
          >
            كلمة السر
          </button>

          {!isSelf ? (
            user.isActive ? (
              confirmDisable ? (
                <div className="flex items-center gap-1.5">
                  <form
                    action={toggleFormAction}
                    onSubmit={() => setConfirmDisable(false)}
                  >
                    <input type="hidden" name="userId" value={user.id} />
                    <input type="hidden" name="isActive" value="false" />
                    <button
                      type="submit"
                      disabled={togglePending}
                      className="rounded-xl bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                    >
                      تأكيد التعطيل
                    </button>
                  </form>
                  <button
                    type="button"
                    onClick={() => setConfirmDisable(false)}
                    className="rounded-xl border border-zinc-300 px-2.5 py-1.5 text-xs text-zinc-600 hover:bg-zinc-50"
                  >
                    إلغاء
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDisable(true)}
                  className="rounded-xl border border-red-300 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                >
                  تعطيل
                </button>
              )
            ) : (
              <form action={toggleFormAction}>
                <input type="hidden" name="userId" value={user.id} />
                <input type="hidden" name="isActive" value="true" />
                <button
                  type="submit"
                  disabled={togglePending}
                  className="rounded-xl border border-emerald-300 px-3 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50 disabled:opacity-60"
                >
                  تفعيل
                </button>
              </form>
            )
          ) : null}
        </div>
      </div>

      <StatusBanner result={toggleState} />
      <StatusBanner result={updateState} />
      <StatusBanner result={pwState} />

      {openPanel === "edit" ? (
        <form
          action={updateFormAction}
          className="grid gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-3 sm:grid-cols-2"
        >
          <input type="hidden" name="userId" value={user.id} />
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              الاسم
            </label>
            <input
              name="name"
              type="text"
              required
              minLength={2}
              defaultValue={user.name}
              className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              الكود
            </label>
            <input
              name="code"
              type="text"
              required
              minLength={2}
              dir="ltr"
              defaultValue={user.code}
              className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-right text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              الهاتف
            </label>
            <input
              name="phone"
              type="text"
              dir="ltr"
              defaultValue={user.phone ?? ""}
              className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-right text-sm"
            />
          </div>
          {user.role === "STUDENT" ? (
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">
                المساعد المسؤول
              </label>
              <select
                name="assistantId"
                defaultValue={user.assistantId ?? ""}
                className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">بدون مساعد</option>
                {activeAssistants.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.code})
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <div className="sm:col-span-2 flex justify-end gap-2">
            <button
              type="submit"
              disabled={updatePending}
              className="rounded-xl bg-[#800020] px-4 py-2 text-xs font-semibold text-white hover:bg-[#660019] disabled:opacity-60"
            >
              {updatePending ? "جاري الحفظ..." : "حفظ التعديلات"}
            </button>
          </div>
        </form>
      ) : null}

      {openPanel === "password" ? (
        <form
          action={pwFormAction}
          className="flex flex-col gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3 sm:flex-row sm:items-end"
        >
          <input type="hidden" name="userId" value={user.id} />
          <div className="flex-1">
            <label className="mb-1 block text-xs font-medium text-zinc-700">
              كلمة السر الجديدة (8 حروف على الأقل)
            </label>
            <input
              name="newPassword"
              type="password"
              required
              minLength={8}
              className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={pwPending}
            className="rounded-xl bg-[#800020] px-4 py-2 text-xs font-semibold text-white hover:bg-[#660019] disabled:opacity-60"
          >
            {pwPending ? "جاري التحديث..." : "تغيير كلمة السر"}
          </button>
        </form>
      ) : null}
    </article>
  );
}
