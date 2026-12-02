/**
 * Study streak: the number of days in a row on which the user logged work.
 *
 * Today counts as soon as some work is logged. A streak that ended yesterday
 * is still shown during today (the user can still keep it going), and is lost
 * only when a whole day passes without logged work.
 *
 * All functions are pure, so they can be unit-tested.
 */

import { dayKey, startOfWeek } from "./calendar";

/** The calendar days (as dayKey) on which work was logged. */
export function studyDays(loggedAt: readonly Date[]): Set<string> {
  return new Set(loggedAt.map(dayKey));
}

const addDays = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

/** Days in a row with logged work, ending today (or yesterday if nothing is logged today yet). */
export function studyStreak(days: ReadonlySet<string>, now: Date): number {
  let day = days.has(dayKey(now)) ? now : addDays(now, -1);
  let count = 0;
  while (days.has(dayKey(day))) {
    count++;
    day = addDays(day, -1);
  }
  return count;
}

/** For each day of the current week (Monday first): was work logged that day? */
export function weekActivity(days: ReadonlySet<string>, now: Date): boolean[] {
  const monday = startOfWeek(now);
  return Array.from({ length: 7 }, (_, index) => days.has(dayKey(addDays(monday, index))));
}
