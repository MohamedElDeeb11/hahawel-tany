import { isTaskOverdue, type TaskStatus } from "./task-rules";

export type CountdownDisplay =
  | { state: "counting"; remainingSeconds: number; label: string }
  | { state: "overdue"; label: "متأخر" }
  | { state: "pending_review"; label: "في انتظار المراجعة" }
  | { state: "none"; label: "" };

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function formatRemainingTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const days = Math.floor(safe / 86400);
  const hours = Math.floor((safe % 86400) / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;

  const hms = `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;
  if (days > 0) {
    return `${days} ي ${hms}`;
  }
  return hms;
}

export function computeCountdownDisplay(params: {
  status: TaskStatus;
  dueAt: Date | string;
  nowMs: number;
}): CountdownDisplay {
  const { status, dueAt, nowMs } = params;

  if (status === "SUBMITTED") {
    return { state: "pending_review", label: "في انتظار المراجعة" };
  }

  if (status !== "SENT" && status !== "REJECTED") {
    return { state: "none", label: "" };
  }

  const dueDate = dueAt instanceof Date ? dueAt : new Date(dueAt);
  const nowDate = new Date(nowMs);

  if (isTaskOverdue(status, dueDate, nowDate)) {
    return { state: "overdue", label: "متأخر" };
  }

  const remainingSeconds = Math.max(
    0,
    Math.floor((dueDate.getTime() - nowMs) / 1000),
  );

  return {
    state: "counting",
    remainingSeconds,
    label: `متبقي: ${formatRemainingTime(remainingSeconds)}`,
  };
}
