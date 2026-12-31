import type { Role } from "./auth";

export type TaskStatus = "SENT" | "SUBMITTED" | "APPROVED" | "REJECTED" | "CLOSED";

export type FollowUpFilter =
  | "all"
  | "unsubmitted"
  | "pending_review"
  | "overdue"
  | "no_task";

export const FOLLOW_UP_FILTERS: readonly {
  key: FollowUpFilter;
  label: string;
}[] = [
  { key: "all", label: "الكل" },
  { key: "unsubmitted", label: "لم يسلم" },
  { key: "pending_review", label: "ينتظر المراجعة" },
  { key: "overdue", label: "متأخر" },
  { key: "no_task", label: "بدون مهمة" },
];

export const OPEN_TASK_STATUSES: readonly TaskStatus[] = [
  "SENT",
  "SUBMITTED",
  "REJECTED",
];

export interface TaskTransitionRule {
  from: TaskStatus | null;
  to: TaskStatus;
  allowedRoles: readonly Role[];
  requiresReason: boolean;
  requiresSubmissionContent: boolean;
}

export const TASK_TRANSITIONS: readonly TaskTransitionRule[] = [
  {
    from: null,
    to: "SENT",
    allowedRoles: ["ASSISTANT", "ADMIN"],
    requiresReason: false,
    requiresSubmissionContent: false,
  },
  {
    from: "SENT",
    to: "SUBMITTED",
    allowedRoles: ["STUDENT"],
    requiresReason: false,
    requiresSubmissionContent: true,
  },
  {
    from: "REJECTED",
    to: "SUBMITTED",
    allowedRoles: ["STUDENT"],
    requiresReason: false,
    requiresSubmissionContent: true,
  },
  {
    from: "SUBMITTED",
    to: "APPROVED",
    allowedRoles: ["ASSISTANT", "ADMIN"],
    requiresReason: false,
    requiresSubmissionContent: false,
  },
  {
    from: "SUBMITTED",
    to: "REJECTED",
    allowedRoles: ["ASSISTANT", "ADMIN"],
    requiresReason: true,
    requiresSubmissionContent: false,
  },
  {
    from: "SENT",
    to: "CLOSED",
    allowedRoles: ["ASSISTANT", "ADMIN"],
    requiresReason: true,
    requiresSubmissionContent: false,
  },
  {
    from: "SUBMITTED",
    to: "CLOSED",
    allowedRoles: ["ASSISTANT", "ADMIN"],
    requiresReason: true,
    requiresSubmissionContent: false,
  },
  {
    from: "REJECTED",
    to: "CLOSED",
    allowedRoles: ["ASSISTANT", "ADMIN"],
    requiresReason: true,
    requiresSubmissionContent: false,
  },
];

export function isTaskOpen(status: TaskStatus): boolean {
  return OPEN_TASK_STATUSES.includes(status);
}

export function isTaskOverdue(
  status: TaskStatus,
  dueAt: Date,
  now = new Date(),
): boolean {
  if (status !== "SENT" && status !== "REJECTED") {
    return false;
  }
  return dueAt.getTime() < now.getTime();
}

export function matchesFollowUpFilter(
  openTask: { status: TaskStatus; dueAt: Date } | null,
  filter: FollowUpFilter,
  now = new Date(),
): boolean {
  switch (filter) {
    case "all":
      return true;
    case "no_task":
      return openTask === null;
    case "unsubmitted":
      return (
        openTask !== null &&
        (openTask.status === "SENT" || openTask.status === "REJECTED")
      );
    case "pending_review":
      return openTask !== null && openTask.status === "SUBMITTED";
    case "overdue":
      return (
        openTask !== null &&
        isTaskOverdue(openTask.status, openTask.dueAt, now)
      );
  }
}

export function findTransitionRule(
  from: TaskStatus | null,
  to: TaskStatus,
  role: Role,
): TaskTransitionRule | null {
  return (
    TASK_TRANSITIONS.find(
      (rule) =>
        rule.from === from &&
        rule.to === to &&
        rule.allowedRoles.includes(role),
    ) ?? null
  );
}

export function validateTransition(params: {
  from: TaskStatus | null;
  to: TaskStatus;
  role: Role;
  reason?: string | null;
  hasNote?: boolean;
  hasFile?: boolean;
}): { ok: true; rule: TaskTransitionRule } | { ok: false; message: string } {
  const rule = findTransitionRule(params.from, params.to, params.role);
  if (!rule) {
    return {
      ok: false,
      message: "هذا الانتقال غير مسموح به لحالة المهمة أو لصلاحيتك الحالية",
    };
  }

  if (rule.requiresReason && (!params.reason || params.reason.trim().length === 0)) {
    return {
      ok: false,
      message: "يجب كتابة السبب لإتمام هذا الإجراء",
    };
  }

  if (rule.requiresSubmissionContent && !params.hasNote && !params.hasFile) {
    return {
      ok: false,
      message: "يجب إرفاق صورة أو كتابة ملاحظة للتسليم",
    };
  }

  return { ok: true, rule };
}
