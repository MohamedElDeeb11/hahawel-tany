const MAX_FAILED_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;
const BLOCK_MS = 15 * 60 * 1000;

interface AttemptRecord {
  count: number;
  firstAttemptAt: number;
  blockedUntil: number | null;
}

// Note: In-memory store resets on server restart; revisit for Phase 7 production review.
const attemptsByCode = new Map<string, AttemptRecord>();

function normalizeCode(code: string): string {
  return code.trim().toUpperCase();
}

export function checkLoginRateLimit(
  code: string,
  now = Date.now(),
): { allowed: boolean; retryAfterSeconds?: number } {
  const key = normalizeCode(code);
  if (!key) {
    return { allowed: true };
  }

  const record = attemptsByCode.get(key);
  if (!record) {
    return { allowed: true };
  }

  if (record.blockedUntil !== null) {
    if (now < record.blockedUntil) {
      return {
        allowed: false,
        retryAfterSeconds: Math.ceil((record.blockedUntil - now) / 1000),
      };
    }
    attemptsByCode.delete(key);
    return { allowed: true };
  }

  if (now - record.firstAttemptAt > WINDOW_MS) {
    attemptsByCode.delete(key);
    return { allowed: true };
  }

  return { allowed: true };
}

export function recordFailedLoginAttempt(code: string, now = Date.now()): void {
  const key = normalizeCode(code);
  if (!key) {
    return;
  }

  const existing = attemptsByCode.get(key);
  if (!existing || now - existing.firstAttemptAt > WINDOW_MS) {
    attemptsByCode.set(key, {
      count: 1,
      firstAttemptAt: now,
      blockedUntil: null,
    });
    return;
  }

  const nextCount = existing.count + 1;
  attemptsByCode.set(key, {
    count: nextCount,
    firstAttemptAt: existing.firstAttemptAt,
    blockedUntil: nextCount >= MAX_FAILED_ATTEMPTS ? now + BLOCK_MS : null,
  });
}

export function resetLoginRateLimit(code: string): void {
  const key = normalizeCode(code);
  if (key) {
    attemptsByCode.delete(key);
  }
}

export function clearAllRateLimits(): void {
  attemptsByCode.clear();
}
