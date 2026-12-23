import { ALL_HOURS, at, FOUR_A_DAY, fresh, MONDAY_8AM, NO_TIME } from "../__fixtures__/time";
import { planWork, type PlanTask } from "../planner";
import { readableStatus, taskStatus } from "../status";

const FOUR = fresh(FOUR_A_DAY, MONDAY_8AM);
const task = (id: number, day: number, workLeft: number, more: Partial<PlanTask> = {}): PlanTask => ({
  id,
  deadline: at(day, 0),
  workLeft,
  weight: 1.2,
  ...more,
});
const statusOf = (own: PlanTask, others: PlanTask[] = [], time = FOUR) =>
  taskStatus(own, [...others, own], MONDAY_8AM, time);

describe("taskStatus", () => {
  it("tells apart easy, tight and late for a single task (8 h until Wednesday)", () => {
    expect(statusOf(task(1, 4, 3))).toMatchObject({ verdict: "fits", room: 8, others: 0, short: 0 });
    expect(statusOf(task(1, 4, 4))).toMatchObject({ verdict: "tight", room: 8 });
    expect(statusOf(task(1, 4, 8))).toMatchObject({ verdict: "tight", room: 8 });
    expect(statusOf(task(1, 4, 10))).toMatchObject({ verdict: "late", room: 8, short: 2 });
  });

  it("counts the time of the tasks planned before it", () => {
    // 12 h until Thursday, but 8 h of them go to the task due on Wednesday.
    const first = task(1, 4, 8);
    expect(statusOf(task(2, 5, 3), [first])).toMatchObject({ verdict: "tight", room: 4, others: 8 });
    expect(statusOf(task(2, 5, 6), [first])).toMatchObject({ verdict: "late", room: 4, others: 8, short: 2 });
  });

  it("ignores tasks planned after it, unless they are urgent", () => {
    const own = task(1, 4, 3);
    expect(statusOf(own, [task(2, 6, 20)])).toMatchObject({ verdict: "fits", room: 8, others: 0 });
    expect(statusOf(own, [task(2, 6, 20, { urgent: true })])).toMatchObject({ verdict: "late", room: 0, short: 3 });
  });

  it("knows overdue tasks and used-up estimates", () => {
    expect(statusOf(task(1, 1, 3)).verdict).toBe("overdue");
    expect(statusOf(task(1, 4, 0)).verdict).toBe("unknown");
  });

  it("is late when there are no working hours at all", () => {
    expect(statusOf(task(1, 4, 2), [], fresh(NO_TIME, MONDAY_8AM))).toMatchObject({ verdict: "late", room: 0, short: 2 });
  });

  it("always agrees with the plan about what is late", () => {
    const tasks = [
      task(1, 4, 5),
      task(2, 4, 5),
      task(3, 4, 2, { weight: 1.5 }),
      task(4, 6, 9, { urgent: true }),
      task(5, 7, 1),
      task(6, 9, 6),
    ];
    for (const time of [FOUR, fresh(ALL_HOURS, MONDAY_8AM)]) {
      const short = new Map(planWork(tasks, MONDAY_8AM, time).shortfalls.map((s) => [s.taskId, s.hoursShort]));
      for (const own of tasks) {
        const status = taskStatus(own, tasks, MONDAY_8AM, time);
        expect([own.id, status.verdict === "late"]).toEqual([own.id, short.has(own.id)]);
        expect(status.short).toBeCloseTo(short.get(own.id) ?? 0);
      }
    }
  });
});

describe("readableStatus", () => {
  it("rounds to quarters of an hour and keeps the numbers adding up", () => {
    const status = readableStatus(statusOf(task(1, 4, 10.13)));
    expect(status).toMatchObject({ work: 10.25, room: 8, short: 2.25 });
    expect(status.work).toBe(status.room + status.short);
  });
});
