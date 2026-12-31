import "dotenv/config";
import bcrypt from "bcrypt";
import postgres from "@prisma/orm-postgres/runtime";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { contract, db } from "@/prisma/db";
import {
  AuthError,
  authenticateWithCredentials,
  createSessionForUser,
  getSessionUserByToken,
  requireStudentAccess,
  type AuthUser,
} from "./auth";
import {
  AdminActionError,
  createAdminUser,
  listAdminUsers,
  reassignStudent,
  resetAdminUserPassword,
  toggleAdminUserActive,
  updateAdminUser,
} from "./admin-users";

function getTestDatabaseUrl(): string {
  const testUrl = process.env.DATABASE_URL_TEST?.trim();
  if (!testUrl) {
    throw new Error("DATABASE_URL_TEST is required to run admin tests.");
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

const createdUserIds: number[] = [];

describe("Phase 3 admin user management (hahawel_tany_test)", () => {
  let admin: AuthUser;
  let assistant1: AuthUser;
  let assistant2: AuthUser;
  let student1: AuthUser;

  beforeAll(async () => {
    const suffix = Date.now();
    const passwordHash = await bcrypt.hash("initial-pass-123", 10);

    const a = await testDb.orm.public.User.create({
      name: "Admin Test",
      code: `ADM3_${suffix}`,
      passwordHash,
      role: "ADMIN",
      isActive: true,
    });
    createdUserIds.push(a.id);
    admin = a;

    const ast1 = await testDb.orm.public.User.create({
      name: "Assistant One",
      code: `AST3_1_${suffix}`,
      passwordHash,
      role: "ASSISTANT",
      isActive: true,
    });
    createdUserIds.push(ast1.id);
    assistant1 = ast1;

    const ast2 = await testDb.orm.public.User.create({
      name: "Assistant Two",
      code: `AST3_2_${suffix}`,
      passwordHash,
      role: "ASSISTANT",
      isActive: true,
    });
    createdUserIds.push(ast2.id);
    assistant2 = ast2;

    const std1 = await testDb.orm.public.User.create({
      name: "Student One",
      code: `STD3_1_${suffix}`,
      passwordHash,
      role: "STUDENT",
      isActive: true,
      assistantId: ast1.id,
    });
    createdUserIds.push(std1.id);
    student1 = std1;
  });

  afterAll(async () => {
    for (const userId of [...createdUserIds].reverse()) {
      await testDb.orm.public.Session.where({ userId }).deleteAll();
      await testDb.orm.public.User.where({ id: userId }).deleteAll();
    }
    createdUserIds.length = 0;
    await testDb.close();
  });

  it("blocks non-admin actors from every admin operation", async () => {
    for (const nonAdmin of [null, assistant1, student1]) {
      await expect(listAdminUsers(nonAdmin, "", testDb)).rejects.toThrow(AuthError);
      await expect(
        createAdminUser(
          nonAdmin,
          {
            name: "X",
            code: "X1",
            password: "password123",
            role: "STUDENT",
          },
          testDb,
        ),
      ).rejects.toThrow(AuthError);
      await expect(
        updateAdminUser(
          nonAdmin,
          { userId: student1.id, name: "Y", code: student1.code },
          testDb,
        ),
      ).rejects.toThrow(AuthError);
      await expect(
        toggleAdminUserActive(
          nonAdmin,
          { userId: student1.id, isActive: false },
          testDb,
        ),
      ).rejects.toThrow(AuthError);
      await expect(
        resetAdminUserPassword(
          nonAdmin,
          { userId: student1.id, newPassword: "new-password-123" },
          testDb,
        ),
      ).rejects.toThrow(AuthError);
      await expect(
        reassignStudent(
          nonAdmin,
          { studentId: student1.id, assistantId: assistant2.id },
          testDb,
        ),
      ).rejects.toThrow(AuthError);
    }
  });

  it("validates role, unique code, min password length, active assistant, and never exposes passwordHash", async () => {
    // Reject ADMIN role creation
    await expect(
      createAdminUser(
        admin,
        {
          name: "Sneaky Admin",
          code: `SNK_${Date.now()}`,
          password: "password123",
          role: "ADMIN" as unknown as "STUDENT",
        },
        testDb,
      ),
    ).rejects.toThrow(AdminActionError);

    // Reject short password (< 8)
    await expect(
      createAdminUser(
        admin,
        {
          name: "Short Pass",
          code: `SHT_${Date.now()}`,
          password: "123",
          role: "STUDENT",
        },
        testDb,
      ),
    ).rejects.toThrow("8 حروف");

    // Reject duplicate code
    await expect(
      createAdminUser(
        admin,
        {
          name: "Dup Code",
          code: student1.code,
          password: "password123",
          role: "STUDENT",
        },
        testDb,
      ),
    ).rejects.toThrow("الكود مستخدم");

    // Reject assigning student to a non-assistant
    await expect(
      createAdminUser(
        admin,
        {
          name: "Bad Assign",
          code: `BAD_${Date.now()}`,
          password: "password123",
          role: "STUDENT",
          assistantId: admin.id,
        },
        testDb,
      ),
    ).rejects.toThrow(AdminActionError);

    // Valid creation does not leak passwordHash
    const created = await createAdminUser(
      admin,
      {
        name: "طالب جديد",
        code: `NEW_STD_${Date.now()}`,
        password: "valid-password-123",
        role: "STUDENT",
        assistantId: assistant1.id,
      },
      testDb,
    );
    createdUserIds.push(created.id);
    expect("passwordHash" in created).toBe(false);

    // Update preserves role and never leaks passwordHash
    const updated = await updateAdminUser(
      admin,
      {
        userId: created.id,
        name: "طالب محدث",
        code: created.code,
        phone: "01012345678",
        assistantId: assistant2.id,
      },
      testDb,
    );
    expect(updated.role).toBe("STUDENT");
    expect(updated.name).toBe("طالب محدث");
    expect("passwordHash" in updated).toBe(false);

    // listAdminUsers search and no passwordHash
    const list = await listAdminUsers(admin, "محدث", testDb);
    expect(list.users.some((u) => u.id === created.id)).toBe(true);
    for (const u of list.users) {
      expect("passwordHash" in u).toBe(false);
    }
  });

  it("prevents admin self-disable, revokes sessions on disable/password reset, and exposes assistant students", async () => {
    await expect(
      toggleAdminUserActive(admin, { userId: admin.id, isActive: false }, testDb),
    ).rejects.toThrow("لا يمكنك تعطيل حسابك الشخصي");

    // Create a session for student1, then reset password -> session must be revoked
    const sBeforeReset = await createSessionForUser(student1.id, testDb);
    expect((await getSessionUserByToken(sBeforeReset.token, testDb))?.id).toBe(
      student1.id,
    );

    const afterReset = await resetAdminUserPassword(
      admin,
      { userId: student1.id, newPassword: "brand-new-password-99" },
      testDb,
    );
    expect("passwordHash" in afterReset).toBe(false);
    expect(await getSessionUserByToken(sBeforeReset.token, testDb)).toBeNull();

    const authNewPw = await authenticateWithCredentials(
      student1.code,
      "brand-new-password-99",
      testDb,
    );
    expect(authNewPw.ok).toBe(true);

    // Create a session for assistant1, then disable assistant1 -> session revoked + returns assignedStudents
    const astSession = await createSessionForUser(assistant1.id, testDb);
    const disabledAst = await toggleAdminUserActive(
      admin,
      { userId: assistant1.id, isActive: false },
      testDb,
    );
    expect(disabledAst.user.isActive).toBe(false);
    expect("passwordHash" in disabledAst.user).toBe(false);
    expect(await getSessionUserByToken(astSession.token, testDb)).toBeNull();
    expect(disabledAst.assignedStudents.some((s) => s.id === student1.id)).toBe(true);

    // Cannot assign a student to disabled assistant1
    await expect(
      reassignStudent(
        admin,
        { studentId: student1.id, assistantId: assistant1.id },
        testDb,
      ),
    ).rejects.toThrow("مساعد (Assistant) نشط");

    // Re-enable assistant1 for reassignment test
    await toggleAdminUserActive(
      admin,
      { userId: assistant1.id, isActive: true },
      testDb,
    );
  });

  it("blocks old assistant after reassigning student to a new assistant", async () => {
    // Initially student1 belongs to assistant1
    await expect(
      requireStudentAccess(assistant1, student1.id, testDb),
    ).resolves.toMatchObject({ id: student1.id });
    await expect(
      requireStudentAccess(assistant2, student1.id, testDb),
    ).rejects.toThrow("غير مسموح");

    // Reassign student1 -> assistant2
    const reassigned = await reassignStudent(
      admin,
      { studentId: student1.id, assistantId: assistant2.id },
      testDb,
    );
    expect(reassigned.assistantId).toBe(assistant2.id);
    expect("passwordHash" in reassigned).toBe(false);

    // Old assistant1 is now forbidden, new assistant2 is allowed
    await expect(
      requireStudentAccess(assistant1, student1.id, testDb),
    ).rejects.toThrow("غير مسموح");
    await expect(
      requireStudentAccess(assistant2, student1.id, testDb),
    ).resolves.toMatchObject({ id: student1.id });
  });
});
