// What the sign-in service's refusal means, and which company opens first.
//   node --experimental-strip-types --test tests/sign-in.test.ts
import assert from "node:assert/strict";
import test from "node:test";
import { secondsToWait } from "../src/lib/sign-in-wait.ts";
import { preferredWorkspace, type Workspace } from "../src/lib/workspace-selection.ts";

test("asking twice within a minute is told apart from the hourly limit", () => {
  assert.equal(secondsToWait({ message: "For security purposes, you can only request this after 42 seconds." }), 42);
  assert.equal(secondsToWait({ message: "For security purposes, you can only request this after 1 second." }), 1);
  assert.equal(secondsToWait({ message: "For security purposes, you can only request this after 0 seconds." }), 1);
  assert.equal(secondsToWait({ message: "email rate limit exceeded" }), 0);
  assert.equal(secondsToWait({}), 0);
});

test("the company somebody was added to opens before their own workspace, named or not", () => {
  const own: Workspace = { storeId: "own", storeName: "", role: "owner" };
  const company: Workspace = { storeId: "company", storeName: "شركة الواحة", role: "member" };
  assert.equal(preferredWorkspace([own, company], null), company);
  assert.equal(preferredWorkspace([{ ...own, storeName: "مساحتي" }, company], null), company);
  assert.equal(preferredWorkspace([own, company], "own"), own, "the one chosen in this browser");
  assert.equal(preferredWorkspace([own], "gone"), own);
  assert.equal(preferredWorkspace([], null), null);
});
