import "dotenv/config";
import bcrypt from "bcrypt";
import { db } from "./db.ts";

async function ensureUser(input: {
  name: string;
  phone: string | null;
  code: string;
  passwordHash: string;
  role: "ADMIN" | "ASSISTANT" | "STUDENT";
  assistantId?: number | null;
}) {
  const existing = await db.orm.public.User.where({ code: input.code }).first();
  if (existing) {
    return existing;
  }
  return db.orm.public.User.create({
    name: input.name,
    phone: input.phone,
    code: input.code,
    passwordHash: input.passwordHash,
    role: input.role,
    isActive: true,
    assistantId: input.assistantId ?? null,
  });
}

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to run seed in production environment.");
  }

  const seedPassword = process.env.SEED_PASSWORD?.trim();
  if (!seedPassword) {
    throw new Error("SEED_PASSWORD is required to run seed.");
  }

  const passwordHash = await bcrypt.hash(seedPassword, 10);

  await ensureUser({
    name: "مدير النظام (تجريبي)",
    phone: "01000000001",
    code: "ADMIN01",
    passwordHash,
    role: "ADMIN",
  });

  const assistant1 = await ensureUser({
    name: "أ. سارة أحمد (تجريبي)",
    phone: "01000000011",
    code: "AST01",
    passwordHash,
    role: "ASSISTANT",
  });

  const assistant2 = await ensureUser({
    name: "أ. محمد علي (تجريبي)",
    phone: "01000000012",
    code: "AST02",
    passwordHash,
    role: "ASSISTANT",
  });

  const students = [
    { name: "طالب 1 (تجريبي)", phone: "01100000001", code: "STD01", assistantId: assistant1.id },
    { name: "طالب 2 (تجريبي)", phone: "01100000002", code: "STD02", assistantId: assistant1.id },
    { name: "طالب 3 (تجريبي)", phone: "01100000003", code: "STD03", assistantId: assistant1.id },
    { name: "طالب 4 (تجريبي)", phone: "01100000004", code: "STD04", assistantId: assistant2.id },
    { name: "طالب 5 (تجريبي)", phone: "01100000005", code: "STD05", assistantId: assistant2.id },
    { name: "طالب 6 (تجريبي)", phone: "01100000006", code: "STD06", assistantId: assistant2.id },
  ];

  for (const student of students) {
    await ensureUser({
      name: student.name,
      phone: student.phone,
      code: student.code,
      passwordHash,
      role: "STUDENT",
      assistantId: student.assistantId,
    });
  }

  const allUsers = await db.orm.public.User.select("id", "code", "role").all();
  console.log(`Seed complete. Total users in DB: ${allUsers.length}`);
}

main()
  .catch((err) => {
    console.error("Seed failed:", err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.close();
  });
