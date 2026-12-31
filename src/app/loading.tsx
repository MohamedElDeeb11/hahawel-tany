export default function Loading() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 bg-zinc-50 px-4 py-8">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#800020]/20 border-t-[#800020]" />
      <p className="text-sm font-medium text-zinc-600">جاري التحميل...</p>
    </main>
  );
}
