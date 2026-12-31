import { describe, expect, it } from "vitest";
import {
  buildWhatsAppLink,
  getConfiguredAppUrl,
  normalizeEgyptianPhoneToWa,
} from "./whatsapp";

describe("WhatsApp Egyptian phone normalization and wa.me links", () => {
  it("normalizes valid Egyptian phone formats including Arabic numerals and spaces", () => {
    expect(normalizeEgyptianPhoneToWa("01012345678")).toEqual({
      ok: true,
      waPhone: "201012345678",
    });
    expect(normalizeEgyptianPhoneToWa("+201112345678")).toEqual({
      ok: true,
      waPhone: "201112345678",
    });
    expect(normalizeEgyptianPhoneToWa("00201212345678")).toEqual({
      ok: true,
      waPhone: "201212345678",
    });
    expect(normalizeEgyptianPhoneToWa("201512345678")).toEqual({
      ok: true,
      waPhone: "201512345678",
    });
    expect(normalizeEgyptianPhoneToWa("٠١٠١٢٣٤٥٦٧٨")).toEqual({
      ok: true,
      waPhone: "201012345678",
    });
    expect(normalizeEgyptianPhoneToWa("+20 10 1234-5678")).toEqual({
      ok: true,
      waPhone: "201012345678",
    });
  });

  it("rejects missing, short, non-Egyptian, or malformed phone numbers", () => {
    expect(normalizeEgyptianPhoneToWa(null).ok).toBe(false);
    expect(normalizeEgyptianPhoneToWa("").ok).toBe(false);
    expect(normalizeEgyptianPhoneToWa("0101234").ok).toBe(false);
    expect(normalizeEgyptianPhoneToWa("+966501234567").ok).toBe(false);
    expect(normalizeEgyptianPhoneToWa("01912345678").ok).toBe(false);
    expect(normalizeEgyptianPhoneToWa("010abc45678").ok).toBe(false);
  });

  it("rejects missing APP_URL without falling back to localhost", () => {
    expect(getConfiguredAppUrl(undefined).ok).toBe(false);
    expect(getConfiguredAppUrl("").ok).toBe(false);
    expect(getConfiguredAppUrl("not-a-url").ok).toBe(false);

    const linkMissingUrl = buildWhatsAppLink({
      phone: "01012345678",
      studentName: "أحمد",
      openTask: null,
      appUrl: "",
    });
    expect(linkMissingUrl.ok).toBe(false);
  });

  it("builds encoded Arabic wa.me URL with APP_URL and no password", () => {
    const res = buildWhatsAppLink({
      phone: "٠١٠ ١٢٣٤ ٥٦٧٨",
      studentName: "أحمد علي",
      openTask: {
        title: "واجب الجبر",
        status: "SENT",
        dueAt: new Date("2030-01-15T12:00:00.000Z"),
      },
      appUrl: "https://tasks.example.com/",
      now: new Date("2030-01-14T12:00:00.000Z"),
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.waPhone).toBe("201012345678");
      expect(res.href.startsWith("https://wa.me/201012345678?text=")).toBe(true);
      expect(res.message).toContain("https://tasks.example.com/student");
      expect(res.message).toContain("واجب الجبر");
      expect(res.message).not.toContain("password");
      expect(res.message).not.toContain("كلمة السر");
      const encodedPart = res.href.split("?text=")[1];
      expect(decodeURIComponent(encodedPart)).toBe(res.message);
    }
  });
});
