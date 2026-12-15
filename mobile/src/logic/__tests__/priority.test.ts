import { workTime } from "../capacity";
import {
  EPSILON_HOURS,
  estimateFor,
  estimateUsedUp,
  evaluatePriority,
  hoursUntil,
  plannedWork,
  rankTasks,
  remainingWork,
  type PriorityInput,
} from "../priority";
import { ALL_HOURS, at, FOUR_A_DAY, fresh, MONDAY_8AM, NO_TIME } from "../__fixtures__/time";

const task = (workLeft: number, deadline: Date, weight = 1) => ({ workLeft, deadline, weight });
const ALL = fresh(ALL_HOURS, MONDAY_8AM);

describe("remainingWork", () => {
  it("subtracts logged hours from the estimate", () => {
    expect(remainingWork(10, 0)).toBeCloseTo(10);
    expect(remainingWork(10, 3)).toBeCloseTo(7);
  });

  it("is never negative", () => {
    expect(remainingWork(10, 15)).toBe(0);
  });

  it("adds the optional safety margin before subtracting logged hours", () => {
    expect(remainingWork(10, 0, 0.2)).toBeCloseTo(12);
    expect(remainingWork(10, 3, 0.2)).toBeCloseTo(9);
    expect(plannedWork(10, 0)).toBeCloseTo(10);
  });
});

describe("a used-up estimate", () => {
  it("is recognised only once time has been logged", () => {
    expect(estimateUsedUp({ workLeft: 0, loggedHours: 2 })).toBe(true);
    expect(estimateUsedUp({ workLeft: 0.01, loggedHours: 2 })).toBe(true);
    expect(estimateUsedUp({ workLeft: 0.5, loggedHours: 2 })).toBe(false);
    expect(estimateUsedUp({ workLeft: 0, loggedHours: 0 })).toBe(false);
  });

  it("can be raised so that exactly the requested work is left", () => {
    expect(remainingWork(estimateFor(2, 5), 5)).toBeCloseTo(2);
    // Also with more logged than planned and a safety margin.
    expect(remainingWork(estimateFor(1.5, 7, 0.2), 7, 0.2)).toBeCloseTo(1.5);
  });
});

describe("evaluatePriority", () => {
  it("divides weighted remaining work by available working time", () => {
    // 8 working hours until 16:00; 4 h of work -> 0.5; weight 1.5 -> 0.75
    expect(evaluatePriority(task(4, at(2, 16)), MONDAY_8AM, ALL).score).toBeCloseTo(0.5);
    expect(evaluatePriority(task(4, at(2, 16), 1.5), MONDAY_8AM, ALL).score).toBeCloseTo(0.75);
  });

  it("doubles the score when the available time is halved", () => {
    const a = evaluatePriority(task(3, at(2, 20)), MONDAY_8AM, ALL);
    const b = evaluatePriority(task(3, at(2, 14)), MONDAY_8AM, ALL);
    expect(b.score! / a.score!).toBeCloseTo(2);
  });

  it("counts working hours, not clock hours", () => {
    // Due at the start of Wednesday with 4 h per day: 40 clock hours, but 4 + 4 = 8 working hours.
    const r = evaluatePriority(task(6, at(4, 0)), MONDAY_8AM, fresh(FOUR_A_DAY, MONDAY_8AM));
    expect(r.remainingHours).toBeCloseTo(40);
    expect(r.availableHours).toBeCloseTo(8);
    expect(r.state).toBe("atRisk");
  });

  it("becomes more urgent after work is logged on other tasks today", () => {
    const before = evaluatePriority(task(5, at(3, 0)), MONDAY_8AM, workTime(FOUR_A_DAY, MONDAY_8AM, 0));
    const after = evaluatePriority(task(5, at(3, 0)), MONDAY_8AM, workTime(FOUR_A_DAY, MONDAY_8AM, 2));
    expect(before.availableHours).toBeCloseTo(4);
    expect(after.availableHours).toBeCloseTo(2);
    expect(after.score!).toBeGreaterThan(before.score!);
  });

  it("classifies tasks by load ratio", () => {
    expect(evaluatePriority(task(2, at(2, 18)), MONDAY_8AM, ALL).state).toBe("normal"); // 0.2
    expect(evaluatePriority(task(5, at(2, 18)), MONDAY_8AM, ALL).state).toBe("atRisk"); // 0.5
    expect(evaluatePriority(task(10, at(2, 18)), MONDAY_8AM, ALL).state).toBe("critical"); // 1.0
    expect(evaluatePriority(task(12, at(2, 18)), MONDAY_8AM, ALL).state).toBe("critical"); // 1.2
  });

  it("treats a task with no work left as normal with score 0", () => {
    const r = evaluatePriority(task(0, at(2, 9)), MONDAY_8AM, ALL);
    expect(r.state).toBe("normal");
    expect(r.score).toBe(0);
  });

  it("marks a passed deadline as overdue without a score", () => {
    const r = evaluatePriority(task(1, at(2, 6)), MONDAY_8AM, ALL);
    expect(r.state).toBe("overdue");
    expect(r.score).toBeNull();
    expect(r.loadRatio).toBeNull();
    expect(r.remainingHours).toBeCloseTo(-2);
    expect(evaluatePriority(task(1, MONDAY_8AM), MONDAY_8AM, ALL).state).toBe("overdue");
  });

  it("keeps the score finite when no working time is left", () => {
    const r = evaluatePriority(task(1, at(3, 12)), MONDAY_8AM, fresh(NO_TIME, MONDAY_8AM));
    expect(r.state).toBe("critical");
    expect(r.score).toBeCloseTo(1 / EPSILON_HOURS);
  });

  it("hoursUntil is negative after the deadline", () => {
    expect(hoursUntil(at(2, 5), MONDAY_8AM)).toBeCloseTo(-3);
  });
});

describe("rankTasks", () => {
  /** Tasks with names instead of numbers, so the expected order is easy to read. */
  const order = (named: Record<string, Omit<PriorityInput, "id">>) => {
    const names = Object.keys(named);
    const tasks = names.map((name, id) => ({ id, ...named[name] }));
    return rankTasks(tasks, MONDAY_8AM, ALL).map((t) => names[t.id]);
  };

  it("puts overdue tasks first, then sorts by deadline", () => {
    expect(
      order({
        relaxed: task(1, at(2, 23)),
        soon: task(4, at(2, 13)),
        late: task(1, at(2, 7)),
        "very-late": task(1, at(2, 1)),
        medium: task(2, at(2, 18)),
      }),
    ).toEqual(["very-late", "late", "soon", "medium", "relaxed"]);
  });

  it("keeps homework due tomorrow before a big exam later in the week", () => {
    // The exam has the higher score, but today's plan starts with the homework.
    expect(order({ exam: task(30, at(5, 10), 1.5), homework: task(3, at(3, 14), 1.2) })).toEqual(["homework", "exam"]);
  });

  it("puts tasks marked as urgent before everything else", () => {
    expect(
      order({
        soon: task(4, at(2, 13)),
        late: task(1, at(2, 7)),
        "urgent-relaxed": { ...task(1, at(3, 23)), urgent: true },
        "urgent-late": { ...task(1, at(2, 6)), urgent: true },
      }),
    ).toEqual(["urgent-late", "urgent-relaxed", "late", "soon"]);
  });

  it("shows a task that does not fit in the plan as critical", () => {
    const tasks = [
      { id: 1, ...task(2, at(4, 20)) },
      { id: 2, ...task(1, at(2, 6)) },
    ];
    expect(rankTasks(tasks, MONDAY_8AM, ALL).map((t) => t.priority.state)).toEqual(["overdue", "normal"]);
    expect(rankTasks(tasks, MONDAY_8AM, ALL, new Set([1, 2])).map((t) => t.priority.state)).toEqual([
      "overdue",
      "critical",
    ]);
  });

  it("does not change the score or the state of an urgent task", () => {
    const plain = evaluatePriority(task(4, at(2, 16)), MONDAY_8AM, ALL);
    const urgent = evaluatePriority({ ...task(4, at(2, 16)), urgent: true }, MONDAY_8AM, ALL);
    expect(urgent).toEqual(plain);
  });

  it("decides between tasks due at the same moment by importance, then by score", () => {
    const due = at(3, 23, 59);
    expect(order({ small: task(1, due, 1.2), personal: task(9, due, 1), big: task(5, due, 1.2) })).toEqual([
      "big",
      "small",
      "personal",
    ]);
  });

  it("does not change the input array", () => {
    const tasks = [
      { id: 1, ...task(1, at(4, 12)) },
      { id: 2, ...task(1, at(2, 12)) },
    ];
    const copy = [...tasks];
    rankTasks(tasks, MONDAY_8AM, ALL);
    expect(tasks).toEqual(copy);
  });
});
