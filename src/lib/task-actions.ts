"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "./auth";
import {
  TaskActionError,
  closeStudentTask,
  createTaskForStudent,
  reviewStudentTask,
  submitStudentTask,
} from "./tasks";

export interface TaskActionResult {
  ok: boolean;
  message: string;
}

function formatError(err: unknown): TaskActionResult {
  if (err instanceof TaskActionError) {
    return { ok: false, message: err.message };
  }
  return { ok: false, message: "حدث خطأ غير متوقع، حاول مرة أخرى" };
}

export async function createTaskAction(
  _prev: TaskActionResult | null,
  formData: FormData,
): Promise<TaskActionResult> {
  const user = await requireUser(["ASSISTANT", "ADMIN"]);

  try {
    await createTaskForStudent(user, {
      studentId: Number(formData.get("studentId")),
      title: String(formData.get("title") ?? ""),
      body: String(formData.get("body") ?? ""),
      dueAtCairo: String(formData.get("dueAtCairo") ?? ""),
    });

    revalidatePath("/assistant");
    revalidatePath("/admin");
    revalidatePath("/student");
    return { ok: true, message: "تم إرسال المهمة للطالب بنجاح" };
  } catch (err) {
    return formatError(err);
  }
}

export async function submitTaskAction(
  _prev: TaskActionResult | null,
  formData: FormData,
): Promise<TaskActionResult> {
  const user = await requireUser(["STUDENT"]);

  try {
    const fileEntry = formData.get("file");
    const file = fileEntry instanceof File && fileEntry.size > 0 ? fileEntry : null;

    await submitStudentTask(user, {
      taskId: Number(formData.get("taskId")),
      note: String(formData.get("note") ?? ""),
      file,
    });

    revalidatePath("/student");
    revalidatePath("/assistant");
    revalidatePath("/admin");
    return { ok: true, message: "تم تسليم المهمة بنجاح" };
  } catch (err) {
    return formatError(err);
  }
}

export async function reviewTaskAction(
  _prev: TaskActionResult | null,
  formData: FormData,
): Promise<TaskActionResult> {
  const user = await requireUser(["ASSISTANT", "ADMIN"]);

  try {
    const decision = String(formData.get("decision") ?? "") as
      | "APPROVED"
      | "REJECTED";

    await reviewStudentTask(user, {
      taskId: Number(formData.get("taskId")),
      decision,
      reason: String(formData.get("reason") ?? ""),
    });

    revalidatePath("/assistant");
    revalidatePath("/admin");
    revalidatePath("/student");
    return {
      ok: true,
      message:
        decision === "APPROVED" ? "تم اعتماد المهمة بنجاح" : "تم رفض المهمة وإرجاعها للطالب",
    };
  } catch (err) {
    return formatError(err);
  }
}

export async function closeTaskAction(
  _prev: TaskActionResult | null,
  formData: FormData,
): Promise<TaskActionResult> {
  const user = await requireUser(["ASSISTANT", "ADMIN"]);

  try {
    await closeStudentTask(user, {
      taskId: Number(formData.get("taskId")),
      reason: String(formData.get("reason") ?? ""),
    });

    revalidatePath("/assistant");
    revalidatePath("/admin");
    revalidatePath("/student");
    return { ok: true, message: "تم إغلاق المهمة بنجاح" };
  } catch (err) {
    return formatError(err);
  }
}
