"use client";

import { useActionState } from "react";
import { loginAction, type LoginActionState } from "@/lib/auth-actions";

const initialState: LoginActionState = { error: null };

export function LoginForm() {
  const [state, formAction, isPending] = useActionState(loginAction, initialState);

  return (
    <form action={formAction} className="space-y-4">
      <div>
        <label htmlFor="code" className="mb-1.5 block text-sm font-medium text-zinc-800">
          الكود
        </label>
        <input
          id="code"
          name="code"
          type="text"
          autoComplete="username"
          required
          dir="ltr"
          placeholder="مثال: STD01"
          className="w-full rounded-xl border border-zinc-300 bg-white px-4 py-3 text-right text-base text-zinc-900 outline-none transition focus:border-[#800020] focus:ring-2 focus:ring-[#800020]/20"
        />
      </div>

      <div>
        <label
          htmlFor="password"
          className="mb-1.5 block text-sm font-medium text-zinc-800"
        >
          كلمة السر
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="w-full rounded-xl border border-zinc-300 bg-white px-4 py-3 text-base text-zinc-900 outline-none transition focus:border-[#800020] focus:ring-2 focus:ring-[#800020]/20"
        />
      </div>

      {state.error ? (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
        >
          {state.error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={isPending}
        className="min-h-[44px] w-full rounded-xl bg-[#800020] px-4 py-3 text-base font-semibold text-white transition hover:bg-[#660019] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isPending ? "جاري الدخول..." : "دخول"}
      </button>
    </form>
  );
}
