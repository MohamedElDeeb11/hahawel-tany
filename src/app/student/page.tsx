import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { logoutAction } from "@/lib/auth-actions";
import { getStudentDashboardData } from "@/lib/tasks";
import { getServerNowMs } from "@/lib/time";
import { StudentDashboard } from "./student-dashboard";

async function StudentContent() {
  const user = await requireUser(["STUDENT"]);
  const { openTask, historyTasks } = await getStudentDashboardData(user);
  const serverNowMs = getServerNowMs();

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-2xl flex-col gap-6 px-4 py-6">
      <header className="flex items-center justify-between rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm">
        <div>
          <p className="text-xs font-semibold text-[#800020]">صفحة الطالب</p>
          <h1 className="text-lg font-bold text-zinc-900">{user.name}</h1>
          <p className="text-xs text-zinc-500">الكود: {user.code}</p>
        </div>
        <form action={logoutAction}>
          <button
            type="submit"
            className="rounded-xl border border-[#800020] px-4 py-2 text-sm font-semibold text-[#800020] transition hover:bg-[#800020] hover:text-white"
          >
            خروج
          </button>
        </form>
      </header>

      <StudentDashboard
        openTask={openTask}
        historyTasks={historyTasks}
        serverNowMs={serverNowMs}
      />
    </main>
  );
}

export default function StudentPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center p-6 text-sm text-zinc-500">
          جاري التحميل...
        </main>
      }
    >
      <StudentContent />
    </Suspense>
  );
}
