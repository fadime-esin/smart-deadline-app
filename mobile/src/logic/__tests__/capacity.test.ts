import { availableHours, dailyHours, momentWithHoursLeft, workTime, type WeekdayHours } from "../capacity";
import { ALL_HOURS, at, FOUR_A_DAY, fresh, MONDAY_8AM } from "../__fixtures__/time";

describe("availableHours", () => {
  it("keeps all of today's hours available if nothing has been worked yet", () => {
    // Friday 16:42 with 3 h set for Fridays and nothing logged: all 3 h are left.
    const friday: WeekdayHours = [0, 0, 0, 0, 0, 3, 0];
    const now = at(6, 16, 42);
    expect(availableHours(now, at(7, 0), fresh(friday, now))).toBeCloseTo(3);
  });

  it("subtracts the hours already worked today", () => {
    const time = workTime(FOUR_A_DAY, MONDAY_8AM, 1.5);
    expect(availableHours(MONDAY_8AM, at(3, 0), time)).toBeCloseTo(2.5);
    // Tomorrow is not affected by today's work.
    expect(availableHours(at(3, 0), at(4, 0), time)).toBeCloseTo(4);
  });

  it("is limited by the clock hours left before midnight or the deadline", () => {
    const time = fresh(FOUR_A_DAY, MONDAY_8AM);
    expect(availableHours(at(2, 22), at(3, 0), time)).toBeCloseTo(2);
    expect(availableHours(at(2, 8), at(2, 9, 30), time)).toBeCloseTo(1.5);
  });

  it("adds up the hours of every weekday", () => {
    // index 0 = Sunday ... 6 = Saturday
    const week: WeekdayHours = [6, 3, 3, 3, 3, 3, 6];
    // Mon 2 Nov 00:00 -> Mon 9 Nov 00:00 covers every weekday once.
    expect(availableHours(at(2, 0), at(9, 0), fresh(week, at(2, 0)))).toBeCloseTo(27);
  });

  it("is zero when the end is not after the start", () => {
    const time = fresh(ALL_HOURS, MONDAY_8AM);
    expect(availableHours(at(2, 12), at(2, 12), time)).toBe(0);
    expect(availableHours(at(2, 12), at(2, 10), time)).toBe(0);
  });
});

describe("availableHours from the start of the working day", () => {
  const START_AT_8 = { startHour: 8 };

  it("does not count the night before a morning deadline", () => {
    // Monday 23:00, exam on Tuesday at 10:00: 1 h before midnight and 2 h from 08:00.
    const now = at(2, 23);
    expect(availableHours(now, at(3, 10), workTime(ALL_HOURS, now, 0, START_AT_8))).toBeCloseTo(3);
    // Without a start hour the whole night would count.
    expect(availableHours(now, at(3, 10), workTime(ALL_HOURS, now))).toBeCloseTo(11);
  });

  it("gives nothing to a deadline before the day starts, and all hours to later ones", () => {
    const time = workTime(FOUR_A_DAY, at(2, 23, 30), 0, START_AT_8);
    expect(availableHours(at(3, 0), at(3, 7), time)).toBe(0);
    expect(availableHours(at(3, 0), at(3, 23), time)).toBeCloseTo(4);
    expect(availableHours(at(3, 6), at(3, 10), time)).toBeCloseTo(2);
  });
});

describe("availableHours on days with hours of their own", () => {
  const dayHours = { "2026-11-03": 0, "2026-11-04": 8 };

  it("uses the hours of the single day instead of those of its weekday", () => {
    const time = workTime(FOUR_A_DAY, MONDAY_8AM, 0, { dayHours });
    expect(dailyHours(at(3, 12), time)).toBe(0);
    expect(dailyHours(at(4, 12), time)).toBe(8);
    expect(dailyHours(at(5, 12), time)).toBe(4);
    // Mon 4 + Tue 0 + Wed 8 + Thu 4.
    expect(availableHours(MONDAY_8AM, at(6, 0), time)).toBeCloseTo(16);
  });

  it("subtracts the hours already worked today from them", () => {
    const time = workTime(FOUR_A_DAY, at(4, 9), 3, { dayHours });
    expect(availableHours(at(4, 9), at(5, 0), time)).toBeCloseTo(5);
  });
});

describe("momentWithHoursLeft", () => {
  it("finds when only the given working time remains", () => {
    const moment = momentWithHoursLeft(at(2, 20), 4, MONDAY_8AM, fresh(ALL_HOURS, MONDAY_8AM));
    expect(Math.abs(moment!.getTime() - at(2, 16).getTime())).toBeLessThanOrEqual(60_000);
  });

  it("returns null when that moment has already passed", () => {
    expect(momentWithHoursLeft(at(2, 20), 4, at(2, 17), fresh(ALL_HOURS, at(2, 17)))).toBeNull();
  });
});
