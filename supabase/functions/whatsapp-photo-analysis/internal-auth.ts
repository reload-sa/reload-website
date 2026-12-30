import { json } from "../_shared/http.ts";

export const INTERNAL_SECRET_HEADER = "x-reload-internal";
export const INTERNAL_SECRET_ENV = "INTERNAL_FUNCTION_SECRET";
export const INTERNAL_AUTH_PHASE_ENV = "INTERNAL_FUNCTION_AUTH_PHASE";
export const RATE_LIMIT_WINDOW_MS_ENV = "INTERNAL_FUNCTION_RATE_LIMIT_WINDOW_MS";
export const RATE_LIMIT_AUTH_MAX_ENV = "INTERNAL_FUNCTION_RATE_LIMIT_AUTH_MAX";
export const RATE_LIMIT_UNAUTH_MAX_ENV = "INTERNAL_FUNCTION_RATE_LIMIT_UNAUTH_MAX";

export type AuthPhase = 1 | 2;

export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const encoder = new TextEncoder();

export function resolveAuthPhase(rawValue?: string | null): { phase: AuthPhase; recognized: boolean } {
  const normalized = (rawValue ?? "").trim().toLowerCase();
  if (
    normalized === "" ||
    normalized === "1" ||
    normalized === "phase1" ||
    normalized === "phase_1" ||
    normalized === "log" ||
    normalized === "permissive"
  ) {
    return { phase: 1, recognized: true };
  }
  if (
    normalized === "2" ||
    normalized === "phase2" ||
    normalized === "phase_2" ||
    normalized === "enforce" ||
    normalized === "strict"
  ) {
    return { phase: 2, recognized: true };
  }
  return { phase: 2, recognized: false };
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw.trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * Constant-time string comparison using ephemeral-key HMAC-SHA256 digests so
 * neither string length nor matching prefix leaks via timing.
 */
export async function timingSafeEqualStrings(a: string, b: string): Promise<boolean> {
  if (!a || !b) return false;
  const key = await crypto.subtle.generateKey(
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const [macA, macB] = await Promise.all([
    crypto.subtle.sign("HMAC", key, encoder.encode(a)),
    crypto.subtle.sign("HMAC", key, encoder.encode(b)),
  ]);
  const bytesA = new Uint8Array(macA);
  const bytesB = new Uint8Array(macB);
  let diff = bytesA.byteLength ^ bytesB.byteLength;
  for (let i = 0; i < bytesA.byteLength; i += 1) {
    diff |= bytesA[i] ^ bytesB[i];
  }
  return diff === 0;
}

export function extractCallerKey(request: Request): string {
  const raw =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-real-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0] ??
    "";
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9.:_-]/g, "").slice(0, 64);
  return cleaned || "unknown";
}

/**
 * Best-effort in-memory fixed-window per-caller rate limiter for warm Deno
 * isolates. Keeps authenticated and unauthenticated buckets separate so
 * unauthenticated floods cannot starve legitimate pg_net dispatches.
 */
export class CallerRateLimiter {
  private readonly buckets = new Map<string, RateLimitBucket>();
  private readonly maxEntries: number;

  constructor(maxEntries = 1000) {
    this.maxEntries = maxEntries;
  }

  check(key: string, limit: number, windowMs: number, now = Date.now()): RateLimitDecision {
    if (this.buckets.size >= this.maxEntries) {
      for (const [entryKey, bucket] of this.buckets) {
        if (bucket.resetAt <= now) this.buckets.delete(entryKey);
      }
      if (this.buckets.size >= this.maxEntries) {
        const oldestKey = this.buckets.keys().next().value;
        if (oldestKey !== undefined) this.buckets.delete(oldestKey);
      }
    }

    const existing = this.buckets.get(key);
    if (!existing || existing.resetAt <= now) {
      this.buckets.set(key, { count: 1, resetAt: now + windowMs });
      return {
        allowed: true,
        remaining: Math.max(0, limit - 1),
        retryAfterSeconds: Math.max(1, Math.ceil(windowMs / 1000)),
      };
    }

    if (existing.count >= limit) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
      };
    }

    existing.count += 1;
    return {
      allowed: true,
      remaining: Math.max(0, limit - existing.count),
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  reset() {
    this.buckets.clear();
  }
}

export interface InternalAuthOptions {
  functionName: string;
  getEnv?: (name: string) => string | undefined;
  rateLimiter?: CallerRateLimiter;
  now?: () => number;
  log?: (level: "info" | "warn", payload: Record<string, unknown>) => void;
}

const defaultRateLimiter = new CallerRateLimiter();

function defaultLog(level: "info" | "warn", payload: Record<string, unknown>) {
  const serialized = JSON.stringify(payload);
  if (level === "warn") console.warn(serialized);
  else console.info(serialized);
}

/**
 * Validates internal database-trigger callers via x-reload-internal.
 *
 * Phase 1 (INTERNAL_FUNCTION_AUTH_PHASE=1 or unset):
 *   - Missing header: logs warning and accepts (allows zero-downtime rollout).
 *   - Valid header: logs verification info and accepts.
 *   - Invalid (wrong) header: rejects 401 so Vault/env mismatches surface immediately.
 *
 * Phase 2 (INTERNAL_FUNCTION_AUTH_PHASE=2 or "enforce"):
 *   - Missing header, invalid header, or unconfigured INTERNAL_FUNCTION_SECRET:
 *     rejects 401 (fail closed).
 */
export async function guardInternalRequest(
  request: Request,
  options: InternalAuthOptions,
): Promise<Response | null> {
  const getEnv = options.getEnv ?? ((name) => Deno.env.get(name));
  const limiter = options.rateLimiter ?? defaultRateLimiter;
  const now = (options.now ?? Date.now)();
  const log = options.log ?? defaultLog;

  const { phase, recognized } = resolveAuthPhase(getEnv(INTERNAL_AUTH_PHASE_ENV));
  const caller = extractCallerKey(request);
  const windowMs = parsePositiveInt(getEnv(RATE_LIMIT_WINDOW_MS_ENV), 60_000);
  const authMax = parsePositiveInt(getEnv(RATE_LIMIT_AUTH_MAX_ENV), 120);
  const unauthMax = parsePositiveInt(getEnv(RATE_LIMIT_UNAUTH_MAX_ENV), 20);
  const expectedSecret = (getEnv(INTERNAL_SECRET_ENV) ?? "").trim();
  const providedSecret = (request.headers.get(INTERNAL_SECRET_HEADER) ?? "").trim();

  if (!recognized) {
    log("warn", {
      event: "internal_auth_unknown_phase",
      fn: options.functionName,
      phase,
      caller,
    });
  }

  if (!providedSecret) {
    const rate = limiter.check(`unauth:${caller}`, unauthMax, windowMs, now);
    if (!rate.allowed) {
      log("warn", {
        event: "internal_auth_rate_limited",
        fn: options.functionName,
        phase,
        bucket: "unauth",
        caller,
      });
      return json(
        { error: "rate_limited" },
        429,
        { "Retry-After": String(rate.retryAfterSeconds) },
      );
    }

    if (phase === 1) {
      log("warn", {
        event: "internal_auth_missing_secret",
        fn: options.functionName,
        phase: 1,
        configured: Boolean(expectedSecret),
        caller,
      });
      return null;
    }

    log("warn", {
      event: "internal_auth_rejected",
      fn: options.functionName,
      phase: 2,
      reason: expectedSecret ? "missing_secret" : "secret_unconfigured",
      caller,
    });
    return json({ error: "unauthorized" }, 401);
  }

  if (!expectedSecret) {
    const rate = limiter.check(`unauth:${caller}`, unauthMax, windowMs, now);
    if (!rate.allowed) {
      log("warn", {
        event: "internal_auth_rate_limited",
        fn: options.functionName,
        phase,
        bucket: "unauth",
        caller,
      });
      return json(
        { error: "rate_limited" },
        429,
        { "Retry-After": String(rate.retryAfterSeconds) },
      );
    }

    if (phase === 1) {
      log("warn", {
        event: "internal_auth_env_unconfigured",
        fn: options.functionName,
        phase: 1,
        caller,
      });
      return null;
    }

    log("warn", {
      event: "internal_auth_rejected",
      fn: options.functionName,
      phase: 2,
      reason: "secret_unconfigured",
      caller,
    });
    return json({ error: "unauthorized" }, 401);
  }

  const matched = await timingSafeEqualStrings(providedSecret, expectedSecret);
  if (!matched) {
    const rate = limiter.check(`unauth:${caller}`, unauthMax, windowMs, now);
    if (!rate.allowed) {
      log("warn", {
        event: "internal_auth_rate_limited",
        fn: options.functionName,
        phase,
        bucket: "unauth",
        caller,
      });
      return json(
        { error: "rate_limited" },
        429,
        { "Retry-After": String(rate.retryAfterSeconds) },
      );
    }

    log("warn", {
      event: "internal_auth_rejected",
      fn: options.functionName,
      phase,
      reason: "invalid_secret",
      caller,
    });
    return json({ error: "unauthorized" }, 401);
  }

  const rate = limiter.check(`auth:${caller}`, authMax, windowMs, now);
  if (!rate.allowed) {
    log("warn", {
      event: "internal_auth_rate_limited",
      fn: options.functionName,
      phase,
      bucket: "auth",
      caller,
    });
    return json(
      { error: "rate_limited" },
      429,
      { "Retry-After": String(rate.retryAfterSeconds) },
    );
  }

  if (phase === 1) {
    log("info", {
      event: "internal_auth_verified",
      fn: options.functionName,
      phase: 1,
      caller,
    });
  }
  return null;
}
