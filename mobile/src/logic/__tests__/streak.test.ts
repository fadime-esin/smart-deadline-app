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

  it("skips free days: they neither break the streak nor add to it", () => {
    // Worked Mon, Tue and Fri; Wed and Thu are free days.
    const days = studyDays([at(2, 9), at(3, 20), at(6, 9)]);
    const isFree = (day: Date) => [4, 5].includes(day.getDate());
    expect(studyStreak(days, at(6, 21), isFree)).toBe(3);
    expect(studyStreak(days, at(6, 21))).toBe(1);
  });

  it("keeps the streak while today and yesterday are free", () => {
    const days = studyDays([at(5, 9), at(6, 20)]);
    const weekend = (day: Date) => [0, 6].includes(day.getDay());
    expect(studyStreak(days, at(8, 12), weekend)).toBe(2);
    // Monday is a working day: nothing logged by its end, so the streak is gone on Tuesday.
    expect(studyStreak(days, at(9, 12), weekend)).toBe(2);
    expect(studyStreak(days, at(10, 12), weekend)).toBe(0);
  });

  it("ends when every day is free", () => {
    expect(studyStreak(studyDays([at(2, 9)]), at(8, 12), () => true)).toBe(1);
    expect(studyStreak(new Set(), at(8, 12), () => true)).toBe(0);
  });

  it("marks the days of the current week with logged work, Monday first", () => {
    // Week of Mon 2 Nov 2026; Sun 1 Nov belongs to the previous week.
    const days = studyDays([at(1, 9), at(2, 9), at(4, 9), at(8, 23)]);
    expect(weekActivity(days, at(5, 12))).toEqual([true, false, true, false, false, false, true]);
  });
});
