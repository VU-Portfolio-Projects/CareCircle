import assert from "node:assert/strict";
import { test } from "node:test";
import { amount, partOfDay, scheduleWords, slots, timeLabel } from "./format.ts";

test("times read the way people say them", () => {
  assert.equal(timeLabel(8 * 60), "8:00 am");
  assert.equal(timeLabel(13 * 60 + 30), "1:30 pm");
  assert.equal(timeLabel(0), "12:00 am");
  assert.equal(partOfDay(20 * 60), "Evening");
});

test("doses at the same time become one slot", () => {
  const s = slots([{ minute: 480, n: "a" }, { minute: 1200, n: "b" }, { minute: 480, n: "c" }]);
  assert.deepEqual(s.map((x) => [x.minute, x.items.length]), [[480, 2], [1200, 1]]);
});

test("amounts and schedules in words", () => {
  assert.equal(amount(1, "tablet"), "1 tablet");
  assert.equal(amount(2, "tablet"), "2 tablets");
  assert.equal(amount(0.5, "tablet"), "½ tablet");
  assert.equal(scheduleWords({ kind: "daily", times: ["08:00", "20:00"] }), "Every day at 8:00 am, 8:00 pm");
  assert.equal(scheduleWords({ kind: "weekdays", days: [0], times: ["13:30"] }), "Sundays at 1:30 pm");
});
