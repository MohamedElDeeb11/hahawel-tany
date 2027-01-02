export const CAIRO_TIMEZONE = "Africa/Cairo";

function getCairoParts(date: Date): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: CAIRO_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });

  const parts = formatter.formatToParts(date);
  const map = new Map<string, number>();
  for (const part of parts) {
    if (part.type !== "literal") {
      map.set(part.type, Number(part.value));
    }
  }

  return {
    year: map.get("year")!,
    month: map.get("month")!,
    day: map.get("day")!,
    hour: map.get("hour")!,
    minute: map.get("minute")!,
    second: map.get("second")!,
  };
}

/**
 * Converts a local datetime string ("YYYY-MM-DDTHH:mm") interpreted in Africa/Cairo
 * into a UTC Date, respecting Egypt DST automatically with no hardcoded offset.
 */
export function parseCairoDateTimeToUtc(localDateTime: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(
    localDateTime.trim(),
  );
  if (!match) {
    throw new Error("صيغة التاريخ والوقت غير صالحة");
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = match[6] ? Number(match[6]) : 0;

  const targetAsUtcMs = Date.UTC(year, month - 1, day, hour, minute, second, 0);

  // Two-step fixed-point refinement using Intl Africa/Cairo wall-clock parts
  let guessMs = targetAsUtcMs;
  for (let i = 0; i < 3; i++) {
    const cairoParts = getCairoParts(new Date(guessMs));
    const cairoAsUtcMs = Date.UTC(
      cairoParts.year,
      cairoParts.month - 1,
      cairoParts.day,
      cairoParts.hour,
      cairoParts.minute,
      cairoParts.second,
      0,
    );
    const diffMs = targetAsUtcMs - cairoAsUtcMs;
    if (diffMs === 0) {
      break;
    }
    guessMs += diffMs;
  }

  return new Date(guessMs);
}

export function formatCairoDateTime(date: Date): string {
  return new Intl.DateTimeFormat("ar-EG", {
    timeZone: CAIRO_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

export function toCairoDateTimeInputValue(date: Date): string {
  const p = getCairoParts(date);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

export function getDefaultDueAtCairoInput(): string {
  return toCairoDateTimeInputValue(new Date(Date.now() + 24 * 60 * 60 * 1000));
}

export function getServerNowMs(): number {
  return Date.now();
}
