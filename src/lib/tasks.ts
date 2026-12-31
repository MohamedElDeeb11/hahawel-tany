import { z } from "zod";
import { db } from "@/prisma/db";
import {
  AuthError,
  authorizeUser,
  requireStudentAccess,
  type AuthUser,
} from "./auth";
import {
  isTaskOpen,
  isTaskOverdue,
  validateTransition,
  type TaskStatus,
} from "./task-rules";
import { parseCairoDateTimeToUtc } from "./time";
import {
  UPLOADS_ROOT,
  UploadError,
  deleteUploadedFileQuietly,
  saveValidatedSubmissionImage,
} from "./uploads";

type DbClient = typeof db;

export class TaskActionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TaskActionError";
  }
}

export interface SubmissionDto {
  id: number;
  taskId: number;
  note: string | null;
  hasFile: boolean;
  createdAt: Date;
}

export interface TaskEventDto {
  id: number;
  taskId: number;
  actorId: number;
  actorName: string;
  fromStatus: TaskStatus | null;
  toStatus: TaskStatus;
  reason: string | null;
  createdAt: Date;
}

export interface TaskDto {
  id: number;
  studentId: number;
  createdById: number;
  title: string;
  body: string;
  dueAt: Date;
  status: TaskStatus;
  isOpen: boolean;
  isOverdue: boolean;
  createdAt: Date;
  updatedAt: Date;
  submissions: SubmissionDto[];
  events: TaskEventDto[];
  latestRejectionReason: string | null;
}

export interface StudentWithTaskSummary {
  id: number;
  name: string;
  code: string;
  phone: string | null;
  isActive: boolean;
  assistantId: number | null;
  openTask: TaskDto | null;
  historyTasks: TaskDto[];
}

export const createTaskSchema = z.object({
  studentId: z.number().int().positive("معرف الطالب غير صالح"),
  title: z.string().trim().min(2, "عنوان المهمة يجب أن يكون حرفين على الأقل"),
  body: z.string().trim().min(2, "وصف المهمة يجب أن يكون حرفين على الأقل"),
  dueAtCairo: z.string().trim().min(1, "حدد موعد التسليم"),
});

export const submitTaskSchema = z.object({
  taskId: z.number().int().positive("معرف المهمة غير صالح"),
  note: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export const reviewTaskSchema = z.object({
  taskId: z.number().int().positive("معرف المهمة غير صالح"),
  decision: z.enum(["APPROVED", "REJECTED"], {
    error: "القرار يجب أن يكون قبول أو رفض",
  }),
  reason: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export const closeTaskSchema = z.object({
  taskId: z.number().int().positive("معرف المهمة غير صالح"),
  reason: z.string().trim().min(1, "يجب كتابة سبب إغلاق المهمة"),
});

function isUniqueConstraintError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const anyErr = err as { code?: unknown; cause?: unknown; message?: unknown };
  if (anyErr.code === "23505" || anyErr.code === "P2002") return true;
  if (anyErr.cause && isUniqueConstraintError(anyErr.cause)) return true;
  const msg = typeof anyErr.message === "string" ? anyErr.message : "";
  return (
    msg.includes("task_one_open_per_student") ||
    msg.includes("duplicate key value violates unique constraint")
  );
}

async function hydrateTasks(
  tasks: Array<{
    id: number;
    studentId: number;
    createdById: number;
    title: string;
    body: string;
    dueAt: Date;
    status: TaskStatus;
    createdAt: Date;
    updatedAt: Date;
  }>,
  dbClient: DbClient,
): Promise<TaskDto[]> {
  if (tasks.length === 0) {
    return [];
  }

  const taskIds = tasks.map((t) => t.id);
  const [submissions, events, users] = await Promise.all([
    dbClient.orm.public.Submission.where((s) => s.taskId.in(taskIds))
      .select("id", "taskId", "note", "filePath", "createdAt")
      .orderBy((s) => s.createdAt.desc())
      .all(),
    dbClient.orm.public.TaskEvent.where((e) => e.taskId.in(taskIds))
      .select("id", "taskId", "actorId", "fromStatus", "toStatus", "reason", "createdAt")
      .orderBy((e) => e.createdAt.asc())
      .all(),
    dbClient.orm.public.User.select("id", "name").all(),
  ]);

  const userNameById = new Map(users.map((u) => [u.id, u.name]));
  const subsByTask = new Map<number, SubmissionDto[]>();
  for (const s of submissions) {
    const list = subsByTask.get(s.taskId) ?? [];
    list.push({
      id: s.id,
      taskId: s.taskId,
      note: s.note,
      hasFile: Boolean(s.filePath),
      createdAt: s.createdAt,
    });
    subsByTask.set(s.taskId, list);
  }

  const eventsByTask = new Map<number, TaskEventDto[]>();
  for (const e of events) {
    const list = eventsByTask.get(e.taskId) ?? [];
    list.push({
      id: e.id,
      taskId: e.taskId,
      actorId: e.actorId,
      actorName: userNameById.get(e.actorId) ?? "مستخدم",
      fromStatus: e.fromStatus,
      toStatus: e.toStatus,
      reason: e.reason,
      createdAt: e.createdAt,
    });
    eventsByTask.set(e.taskId, list);
  }

  const now = new Date();
  return tasks.map((t) => {
    const taskEvents = eventsByTask.get(t.id) ?? [];
    const lastRejection = [...taskEvents]
      .reverse()
      .find((e) => e.toStatus === "REJECTED");
    return {
      id: t.id,
      studentId: t.studentId,
      createdById: t.createdById,
      title: t.title,
      body: t.body,
      dueAt: t.dueAt,
      status: t.status,
      isOpen: isTaskOpen(t.status),
      isOverdue: isTaskOverdue(t.status, t.dueAt, now),
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
      submissions: subsByTask.get(t.id) ?? [],
      events: taskEvents,
      latestRejectionReason: lastRejection?.reason ?? null,
    };
  });
}

export async function createTaskForStudent(
  actor: AuthUser | null,
  rawInput: z.input<typeof createTaskSchema>,
  dbClient: DbClient = db,
  now = new Date(),
): Promise<TaskDto> {
  const user = authorizeUser(actor, ["ASSISTANT", "ADMIN"]);

  const parsed = createTaskSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new TaskActionError(
      parsed.error.issues[0]?.message ?? "بيانات المهمة غير صالحة",
    );
  }

  const { studentId, title, body, dueAtCairo } = parsed.data;

  let dueAt: Date;
  try {
    dueAt = parseCairoDateTimeToUtc(dueAtCairo);
  } catch {
    throw new TaskActionError("صيغة موعد التسليم غير صالحة");
  }

  if (dueAt.getTime() <= now.getTime()) {
    throw new TaskActionError("موعد التسليم يجب أن يكون في المستقبل");
  }

  const student = await requireStudentAccess(user, studentId, dbClient);
  if (!student.isActive) {
    throw new TaskActionError("لا يمكن إرسال مهمة لطالب معطل");
  }

  const check = validateTransition({
    from: null,
    to: "SENT",
    role: user.role,
  });
  if (!check.ok) {
    throw new TaskActionError(check.message);
  }

  try {
    const created = await dbClient.transaction(async (tx) => {
      const task = await tx.orm.public.Task.create({
        studentId: student.id,
        createdById: user.id,
        title,
        body,
        dueAt,
        status: "SENT",
      });

      await tx.orm.public.TaskEvent.create({
        taskId: task.id,
        actorId: user.id,
        fromStatus: null,
        toStatus: "SENT",
        reason: null,
      });

      return task;
    });

    const [hydrated] = await hydrateTasks([created], dbClient);
    return hydrated;
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      throw new TaskActionError(
        "يوجد مهمة مفتوحة بالفعل لهذا الطالب؛ يجب اعتمادها أو إغلاقها أولًا",
      );
    }
    throw err;
  }
}

export async function submitStudentTask(
  actor: AuthUser | null,
  rawInput: z.input<typeof submitTaskSchema> & {
    file?: File | null;
    uploadsDir?: string;
  },
  dbClient: DbClient = db,
): Promise<TaskDto> {
  const user = authorizeUser(actor, ["STUDENT"]);

  const parsed = submitTaskSchema.safeParse({
    taskId: rawInput.taskId,
    note: rawInput.note,
  });
  if (!parsed.success) {
    throw new TaskActionError(
      parsed.error.issues[0]?.message ?? "بيانات التسليم غير صالحة",
    );
  }

  const { taskId, note } = parsed.data;
  const hasFileInput = Boolean(rawInput.file && rawInput.file.size > 0);

  const task = await dbClient.orm.public.Task.where({ id: taskId })
    .select("id", "studentId", "status")
    .first();

  if (!task) {
    throw new TaskActionError("المهمة غير موجودة");
  }

  await requireStudentAccess(user, task.studentId, dbClient);

  const transition = validateTransition({
    from: task.status,
    to: "SUBMITTED",
    role: user.role,
    hasNote: Boolean(note),
    hasFile: hasFileInput,
  });
  if (!transition.ok) {
    throw new TaskActionError(transition.message);
  }

  const uploadsDir = rawInput.uploadsDir ?? UPLOADS_ROOT;
  let savedFileName: string | null = null;

  if (hasFileInput && rawInput.file) {
    try {
      savedFileName = await saveValidatedSubmissionImage(rawInput.file, uploadsDir);
    } catch (err) {
      if (err instanceof UploadError) {
        throw new TaskActionError(err.message);
      }
      throw err;
    }
  }

  try {
    await dbClient.transaction(async (tx) => {
      const updatedCount = await tx.orm.public.Task.where({
        id: task.id,
        status: task.status,
      }).updateAndCount({ status: "SUBMITTED" });

      if (updatedCount !== 1) {
        throw new TaskActionError(
          "تغيرت حالة المهمة بالفعل، يرجى تحديث الصفحة والمحاولة مرة أخرى",
        );
      }

      await tx.orm.public.Submission.create({
        taskId: task.id,
        note,
        filePath: savedFileName,
      });

      await tx.orm.public.TaskEvent.create({
        taskId: task.id,
        actorId: user.id,
        fromStatus: task.status,
        toStatus: "SUBMITTED",
        reason: null,
      });
    });
  } catch (err) {
    await deleteUploadedFileQuietly(savedFileName, uploadsDir);
    throw err;
  }

  const refreshed = await dbClient.orm.public.Task.where({ id: task.id })
    .select(
      "id",
      "studentId",
      "createdById",
      "title",
      "body",
      "dueAt",
      "status",
      "createdAt",
      "updatedAt",
    )
    .firstOrThrow();

  const [hydrated] = await hydrateTasks([refreshed], dbClient);
  return hydrated;
}

export async function reviewStudentTask(
  actor: AuthUser | null,
  rawInput: z.input<typeof reviewTaskSchema>,
  dbClient: DbClient = db,
): Promise<TaskDto> {
  const user = authorizeUser(actor, ["ASSISTANT", "ADMIN"]);

  const parsed = reviewTaskSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new TaskActionError(
      parsed.error.issues[0]?.message ?? "بيانات المراجعة غير صالحة",
    );
  }

  const { taskId, decision, reason } = parsed.data;

  const task = await dbClient.orm.public.Task.where({ id: taskId })
    .select("id", "studentId", "status")
    .first();

  if (!task) {
    throw new TaskActionError("المهمة غير موجودة");
  }

  await requireStudentAccess(user, task.studentId, dbClient);

  const transition = validateTransition({
    from: task.status,
    to: decision,
    role: user.role,
    reason,
  });
  if (!transition.ok) {
    throw new TaskActionError(transition.message);
  }

  await dbClient.transaction(async (tx) => {
    const updatedCount = await tx.orm.public.Task.where({
      id: task.id,
      status: task.status,
    }).updateAndCount({ status: decision });

    if (updatedCount !== 1) {
      throw new TaskActionError(
        "تغيرت حالة المهمة بالفعل، يرجى تحديث الصفحة والمحاولة مرة أخرى",
      );
    }

    await tx.orm.public.TaskEvent.create({
      taskId: task.id,
      actorId: user.id,
      fromStatus: task.status,
      toStatus: decision,
      reason: decision === "REJECTED" ? reason : null,
    });
  });

  const refreshed = await dbClient.orm.public.Task.where({ id: task.id })
    .select(
      "id",
      "studentId",
      "createdById",
      "title",
      "body",
      "dueAt",
      "status",
      "createdAt",
      "updatedAt",
    )
    .firstOrThrow();

  const [hydrated] = await hydrateTasks([refreshed], dbClient);
  return hydrated;
}

export async function closeStudentTask(
  actor: AuthUser | null,
  rawInput: z.input<typeof closeTaskSchema>,
  dbClient: DbClient = db,
): Promise<TaskDto> {
  const user = authorizeUser(actor, ["ASSISTANT", "ADMIN"]);

  const parsed = closeTaskSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new TaskActionError(
      parsed.error.issues[0]?.message ?? "بيانات الإغلاق غير صالحة",
    );
  }

  const { taskId, reason } = parsed.data;

  const task = await dbClient.orm.public.Task.where({ id: taskId })
    .select("id", "studentId", "status")
    .first();

  if (!task) {
    throw new TaskActionError("المهمة غير موجودة");
  }

  await requireStudentAccess(user, task.studentId, dbClient);

  const transition = validateTransition({
    from: task.status,
    to: "CLOSED",
    role: user.role,
    reason,
  });
  if (!transition.ok) {
    throw new TaskActionError(transition.message);
  }

  await dbClient.transaction(async (tx) => {
    const updatedCount = await tx.orm.public.Task.where({
      id: task.id,
      status: task.status,
    }).updateAndCount({ status: "CLOSED" });

    if (updatedCount !== 1) {
      throw new TaskActionError(
        "تغيرت حالة المهمة بالفعل، يرجى تحديث الصفحة والمحاولة مرة أخرى",
      );
    }

    await tx.orm.public.TaskEvent.create({
      taskId: task.id,
      actorId: user.id,
      fromStatus: task.status,
      toStatus: "CLOSED",
      reason,
    });
  });

  const refreshed = await dbClient.orm.public.Task.where({ id: task.id })
    .select(
      "id",
      "studentId",
      "createdById",
      "title",
      "body",
      "dueAt",
      "status",
      "createdAt",
      "updatedAt",
    )
    .firstOrThrow();

  const [hydrated] = await hydrateTasks([refreshed], dbClient);
  return hydrated;
}

export async function listStudentsWithTasksForStaff(
  actor: AuthUser | null,
  dbClient: DbClient = db,
): Promise<StudentWithTaskSummary[]> {
  const user = authorizeUser(actor, ["ASSISTANT", "ADMIN"]);

  const studentsQuery =
    user.role === "ASSISTANT"
      ? dbClient.orm.public.User.where({
          role: "STUDENT",
          assistantId: user.id,
          isActive: true,
        })
      : dbClient.orm.public.User.where({ role: "STUDENT", isActive: true });

  const students = await studentsQuery
    .select("id", "name", "code", "phone", "isActive", "assistantId")
    .orderBy((u) => u.name.asc())
    .all();

  if (students.length === 0) {
    return [];
  }

  const studentIds = students.map((s) => s.id);
  const rawTasks = await dbClient.orm.public.Task.where((t) =>
    t.studentId.in(studentIds),
  )
    .select(
      "id",
      "studentId",
      "createdById",
      "title",
      "body",
      "dueAt",
      "status",
      "createdAt",
      "updatedAt",
    )
    .orderBy((t) => t.createdAt.desc())
    .all();

  const hydrated = await hydrateTasks(rawTasks, dbClient);
  const tasksByStudent = new Map<number, TaskDto[]>();
  for (const t of hydrated) {
    const list = tasksByStudent.get(t.studentId) ?? [];
    list.push(t);
    tasksByStudent.set(t.studentId, list);
  }

  return students.map((s) => {
    const list = tasksByStudent.get(s.id) ?? [];
    const openTask = list.find((t) => t.isOpen) ?? null;
    const historyTasks = list.filter((t) => !t.isOpen);
    return {
      id: s.id,
      name: s.name,
      code: s.code,
      phone: s.phone,
      isActive: s.isActive,
      assistantId: s.assistantId,
      openTask,
      historyTasks,
    };
  });
}

export async function getStudentDashboardData(
  actor: AuthUser | null,
  dbClient: DbClient = db,
): Promise<{
  openTask: TaskDto | null;
  historyTasks: TaskDto[];
}> {
  const user = authorizeUser(actor, ["STUDENT"]);

  const rawTasks = await dbClient.orm.public.Task.where({ studentId: user.id })
    .select(
      "id",
      "studentId",
      "createdById",
      "title",
      "body",
      "dueAt",
      "status",
      "createdAt",
      "updatedAt",
    )
    .orderBy((t) => t.createdAt.desc())
    .all();

  const hydrated = await hydrateTasks(rawTasks, dbClient);
  return {
    openTask: hydrated.find((t) => t.isOpen) ?? null,
    historyTasks: hydrated.filter((t) => !t.isOpen),
  };
}

export async function authorizeAndGetSubmissionFilePath(
  actor: AuthUser | null,
  submissionId: number,
  dbClient: DbClient = db,
): Promise<string> {
  if (!actor || !actor.isActive) {
    throw new AuthError("UNAUTHORIZED", "يجب تسجيل الدخول أولًا");
  }

  if (!Number.isInteger(submissionId) || submissionId <= 0) {
    throw new AuthError("NOT_FOUND", "الملف غير موجود");
  }

  const submission = await dbClient.orm.public.Submission.where({ id: submissionId })
    .select("id", "taskId", "filePath")
    .first();

  if (!submission || !submission.filePath) {
    throw new AuthError("NOT_FOUND", "الملف غير موجود");
  }

  const task = await dbClient.orm.public.Task.where({ id: submission.taskId })
    .select("id", "studentId")
    .first();

  if (!task) {
    throw new AuthError("NOT_FOUND", "المهمة غير موجودة");
  }

  await requireStudentAccess(actor, task.studentId, dbClient);
  return submission.filePath;
}

export interface PrintableTaskData {
  task: TaskDto;
  student: {
    id: number;
    name: string;
    code: string;
    phone: string | null;
  };
  createdByName: string;
}

export async function getTaskForPrint(
  actor: AuthUser | null,
  taskId: number,
  dbClient: DbClient = db,
): Promise<PrintableTaskData> {
  const user = authorizeUser(actor, ["ADMIN", "ASSISTANT", "STUDENT"]);

  if (!Number.isInteger(taskId) || taskId <= 0) {
    throw new AuthError("NOT_FOUND", "المهمة غير موجودة");
  }

  const rawTask = await dbClient.orm.public.Task.where({ id: taskId })
    .select(
      "id",
      "studentId",
      "createdById",
      "title",
      "body",
      "dueAt",
      "status",
      "createdAt",
      "updatedAt",
    )
    .first();

  if (!rawTask) {
    throw new AuthError("NOT_FOUND", "المهمة غير موجودة");
  }

  await requireStudentAccess(user, rawTask.studentId, dbClient);

  const [student, creator, hydratedTasks] = await Promise.all([
    dbClient.orm.public.User.where({ id: rawTask.studentId })
      .select("id", "name", "code", "phone")
      .firstOrThrow(),
    dbClient.orm.public.User.where({ id: rawTask.createdById })
      .select("id", "name")
      .first(),
    hydrateTasks([rawTask], dbClient),
  ]);

  return {
    task: hydratedTasks[0],
    student,
    createdByName: creator?.name ?? "المساعد",
  };
}
