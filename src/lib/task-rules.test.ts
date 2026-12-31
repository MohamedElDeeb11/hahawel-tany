import { describe, expect, it } from "vitest";
import {
  isTaskOpen,
  isTaskOverdue,
  matchesFollowUpFilter,
  validateTransition,
  type TaskStatus,
} from "./task-rules";
import { formatCairoDateTime, parseCairoDateTimeToUtc } from "./time";

describe("task-rules transitions", () => {
  it("allows every valid transition from AGENTS.md", () => {
    expect(
      validateTransition({ from: null, to: "SENT", role: "ASSISTANT" }).ok,
    ).toBe(true);
    expect(
      validateTransition({ from: null, to: "SENT", role: "ADMIN" }).ok,
    ).toBe(true);
    expect(
      validateTransition({
        from: "SENT",
        to: "SUBMITTED",
        role: "STUDENT",
        hasNote: true,
      }).ok,
    ).toBe(true);
    expect(
      validateTransition({
        from: "REJECTED",
        to: "SUBMITTED",
        role: "STUDENT",
        hasFile: true,
      }).ok,
    ).toBe(true);
    expect(
      validateTransition({
        from: "SUBMITTED",
        to: "APPROVED",
        role: "ASSISTANT",
      }).ok,
    ).toBe(true);
    expect(
      validateTransition({
        from: "SUBMITTED",
        to: "APPROVED",
        role: "ADMIN",
      }).ok,
    ).toBe(true);
    expect(
      validateTransition({
        from: "SUBMITTED",
        to: "REJECTED",
        role: "ASSISTANT",
        reason: "الصورة غير واضحة",
      }).ok,
    ).toBe(true);

    for (const openStatus of ["SENT", "SUBMITTED", "REJECTED"] as const) {
      expect(
        validateTransition({
          from: openStatus,
          to: "CLOSED",
          role: "ASSISTANT",
          reason: "إغلاق",
        }).ok,
      ).toBe(true);
      expect(
        validateTransition({
          from: openStatus,
          to: "CLOSED",
          role: "ADMIN",
          reason: "إغلاق",
        }).ok,
      ).toBe(true);
    }
  });

  it("blocks forbidden transitions, wrong roles, and missing required fields", () => {
    // Student cannot create, approve, reject, or close
    expect(
      validateTransition({ from: null, to: "SENT", role: "STUDENT" }).ok,
    ).toBe(false);
    expect(
      validateTransition({ from: "SUBMITTED", to: "APPROVED", role: "STUDENT" })
        .ok,
    ).toBe(false);
    expect(
      validateTransition({
        from: "SUBMITTED",
        to: "REJECTED",
        role: "STUDENT",
        reason: "سبب",
      }).ok,
    ).toBe(false);
    expect(
      validateTransition({
        from: "SENT",
        to: "CLOSED",
        role: "STUDENT",
        reason: "سبب",
      }).ok,
    ).toBe(false);

    // Assistant/Admin cannot submit as student
    expect(
      validateTransition({
        from: "SENT",
        to: "SUBMITTED",
        role: "ASSISTANT",
        hasNote: true,
      }).ok,
    ).toBe(false);

    // Submission without note or file is rejected
    expect(
      validateTransition({
        from: "SENT",
        to: "SUBMITTED",
        role: "STUDENT",
        hasNote: false,
        hasFile: false,
      }).ok,
    ).toBe(false);

    // Reject & Close require a non-empty reason
    expect(
      validateTransition({
        from: "SUBMITTED",
        to: "REJECTED",
        role: "ASSISTANT",
        reason: "   ",
      }).ok,
    ).toBe(false);
    expect(
      validateTransition({
        from: "SENT",
        to: "CLOSED",
        role: "ADMIN",
        reason: "",
      }).ok,
    ).toBe(false);

    // Terminal states cannot transition anywhere
    const allStatuses: TaskStatus[] = [
      "SENT",
      "SUBMITTED",
      "APPROVED",
      "REJECTED",
      "CLOSED",
    ];
    for (const terminal of ["APPROVED", "CLOSED"] as const) {
      for (const target of allStatuses) {
        for (const role of ["ADMIN", "ASSISTANT", "STUDENT"] as const) {
          expect(
            validateTransition({
              from: terminal,
              to: target,
              role,
              reason: "سبب",
              hasNote: true,
            }).ok,
          ).toBe(false);
        }
      }
    }

    // Cannot approve directly from SENT
    expect(
      validateTransition({ from: "SENT", to: "APPROVED", role: "ASSISTANT" })
        .ok,
    ).toBe(false);
  });

  it("computes open and overdue flags dynamically", () => {
    expect(isTaskOpen("SENT")).toBe(true);
    expect(isTaskOpen("SUBMITTED")).toBe(true);
    expect(isTaskOpen("REJECTED")).toBe(true);
    expect(isTaskOpen("APPROVED")).toBe(false);
    expect(isTaskOpen("CLOSED")).toBe(false);

    const now = new Date("2026-06-01T12:00:00.000Z");
    const past = new Date("2026-06-01T11:00:00.000Z");
    const future = new Date("2026-06-01T13:00:00.000Z");

    expect(isTaskOverdue("SENT", past, now)).toBe(true);
    expect(isTaskOverdue("REJECTED", past, now)).toBe(true);
    expect(isTaskOverdue("SUBMITTED", past, now)).toBe(false);
    expect(isTaskOverdue("APPROVED", past, now)).toBe(false);
    expect(isTaskOverdue("CLOSED", past, now)).toBe(false);
    expect(isTaskOverdue("SENT", future, now)).toBe(false);
  });

  it("matches follow-up filters consistently with task-rules", () => {
    const now = new Date("2026-06-01T12:00:00.000Z");
    const past = new Date("2026-06-01T11:00:00.000Z");
    const future = new Date("2026-06-01T13:00:00.000Z");

    expect(matchesFollowUpFilter(null, "all", now)).toBe(true);
    expect(matchesFollowUpFilter(null, "no_task", now)).toBe(true);
    expect(matchesFollowUpFilter(null, "unsubmitted", now)).toBe(false);
    expect(matchesFollowUpFilter(null, "pending_review", now)).toBe(false);
    expect(matchesFollowUpFilter(null, "overdue", now)).toBe(false);

    const sentFuture = { status: "SENT" as const, dueAt: future };
    expect(matchesFollowUpFilter(sentFuture, "unsubmitted", now)).toBe(true);
    expect(matchesFollowUpFilter(sentFuture, "overdue", now)).toBe(false);
    expect(matchesFollowUpFilter(sentFuture, "pending_review", now)).toBe(false);

    const rejectedPast = { status: "REJECTED" as const, dueAt: past };
    expect(matchesFollowUpFilter(rejectedPast, "unsubmitted", now)).toBe(true);
    expect(matchesFollowUpFilter(rejectedPast, "overdue", now)).toBe(true);
    expect(matchesFollowUpFilter(rejectedPast, "no_task", now)).toBe(false);

    const submittedPast = { status: "SUBMITTED" as const, dueAt: past };
    expect(matchesFollowUpFilter(submittedPast, "pending_review", now)).toBe(true);
    expect(matchesFollowUpFilter(submittedPast, "unsubmitted", now)).toBe(false);
    expect(matchesFollowUpFilter(submittedPast, "overdue", now)).toBe(false);
  });
});

describe("Africa/Cairo DST-aware time conversion", () => {
  it("converts winter (UTC+2) and summer DST (UTC+3) Cairo times to UTC accurately", () => {
    // January 15, 2026 14:30 in Cairo (winter: UTC+2) => 12:30Z
    const winterUtc = parseCairoDateTimeToUtc("2026-01-15T14:30");
    expect(winterUtc.toISOString()).toBe("2026-01-15T12:30:00.000Z");

    // July 15, 2026 14:30 in Cairo (summer DST: UTC+3) => 11:30Z
    const summerUtc = parseCairoDateTimeToUtc("2026-07-15T14:30");
    expect(summerUtc.toISOString()).toBe("2026-07-15T11:30:00.000Z");

    expect(formatCairoDateTime(winterUtc)).toContain("٢٠٢٦");
    expect(formatCairoDateTime(summerUtc)).toContain("٢٠٢٦");
  });
});
