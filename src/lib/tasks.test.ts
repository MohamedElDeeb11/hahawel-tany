import "dotenv/config";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import bcrypt from "bcrypt";
import postgres from "@prisma/orm-postgres/runtime";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { contract, db } from "@/prisma/db";
import { AuthError, type AuthUser } from "./auth";
import {
  TaskActionError,
  authorizeAndGetSubmissionFilePath,
  closeStudentTask,
  createTaskForStudent,
  getTaskForPrint,
  listStudentsWithTasksForStaff,
  reviewStudentTask,
  submitStudentTask,
} from "./tasks";
import { MAX_UPLOAD_BYTES, UploadError, saveValidatedSubmissionImage } from "./uploads";

function getTestDatabaseUrl(): string {
  const testUrl = process.env.DATABASE_URL_TEST?.trim();
  if (!testUrl) {
    throw new Error("DATABASE_URL_TEST is required to run task tests.");
  }
  const parsed = new URL(testUrl);
  const dbName = parsed.pathname.replace(/^\//, "");
  if (dbName !== "hahawel_tany_test" || testUrl === process.env.DATABASE_URL) {
    throw new Error(
      `Refusing to run tests against non-test database "${dbName}". Expected "hahawel_tany_test".`,
    );
  }
  return testUrl;
}

const testDb = postgres({
  contract,
  url: getTestDatabaseUrl(),
}) as unknown as typeof db;

const createdTaskIds: number[] = [];
const createdUserIds: number[] = [];
let tempUploadsDir: string;

function makeValidPngFile(name = "sample.png"): File {
  const pngBytes = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  ]);
  return new File([pngBytes], name, { type: "image/png" });
}

describe("Phase 4 task lifecycle, uploads, and ownership (hahawel_tany_test)", () => {
  let admin: AuthUser;
  let assistant1: AuthUser;
  let assistant2: AuthUser;
  let student1: AuthUser;
  let student2: AuthUser;
  let disabledStudent: AuthUser;

  beforeAll(async () => {
    tempUploadsDir = await fs.mkdtemp(path.join(os.tmpdir(), "hahawel-uploads-"));
    const suffix = Date.now();
    const passwordHash = await bcrypt.hash("test-pass-123", 10);

    const a = await testDb.orm.public.User.create({
      name: "Task Admin",
      code: `T4_ADM_${suffix}`,
      passwordHash,
      role: "ADMIN",
      isActive: true,
    });
    createdUserIds.push(a.id);
    admin = a;

    const ast1 = await testDb.orm.public.User.create({
      name: "Task Ast 1",
      code: `T4_AST1_${suffix}`,
      passwordHash,
      role: "ASSISTANT",
      isActive: true,
    });
    createdUserIds.push(ast1.id);
    assistant1 = ast1;

    const ast2 = await testDb.orm.public.User.create({
      name: "Task Ast 2",
      code: `T4_AST2_${suffix}`,
      passwordHash,
      role: "ASSISTANT",
      isActive: true,
    });
    createdUserIds.push(ast2.id);
    assistant2 = ast2;

    const std1 = await testDb.orm.public.User.create({
      name: "Task Std 1",
      code: `T4_STD1_${suffix}`,
      passwordHash,
      role: "STUDENT",
      isActive: true,
      assistantId: ast1.id,
    });
    createdUserIds.push(std1.id);
    student1 = std1;

    const std2 = await testDb.orm.public.User.create({
      name: "Task Std 2",
      code: `T4_STD2_${suffix}`,
      passwordHash,
      role: "STUDENT",
      isActive: true,
      assistantId: ast2.id,
    });
    createdUserIds.push(std2.id);
    student2 = std2;

    const dis = await testDb.orm.public.User.create({
      name: "Disabled Std",
      code: `T4_DIS_${suffix}`,
      passwordHash,
      role: "STUDENT",
      isActive: false,
      assistantId: ast1.id,
    });
    createdUserIds.push(dis.id);
    disabledStudent = dis;
  });

  afterAll(async () => {
    for (const taskId of createdTaskIds) {
      await testDb.orm.public.TaskEvent.where({ taskId }).deleteAll();
      await testDb.orm.public.Submission.where({ taskId }).deleteAll();
      await testDb.orm.public.Task.where({ id: taskId }).deleteAll();
    }
    createdTaskIds.length = 0;

    for (const userId of [...createdUserIds].reverse()) {
      await testDb.orm.public.Session.where({ userId }).deleteAll();
      await testDb.orm.public.User.where({ id: userId }).deleteAll();
    }
    createdUserIds.length = 0;

    await fs.rm(tempUploadsDir, { recursive: true, force: true });
    await testDb.close();
  });

  it("rejects disabled student, past dueAt, and duplicate open task with Arabic messages", async () => {
    await expect(
      createTaskForStudent(
        assistant1,
        {
          studentId: disabledStudent.id,
          title: "مهمة لطالب معطل",
          body: "تفاصيل",
          dueAtCairo: "2030-01-15T14:00",
        },
        testDb,
      ),
    ).rejects.toThrow("طالب معطل");

    await expect(
      createTaskForStudent(
        assistant1,
        {
          studentId: student1.id,
          title: "مهمة في الماضي",
          body: "تفاصيل",
          dueAtCairo: "2020-01-15T14:00",
        },
        testDb,
      ),
    ).rejects.toThrow("في المستقبل");

    const t1 = await createTaskForStudent(
      assistant1,
      {
        studentId: student1.id,
        title: "مهمة أولى",
        body: "حل التمرين",
        dueAtCairo: "2030-07-15T18:00",
      },
      testDb,
    );
    createdTaskIds.push(t1.id);
    expect(t1.createdById).toBe(assistant1.id);
    expect(t1.events).toHaveLength(1);
    expect(t1.events[0].toStatus).toBe("SENT");
    expect(t1.events[0].actorId).toBe(assistant1.id);

    // Second open task fails with clear Arabic message
    await expect(
      createTaskForStudent(
        assistant1,
        {
          studentId: student1.id,
          title: "مهمة تانية",
          body: "لن تنجح",
          dueAtCairo: "2030-07-16T18:00",
        },
        testDb,
      ),
    ).rejects.toThrow("يوجد مهمة مفتوحة بالفعل");

    // Close with reason -> new task succeeds (by admin too)
    const closed = await closeStudentTask(
      admin,
      { taskId: t1.id, reason: "تغيير الخطة" },
      testDb,
    );
    expect(closed.status).toBe("CLOSED");

    const t2 = await createTaskForStudent(
      admin,
      {
        studentId: student1.id,
        title: "مهمة جديدة من الأدمن",
        body: "تفاصيل جديدة",
        dueAtCairo: "2030-07-17T18:00",
      },
      testDb,
    );
    createdTaskIds.push(t2.id);
    expect(t2.status).toBe("SENT");

    // Clean up t2 by closing so next test can start fresh
    await closeStudentTask(
      admin,
      { taskId: t2.id, reason: "انتهاء الاختبار" },
      testDb,
    );
  });

  it("runs full cycle (send -> submit -> reject -> resubmit -> approve), enforces ownership and concurrency", async () => {
    const task = await createTaskForStudent(
      assistant1,
      {
        studentId: student1.id,
        title: "واجب الأسبوع",
        body: "ارفع صورة الحل",
        dueAtCairo: "2030-08-01T20:00",
      },
      testDb,
    );
    createdTaskIds.push(task.id);

    // Another student or another assistant cannot access or act on this task
    await expect(
      submitStudentTask(
        student2,
        { taskId: task.id, note: "تطفل" },
        testDb,
      ),
    ).rejects.toThrow(AuthError);

    await expect(
      closeStudentTask(
        assistant2,
        { taskId: task.id, reason: "تطفل" },
        testDb,
      ),
    ).rejects.toThrow(AuthError);

    // Empty submission rejected
    await expect(
      submitStudentTask(student1, { taskId: task.id, note: "" }, testDb),
    ).rejects.toThrow("صورة أو كتابة ملاحظة");

    // Student1 submits with PNG image
    const submitted = await submitStudentTask(
      student1,
      {
        taskId: task.id,
        note: "تم الحل",
        file: makeValidPngFile(),
        uploadsDir: tempUploadsDir,
      },
      testDb,
    );
    expect(submitted.status).toBe("SUBMITTED");
    expect(submitted.submissions).toHaveLength(1);
    const submissionId = submitted.submissions[0].id;
    expect(submitted.submissions[0].hasFile).toBe(true);

    // File authorization: unauthenticated -> UNAUTHORIZED, other student/assistant -> FORBIDDEN, owner/assistant1/admin -> allowed
    await expect(
      authorizeAndGetSubmissionFilePath(null, submissionId, testDb),
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });

    await expect(
      authorizeAndGetSubmissionFilePath(student2, submissionId, testDb),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    await expect(
      authorizeAndGetSubmissionFilePath(assistant2, submissionId, testDb),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    const filePath = await authorizeAndGetSubmissionFilePath(
      assistant1,
      submissionId,
      testDb,
    );
    expect(filePath).toMatch(/\.png$/);

    // Reject without reason fails
    await expect(
      reviewStudentTask(
        assistant1,
        { taskId: task.id, decision: "REJECTED", reason: "" },
        testDb,
      ),
    ).rejects.toThrow(TaskActionError);

    // Reject with reason succeeds
    const rejected = await reviewStudentTask(
      assistant1,
      { taskId: task.id, decision: "REJECTED", reason: "الصفحة ناقصة" },
      testDb,
    );
    expect(rejected.status).toBe("REJECTED");
    expect(rejected.latestRejectionReason).toBe("الصفحة ناقصة");

    // Student1 resubmits
    const resubmitted = await submitStudentTask(
      student1,
      { taskId: task.id, note: "تم التعديل" },
      testDb,
    );
    expect(resubmitted.status).toBe("SUBMITTED");

    // Concurrent approvals: only one succeeds
    const results = await Promise.allSettled([
      reviewStudentTask(
        assistant1,
        { taskId: task.id, decision: "APPROVED" },
        testDb,
      ),
      reviewStudentTask(
        admin,
        { taskId: task.id, decision: "APPROVED" },
        testDb,
      ),
    ]);
    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejectedRace = results.filter((r) => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejectedRace).toHaveLength(1);
  });

  it("validates image magic bytes and 5MB limit and deletes file if DB transaction fails", async () => {
    const fakeJpg = new File(
      [new TextEncoder().encode("not a real jpeg")],
      "fake.jpg",
      { type: "image/jpeg" },
    );
    await expect(
      saveValidatedSubmissionImage(fakeJpg, tempUploadsDir),
    ).rejects.toThrow(UploadError);

    const oversized = new File(
      [new Uint8Array(MAX_UPLOAD_BYTES + 1)],
      "big.png",
      { type: "image/png" },
    );
    await expect(
      saveValidatedSubmissionImage(oversized, tempUploadsDir),
    ).rejects.toThrow("5 ميجابايت");

    // Force a transaction failure during submitStudentTask to ensure uploaded file is deleted
    const task = await createTaskForStudent(
      assistant2,
      {
        studentId: student2.id,
        title: "اختبار حذف الملف عند الفشل",
        body: "تفاصيل",
        dueAtCairo: "2030-09-01T12:00",
      },
      testDb,
    );
    createdTaskIds.push(task.id);

    const beforeFiles = await fs.readdir(tempUploadsDir);
    const failingTxDb = {
      ...testDb,
      transaction: async () => {
        throw new Error("Simulated DB transaction failure");
      },
    } as unknown as typeof db;

    await expect(
      submitStudentTask(
        student2,
        {
          taskId: task.id,
          file: makeValidPngFile(),
          uploadsDir: tempUploadsDir,
        },
        failingTxDb,
      ),
    ).rejects.toThrow("Simulated DB transaction failure");

    const afterFiles = await fs.readdir(tempUploadsDir);
    expect(afterFiles).toEqual(beforeFiles);
  });

  it("filters out disabled students in staff view and enforces print page permissions", async () => {
    const ast1Students = await listStudentsWithTasksForStaff(assistant1, testDb);
    expect(ast1Students.some((s) => s.id === student1.id)).toBe(true);
    expect(ast1Students.some((s) => s.id === student2.id)).toBe(false);
    expect(ast1Students.some((s) => s.id === disabledStudent.id)).toBe(false);

    const adminStudents = await listStudentsWithTasksForStaff(admin, testDb);
    expect(adminStudents.some((s) => s.id === student1.id)).toBe(true);
    expect(adminStudents.some((s) => s.id === student2.id)).toBe(true);
    expect(adminStudents.some((s) => s.id === disabledStudent.id)).toBe(false);

    const taskId = createdTaskIds[0];
    expect(taskId).toBeGreaterThan(0);

    // Allowed: owner student1, assigned assistant1, admin
    await expect(getTaskForPrint(student1, taskId, testDb)).resolves.toMatchObject({
      task: { id: taskId },
      student: { id: student1.id },
    });
    await expect(getTaskForPrint(assistant1, taskId, testDb)).resolves.toMatchObject({
      task: { id: taskId },
    });
    await expect(getTaskForPrint(admin, taskId, testDb)).resolves.toMatchObject({
      task: { id: taskId },
    });

    // Forbidden: unauthenticated, another student, another assistant
    await expect(getTaskForPrint(null, taskId, testDb)).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    await expect(getTaskForPrint(student2, taskId, testDb)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(getTaskForPrint(assistant2, taskId, testDb)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });
});
