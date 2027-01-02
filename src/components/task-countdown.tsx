"use client";

import { useEffect, useState } from "react";
import { computeCountdownDisplay } from "@/lib/countdown";
import type { TaskStatus } from "@/lib/task-rules";

interface TaskCountdownProps {
  status: TaskStatus;
  createdAt: Date | string;
  dueAt: Date | string;
  serverNowMs: number;
}

export function TaskCountdown({
  status,
  dueAt,
  serverNowMs,
}: TaskCountdownProps) {
  // Keep initial render identical on SSR and client hydration (elapsed = 0),
  // then advance locally every second relative to serverNowMs.
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    if (status !== "SENT" && status !== "REJECTED") {
      return;
    }

    const mountedAt = Date.now();
    const intervalId = setInterval(() => {
      setElapsedMs(Date.now() - mountedAt);
    }, 1000);

    return () => clearInterval(intervalId);
  }, [status, serverNowMs, dueAt]);

  const currentServerMs = serverNowMs + elapsedMs;
  const display = computeCountdownDisplay({
    status,
    dueAt,
    nowMs: currentServerMs,
  });

  if (display.state === "none") {
    return null;
  }

  if (display.state === "pending_review") {
    return (
      <span className="inline-flex items-center rounded-full bg-purple-100 px-2.5 py-0.5 text-xs font-semibold text-purple-800">
        {display.label}
      </span>
    );
  }

  if (display.state === "overdue") {
    return (
      <span className="inline-flex items-center rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-700">
        {display.label}
      </span>
    );
  }

  return (
    <span
      dir="ltr"
      className="inline-flex items-center rounded-full bg-zinc-100 px-2.5 py-0.5 font-mono text-xs font-semibold text-[#800020]"
    >
      {display.label}
    </span>
  );
}
