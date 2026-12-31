import crypto from "node:crypto";
import bcrypt from "bcrypt";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/prisma/db";
import {
  checkLoginRateLimit,
  recordFailedLoginAttempt,
  resetLoginRateLimit,
} from "./rate-limit";

export const SESSION_COOKIE_NAME = "hahawel_session";
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const DUMMY_BCRYPT_HASH =
  "$2b$10$rnhRTcVR/7zz51oq7zyh3.DfVTl1TlrVfKorjDodc8vwy3mNu6Gfy";

export type Role = "ADMIN" | "ASSISTANT" | "STUDENT";

export interface AuthUser {
  id: number;
  name: string;
  code: string;
  role: Role;
  isActive: boolean;
  assistantId: number | null;
}

export class AuthError extends Error {
  readonly code: "UNAUTHORIZED" | "FORBIDDEN" | "NOT_FOUND";

  constructor(code: "UNAUTHORIZED" | "FORBIDDEN" | "NOT_FOUND", message: string) {
    super(message);
    this.name = "AuthError";
    this.code = code;
  }
}

type DbClient = typeof db;

export function hashSessionToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function getRoleHomePath(role: Role): "/admin" | "/assistant" | "/student" {
  switch (role) {
    case "ADMIN":
      return "/admin";
    case "ASSISTANT":
      return "/assistant";
    case "STUDENT":
      return "/student";
  }
}

export async function createSessionForUser(
  userId: number,
  dbClient: DbClient = db,
): Promise<{ token: string; expiresAt: Date }> {
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashSessionToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await dbClient.orm.public.Session.create({
    tokenHash,
    userId,
    expiresAt,
  });

  return { token, expiresAt };
}

export async function getSessionUserByToken(
  token: string,
  dbClient: DbClient = db,
): Promise<AuthUser | null> {
  if (!token) {
    return null;
  }

  const tokenHash = hashSessionToken(token);
  const session = await dbClient.orm.public.Session.where({ tokenHash })
    .select("id", "userId", "expiresAt")
    .first();

  if (!session || session.expiresAt.getTime() <= Date.now()) {
    return null;
  }

  const user = await dbClient.orm.public.User.where({ id: session.userId })
    .select("id", "name", "code", "role", "isActive", "assistantId")
    .first();

  if (!user || !user.isActive) {
    return null;
  }

  return user;
}

export async function revokeSessionByToken(
  token: string,
  dbClient: DbClient = db,
): Promise<void> {
  if (!token) {
    return;
  }
  const tokenHash = hashSessionToken(token);
  await dbClient.orm.public.Session.where({ tokenHash }).deleteAll();
}

export async function revokeUserSessions(
  userId: number,
  dbClient: DbClient = db,
): Promise<void> {
  await dbClient.orm.public.Session.where({ userId }).deleteAll();
}

export async function authenticateWithCredentials(
  rawCode: string,
  password: string,
  dbClient: DbClient = db,
): Promise<
  | { ok: true; user: AuthUser }
  | {
      ok: false;
      reason: "rate_limited" | "invalid_credentials";
      retryAfterSeconds?: number;
    }
> {
  const code = rawCode.trim();
  const limit = checkLoginRateLimit(code);
  if (!limit.allowed) {
    return {
      ok: false,
      reason: "rate_limited",
      retryAfterSeconds: limit.retryAfterSeconds,
    };
  }

  const user = await dbClient.orm.public.User.where({ code })
    .select("id", "name", "code", "passwordHash", "role", "isActive", "assistantId")
    .first();

  // Always run bcrypt.compare to keep response timing consistent
  const passwordMatches = await bcrypt.compare(
    password,
    user?.passwordHash ?? DUMMY_BCRYPT_HASH,
  );

  if (!user || !user.isActive || !passwordMatches) {
    recordFailedLoginAttempt(code);
    return { ok: false, reason: "invalid_credentials" };
  }

  resetLoginRateLimit(code);
  return {
    ok: true,
    user: {
      id: user.id,
      name: user.name,
      code: user.code,
      role: user.role,
      isActive: user.isActive,
      assistantId: user.assistantId,
    },
  };
}

export async function getCurrentUser(dbClient: DbClient = db): Promise<AuthUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    return null;
  }
  return getSessionUserByToken(token, dbClient);
}

export function authorizeUser(
  user: AuthUser | null,
  allowedRoles?: readonly Role[],
): AuthUser {
  if (!user || !user.isActive) {
    throw new AuthError("UNAUTHORIZED", "يجب تسجيل الدخول أولًا");
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    throw new AuthError("FORBIDDEN", "ليس لديك صلاحية للوصول");
  }
  return user;
}

export async function requireUser(
  allowedRoles?: readonly Role[],
  dbClient: DbClient = db,
): Promise<AuthUser> {
  const user = await getCurrentUser(dbClient);
  if (!user) {
    redirect("/login");
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    redirect(getRoleHomePath(user.role));
  }
  return user;
}

export async function requireStudentAccess(
  user: AuthUser,
  studentId: number,
  dbClient: DbClient = db,
): Promise<AuthUser> {
  if (!user.isActive) {
    throw new AuthError("UNAUTHORIZED", "الحساب غير نشط");
  }

  if (user.role === "STUDENT") {
    if (user.id !== studentId) {
      throw new AuthError("FORBIDDEN", "غير مسموح بالوصول لبيانات طالب آخر");
    }
    return user;
  }

  const student = await dbClient.orm.public.User.where({
    id: studentId,
    role: "STUDENT",
  })
    .select("id", "name", "code", "role", "isActive", "assistantId")
    .first();

  if (!student) {
    throw new AuthError("NOT_FOUND", "الطالب غير موجود");
  }

  if (user.role === "ADMIN") {
    return student;
  }

  if (user.role === "ASSISTANT" && student.assistantId === user.id) {
    return student;
  }

  throw new AuthError("FORBIDDEN", "غير مسموح بالوصول لهذا الطالب");
}
