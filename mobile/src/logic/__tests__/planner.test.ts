import { addedShortfalls, hoursAdvice, overloadAdvice, planWork, reduceFirst } from "../planner";
import { workTime } from "../capacity";
import { rankTasks } from "../priority";
import { ALL_HOURS, at, FOUR_A_DAY, fresh, MONDAY_8AM } from "../__fixtures__/time";

const ALL = fresh(ALL_HOURS, MONDAY_8AM);
const FOUR = fresh(FOUR_A_DAY, MONDAY_8AM);

const hoursFor = (plan: ReturnType<typeof planWork>, dayIndex: number) =>
  Object.fromEntries(plan.days[dayIndex].allocations.map((a) => [a.taskId, Number(a.hours.toFixed(2))]));

describe("planWork (Earliest Deadline First)", () => {
  it("plans the student example: small task due soon, big task due later", () => {
    // 4 h of work per day. Task 1: 2 h due in 2 days. Task 2: 15 h due in 5 days.
    const tasks = [
      { id: 2, deadline: at(7, 8), workLeft: 15, weight: 1.2 },
      { id: 1, deadline: at(4, 8), workLeft: 2, weight: 1.2 },
    ];
    const plan = planWork(tasks, MONDAY_8AM, FOUR);

    expect(hoursFor(plan, 0)).toEqual({ 1: 2, 2: 2 }); // today: finish task 1, start task 2
    expect(hoursFor(plan, 1)).toEqual({ 2: 4 });
    expect(hoursFor(plan, 2)).toEqual({ 2: 4 });
    expect(hoursFor(plan, 3)).toEqual({ 2: 4 });
    expect(hoursFor(plan, 4)).toEqual({ 2: 1 }); // done Friday, deadline Saturday
    expect(plan.shortfalls).toEqual([]);
  });

  it("detects that two 10-hour tasks do not fit into 15 working hours", () => {
    const tasks = [
      { id: 1, deadline: at(2, 23), workLeft: 10, weight: 1.5 },
      { id: 2, deadline: at(2, 23), workLeft: 10, weight: 1.0 },
    ];
    const plan = planWork(tasks, MONDAY_8AM, ALL);
    expect(plan.shortfalls.map((s) => [s.taskId, Number(s.hoursShort.toFixed(2))])).toEqual([[2, 5]]);
  });

  it("gives today only the hours not yet worked", () => {
    // 4 h a day, 1.5 h already logged today: today's plan has 2.5 h left.
    const tasks = [{ id: 1, deadline: at(5, 8), workLeft: 6, weight: 1 }];
    const plan = planWork(tasks, MONDAY_8AM, workTime(FOUR_A_DAY, MONDAY_8AM, 1.5));
    expect(plan.days[0].capacity).toBeCloseTo(2.5);
    expect(hoursFor(plan, 0)).toEqual({ 1: 2.5 });
    expect(hoursFor(plan, 1)).toEqual({ 1: 3.5 });
  });

  it("never plans work after a task's deadline", () => {
    const plan = planWork([{ id: 1, deadline: at(2, 10), workLeft: 5, weight: 1 }], MONDAY_8AM, ALL);
    expect(hoursFor(plan, 0)).toEqual({ 1: 2 });
    expect(Number(plan.shortfalls[0].hoursShort.toFixed(2))).toBe(3);
  });

  it("leaves out overdue and finished tasks but always includes today", () => {
    const plan = planWork(
      [
        { id: 1, deadline: at(2, 6), workLeft: 3, weight: 1 },
        { id: 2, deadline: at(3, 12), workLeft: 0, weight: 1 },
      ],
      MONDAY_8AM,
      ALL,
    );
    expect(plan.days.length).toBe(1);
    expect(plan.days[0].allocations).toEqual([]);
    expect(plan.days[0].capacity).toBeCloseTo(16);
  });
});

describe("planWork with urgent tasks", () => {
  it("plans an urgent task before tasks with earlier deadlines", () => {
    // 4 h per day. Task 1 is due first (end of Tuesday), but task 2 is urgent and is done first.
    const tasks = [
      { id: 1, deadline: at(4, 0), workLeft: 3, weight: 1.5 },
      { id: 2, deadline: at(7, 8), workLeft: 6, weight: 1.0, urgent: true },
    ];
    const plan = planWork(tasks, MONDAY_8AM, FOUR);

    expect(hoursFor(plan, 0)).toEqual({ 2: 4 }); // Monday: only the urgent task
    expect(hoursFor(plan, 1)).toEqual({ 2: 2, 1: 2 }); // Tuesday: urgent task finished, then task 1
    expect(plan.days[1].allocations[0].taskId).toBe(2);
    expect(plan.shortfalls.map((s) => [s.taskId, Number(s.hoursShort.toFixed(2))])).toEqual([[1, 1]]);
  });

  it("keeps the Earliest Deadline First order among several urgent tasks", () => {
    const tasks = [
      { id: 1, deadline: at(6, 8), workLeft: 2, weight: 1, urgent: true },
      { id: 2, deadline: at(5, 8), workLeft: 2, weight: 1, urgent: true },
      { id: 3, deadline: at(3, 8), workLeft: 2, weight: 1 },
    ];
    const plan = planWork(tasks, MONDAY_8AM, FOUR);
    expect(plan.days[0].allocations.map((a) => a.taskId)).toEqual([2, 1]);
    expect(hoursFor(plan, 1)).toEqual({ 3: 2 });
    expect(plan.shortfalls).toEqual([]);
  });

  it("explains a late task that is waiting behind an urgent one, and never suggests reducing the urgent task", () => {
    const tasks = [
      { id: 1, deadline: at(2, 20), workLeft: 8, weight: 1.5 },
      { id: 2, deadline: at(2, 18), workLeft: 8, weight: 1.0, urgent: true },
    ];
    const advice = overloadAdvice(planWork(tasks, MONDAY_8AM, ALL), tasks);
    expect(advice.length).toBe(1);
    expect(advice[0].taskId).toBe(1);
    expect(advice[0].behindUrgent).toBe(true);
    expect(advice[0].reduceFirst).toEqual([]);
  });
});

describe("planWork and the task list", () => {
  it("plan the tasks in the same order as the list shows them", () => {
    const tasks = [
      { id: 1, deadline: at(5, 10), workLeft: 12, weight: 1.5 },
      { id: 2, deadline: at(3, 14), workLeft: 1, weight: 1.2 },
      { id: 3, deadline: at(5, 10), workLeft: 2, weight: 1.3 },
      { id: 4, deadline: at(9, 23, 59), workLeft: 1, weight: 1, urgent: true },
      { id: 5, deadline: at(3, 14), workLeft: 1.5, weight: 1.2 },
    ];
    const listed = rankTasks(tasks, MONDAY_8AM, ALL).map((task) => task.id);
    const planned = planWork(tasks, MONDAY_8AM, ALL).days[0].allocations.map((a) => a.taskId);
    expect(listed).toEqual([4, 5, 2, 1, 3]);
    expect(listed.filter((id) => planned.includes(id))).toEqual(planned);
  });

  it("plans nothing in the night before a morning exam", () => {
    // Monday 23:00, exam on Tuesday at 10:00, the day starts at 08:00.
    const now = at(2, 23);
    const plan = planWork(
      [{ id: 1, deadline: at(3, 10), workLeft: 6, weight: 1.5 }],
      now,
      workTime(FOUR_A_DAY, now, 0, { startHour: 8 }),
    );
    expect(hoursFor(plan, 0)).toEqual({ 1: 1 });
    expect(hoursFor(plan, 1)).toEqual({ 1: 2 });
    expect(plan.shortfalls[0].hoursShort).toBeCloseTo(3);
  });
});

describe("addedShortfalls", () => {
  const added = (...args: Parameters<typeof addedShortfalls>) =>
    addedShortfalls(...args).map((s) => [s.taskId, Number(s.hoursShort.toFixed(2))]);

  it("accepts a task longer than one day's hours when the days before its deadline have room", () => {
    // 6 h of work with 4 h a day, due in two days: 4 h today + 2 h tomorrow.
    expect(added([], { id: 1, deadline: at(4, 8), workLeft: 6, weight: 1 }, MONDAY_8AM, FOUR)).toEqual([]);
  });

  it("reports how many hours the new task itself is missing", () => {
    expect(added([], { id: 1, deadline: at(3, 0), workLeft: 6, weight: 1 }, MONDAY_8AM, FOUR)).toEqual([[1, 2]]);
  });

  it("reports the other tasks the new one would make late", () => {
    const exam = { id: 1, deadline: at(4, 0), workLeft: 8, weight: 1.5 };
    // Fits alone, but takes 3 of the 8 hours the exam needs.
    expect(added([exam], { id: 2, deadline: at(3, 0), workLeft: 3, weight: 1 }, MONDAY_8AM, FOUR)).toEqual([[1, 3]]);
  });

  it("says nothing when an edit does not make a late task any worse", () => {
    const late = { id: 1, deadline: at(3, 0), workLeft: 6, weight: 1 };
    expect(added([late], late, MONDAY_8AM, FOUR)).toEqual([]);
    expect(added([late], { ...late, workLeft: 5 }, MONDAY_8AM, FOUR)).toEqual([]);
    // Worse than before: all 3 missing hours are reported, not only the extra one.
    expect(added([late], { ...late, workLeft: 7 }, MONDAY_8AM, FOUR)).toEqual([[1, 3]]);
  });
});

describe("hoursAdvice", () => {
  const task = (id: number, deadline: Date, workLeft: number) => ({ id, deadline, workLeft, weight: 1 });

  it("says nothing while all the work fits", () => {
    expect(hoursAdvice([task(1, at(4, 8), 6)], MONDAY_8AM, FOUR)).toBeNull();
  });

  it("names the one day whose hours need to be raised, and to how many", () => {
    // Due on Monday at midnight: only Monday can help, whatever the later days have.
    expect(hoursAdvice([task(1, at(3, 0), 6.2)], MONDAY_8AM, FOUR)).toEqual({ kind: "day", date: at(2, 0), hours: 6.5 });
  });

  it("uses a day with short hours of its own, and works around days that are full already", () => {
    // Tuesday is set to 1 h: raising it to 5 h gives the missing 4 h.
    const time = workTime(FOUR_A_DAY, MONDAY_8AM, 0, { dayHours: { "2026-11-03": 1 } });
    expect(hoursAdvice([task(1, at(5, 0), 13)], MONDAY_8AM, time)).toEqual({ kind: "day", date: at(3, 0), hours: 5 });
  });

  it("spreads the work over all days rather than asking for one very long day", () => {
    // 20 h in three days of 4 h: 12 h on one day, or 7 h on each.
    expect(hoursAdvice([task(1, at(5, 0), 20)], MONDAY_8AM, FOUR)).toEqual({ kind: "everyDay", hours: 7 });
  });

  it("says that no working hours help when the clock is the limit", () => {
    // 21:00, due at midnight, 6 h of work: raising the hours cannot change the missing 3 h.
    const now = at(2, 21);
    const late = [task(1, at(3, 0), 6)];
    expect(planWork(late, now, fresh(ALL_HOURS, now)).shortfalls[0].hoursShort).toBeCloseTo(3);
    expect(hoursAdvice(late, now, fresh(FOUR_A_DAY, now))).toEqual({
      kind: "noTime",
      taskId: 1,
      hoursLeft: 3,
      fixed: false,
    });
  });

  it("does not ask for days longer than anyone can work, but says how much work is too much", () => {
    // 36 h in three days of at most 10 h: 6 h have to go.
    const late = { ...task(1, at(5, 0), 36), fixed: true };
    expect(hoursAdvice([late], MONDAY_8AM, FOUR)).toEqual({ kind: "tooMuch", hours: 12, cut: 6, fixed: true });
    // Homework next to the exam could be postponed. It is due last, so it is the one that does not fit.
    const tasks = [{ ...task(1, at(5, 0), 30), fixed: true }, task(2, at(5, 0), 5.2)];
    expect(hoursAdvice(tasks, MONDAY_8AM, FOUR)).toEqual({ kind: "tooMuch", hours: 12, cut: 5.5, fixed: false });
    // Two minutes past 15:00, about 20 of 25 h can be worked: "5 h too much", not 5.5 h.
    const now = at(2, 15, 2);
    const time = workTime(FOUR_A_DAY, now, 0, { startHour: 8 });
    expect(hoursAdvice([task(1, at(4, 9), 25)], now, time)).toMatchObject({ kind: "tooMuch", cut: 5 });
    // With 16 h a day it would be 25.97 h: that is said as 26 h.
    expect(hoursAdvice([task(1, at(4, 9), 30)], now, time)).toMatchObject({ kind: "noTime", hoursLeft: 26 });
  });

  it("keeps free days free as long as the other days are enough", () => {
    // Tuesday is free. 18 h until Wednesday night: 9 h on Monday and on Wednesday, not 6 h on all three days.
    const time = workTime(FOUR_A_DAY, MONDAY_8AM, 0, { dayHours: { "2026-11-03": 0 } });
    expect(hoursAdvice([task(1, at(5, 0), 18)], MONDAY_8AM, time)).toEqual({
      kind: "everyDay",
      hours: 9,
      freeDays: "kept",
    });
    // One day is only suggested if it is a working day.
    expect(hoursAdvice([task(1, at(5, 0), 11)], MONDAY_8AM, time)).toEqual({ kind: "day", date: at(2, 0), hours: 7 });
    // 24 h would need 12 h on each of the two days: only then the free day is needed.
    expect(hoursAdvice([task(1, at(5, 0), 24)], MONDAY_8AM, time)).toEqual({
      kind: "everyDay",
      hours: 8,
      freeDays: "used",
    });
  });

  it("still asks for ten hours a day", () => {
    expect(hoursAdvice([task(1, at(5, 0), 30)], MONDAY_8AM, FOUR)).toEqual({ kind: "everyDay", hours: 10 });
  });

  it("finds hours that make every late task fit, not only the first", () => {
    const tasks = [task(1, at(3, 0), 5), task(2, at(3, 0), 2)];
    expect(hoursAdvice(tasks, MONDAY_8AM, FOUR)).toEqual({ kind: "day", date: at(2, 0), hours: 7 });
  });

  it("counts the hours already worked today", () => {
    const time = workTime(FOUR_A_DAY, MONDAY_8AM, 2);
    expect(hoursAdvice([task(1, at(3, 0), 5)], MONDAY_8AM, time)).toEqual({ kind: "day", date: at(2, 0), hours: 7 });
  });
});

describe("overloadAdvice", () => {
  it("suggests reducing less important tasks that are due earlier", () => {
    const tasks = [
      { id: 1, deadline: at(2, 18), workLeft: 10, weight: 1.0 }, // personal, due first
      { id: 2, deadline: at(2, 23), workLeft: 10, weight: 1.5 }, // exam, gets only 5 h
    ];
    const plan = planWork(tasks, MONDAY_8AM, ALL);
    const advice = overloadAdvice(plan, tasks);
    expect(advice.length).toBe(1);
    expect(advice[0].taskId).toBe(2);
    expect(advice[0].reduceFirst).toEqual([1]);
  });

  it("has nothing to suggest when no less important task competes", () => {
    const tasks = [
      { id: 1, deadline: at(2, 23), workLeft: 10, weight: 1.5 },
      { id: 2, deadline: at(2, 23), workLeft: 10, weight: 1.0 },
    ];
    const advice = overloadAdvice(planWork(tasks, MONDAY_8AM, ALL), tasks);
    expect(advice[0].reduceFirst).toEqual([]);
  });
});

describe("reduceFirst", () => {
  it("names each task once for all late tasks, least important first", () => {
    const tasks = [
      { id: 1, deadline: at(3, 0), workLeft: 2, weight: 1.2 },
      { id: 2, deadline: at(3, 0), workLeft: 1, weight: 1 },
      { id: 3, deadline: at(4, 0), workLeft: 20, weight: 1.5 },
      { id: 4, deadline: at(5, 0), workLeft: 20, weight: 1.5 },
    ];
    const advice = overloadAdvice(planWork(tasks, MONDAY_8AM, FOUR), tasks);
    expect(advice.map((a) => a.taskId)).toEqual([3, 4]);
    expect(reduceFirst(advice, tasks)).toEqual([
      { taskId: 2, hours: 1 },
      { taskId: 1, hours: 2 },
    ]);
  });

  it("stops when enough time is free", () => {
    const tasks = [
      { id: 1, deadline: at(3, 0), workLeft: 2, weight: 1.2 },
      { id: 2, deadline: at(3, 0), workLeft: 1, weight: 1 },
      { id: 3, deadline: at(4, 0), workLeft: 6, weight: 1.5 },
    ];
    // 9 h of work in two days of 4 h: the 1 h task alone makes the room.
    const advice = overloadAdvice(planWork(tasks, MONDAY_8AM, FOUR), tasks);
    expect(reduceFirst(advice, tasks)).toEqual([{ taskId: 2, hours: 1 }]);
  });

  it("has nothing to suggest without late tasks", () => {
    expect(reduceFirst([], [{ id: 1, deadline: at(3, 0), workLeft: 2, weight: 1 }])).toEqual([]);
  });
});
