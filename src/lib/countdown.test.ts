import { describe, expect, it } from "vitest";
import { computeCountdownDisplay, formatRemainingTime } from "./countdown";

describe("task countdown time calculations", () => {
  it("formats remaining seconds into readable HH:MM:SS and days when >= 1 day", () => {
    expect(formatRemainingTime(0)).toBe("00:00:00");
    expect(formatRemainingTime(65)).toBe("00:01:05");
    expect(formatRemainingTime(3661)).toBe("01:01:01");
    expect(formatRemainingTime(86400 + 3600 + 120 + 5)).toBe("1 ي 01:02:05");
  });

  it("counts down for SENT and REJECTED before dueAt using server time", () => {
    const serverNowMs = new Date("2027-01-02T12:00:00.000Z").getTime();
    const dueAt = new Date("2027-01-02T13:30:15.000Z");

    const sent = computeCountdownDisplay({
      status: "SENT",
      dueAt,
      nowMs: serverNowMs,
    });
    expect(sent).toEqual({
      state: "counting",
      remainingSeconds: 5415,
      label: "متبقي: 01:30:15",
    });

    const rejected = computeCountdownDisplay({
      status: "REJECTED",
      dueAt,
      nowMs: serverNowMs + 10_000,
    });
    expect(rejected).toEqual({
      state: "counting",
      remainingSeconds: 5405,
      label: "متبقي: 01:30:05",
    });
  });

  it("shows متأخر for SENT and REJECTED only after dueAt (via isTaskOverdue)", () => {
    const dueAt = new Date("2027-01-02T12:00:00.000Z");

    // Exactly at dueAt: not overdue yet
    expect(
      computeCountdownDisplay({
        status: "SENT",
        dueAt,
        nowMs: dueAt.getTime(),
      }).state,
    ).toBe("counting");

    // 1 second after dueAt: overdue
    expect(
      computeCountdownDisplay({
        status: "SENT",
        dueAt,
        nowMs: dueAt.getTime() + 1000,
      }),
    ).toEqual({ state: "overdue", label: "متأخر" });

    expect(
      computeCountdownDisplay({
        status: "REJECTED",
        dueAt,
        nowMs: dueAt.getTime() + 1000,
      }),
    ).toEqual({ state: "overdue", label: "متأخر" });
  });

  it("shows في انتظار المراجعة for SUBMITTED and none for terminal statuses", () => {
    const dueAt = new Date("2027-01-01T00:00:00.000Z");
    const nowMs = new Date("2027-01-02T12:00:00.000Z").getTime();

    expect(
      computeCountdownDisplay({
        status: "SUBMITTED",
        dueAt,
        nowMs,
      }),
    ).toEqual({ state: "pending_review", label: "في انتظار المراجعة" });

    expect(
      computeCountdownDisplay({
        status: "APPROVED",
        dueAt,
        nowMs,
      }),
    ).toEqual({ state: "none", label: "" });

    expect(
      computeCountdownDisplay({
        status: "CLOSED",
        dueAt,
        nowMs,
      }),
    ).toEqual({ state: "none", label: "" });
  });
});
