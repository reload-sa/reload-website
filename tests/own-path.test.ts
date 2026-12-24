// Where sign-in may lead: a page of this site, never another one, however it is written.
//   node --experimental-strip-types --test tests/own-path.test.ts
import assert from "node:assert/strict";
import test from "node:test";
import { ownPath } from "../src/lib/own-path.ts";

test("a page of this site is kept, with its query and section", () => {
  for (const path of ["/app", "/", "/app/integrations?zoho=connected&pending=1#card", "/admin", "/rep?store=1"]) assert.equal(ownPath(path), path);
  assert.equal(ownPath("/app/../admin"), "/admin");
});

test("another site is refused in every spelling a browser would follow", () => {
  for (const value of ["//evil.example", "/\\evil.example", "/\\/evil.example", "/\t/evil.example", "/\n/evil.example", "///evil.example", "/.//evil.example", "/x/..//evil.example", "https://evil.example", "javascript:alert(1)", "\\\\evil.example", "app", "", null, undefined])
    assert.equal(ownPath(value), null, JSON.stringify(value));
  assert.equal(ownPath("/@evil.example"), "/@evil.example", "a page here, if a strange one");
});
