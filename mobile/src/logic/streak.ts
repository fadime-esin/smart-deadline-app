/**
 * Study streak: the number of days in a row on which the user logged work.
 *
 * Today counts as soon as some work is logged. A streak that ended yesterday
 * is still shown during today (the user can still keep it going), and is lost
 * only when a whole day passes without logged work. Free days (no working
 * hours) are skipped: resting on them neither breaks the streak nor adds to it.
 *
 * All functions are pure, so they can be unit-tested.
 */

import { dayKey, startOfWeek } from "./calendar";

/** The calendar days (as dayKey) on which work was logged. */
export function studyDays(loggedAt: readonly Date[]): Set<string> {
  return new Set(loggedAt.map(dayKey));
}

const addDays = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

/**
 * Days in a row with logged work, ending today (or yesterday if nothing is
 * logged today yet). `isFree` tells which days have no working hours.
 */
export function studyStreak(
  days: ReadonlySet<string>,
  now: Date,
  isFree: (day: Date) => boolean = () => false,
): number {
  // Day keys sort like dates. Nothing can be counted before the first day with logged work.
  const first = [...days].sort()[0];
  if (first === undefined) return 0;
  let count = 0;
  for (let day = days.has(dayKey(now)) ? now : addDays(now, -1); dayKey(day) >= first; day = addDays(day, -1)) {
    if (days.has(dayKey(day))) count++;
    else if (!isFree(day)) break;
  }
  return count;
}

/** For each day of the current week (Monday first): was work logged that day? */
export function weekActivity(days: ReadonlySet<string>, now: Date): boolean[] {
  const monday = startOfWeek(now);
  return Array.from({ length: 7 }, (_, index) => days.has(dayKey(addDays(monday, index))));
}
