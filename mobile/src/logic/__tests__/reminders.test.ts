import { workTime } from "../capacity";
import {
  atUsefulHour,
  customReminderAt,
  parseCustomReminders,
  plannedReminders,
  REMINDER_CHOICES,
  sameChoice,
} from "../reminders";
import { ALL_HOURS, at, FOUR_A_DAY, fresh, MONDAY_8AM } from "../__fixtures__/time";

const ALL = fresh(ALL_HOURS, MONDAY_8AM);
const near = (date: Date | undefined, expected: Date) =>
  expect(Math.abs(date!.getTime() - expected.getTime())).toBeLessThanOrEqual(60_000);

describe("plannedReminders", () => {
  it("plans At Risk and Critical reminders at the state changes", () => {
    // 3 h of work due 20:00: At Risk when 6 h remain (14:00), Critical at 3 h (17:00).
    const planned = plannedReminders(at(2, 20), 3, MONDAY_8AM, ALL);
    expect(planned.map((r) => r.kind)).toEqual(["atRisk", "critical"]);
    near(planned[0].at, at(2, 14));
    near(planned[1].at, at(2, 17));
  });

  it("skips moments that have already passed", () => {
    expect(plannedReminders(at(2, 20), 3, at(2, 15), fresh(ALL_HOURS, at(2, 15))).map((r) => r.kind)).toEqual([
      "critical",
    ]);
    // Already Critical when saved: no automatic reminder is left.
    expect(plannedReminders(at(2, 20), 3, at(2, 18), fresh(ALL_HOURS, at(2, 18)))).toEqual([]);
  });

  it("adds the user's own reminders, in the order they are sent", () => {
    const custom = [{ daysBefore: 1, minute: 20 * 60 }, { hoursBefore: 1 }];
    // Due Wed 4 Nov 20:00 with 3 h of work: 1 day before = Tue 3 Nov 20:00.
    const planned = plannedReminders(at(4, 20), 3, MONDAY_8AM, ALL, { custom });
    expect(planned.map((r) => r.kind)).toEqual(["custom", "atRisk", "critical", "custom"]);
    expect(planned[0].at.getTime()).toBe(at(3, 20).getTime());
    expect(planned[3].at.getTime()).toBe(at(4, 19).getTime());
    for (let i = 1; i < planned.length; i++) {
      expect(planned[i].at.getTime()).toBeGreaterThanOrEqual(planned[i - 1].at.getTime());
    }
  });

  it("sends the user's own reminders even when no work is left", () => {
    const planned = plannedReminders(at(2, 20), 0, MONDAY_8AM, ALL, { custom: [{ hoursBefore: 1 }] });
    expect(planned).toEqual([{ kind: "custom", at: at(2, 19) }]);
  });

  it("sends the 1-minute reminder exactly one minute before the deadline", () => {
    const custom = [{ minutesBefore: 1 }];
    expect(plannedReminders(at(2, 20), 0, MONDAY_8AM, ALL, { custom })).toEqual([{ kind: "custom", at: at(2, 19, 59) }]);
    // Less than a minute left: it is too late for this reminder.
    expect(plannedReminders(at(2, 20), 0, at(2, 19, 59), ALL, { custom })).toEqual([]);
  });

  it("skips own reminders in the past or after the deadline", () => {
    // 1 week before is in the past; the same day at 21:00 is after a 20:00 deadline.
    const custom = [{ daysBefore: 7, minute: 9 * 60 }, { daysBefore: 0, minute: 21 * 60 }];
    expect(plannedReminders(at(4, 20), 0, MONDAY_8AM, ALL, { custom })).toEqual([]);
  });

  it("plans nothing when no work is left and no own reminder is chosen", () => {
    expect(plannedReminders(at(2, 20), 0, MONDAY_8AM, ALL)).toEqual([]);
  });
});

describe("plannedReminders at a useful hour", () => {
  it("brings late evening reminders forward to the reminder hour of the same day", () => {
    // 4 h a day, 5 h of work due Thursday 00:00. At Risk when 10 h are left (Monday at 22:00),
    // Critical at 5 h (Tuesday at 23:00): both very late in the evening.
    const time = workTime(FOUR_A_DAY, MONDAY_8AM, 0, { startHour: 8 });
    const planned = plannedReminders(at(5, 0), 5, MONDAY_8AM, time, { reminderHour: 17 });
    expect(planned).toEqual([
      { kind: "atRisk", at: at(2, 17) },
      { kind: "critical", at: at(3, 17) },
    ]);
  });

  it("sends only the critical one when both would arrive together", () => {
    // 1 h of work due at midnight: At Risk at 22:00, Critical at 23:00, both moved to 17:00.
    const time = workTime(FOUR_A_DAY, MONDAY_8AM, 0, { startHour: 8 });
    expect(plannedReminders(at(3, 0), 1, MONDAY_8AM, time, { reminderHour: 17 })).toEqual([
      { kind: "critical", at: at(2, 17) },
    ]);
  });

  it("sends no at-risk reminder for a task that is already shown as critical", () => {
    const time = workTime(FOUR_A_DAY, MONDAY_8AM, 0, { startHour: 8 });
    const planned = plannedReminders(at(5, 0), 5, MONDAY_8AM, time, { reminderHour: 17, late: true });
    expect(planned.map((r) => r.kind)).toEqual(["critical"]);
  });
});

describe("atUsefulHour", () => {
  it("keeps a moment during the working day", () => {
    expect(atUsefulHour(at(3, 11, 30), MONDAY_8AM, 8, 17)).toEqual(at(3, 11, 30));
    expect(atUsefulHour(at(3, 17), MONDAY_8AM, 8, 17)).toEqual(at(3, 17));
  });

  it("moves the evening to the reminder hour and the night to the evening before", () => {
    expect(atUsefulHour(at(3, 22, 10), MONDAY_8AM, 8, 17)).toEqual(at(3, 17));
    expect(atUsefulHour(at(4, 3), MONDAY_8AM, 8, 17)).toEqual(at(3, 17));
  });

  it("is never lost when the reminder hour has already passed", () => {
    // In the evening the exact moment is kept, in the night the morning is early enough.
    expect(atUsefulHour(at(2, 21), at(2, 18), 8, 17)).toEqual(at(2, 21));
    expect(atUsefulHour(at(3, 0), at(2, 18), 8, 17)).toEqual(at(3, 8));
  });

  it("works with a reminder hour before the start of the working day", () => {
    expect(atUsefulHour(at(3, 13), MONDAY_8AM, 12, 9)).toEqual(at(3, 9));
  });
});

describe("customReminderAt", () => {
  it("counts days back from the deadline day and uses the chosen clock time", () => {
    expect(customReminderAt(at(9, 10), { daysBefore: 7, minute: 20 * 60 + 30 }).getTime()).toBe(at(2, 20, 30).getTime());
    expect(customReminderAt(at(9, 10), { daysBefore: 0, minute: 9 * 60 }).getTime()).toBe(at(9, 9).getTime());
  });

  it("counts minutes back from the deadline, also across midnight", () => {
    expect(customReminderAt(at(9, 10), { minutesBefore: 1 }).getTime()).toBe(at(9, 9, 59).getTime());
    expect(customReminderAt(at(9, 0), { minutesBefore: 1 }).getTime()).toBe(at(8, 23, 59).getTime());
  });

  it("counts hours back from the deadline", () => {
    expect(customReminderAt(at(9, 10), { hoursBefore: 1 }).getTime()).toBe(at(9, 9).getTime());
  });
});

describe("parseCustomReminders", () => {
  it("reads what was stored", () => {
    const stored = [{ daysBefore: 1, minute: 1200 }, { hoursBefore: 1 }, { minutesBefore: 1 }];
    expect(parseCustomReminders(JSON.stringify(stored))).toEqual(stored);
  });

  it("drops invalid entries and duplicates", () => {
    const stored = [{ daysBefore: 1, minute: 1200 }, { daysBefore: 1, minute: 600 }, { minute: 5 }, { daysBefore: -1, minute: 0 }, { minutesBefore: 0 }, "x"];
    expect(parseCustomReminders(JSON.stringify(stored))).toEqual([{ daysBefore: 1, minute: 1200 }]);
  });

  it("returns no reminders for empty or broken values", () => {
    expect(parseCustomReminders(null)).toEqual([]);
    expect(parseCustomReminders("not json")).toEqual([]);
    expect(parseCustomReminders("{}")).toEqual([]);
  });
});

describe("REMINDER_CHOICES", () => {
  it("contains each choice once", () => {
    REMINDER_CHOICES.forEach((choice, i) =>
      REMINDER_CHOICES.forEach((other, j) => expect(sameChoice(choice, other)).toBe(i === j)),
    );
  });
});
