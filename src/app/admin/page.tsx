import { Suspense } from "react";
import { listAdminUsers } from "@/lib/admin-users";
import { requireUser } from "@/lib/auth";
import { logoutAction } from "@/lib/auth-actions";
import { listStudentsWithTasksForStaff } from "@/lib/tasks";
import { getDefaultDueAtCairoInput, getServerNowMs } from "@/lib/time";
import { StaffTasksBoard } from "../assistant/staff-tasks-board";
import { AdminDashboard } from "./admin-dashboard";

interface AdminPageProps {
  searchParams: Promise<{ q?: string }>;
}

async function AdminContent({ searchParams }: AdminPageProps) {
  const user = await requireUser(["ADMIN"]);
  const resolvedSearch = await searchParams;
  const query = typeof resolvedSearch.q === "string" ? resolvedSearch.q : "";
  const { users, activeAssistants, orphanedStudents } = await listAdminUsers(
    user,
    query,
  );
  const studentTasks = await listStudentsWithTasksForStaff(user);
  const defaultDueAtCairo = getDefaultDueAtCairoInput();
  const serverNowMs = getServerNowMs();

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl flex-col gap-6 px-4 py-6">
      <header className="flex items-center justify-between rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm">
        <div>
          <p className="text-xs font-semibold text-[#800020]">لوحة الأدمن</p>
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

      <AdminDashboard
        currentAdminId={user.id}
        initialQuery={query}
        users={users}
        activeAssistants={activeAssistants}
        orphanedStudents={orphanedStudents}
      />

      <section className="space-y-4 border-t border-zinc-200 pt-6">
        <h2 className="text-lg font-bold text-[#800020]">متابعة مهام الطلاب</h2>
        <StaffTasksBoard
          students={studentTasks}
          defaultDueAtCairo={defaultDueAtCairo}
          serverNowMs={serverNowMs}
          appUrl={process.env.APP_URL}
        />
      </section>
    </main>
  );
}

export default function AdminPage(props: AdminPageProps) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center p-6 text-sm text-zinc-500">
          جاري التحميل...
        </main>
      }
    >
      <AdminContent searchParams={props.searchParams} />
    </Suspense>
  );
}
