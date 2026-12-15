/**
 * Work planner (report, Section 5.3): "What should I work on today?"
 *
 * The planner simulates the coming days using the Earliest Deadline First
 * (EDF) rule: each day's working hours are given to the unfinished task with
 * the nearest deadline, then to the next one, and so on. A task only receives
 * working time that lies before its own deadline.
 *
 * EDF is optimal for meeting deadlines on a single worker: if any order of
 * work can finish every task on time, the EDF order does too. Therefore, if
 * the EDF plan still leaves work unfinished at a deadline, the workload is
 * infeasible, and the planner reports the shortfall so the user can react
 * early (overload warning).
 *
 * Urgent tasks (report, Section 5.2.4) are the one exception to the EDF
 * order: a task the user marked as urgent is planned before all other tasks,
 * whatever their deadlines. The other tasks then share the time that is left,
 * again in EDF order, so the user immediately sees what the urgent task
 * pushes back or makes late.
 *
 * All functions are pure, so they can be unit-tested.
 */

import {
  availableHours,
  dailyHours,
  dayKey,
  MAX_DAILY_HOURS,
  startOfDay,
  startOfNextDay,
  type WorkTime,
} from "./capacity";
import { compareForPlan, MIN_WORK_HOURS as MIN_HOURS } from "./priority";

export interface PlanTask {
  id: number;
  deadline: Date;
  /** Remaining work in hours. */
  workLeft: number;
  /** Category weight, used for ties and for overload advice. */
  weight: number;
  /** True if the user marked the task as urgent (planned before everything else). */
  urgent?: boolean;
  /** True if the deadline cannot be moved (an exam), so postponing is never suggested. */
  fixed?: boolean;
}

export interface Allocation {
  taskId: number;
  hours: number;
}

export interface PlanDay {
  /** Midnight at the start of the day (local time). */
  date: Date;
  /** Working hours still available on this day (from `now` on, for today). */
  capacity: number;
  allocations: Allocation[];
}

export interface Shortfall {
  taskId: number;
  deadline: Date;
  /** Hours of work that cannot be finished before the deadline. */
  hoursShort: number;
}

export interface Plan {
  days: PlanDay[];
  shortfalls: Shortfall[];
}


/**
 * Plans the remaining work of all tasks from `now` until the last deadline.
 * Tasks whose deadline has already passed are not planned (they are shown
 * separately as Overdue).
 */
export function planWork(tasks: readonly PlanTask[], now: Date, time: WorkTime): Plan {
  const pending = tasks
    .filter((task) => task.deadline.getTime() > now.getTime() && task.workLeft >= MIN_HOURS)
    .sort(compareForPlan);
  const left = new Map(pending.map((task) => [task.id, task.workLeft]));

  const days: PlanDay[] = [];
  const lastDeadline = Math.max(now.getTime(), ...pending.map((task) => task.deadline.getTime()));

  // Always include today, then every day up to the last deadline.
  const today = startOfDay(now);
  for (let day = today; day === today || day.getTime() < lastDeadline; day = startOfNextDay(day)) {
    const from = new Date(Math.max(day.getTime(), now.getTime()));
    const dayEnd = startOfNextDay(day);
    const capacity = availableHours(from, dayEnd, time);

    const allocations: Allocation[] = [];
    let used = 0;
    for (const task of pending) {
      const remaining = left.get(task.id) ?? 0;
      if (remaining < MIN_HOURS || task.deadline.getTime() <= from.getTime()) continue;

      // Working time today that lies before this task's deadline, minus what
      // the tasks planned before it have already taken today.
      const end = new Date(Math.min(dayEnd.getTime(), task.deadline.getTime()));
      const limit = availableHours(from, end, time) - used;
      const hours = Math.min(remaining, limit);
      if (hours >= MIN_HOURS) {
        allocations.push({ taskId: task.id, hours });
        used += hours;
        left.set(task.id, remaining - hours);
      }
    }
    days.push({ date: day, capacity, allocations });
  }

  const shortfalls: Shortfall[] = pending
    .filter((task) => (left.get(task.id) ?? 0) >= MIN_HOURS)
    .map((task) => ({ taskId: task.id, deadline: task.deadline, hoursShort: left.get(task.id) ?? 0 }));

  return { days, shortfalls };
}

/**
 * What saving a task would break: the tasks that would no longer fit before
 * their deadlines, or would miss them by more than now. Each comes with all
 * its missing hours, not only the extra ones. `candidate` is the task about to
 * be saved; if `tasks` already holds a task with its id, that one is replaced
 * (editing). Empty if nothing gets worse, so editing the title of an already
 * late task gives no new warning.
 */
export function addedShortfalls(
  tasks: readonly PlanTask[],
  candidate: PlanTask,
  now: Date,
  time: WorkTime,
): Shortfall[] {
  const before = new Map(planWork(tasks, now, time).shortfalls.map((s) => [s.taskId, s.hoursShort]));
  const others = tasks.filter((task) => task.id !== candidate.id);
  return planWork([...others, candidate], now, time).shortfalls.filter(
    (s) => s.hoursShort - (before.get(s.taskId) ?? 0) >= MIN_HOURS,
  );
}

/**
 * Whether longer working hours would make all the work fit:
 * - "day": working `hours` on one single day is enough;
 * - "everyDay": every day until the last late deadline needs at least `hours`.
 *   Days the user keeps free (0 hours) stay free ("kept") unless the work only
 *   fits with them ("used"); without free days `freeDays` is missing;
 * - "tooMuch": every day would need `hours`, more than anyone can keep up, so
 *   the work itself has to shrink by at least `cut` hours;
 * - "noTime": no setting is enough, since only `hoursLeft` hours can be
 *   worked before the deadline of task `taskId` (the clock is the limit).
 * `fixed` is true if only deadlines that cannot be moved (exams) are in the way.
 */
export type HoursAdvice =
  | { kind: "day"; date: Date; hours: number }
  | { kind: "everyDay"; hours: number; freeDays?: "kept" | "used" }
  | { kind: "tooMuch"; hours: number; cut: number; fixed: boolean }
  | { kind: "noTime"; taskId: number; hoursLeft: number; fixed: boolean };

/** Working hours are set in steps of half an hour (components/HoursBars.tsx). */
const HOURS_STEP = 0.5;

/** Part of a step that is ignored when rounding: at 15:01 "6 h too much" does not become 6.5 h. */
const ROUNDING = 0.1;

/** One long day is only suggested up to this; above it, the work is spread over all days if possible. */
const REASONABLE_DAY = 8;

/** Nobody is told to work more than this in a day: above it, the work has to shrink. */
export const REALISTIC_DAY = 10;

/** How many of the coming days are tried as the one long day (two weeks hold every weekday twice). */
const DAYS_TRIED = 14;

/** Says which working hours would solve an overload. Null if all the work fits already. */
export function hoursAdvice(tasks: readonly PlanTask[], now: Date, time: WorkTime): HoursAdvice | null {
  const current = planWork(tasks, now, time).shortfalls;
  if (current.length === 0) return null;
  const isFixed = (taskId: number) => tasks.some((task) => task.id === taskId && task.fixed);

  // The days before the last late deadline: only these can help. One day alone
  // can only help if it lies before the first late deadline.
  const deadlines = current.map((s) => s.deadline.getTime());
  const last = Math.max(...deadlines);
  const first = Math.min(...deadlines);
  const days: Date[] = [];
  for (let day = startOfDay(now); day.getTime() < last; day = startOfNextDay(day)) days.push(day);

  /** The working time if the given days had at least `hours` hours. */
  const raised = (on: readonly Date[], hours: number): WorkTime => ({
    ...time,
    dayHours: {
      ...time.dayHours,
      ...Object.fromEntries(on.map((day) => [dayKey(day), Math.max(dailyHours(day, time), hours)])),
    },
  });
  /** The fewest hours on the given days that make all work fit, or null. */
  const fewest = (on: readonly Date[]): number | null => {
    const fits = (steps: number) => planWork(tasks, now, raised(on, steps * HOURS_STEP)).shortfalls.length === 0;
    let high = MAX_DAILY_HOURS / HOURS_STEP;
    if (!fits(high)) return null;
    // More hours never make a task later, so a binary search finds the limit.
    let low = 0;
    while (high - low > 1) {
      const mid = Math.floor((low + high) / 2);
      if (fits(mid)) high = mid;
      else low = mid;
    }
    return high * HOURS_STEP;
  };

  // Free days stay free if the other days are enough.
  const workDays = days.filter((day) => dailyHours(day, time) > 0);
  const withoutFree = workDays.length < days.length ? fewest(workDays) : null;
  const keepFree = withoutFree !== null && withoutFree <= REALISTIC_DAY;
  const usable = keepFree ? workDays : days;
  const everyDay = keepFree ? withoutFree : fewest(days);
  if (everyDay === null) {
    const most = raised(days, MAX_DAILY_HOURS);
    const late = planWork(tasks, now, most).shortfalls[0];
    return {
      kind: "noTime",
      taskId: late.taskId,
      hoursLeft: Math.floor(availableHours(now, late.deadline, most) / HOURS_STEP + ROUNDING) * HOURS_STEP,
      fixed: isFixed(late.taskId),
    };
  }
  if (everyDay > REALISTIC_DAY) {
    const late = planWork(tasks, now, raised(days, REALISTIC_DAY)).shortfalls;
    const cut = late.reduce((sum, s) => sum + s.hoursShort, 0);
    return {
      kind: "tooMuch",
      hours: everyDay,
      cut: Math.max(1, Math.ceil(cut / HOURS_STEP - ROUNDING)) * HOURS_STEP,
      fixed: late.every((s) => isFixed(s.taskId)),
    };
  }

  let best: { date: Date; hours: number } | null = null;
  for (const date of usable.filter((day) => day.getTime() < first).slice(0, DAYS_TRIED)) {
    const hours = fewest([date]);
    if (hours !== null && (best === null || hours < best.hours)) best = { date, hours };
  }
  if (best && (best.hours <= REASONABLE_DAY || best.hours <= everyDay)) return { kind: "day", ...best };
  if (workDays.length === days.length) return { kind: "everyDay", hours: everyDay };
  return { kind: "everyDay", hours: everyDay, freeDays: keepFree ? "kept" : "used" };
}

export interface OverloadAdvice extends Shortfall {
  /**
   * Less important tasks due no later than the late task, least important
   * first. Reducing or postponing them frees time for the late task.
   * Urgent tasks are never suggested. Empty if there are none; then only
   * more working hours or a later deadline can help.
   */
  reduceFirst: number[];
  /** True if an urgent task is planned ahead of the late task (one reason it is late). */
  behindUrgent: boolean;
}

/** Turns the shortfalls of a plan into advice the user can act on. */
export function overloadAdvice(plan: Plan, tasks: readonly PlanTask[]): OverloadAdvice[] {
  const byId = new Map(tasks.map((task) => [task.id, task]));
  // Only tasks that actually take working time in the plan can make room.
  const planned = new Set(plan.days.flatMap((day) => day.allocations.map((a) => a.taskId)));

  const urgentPlanned = tasks.some((task) => task.urgent && planned.has(task.id));

  return plan.shortfalls.map((shortfall) => {
    const late = byId.get(shortfall.taskId);
    const reduceFirst = tasks
      .filter(
        (task) =>
          late !== undefined &&
          task.id !== late.id &&
          !task.urgent &&
          task.weight < late.weight &&
          planned.has(task.id) &&
          task.deadline.getTime() <= late.deadline.getTime(),
      )
      .sort((a, b) => a.weight - b.weight || compareForPlan(a, b))
      .map((task) => task.id);
    return { ...shortfall, reduceFirst, behindUrgent: urgentPlanned && !late?.urgent };
  });
}

/**
 * The tasks to reduce or postpone first for all late tasks together: each one
 * once, least important first, with the working hours it takes, and no more
 * tasks than the missing hours need.
 */
export function reduceFirst(
  advice: readonly OverloadAdvice[],
  tasks: readonly PlanTask[],
): { taskId: number; hours: number }[] {
  const suggested = new Set(advice.flatMap((item) => item.reduceFirst));
  const missing = advice.reduce((sum, item) => sum + item.hoursShort, 0);
  const chosen: { taskId: number; hours: number }[] = [];
  let freed = 0;
  for (const task of tasks
    .filter((t) => suggested.has(t.id))
    .sort((a, b) => a.weight - b.weight || compareForPlan(a, b))) {
    if (freed >= missing) break;
    chosen.push({ taskId: task.id, hours: task.workLeft });
    freed += task.workLeft;
  }
  return chosen;
}
