"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "./auth";
import {
  AdminActionError,
  createAdminUser,
  reassignStudent,
  resetAdminUserPassword,
  toggleAdminUserActive,
  updateAdminUser,
  type AdminUserDto,
} from "./admin-users";

export interface AdminActionResult {
  ok: boolean;
  message: string;
  assignedStudents?: AdminUserDto[];
}

function parseOptionalInt(value: FormDataEntryValue | null): number | null {
  if (typeof value !== "string" || value.trim() === "") {
    return null;
  }
  const num = Number(value);
  return Number.isInteger(num) ? num : -1;
}

function formatError(err: unknown): AdminActionResult {
  if (err instanceof AdminActionError) {
    return { ok: false, message: err.message };
  }
  return { ok: false, message: "حدث خطأ غير متوقع، حاول مرة أخرى" };
}

export async function createUserAction(
  _prev: AdminActionResult | null,
  formData: FormData,
): Promise<AdminActionResult> {
  const admin = await requireUser(["ADMIN"]);

  try {
    const roleValue = formData.get("role");
    const created = await createAdminUser(admin, {
      name: String(formData.get("name") ?? ""),
      phone: String(formData.get("phone") ?? ""),
      code: String(formData.get("code") ?? ""),
      password: String(formData.get("password") ?? ""),
      role: roleValue as "ASSISTANT" | "STUDENT",
      assistantId: parseOptionalInt(formData.get("assistantId")),
    });

    revalidatePath("/admin");
    return { ok: true, message: `تم إضافة المستخدم (${created.name}) بنجاح` };
  } catch (err) {
    return formatError(err);
  }
}

export async function updateUserAction(
  _prev: AdminActionResult | null,
  formData: FormData,
): Promise<AdminActionResult> {
  const admin = await requireUser(["ADMIN"]);

  try {
    const updated = await updateAdminUser(admin, {
      userId: Number(formData.get("userId")),
      name: String(formData.get("name") ?? ""),
      phone: String(formData.get("phone") ?? ""),
      code: String(formData.get("code") ?? ""),
      assistantId: parseOptionalInt(formData.get("assistantId")),
    });

    revalidatePath("/admin");
    return { ok: true, message: `تم تحديث بيانات (${updated.name}) بنجاح` };
  } catch (err) {
    return formatError(err);
  }
}

export async function toggleUserActiveAction(
  _prev: AdminActionResult | null,
  formData: FormData,
): Promise<AdminActionResult> {
  const admin = await requireUser(["ADMIN"]);

  try {
    const isActive = formData.get("isActive") === "true";
    const result = await toggleAdminUserActive(admin, {
      userId: Number(formData.get("userId")),
      isActive,
    });

    revalidatePath("/admin");
    const statusLabel = result.user.isActive ? "تفعيل" : "تعطيل";
    const extra =
      result.assignedStudents.length > 0
        ? ` — يوجد ${result.assignedStudents.length} طالب مسندين إليه يحتاجون للنقل`
        : "";

    return {
      ok: true,
      message: `تم ${statusLabel} حساب (${result.user.name}) بنجاح${extra}`,
      assignedStudents: result.assignedStudents,
    };
  } catch (err) {
    return formatError(err);
  }
}

export async function resetUserPasswordAction(
  _prev: AdminActionResult | null,
  formData: FormData,
): Promise<AdminActionResult> {
  const admin = await requireUser(["ADMIN"]);

  try {
    const user = await resetAdminUserPassword(admin, {
      userId: Number(formData.get("userId")),
      newPassword: String(formData.get("newPassword") ?? ""),
    });

    revalidatePath("/admin");
    return {
      ok: true,
      message: `تم تغيير كلمة سر (${user.name}) وإلغاء جلساته بنجاح`,
    };
  } catch (err) {
    return formatError(err);
  }
}

export async function reassignStudentAction(
  _prev: AdminActionResult | null,
  formData: FormData,
): Promise<AdminActionResult> {
  const admin = await requireUser(["ADMIN"]);

  try {
    const student = await reassignStudent(admin, {
      studentId: Number(formData.get("studentId")),
      assistantId: Number(formData.get("assistantId")),
    });

    revalidatePath("/admin");
    return {
      ok: true,
      message: `تم نقل الطالب (${student.name}) بنجاح`,
    };
  } catch (err) {
    return formatError(err);
  }
}
