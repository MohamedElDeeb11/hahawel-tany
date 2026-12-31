"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  SESSION_COOKIE_NAME,
  authenticateWithCredentials,
  createSessionForUser,
  getRoleHomePath,
  revokeSessionByToken,
} from "./auth";

const loginSchema = z.object({
  code: z.string().trim().min(1, "أدخل الكود"),
  password: z.string().min(1, "أدخل كلمة السر"),
});

export interface LoginActionState {
  error: string | null;
}

export async function loginAction(
  _prevState: LoginActionState,
  formData: FormData,
): Promise<LoginActionState> {
  const parsed = loginSchema.safeParse({
    code: formData.get("code"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return { error: "أدخل الكود وكلمة السر" };
  }

  const result = await authenticateWithCredentials(
    parsed.data.code,
    parsed.data.password,
  );

  if (!result.ok) {
    if (result.reason === "rate_limited") {
      return {
        error: "تم تجاوز عدد المحاولات المسموح بها، حاول مرة أخرى بعد قليل",
      };
    }
    return { error: "بيانات الدخول غير صحيحة" };
  }

  const { token, expiresAt } = await createSessionForUser(result.user.id);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
    secure: process.env.NODE_ENV === "production",
  });

  redirect(getRoleHomePath(result.user.role));
}

export async function logoutAction(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (token) {
    await revokeSessionByToken(token);
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
  redirect("/login");
}
