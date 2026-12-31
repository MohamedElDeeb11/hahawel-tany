import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser, getRoleHomePath } from "@/lib/auth";

async function HomeRedirect(): Promise<React.ReactNode> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  redirect(getRoleHomePath(user.role));
  return null;
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center p-6 text-sm text-zinc-500">
          جاري التحميل...
        </main>
      }
    >
      <HomeRedirect />
    </Suspense>
  );
}
