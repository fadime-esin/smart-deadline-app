/**
 * Explains the urgency level of a task in plain terms: will it be finished in
 * time? "Critical" or "At risk" alone does not say that, above all when several
 * tasks share the same working hours. The answer therefore looks at the time
 * that is left for the task AFTER the tasks planned before it (see planner.ts).
 *
 *   "late"    - the work does not fit before the deadline;
 *   "tight"   - it fits, but needs at least half of the time left for it;
 *   "fits"    - it fits easily;
 *   "unknown" - the estimated time is used up, so only the user knows;
 *   "overdue" - the deadline has passed.
 *
 * All functions are pure, so they can be unit-tested.
 */

import { availableHours, type WorkTime } from "./capacity";
import { planWork, type PlanTask } from "./planner";
import { AT_RISK_RATIO, compareForPlan, MIN_WORK_HOURS } from "./priority";

export type Verdict = "late" | "tight" | "fits" | "unknown" | "overdue";

export interface TaskStatus {
  verdict: Verdict;
  /** Remaining work in hours. */
  work: number;
  /** Working hours left for this task before its deadline. */
  room: number;
  /** Working hours before the deadline that go to the tasks planned before it. */
  others: number;
  /** Hours of work that do not fit (0 unless "late"). */
  short: number;
  urgent: boolean;
}

/** The situation of one task next to all other active tasks at the moment `now`. */
export function taskStatus(task: PlanTask, tasks: readonly PlanTask[], now: Date, time: WorkTime): TaskStatus {
  const status = { work: task.workLeft, room: 0, others: 0, short: 0, urgent: !!task.urgent };
  if (task.deadline.getTime() <= now.getTime()) return { ...status, verdict: "overdue" };
  if (task.workLeft < MIN_WORK_HOURS) return { ...status, verdict: "unknown" };

  // Plans the task with more work than fits: it then gets all the time the
  // tasks before it leave free. Weight 0 keeps it behind tasks due at the same moment.
  const available = availableHours(now, task.deadline, time);
  const ahead = tasks.filter((other) => other.id !== task.id && compareForPlan(other, task) < 0);
  const plan = planWork([...ahead, { ...task, workLeft: available + 1, weight: 0 }], now, time);
  const room = plan.days
    .flatMap((day) => day.allocations)
    .reduce((sum, a) => (a.taskId === task.id ? sum + a.hours : sum), 0);
  const others = Math.max(0, available - room);

  const missing = task.workLeft - room;
  if (missing >= MIN_WORK_HOURS) return { ...status, verdict: "late", room, others, short: missing };
  return { ...status, verdict: task.workLeft / room >= AT_RISK_RATIO ? "tight" : "fits", room, others };
}

/** From one hour on, quarters of an hour are exact enough to read. */
const readable = (hours: number) => (hours >= 1 ? Math.round(hours * 4) / 4 : hours);

/** The same status with easy numbers that still add up: work = room + short for a late task. */
export function readableStatus(status: TaskStatus): TaskStatus {
  const work = readable(status.work);
  const short = readable(status.short);
  const room = status.verdict === "late" ? readable(Math.max(0, work - short)) : readable(status.room);
  return { ...status, work, short, room, others: status.others < MIN_WORK_HOURS ? 0 : readable(status.others) };
}
