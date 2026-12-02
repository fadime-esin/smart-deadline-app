import { studyDays, studyStreak, weekActivity } from "../streak";
import { at } from "../__fixtures__/time";

describe("study streak", () => {
  it("counts days in a row ending today", () => {
    const days = studyDays([at(2, 9), at(3, 20), at(4, 8), at(4, 18)]);
    expect(studyStreak(days, at(4, 21))).toBe(3);
  });

  it("keeps yesterday's streak during today until work is logged", () => {
    const days = studyDays([at(2, 9), at(3, 20)]);
    expect(studyStreak(days, at(4, 7))).toBe(2);
  });

  it("is lost after a whole day without work", () => {
    const days = studyDays([at(2, 9), at(3, 20)]);
    expect(studyStreak(days, at(5, 12))).toBe(0);
    expect(studyStreak(new Set(), at(5, 12))).toBe(0);
  });

  it("does not count a gap", () => {
    const days = studyDays([at(1, 9), at(3, 9), at(4, 9)]);
    expect(studyStreak(days, at(4, 22))).toBe(2);
  });

  it("marks the days of the current week with logged work, Monday first", () => {
    // Week of Mon 2 Nov 2026; Sun 1 Nov belongs to the previous week.
    const days = studyDays([at(1, 9), at(2, 9), at(4, 9), at(8, 23)]);
    expect(weekActivity(days, at(5, 12))).toEqual([true, false, true, false, false, false, true]);
  });
});
