import { isTaskOverdue, type TaskStatus } from "./task-rules";
import { formatCairoDateTime } from "./time";

const ARABIC_INDIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const EXTENDED_ARABIC_INDIC_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

function toAsciiDigits(input: string): string {
  let out = "";
  for (const ch of input) {
    const idx1 = ARABIC_INDIC_DIGITS.indexOf(ch);
    if (idx1 !== -1) {
      out += String(idx1);
      continue;
    }
    const idx2 = EXTENDED_ARABIC_INDIC_DIGITS.indexOf(ch);
    if (idx2 !== -1) {
      out += String(idx2);
      continue;
    }
    out += ch;
  }
  return out;
}

export type PhoneNormalizeResult =
  | { ok: true; waPhone: string }
  | { ok: false; reason: string };

/**
 * Normalizes Egyptian mobile numbers (01..., +201..., 00201..., 201..., Arabic numerals, spaces)
 * into WhatsApp format "201XXXXXXXXX" (12 digits).
 */
export function normalizeEgyptianPhoneToWa(
  rawPhone: string | null | undefined,
): PhoneNormalizeResult {
  if (!rawPhone || rawPhone.trim().length === 0) {
    return { ok: false, reason: "لا يوجد رقم هاتف مسجل للطالب" };
  }

  const ascii = toAsciiDigits(rawPhone).trim();
  const hasPlus = ascii.startsWith("+");
  const digits = ascii.replace(/[\s\-().+]/g, "");

  if (!/^\d+$/.test(digits)) {
    return { ok: false, reason: "رقم الهاتف يحتوي على رموز غير صالحة" };
  }

  if (hasPlus && !digits.startsWith("20")) {
    return { ok: false, reason: "رقم الهاتف ليس رقمًا مصريًا صالحًا" };
  }

  let normalized = digits;
  if (normalized.startsWith("0020")) {
    normalized = normalized.slice(2); // -> 20...
  } else if (normalized.startsWith("01")) {
    normalized = `2${normalized}`; // -> 201...
  }

  if (!/^201[0125]\d{8}$/.test(normalized)) {
    return {
      ok: false,
      reason: "رقم الهاتف غير صالح أو ناقص (يجب أن يكون رقم موبايل مصري صحيح)",
    };
  }

  return { ok: true, waPhone: normalized };
}

export function getConfiguredAppUrl(
  rawAppUrl: string | undefined = process.env.APP_URL,
): { ok: true; url: string } | { ok: false; reason: string } {
  const trimmed = rawAppUrl?.trim();
  if (!trimmed) {
    return {
      ok: false,
      reason: "رابط الموقع (APP_URL) غير مضبوط في إعدادات السيرفر",
    };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return { ok: false, reason: "رابط الموقع (APP_URL) غير صالح" };
    }
    return { ok: true, url: trimmed.replace(/\/+$/, "") };
  } catch {
    return { ok: false, reason: "رابط الموقع (APP_URL) غير صالح" };
  }
}

export function buildWhatsAppMessage(params: {
  studentName: string;
  appUrl: string;
  openTask: {
    title: string;
    status: TaskStatus;
    dueAt: Date;
  } | null;
  now?: Date;
}): string {
  const { studentName, appUrl, openTask, now = new Date() } = params;
  const studentPortalUrl = `${appUrl}/student`;

  if (!openTask) {
    return `مرحبًا ${studentName}، يمكنك متابعة مهامك على منصة هحاول تاني عبر الرابط:\n${studentPortalUrl}`;
  }

  const dueText = formatCairoDateTime(openTask.dueAt);
  const overdue = isTaskOverdue(openTask.status, openTask.dueAt, now);

  if (openTask.status === "REJECTED") {
    return `مرحبًا ${studentName}، تم رفض تسليم مهمتك "${openTask.title}"${
      overdue ? " (متأخرة)" : ""
    }. يرجى مراجعة الملاحظات وإعادة التسليم قبل ${dueText} عبر الرابط:\n${studentPortalUrl}`;
  }

  if (openTask.status === "SUBMITTED") {
    return `مرحبًا ${studentName}، تم استلام تسليمك لمهمة "${openTask.title}" وهو قيد المراجعة الآن. لمتابعة الحالة:\n${studentPortalUrl}`;
  }

  if (overdue) {
    return `مرحبًا ${studentName}، تذكير بمهمتك المتأخرة "${openTask.title}" (كان موعدها ${dueText}). يرجى التسليم عبر الرابط:\n${studentPortalUrl}`;
  }

  return `مرحبًا ${studentName}، لديك مهمة "${openTask.title}" وموعد تسليمها ${dueText}. للتفاصيل والتسليم:\n${studentPortalUrl}`;
}

export function buildWhatsAppLink(params: {
  phone: string | null | undefined;
  studentName: string;
  openTask: {
    title: string;
    status: TaskStatus;
    dueAt: Date;
  } | null;
  appUrl?: string | undefined;
  now?: Date;
}):
  | { ok: true; href: string; waPhone: string; message: string }
  | { ok: false; reason: string } {
  const appUrlRes = getConfiguredAppUrl(params.appUrl);
  if (!appUrlRes.ok) {
    return appUrlRes;
  }

  const phoneRes = normalizeEgyptianPhoneToWa(params.phone);
  if (!phoneRes.ok) {
    return phoneRes;
  }

  const message = buildWhatsAppMessage({
    studentName: params.studentName,
    appUrl: appUrlRes.url,
    openTask: params.openTask,
    now: params.now,
  });

  const href = `https://wa.me/${phoneRes.waPhone}?text=${encodeURIComponent(
    message,
  )}`;

  return { ok: true, href, waPhone: phoneRes.waPhone, message };
}
