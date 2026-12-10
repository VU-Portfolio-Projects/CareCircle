import { describe, expect, it } from "vitest";
import { amount, partOfDay, scheduleWords, slots, timeLabel } from "@/lib/format";

describe("formatting", () => {
  it("reads times the way people say them", () => {
    expect(timeLabel(8 * 60)).toBe("8:00 am");
    expect(timeLabel(13 * 60 + 30)).toBe("1:30 pm");
    expect(timeLabel(0)).toBe("12:00 am");
    expect(partOfDay(20 * 60)).toBe("Evening");
  });

  it("turns doses at the same time into one slot", () => {
    const s = slots([{ minute: 480, n: "a" }, { minute: 1200, n: "b" }, { minute: 480, n: "c" }]);
    expect(s.map((x) => [x.minute, x.items.length])).toEqual([[480, 2], [1200, 1]]);
  });

  it("writes amounts and schedules in words", () => {
    expect(amount(1, "tablet")).toBe("1 tablet");
    expect(amount(2, "tablet")).toBe("2 tablets");
    expect(amount(0.5, "tablet")).toBe("½ tablet");
    expect(scheduleWords({ kind: "daily", times: ["08:00", "20:00"] })).toBe("Every day at 8:00 am, 8:00 pm");
    expect(scheduleWords({ kind: "weekdays", days: [0], times: ["13:30"] })).toBe("Sundays at 1:30 pm");
  });
});
