import "dotenv/config";
import bcrypt from "bcrypt";
import postgres from "@prisma/orm-postgres/runtime";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { contract, db } from "@/prisma/db";
import {
  AuthError,
  SESSION_TTL_MS,
  authenticateWithCredentials,
  authorizeUser,
  createSessionForUser,
  getRoleHomePath,
  getSessionUserByToken,
  hashSessionToken,
  requireStudentAccess,
  revokeUserSessions,
  type AuthUser,
} from "./auth";
import { clearAllRateLimits } from "./rate-limit";

function getTestDatabaseUrl(): string {
  const testUrl = process.env.DATABASE_URL_TEST?.trim();
  if (!testUrl) {
    throw new Error("DATABASE_URL_TEST is required to run auth tests.");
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

describe("Phase 2 auth, sessions, rate-limit, and access control (hahawel_tany_test)", () => {
  let admin: AuthUser;
  let assistant1: AuthUser;
  let assistant2: AuthUser;
  let student1: AuthUser;
  let student2: AuthUser;
  let disabledStudent: AuthUser;

  const password = "test-password-123";

  beforeAll(async () => {
    const suffix = Date.now();
    const passwordHash = await bcrypt.hash(password, 10);

    const a = await testDb.orm.public.User.create({
      name: "Auth Admin",
      code: `AUTH_ADM_${suffix}`,
      passwordHash,
      role: "ADMIN",
      isActive: true,
    });
    createdUserIds.push(a.id);
    admin = a;

    const ast1 = await testDb.orm.public.User.create({
      name: "Auth Assistant 1",
      code: `AUTH_AST1_${suffix}`,
      passwordHash,
      role: "ASSISTANT",
      isActive: true,
    });
    createdUserIds.push(ast1.id);
    assistant1 = ast1;

    const ast2 = await testDb.orm.public.User.create({
      name: "Auth Assistant 2",
      code: `AUTH_AST2_${suffix}`,
      passwordHash,
      role: "ASSISTANT",
      isActive: true,
    });
    createdUserIds.push(ast2.id);
    assistant2 = ast2;

    const s1 = await testDb.orm.public.User.create({
      name: "Auth Student 1",
      code: `AUTH_STD1_${suffix}`,
      passwordHash,
      role: "STUDENT",
      isActive: true,
      assistantId: ast1.id,
    });
    createdUserIds.push(s1.id);
    student1 = s1;

    const s2 = await testDb.orm.public.User.create({
      name: "Auth Student 2",
      code: `AUTH_STD2_${suffix}`,
      passwordHash,
      role: "STUDENT",
      isActive: true,
      assistantId: ast2.id,
    });
    createdUserIds.push(s2.id);
    student2 = s2;

    const sd = await testDb.orm.public.User.create({
      name: "Disabled Student",
      code: `AUTH_DIS_${suffix}`,
      passwordHash,
      role: "STUDENT",
      isActive: false,
      assistantId: ast1.id,
    });
    createdUserIds.push(sd.id);
    disabledStudent = sd;
  });

  beforeEach(() => {
    clearAllRateLimits();
  });

  afterAll(async () => {
    for (const userId of [...createdUserIds].reverse()) {
      await testDb.orm.public.Session.where({ userId }).deleteAll();
      await testDb.orm.public.User.where({ id: userId }).deleteAll();
    }
    createdUserIds.length = 0;
    await testDb.close();
  });

  it("returns the same invalid_credentials reason for unknown code, wrong password, and disabled account", async () => {
    const unknown = await authenticateWithCredentials(
      "NON_EXISTENT_CODE",
      password,
      testDb,
    );
    const wrongPass = await authenticateWithCredentials(
      student1.code,
      "wrong-password",
      testDb,
    );
    const disabled = await authenticateWithCredentials(
      disabledStudent.code,
      password,
      testDb,
    );

    expect(unknown).toEqual({ ok: false, reason: "invalid_credentials" });
    expect(wrongPass).toEqual({ ok: false, reason: "invalid_credentials" });
    expect(disabled).toEqual({ ok: false, reason: "invalid_credentials" });

    const valid = await authenticateWithCredentials(student1.code, password, testDb);
    expect(valid).toMatchObject({ ok: true, user: { id: student1.id } });
  });

  it("rate-limits excessive failed attempts by code", async () => {
    for (let i = 0; i < 5; i++) {
      const res = await authenticateWithCredentials(
        student1.code,
        "wrong-password",
        testDb,
      );
      expect(res).toEqual({ ok: false, reason: "invalid_credentials" });
    }

    const blocked = await authenticateWithCredentials(
      student1.code,
      password,
      testDb,
    );
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.reason).toBe("rate_limited");
    }

    // Another user code is not blocked
    const otherUser = await authenticateWithCredentials(
      student2.code,
      password,
      testDb,
    );
    expect(otherUser.ok).toBe(true);
  });

  it("creates 7-day sessions with unique tokens, rejects expired sessions, rejects disabled users, and revokes all user sessions", async () => {
    const before = Date.now();
    const s1 = await createSessionForUser(student1.id, testDb);
    const s2 = await createSessionForUser(student1.id, testDb);

    expect(s1.token).not.toBe(s2.token);
    expect(s1.expiresAt.getTime()).toBeGreaterThanOrEqual(before + SESSION_TTL_MS - 1000);
    expect(s1.expiresAt.getTime()).toBeLessThanOrEqual(
      Date.now() + SESSION_TTL_MS + 1000,
    );

    const activeUser = await getSessionUserByToken(s1.token, testDb);
    expect(activeUser?.id).toBe(student1.id);

    // Expired session must be rejected
    const expiredToken = "expired-test-token-" + Date.now();
    await testDb.orm.public.Session.create({
      tokenHash: hashSessionToken(expiredToken),
      userId: student1.id,
      expiresAt: new Date(Date.now() - 60_000),
    });
    expect(await getSessionUserByToken(expiredToken, testDb)).toBeNull();

    // Disabled user with valid unexpired session must be rejected
    const disabledSession = await createSessionForUser(disabledStudent.id, testDb);
    expect(await getSessionUserByToken(disabledSession.token, testDb)).toBeNull();

    // revokeUserSessions removes all sessions for student1
    await revokeUserSessions(student1.id, testDb);
    expect(await getSessionUserByToken(s1.token, testDb)).toBeNull();
    expect(await getSessionUserByToken(s2.token, testDb)).toBeNull();
  });

  it("enforces role boundaries and student ownership access", async () => {
    expect(getRoleHomePath("ADMIN")).toBe("/admin");
    expect(getRoleHomePath("ASSISTANT")).toBe("/assistant");
    expect(getRoleHomePath("STUDENT")).toBe("/student");

    // Unauthenticated rejected
    expect(() => authorizeUser(null, ["ADMIN"])).toThrow(AuthError);

    // Cross-role access forbidden
    expect(() => authorizeUser(student1, ["ADMIN"])).toThrow("ليس لديك صلاحية للوصول");
    expect(() => authorizeUser(student1, ["ASSISTANT"])).toThrow(
      "ليس لديك صلاحية للوصول",
    );
    expect(() => authorizeUser(assistant1, ["ADMIN"])).toThrow("ليس لديك صلاحية للوصول");
    expect(() => authorizeUser(assistant1, ["STUDENT"])).toThrow(
      "ليس لديك صلاحية للوصول",
    );
    expect(() => authorizeUser(admin, ["ASSISTANT"])).toThrow("ليس لديك صلاحية للوصول");
    expect(() => authorizeUser(admin, ["STUDENT"])).toThrow("ليس لديك صلاحية للوصول");

    // Student access rules
    const selfAccess = await requireStudentAccess(student1, student1.id, testDb);
    expect(selfAccess.id).toBe(student1.id);

    await expect(
      requireStudentAccess(student1, student2.id, testDb),
    ).rejects.toThrow("غير مسموح بالوصول لبيانات طالب آخر");

    // Assistant can access own student, forbidden from another assistant's student
    const ownStudent = await requireStudentAccess(assistant1, student1.id, testDb);
    expect(ownStudent.id).toBe(student1.id);

    await expect(
      requireStudentAccess(assistant1, student2.id, testDb),
    ).rejects.toThrow("غير مسموح بالوصول لهذا الطالب");

    // Admin can access any student
    const adminStudent1 = await requireStudentAccess(admin, student1.id, testDb);
    const adminStudent2 = await requireStudentAccess(admin, student2.id, testDb);
    expect(adminStudent1.id).toBe(student1.id);
    expect(adminStudent2.id).toBe(student2.id);
  });
});
