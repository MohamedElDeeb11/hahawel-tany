"use client";

import Link from "next/link";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 px-4 py-8 text-center">
      <div className="w-full max-w-sm rounded-2xl border border-red-200 bg-white p-6 shadow-sm space-y-4">
        <h1 className="text-lg font-bold text-[#800020]">حدث خطأ غير متوقع</h1>
        <p className="text-sm text-zinc-600">
          نعتذر عن هذا الخلل، يمكنك المحاولة مرة أخرى الآن.
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={() => reset()}
            className="min-h-[44px] flex-1 rounded-xl bg-[#800020] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#660019]"
          >
            إعادة المحاولة
          </button>
          <Link
            href="/"
            className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl border border-zinc-300 px-4 py-2.5 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50"
          >
            الصفحة الرئيسية
          </Link>
        </div>
      </div>
    </main>
  );
}
