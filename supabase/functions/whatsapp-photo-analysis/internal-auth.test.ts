import {
  CallerRateLimiter,
  guardInternalRequest,
  INTERNAL_AUTH_PHASE_ENV,
  INTERNAL_SECRET_ENV,
  INTERNAL_SECRET_HEADER,
  RATE_LIMIT_UNAUTH_MAX_ENV,
  RATE_LIMIT_WINDOW_MS_ENV,
} from "./internal-auth.ts";

function assert(condition: unknown, message = "Assertion failed"): asserts condition {
  if (!condition) throw new Error(message);
}

function makeEnv(values: Record<string, string | undefined>) {
  return (name: string) => values[name];
}

function makeRequest(headers: Record<string, string> = {}) {
  return new Request("https://example.invalid/functions/v1/whatsapp-photo-analysis", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify({ evidenceId: "00000000-0000-0000-0000-000000000002" }),
  });
}

Deno.test("whatsapp-photo-analysis phase 1 allows missing secret with log, phase 2 rejects with 401", async () => {
  const logs: Array<Record<string, unknown>> = [];
  const p1 = await guardInternalRequest(makeRequest({ "cf-connecting-ip": "198.51.100.7" }), {
    functionName: "whatsapp-photo-analysis",
    getEnv: makeEnv({ [INTERNAL_SECRET_ENV]: "photo-secret", [INTERNAL_AUTH_PHASE_ENV]: "1" }),
    rateLimiter: new CallerRateLimiter(),
    log: (_level, payload) => logs.push(payload),
  });
  assert(p1 === null);
  assert(logs[0]?.event === "internal_auth_missing_secret");
  assert(logs[0]?.fn === "whatsapp-photo-analysis");

  const p2Missing = await guardInternalRequest(makeRequest(), {
    functionName: "whatsapp-photo-analysis",
    getEnv: makeEnv({ [INTERNAL_SECRET_ENV]: "photo-secret", [INTERNAL_AUTH_PHASE_ENV]: "2" }),
    rateLimiter: new CallerRateLimiter(),
    log: () => {},
  });
  assert(p2Missing !== null && p2Missing.status === 401);

  const p2Valid = await guardInternalRequest(
    makeRequest({ [INTERNAL_SECRET_HEADER]: "photo-secret" }),
    {
      functionName: "whatsapp-photo-analysis",
      getEnv: makeEnv({ [INTERNAL_SECRET_ENV]: "photo-secret", [INTERNAL_AUTH_PHASE_ENV]: "2" }),
      rateLimiter: new CallerRateLimiter(),
      log: () => {},
    },
  );
  assert(p2Valid === null);
});

Deno.test("whatsapp-photo-analysis rate limits unauthenticated caller floods", async () => {
  const limiter = new CallerRateLimiter();
  const opts = {
    functionName: "whatsapp-photo-analysis",
    getEnv: makeEnv({
      [INTERNAL_SECRET_ENV]: "photo-secret",
      [INTERNAL_AUTH_PHASE_ENV]: "1",
      [RATE_LIMIT_UNAUTH_MAX_ENV]: "1",
      [RATE_LIMIT_WINDOW_MS_ENV]: "60000",
    }),
    rateLimiter: limiter,
    log: () => {},
  };
  assert((await guardInternalRequest(makeRequest({ "x-forwarded-for": "203.0.113.9, 10.0.0.1" }), opts)) === null);
  const limited = await guardInternalRequest(makeRequest({ "x-forwarded-for": "203.0.113.9, 10.0.0.1" }), opts);
  assert(limited !== null && limited.status === 429);
});
