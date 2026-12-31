import bcrypt from "bcrypt";
import { z } from "zod";
import { db } from "@/prisma/db";
import { authorizeUser, revokeUserSessions, type AuthUser, type Role } from "./auth";

type DbClient = typeof db;

export interface AdminUserDto {
  id: number;
  name: string;
  phone: string | null;
  code: string;
  role: Role;
  isActive: boolean;
  assistantId: number | null;
  createdAt: Date;
}

export class AdminActionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AdminActionError";
  }
}

export const createUserSchema = z.object({
  name: z.string().trim().min(2, "الاسم يجب أن يكون حرفين على الأقل"),
  phone: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  code: z.string().trim().min(2, "الكود يجب أن يكون حرفين على الأقل"),
  password: z.string().min(8, "كلمة السر يجب أن تكون 8 حروف على الأقل"),
  role: z.enum(["ASSISTANT", "STUDENT"], {
    error: "الدور يجب أن يكون مساعد أو طالب فقط",
  }),
  assistantId: z
    .number()
    .int()
    .positive()
    .nullable()
    .optional()
    .transform((v) => v ?? null),
});

export const updateUserSchema = z.object({
  userId: z.number().int().positive("معرف المستخدم غير صالح"),
  name: z.string().trim().min(2, "الاسم يجب أن يكون حرفين على الأقل"),
  phone: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  code: z.string().trim().min(2, "الكود يجب أن يكون حرفين على الأقل"),
  assistantId: z
    .number()
    .int()
    .positive()
    .nullable()
    .optional()
    .transform((v) => v ?? null),
});

export const toggleUserActiveSchema = z.object({
  userId: z.number().int().positive("معرف المستخدم غير صالح"),
  isActive: z.boolean(),
});

export const resetPasswordSchema = z.object({
  userId: z.number().int().positive("معرف المستخدم غير صالح"),
  newPassword: z.string().min(8, "كلمة السر الجديدة يجب أن تكون 8 حروف على الأقل"),
});

export const reassignStudentSchema = z.object({
  studentId: z.number().int().positive("معرف الطالب غير صالح"),
  assistantId: z.number().int().positive("معرف المساعد غير صالح"),
});

function toSafeUserDto(row: {
  id: number;
  name: string;
  phone: string | null;
  code: string;
  role: Role;
  isActive: boolean;
  assistantId: number | null;
  createdAt: Date;
}): AdminUserDto {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    code: row.code,
    role: row.role,
    isActive: row.isActive,
    assistantId: row.assistantId,
    createdAt: row.createdAt,
  };
}

async function selectSafeUserById(
  userId: number,
  dbClient: DbClient,
): Promise<AdminUserDto | null> {
  const row = await dbClient.orm.public.User.where({ id: userId })
    .select("id", "name", "phone", "code", "role", "isActive", "assistantId", "createdAt")
    .first();
  return row ? toSafeUserDto(row) : null;
}

async function assertActiveAssistant(
  assistantId: number,
  dbClient: DbClient,
): Promise<AdminUserDto> {
  const assistant = await selectSafeUserById(assistantId, dbClient);
  if (!assistant || assistant.role !== "ASSISTANT" || !assistant.isActive) {
    throw new AdminActionError("يجب اختيار مساعد (Assistant) نشط وصالح");
  }
  return assistant;
}

export async function listAdminUsers(
  actor: AuthUser | null,
  query = "",
  dbClient: DbClient = db,
): Promise<{
  users: AdminUserDto[];
  activeAssistants: AdminUserDto[];
  orphanedStudents: AdminUserDto[];
}> {
  authorizeUser(actor, ["ADMIN"]);

  const allRows = await dbClient.orm.public.User.select(
    "id",
    "name",
    "phone",
    "code",
    "role",
    "isActive",
    "assistantId",
    "createdAt",
  )
    .orderBy((u) => u.id.asc())
    .all();

  const allUsers = allRows.map(toSafeUserDto);
  const activeAssistants = allUsers.filter(
    (u) => u.role === "ASSISTANT" && u.isActive,
  );
  const activeAssistantIds = new Set(activeAssistants.map((a) => a.id));

  const orphanedStudents = allUsers.filter(
    (u) =>
      u.role === "STUDENT" &&
      (u.assistantId === null || !activeAssistantIds.has(u.assistantId)),
  );

  const normalizedQuery = query.trim().toLowerCase();
  const users = normalizedQuery
    ? allUsers.filter(
        (u) =>
          u.name.toLowerCase().includes(normalizedQuery) ||
          u.code.toLowerCase().includes(normalizedQuery),
      )
    : allUsers;

  return { users, activeAssistants, orphanedStudents };
}

export async function createAdminUser(
  actor: AuthUser | null,
  rawInput: z.input<typeof createUserSchema>,
  dbClient: DbClient = db,
): Promise<AdminUserDto> {
  authorizeUser(actor, ["ADMIN"]);

  const parsed = createUserSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminActionError(parsed.error.issues[0]?.message ?? "بيانات غير صالحة");
  }

  const { name, phone, code, password, role, assistantId } = parsed.data;

  const existingCode = await dbClient.orm.public.User.where({ code })
    .select("id")
    .first();
  if (existingCode) {
    throw new AdminActionError("الكود مستخدم بالفعل لمستخدم آخر");
  }

  let resolvedAssistantId: number | null = null;
  if (role === "STUDENT" && assistantId !== null) {
    await assertActiveAssistant(assistantId, dbClient);
    resolvedAssistantId = assistantId;
  }

  const passwordHash = await bcrypt.hash(password, 10);

  const created = await dbClient.orm.public.User.create({
    name,
    phone,
    code,
    passwordHash,
    role,
    isActive: true,
    assistantId: resolvedAssistantId,
  });

  return toSafeUserDto(created);
}

export async function updateAdminUser(
  actor: AuthUser | null,
  rawInput: z.input<typeof updateUserSchema>,
  dbClient: DbClient = db,
): Promise<AdminUserDto> {
  authorizeUser(actor, ["ADMIN"]);

  const parsed = updateUserSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminActionError(parsed.error.issues[0]?.message ?? "بيانات غير صالحة");
  }

  const { userId, name, phone, code, assistantId } = parsed.data;
  const existing = await selectSafeUserById(userId, dbClient);
  if (!existing) {
    throw new AdminActionError("المستخدم غير موجود");
  }

  if (code !== existing.code) {
    const duplicate = await dbClient.orm.public.User.where({ code })
      .select("id")
      .first();
    if (duplicate && duplicate.id !== userId) {
      throw new AdminActionError("الكود مستخدم بالفعل لمستخدم آخر");
    }
  }

  let resolvedAssistantId: number | null = null;
  if (existing.role === "STUDENT" && assistantId !== null) {
    await assertActiveAssistant(assistantId, dbClient);
    resolvedAssistantId = assistantId;
  }

  const updated = await dbClient.orm.public.User.where({ id: userId })
    .select("id", "name", "phone", "code", "role", "isActive", "assistantId", "createdAt")
    .updateFirst({
      name,
      phone,
      code,
      assistantId: resolvedAssistantId,
    });

  if (!updated) {
    throw new AdminActionError("تعذر تحديث بيانات المستخدم");
  }

  return toSafeUserDto(updated);
}

export async function toggleAdminUserActive(
  actor: AuthUser | null,
  rawInput: z.input<typeof toggleUserActiveSchema>,
  dbClient: DbClient = db,
): Promise<{ user: AdminUserDto; assignedStudents: AdminUserDto[] }> {
  const admin = authorizeUser(actor, ["ADMIN"]);

  const parsed = toggleUserActiveSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminActionError(parsed.error.issues[0]?.message ?? "بيانات غير صالحة");
  }

  const { userId, isActive } = parsed.data;

  if (userId === admin.id && !isActive) {
    throw new AdminActionError("لا يمكنك تعطيل حسابك الشخصي");
  }

  const target = await selectSafeUserById(userId, dbClient);
  if (!target) {
    throw new AdminActionError("المستخدم غير موجود");
  }

  const updated = await dbClient.transaction(async (tx) => {
    const row = await tx.orm.public.User.where({ id: userId })
      .select("id", "name", "phone", "code", "role", "isActive", "assistantId", "createdAt")
      .updateFirst({ isActive });

    if (!isActive) {
      await revokeUserSessions(userId, tx as unknown as DbClient);
    }

    return row;
  });

  if (!updated) {
    throw new AdminActionError("تعذر تحديث حالة المستخدم");
  }

  let assignedStudents: AdminUserDto[] = [];
  if (!isActive && target.role === "ASSISTANT") {
    const studentRows = await dbClient.orm.public.User.where({
      role: "STUDENT",
      assistantId: target.id,
    })
      .select("id", "name", "phone", "code", "role", "isActive", "assistantId", "createdAt")
      .all();
    assignedStudents = studentRows.map(toSafeUserDto);
  }

  return { user: toSafeUserDto(updated), assignedStudents };
}

export async function resetAdminUserPassword(
  actor: AuthUser | null,
  rawInput: z.input<typeof resetPasswordSchema>,
  dbClient: DbClient = db,
): Promise<AdminUserDto> {
  authorizeUser(actor, ["ADMIN"]);

  const parsed = resetPasswordSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminActionError(parsed.error.issues[0]?.message ?? "بيانات غير صالحة");
  }

  const { userId, newPassword } = parsed.data;
  const target = await selectSafeUserById(userId, dbClient);
  if (!target) {
    throw new AdminActionError("المستخدم غير موجود");
  }

  const passwordHash = await bcrypt.hash(newPassword, 10);

  const updated = await dbClient.transaction(async (tx) => {
    const row = await tx.orm.public.User.where({ id: userId })
      .select("id", "name", "phone", "code", "role", "isActive", "assistantId", "createdAt")
      .updateFirst({ passwordHash });

    await revokeUserSessions(userId, tx as unknown as DbClient);
    return row;
  });

  if (!updated) {
    throw new AdminActionError("تعذر تغيير كلمة السر");
  }

  return toSafeUserDto(updated);
}

export async function reassignStudent(
  actor: AuthUser | null,
  rawInput: z.input<typeof reassignStudentSchema>,
  dbClient: DbClient = db,
): Promise<AdminUserDto> {
  authorizeUser(actor, ["ADMIN"]);

  const parsed = reassignStudentSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminActionError(parsed.error.issues[0]?.message ?? "بيانات غير صالحة");
  }

  const { studentId, assistantId } = parsed.data;

  const student = await selectSafeUserById(studentId, dbClient);
  if (!student || student.role !== "STUDENT") {
    throw new AdminActionError("الطالب غير موجود");
  }

  await assertActiveAssistant(assistantId, dbClient);

  const updated = await dbClient.orm.public.User.where({ id: studentId })
    .select("id", "name", "phone", "code", "role", "isActive", "assistantId", "createdAt")
    .updateFirst({ assistantId });

  if (!updated) {
    throw new AdminActionError("تعذر نقل الطالب");
  }

  return toSafeUserDto(updated);
}
