import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser, getRoleHomePath } from "@/lib/auth";
import { LoginForm } from "./login-form";

async function RedirectIfAuthenticated() {
  const user = await getCurrentUser();
  if (user) {
    redirect(getRoleHomePath(user.role));
  }
  return null;
}

export default function LoginPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 px-4 py-8">
      <Suspense fallback={null}>
        <RedirectIfAuthenticated />
      </Suspense>

      <div className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#800020] text-lg font-bold text-white">
            هـ
          </div>
          <h1 className="text-2xl font-bold text-[#800020]">هحاول تاني</h1>
          <p className="mt-1 text-sm text-zinc-600">سجل دخولك بالكود وكلمة السر</p>
        </div>

        <LoginForm />
      </div>
    </main>
  );
}
