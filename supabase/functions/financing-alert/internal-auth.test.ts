import {
  CallerRateLimiter,
  guardInternalRequest,
  INTERNAL_AUTH_PHASE_ENV,
  INTERNAL_SECRET_ENV,
  INTERNAL_SECRET_HEADER,
  RATE_LIMIT_AUTH_MAX_ENV,
  RATE_LIMIT_UNAUTH_MAX_ENV,
  RATE_LIMIT_WINDOW_MS_ENV,
  resolveAuthPhase,
  timingSafeEqualStrings,
} from "./internal-auth.ts";

function assert(condition: unknown, message = "Assertion failed"): asserts condition {
  if (!condition) throw new Error(message);
}

function makeEnv(values: Record<string, string | undefined>) {
  return (name: string) => values[name];
}

function makeRequest(headers: Record<string, string> = {}) {
  return new Request("https://example.invalid/functions/v1/financing-alert", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify({ requestId: "00000000-0000-0000-0000-000000000001" }),
  });
}

Deno.test("timingSafeEqualStrings matches identical secrets and rejects differences", async () => {
  assert(await timingSafeEqualStrings("secret-abc-123", "secret-abc-123"));
  assert(!(await timingSafeEqualStrings("secret-abc-123", "secret-abc-124")));
  assert(!(await timingSafeEqualStrings("short", "much-longer-secret")));
  assert(!(await timingSafeEqualStrings("", "")));
  assert(!(await timingSafeEqualStrings("secret", "")));
});

Deno.test("resolveAuthPhase supports phase 1 permissive and phase 2 fail-closed", () => {
  assert(resolveAuthPhase(undefined).phase === 1);
  assert(resolveAuthPhase("1").phase === 1);
  assert(resolveAuthPhase("log").phase === 1);
  assert(resolveAuthPhase("2").phase === 2);
  assert(resolveAuthPhase("enforce").phase === 2);
  const unknown = resolveAuthPhase("typo-mode");
  assert(unknown.phase === 2 && !unknown.recognized);
});

Deno.test("phase 1 logs missing secret and accepts without leaking secrets", async () => {
  const logs: Array<{ level: string; payload: Record<string, unknown> }> = [];
  const res = await guardInternalRequest(makeRequest({ "x-real-ip": "10.0.0.1" }), {
    functionName: "financing-alert",
    getEnv: makeEnv({
      [INTERNAL_SECRET_ENV]: "super-secret-value",
      [INTERNAL_AUTH_PHASE_ENV]: "1",
    }),
    rateLimiter: new CallerRateLimiter(),
    log: (level, payload) => logs.push({ level, payload }),
  });
  assert(res === null, "Phase 1 should accept missing secret");
  assert(logs.length === 1 && logs[0].payload.event === "internal_auth_missing_secret");
  assert(!JSON.stringify(logs).includes("super-secret-value"));
});

Deno.test("phase 1 logs verification when secret matches and rejects wrong secret", async () => {
  const logs: Array<{ level: string; payload: Record<string, unknown> }> = [];
  const env = makeEnv({
    [INTERNAL_SECRET_ENV]: "super-secret-value",
    [INTERNAL_AUTH_PHASE_ENV]: "1",
  });
  const ok = await guardInternalRequest(
    makeRequest({ [INTERNAL_SECRET_HEADER]: "super-secret-value", "x-real-ip": "10.0.0.2" }),
    {
      functionName: "financing-alert",
      getEnv: env,
      rateLimiter: new CallerRateLimiter(),
      log: (level, payload) => logs.push({ level, payload }),
    },
  );
  assert(ok === null);
  assert(logs.some((entry) => entry.payload.event === "internal_auth_verified"));

  const bad = await guardInternalRequest(
    makeRequest({ [INTERNAL_SECRET_HEADER]: "wrong-secret", "x-real-ip": "10.0.0.2" }),
    {
      functionName: "financing-alert",
      getEnv: env,
      rateLimiter: new CallerRateLimiter(),
      log: (level, payload) => logs.push({ level, payload }),
    },
  );
  assert(bad !== null && bad.status === 401);
  assert(!JSON.stringify(logs).includes("super-secret-value"));
  assert(!JSON.stringify(logs).includes("wrong-secret"));
});

Deno.test("phase 2 rejects missing, invalid, or unconfigured secret with 401 and accepts valid secret", async () => {
  const env = makeEnv({
    [INTERNAL_SECRET_ENV]: "phase2-secret",
    [INTERNAL_AUTH_PHASE_ENV]: "2",
  });

  const missing = await guardInternalRequest(makeRequest(), {
    functionName: "financing-alert",
    getEnv: env,
    rateLimiter: new CallerRateLimiter(),
    log: () => {},
  });
  assert(missing !== null && missing.status === 401);

  const wrong = await guardInternalRequest(
    makeRequest({ [INTERNAL_SECRET_HEADER]: "wrong" }),
    {
      functionName: "financing-alert",
      getEnv: env,
      rateLimiter: new CallerRateLimiter(),
      log: () => {},
    },
  );
  assert(wrong !== null && wrong.status === 401);

  const unconfigured = await guardInternalRequest(
    makeRequest({ [INTERNAL_SECRET_HEADER]: "phase2-secret" }),
    {
      functionName: "financing-alert",
      getEnv: makeEnv({ [INTERNAL_AUTH_PHASE_ENV]: "2" }),
      rateLimiter: new CallerRateLimiter(),
      log: () => {},
    },
  );
  assert(unconfigured !== null && unconfigured.status === 401);

  const valid = await guardInternalRequest(
    makeRequest({ [INTERNAL_SECRET_HEADER]: "phase2-secret" }),
    {
      functionName: "financing-alert",
      getEnv: env,
      rateLimiter: new CallerRateLimiter(),
      log: () => {},
    },
  );
  assert(valid === null);
});

Deno.test("rate limiter isolates unauth floods from authenticated callers and resets after window", async () => {
  let clock = 1_000_000;
  const limiter = new CallerRateLimiter();
  const env = makeEnv({
    [INTERNAL_SECRET_ENV]: "rl-secret",
    [INTERNAL_AUTH_PHASE_ENV]: "2",
    [RATE_LIMIT_UNAUTH_MAX_ENV]: "2",
    [RATE_LIMIT_AUTH_MAX_ENV]: "3",
    [RATE_LIMIT_WINDOW_MS_ENV]: "10000",
  });

  const opts = {
    functionName: "financing-alert",
    getEnv: env,
    rateLimiter: limiter,
    now: () => clock,
    log: () => {},
  };

  // First 2 unauth requests get 401; 3rd gets 429 with Retry-After.
  assert((await guardInternalRequest(makeRequest({ "x-real-ip": "1.2.3.4" }), opts))?.status === 401);
  assert((await guardInternalRequest(makeRequest({ "x-real-ip": "1.2.3.4" }), opts))?.status === 401);
  const limited = await guardInternalRequest(makeRequest({ "x-real-ip": "1.2.3.4" }), opts);
  assert(limited !== null && limited.status === 429);
  assert(Number(limited.headers.get("Retry-After")) >= 1);

  // Authenticated caller from same IP still gets its own bucket.
  const validReq = () => makeRequest({ "x-real-ip": "1.2.3.4", [INTERNAL_SECRET_HEADER]: "rl-secret" });
  assert((await guardInternalRequest(validReq(), opts)) === null);
  assert((await guardInternalRequest(validReq(), opts)) === null);
  assert((await guardInternalRequest(validReq(), opts)) === null);
  assert((await guardInternalRequest(validReq(), opts))?.status === 429);

  // After window expires, caller is allowed again.
  clock += 10_001;
  assert((await guardInternalRequest(validReq(), opts)) === null);
});
