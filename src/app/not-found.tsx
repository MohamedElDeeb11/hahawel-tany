import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 px-4 py-8 text-center">
      <div className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm space-y-4">
        <p className="text-3xl font-bold text-[#800020]">404</p>
        <h1 className="text-lg font-bold text-zinc-900">الصفحة غير موجودة</h1>
        <p className="text-sm text-zinc-600">
          الرابط الذي تحاول الوصول إليه غير متاح أو تم نقله.
        </p>
        <Link
          href="/"
          className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#800020] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#660019]"
        >
          العودة للصفحة الرئيسية
        </Link>
      </div>
    </main>
  );
}
