import "dotenv/config";
import postgres from "@prisma/orm-postgres/runtime";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { contract } from "./db";

function getTestDatabaseUrl(): string {
  const testUrl = process.env.DATABASE_URL_TEST?.trim();
  if (!testUrl) {
    throw new Error("DATABASE_URL_TEST is required to run database tests.");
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
});

const createdTaskIds: number[] = [];
const createdUserIds: number[] = [];

async function cleanupTestData() {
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
}

describe("Phase 1 database schema and constraints (hahawel_tany_test)", () => {
  let assistantId: number;
  let studentId: number;

  beforeAll(async () => {
    const suffix = Date.now();
    const assistant = await testDb.orm.public.User.create({
      name: "Test Assistant",
      code: `TEST_AST_${suffix}`,
      passwordHash: "hash",
      role: "ASSISTANT",
    });
    assistantId = assistant.id;
    createdUserIds.push(assistantId);

    const student = await testDb.orm.public.User.create({
      name: "Test Student",
      code: `TEST_STD_${suffix}`,
      passwordHash: "hash",
      role: "STUDENT",
      assistantId,
    });
    studentId = student.id;
    createdUserIds.push(studentId);
  });

  afterAll(async () => {
    await cleanupTestData();
    await testDb.close();
  });

  it("blocks a second open task for the same student and allows a new one after APPROVED or CLOSED", async () => {
    const dueAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const firstTask = await testDb.orm.public.Task.create({
      studentId,
      createdById: assistantId,
      title: "المهمة الأولى",
      body: "تفاصيل المهمة الأولى",
      dueAt,
      status: "SENT",
    });
    createdTaskIds.push(firstTask.id);

    // Second open task for the same student must fail due to partial unique index
    await expect(
      testDb.orm.public.Task.create({
        studentId,
        createdById: assistantId,
        title: "مهمة مفتوحة ثانية",
        body: "يجب أن تفشل",
        dueAt,
        status: "SENT",
      }),
    ).rejects.toThrow();

    // Mark first task as APPROVED -> new open task must succeed
    await testDb.orm.public.Task.where({ id: firstTask.id }).updateFirst({
      status: "APPROVED",
    });

    const secondTask = await testDb.orm.public.Task.create({
      studentId,
      createdById: assistantId,
      title: "المهمة الثانية بعد الاعتماد",
      body: "يجب أن تنجح",
      dueAt,
      status: "SENT",
    });
    createdTaskIds.push(secondTask.id);
    expect(secondTask.status).toBe("SENT");

    // Mark second task as CLOSED -> new open task must succeed
    await testDb.orm.public.Task.where({ id: secondTask.id }).updateFirst({
      status: "CLOSED",
    });

    const thirdTask = await testDb.orm.public.Task.create({
      studentId,
      createdById: assistantId,
      title: "المهمة الثالثة بعد الإغلاق",
      body: "يجب أن تنجح",
      dueAt,
      status: "SENT",
    });
    createdTaskIds.push(thirdTask.id);
    expect(thirdTask.status).toBe("SENT");
  });

  it("auto-populates createdAt and updatedAt on create and advances updatedAt on update", async () => {
    const suffix = Date.now();
    const student2 = await testDb.orm.public.User.create({
      name: "Timestamp Student",
      code: `TEST_TS_${suffix}`,
      passwordHash: "hash",
      role: "STUDENT",
      assistantId,
    });
    createdUserIds.push(student2.id);

    const beforeCreate = new Date();
    const task = await testDb.orm.public.Task.create({
      studentId: student2.id,
      createdById: assistantId,
      title: "اختبار التوقيت",
      body: "محتوى",
      dueAt: new Date(Date.now() + 3600_000),
      status: "SENT",
    });
    createdTaskIds.push(task.id);

    expect(task.createdAt).toBeInstanceOf(Date);
    expect(task.updatedAt).toBeInstanceOf(Date);
    expect(task.createdAt.getTime()).toBeGreaterThanOrEqual(beforeCreate.getTime() - 1000);
    expect(task.updatedAt.getTime()).toBeGreaterThanOrEqual(beforeCreate.getTime() - 1000);

    await new Promise((resolve) => setTimeout(resolve, 25));

    const updated = await testDb.orm.public.Task.where({ id: task.id })
      .select("id", "createdAt", "updatedAt")
      .updateFirst({ title: "اختبار التوقيت - محدث" });

    expect(updated).not.toBeNull();
    expect(updated!.createdAt.getTime()).toBe(task.createdAt.getTime());
    expect(updated!.updatedAt.getTime()).toBeGreaterThan(task.updatedAt.getTime());
  });
});
