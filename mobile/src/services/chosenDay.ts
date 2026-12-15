/**
 * The day chosen in the Week tab. The "+" button lies in the dock, outside
 * that screen, and starts a new task on this day while the Week tab is open.
 * Today is selected without the user doing anything, so it does not count as
 * chosen: a new task is then due tomorrow, as everywhere else.
 */

import { dayKey } from "@/logic/capacity";

let chosen: Date | null = null;

export function setChosenDay(day: Date): void {
  chosen = day;
}

export function getChosenDay(): Date | null {
  return chosen && dayKey(chosen) !== dayKey(new Date()) ? chosen : null;
}
