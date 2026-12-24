import assert from "node:assert/strict";
import test from "node:test";
import { ceiling } from "../src/lib/demo-ceiling.ts";

test("the ceiling holds for any minute and for any hour, and what was refused does not count", () => {
  const room = ceiling(2);
  const at = (seconds: number) => room(seconds * 1000);
  assert.deepEqual([at(0), at(1), at(2), at(59)], [true, true, false, false]);
  // The minute is over for the first request, and a second later for the next.
  assert.deepEqual([at(60), at(60.5), at(61)], [true, false, true]);
  // Ten in an hour, however far apart they come.
  let taken = 4;
  for (let minute = 3; minute < 60; minute++) if (at(minute * 60)) taken++;
  assert.equal(taken, 10);
  assert.deepEqual([at(3599), at(3600)], [false, true]);
});
