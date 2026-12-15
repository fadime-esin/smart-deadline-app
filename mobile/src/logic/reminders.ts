/**
 * When deadline reminders are sent (report, Section 5.5).
 *
 * Every active task with work left gets two automatic reminders that follow
 * its state changes:
 *   1. "atRisk"   - when the available working time falls to twice the remaining work;
 *   2. "critical" - when the available working time falls to the remaining work.
 * With a few working hours a day these moments nearly always fall late in the
 * evening, when it is too late to start. They are therefore brought forward
 * to the user's reminder hour of that day (e.g. 17:00); a moment during the
 * night goes to the reminder hour of the day before. If both would then
 * arrive together, only the critical one is sent.
 *
 * On top of these, the user can choose reminders of their own for a task
 * ("custom"), such as "1 day before at 20:00" or "1 hour before". They are
 * sent even when no work is left, since they remind of the deadline itself.
 * Moments that have already passed (or lie after the deadline) are skipped.
 *
 * All functions are pure, so they can be unit-tested.
 */

import { momentWithHoursLeft, MS_PER_HOUR, type WorkTime } from "./capacity";
import { AT_RISK_RATIO } from "./priority";

const MS_PER_MINUTE = 60 * 1000;

export type ReminderKind = "atRisk" | "critical" | "custom";

/**
 * A reminder the user chose for a task:
 *   { daysBefore, minute } - that many days before the deadline day, at a clock
 *                            time (minutes after midnight; 0 days = the deadline day);
 *   { hoursBefore }        - that many clock hours before the deadline;
 *   { minutesBefore }      - that many minutes before the deadline.
 */
export type CustomReminder =
  | { daysBefore: number; minute: number }
  | { hoursBefore: number }
  | { minutesBefore: number };

/** The choices offered in the task form, in the order shown. */
export const REMINDER_CHOICES: readonly CustomReminder[] = [
  { minutesBefore: 1 },
  { hoursBefore: 1 },
  { daysBefore: 0, minute: 9 * 60 },
  { daysBefore: 1, minute: 20 * 60 },
  { daysBefore: 3, minute: 20 * 60 },
  { daysBefore: 7, minute: 20 * 60 },
];

/** A task can have at most this many reminders of its own. */
export const MAX_CUSTOM_REMINDERS = REMINDER_CHOICES.length;

/** True if two reminders are the same choice (ignoring the clock time). */
export function sameChoice(a: CustomReminder, b: CustomReminder): boolean {
  if ("minutesBefore" in a) return "minutesBefore" in b && a.minutesBefore === b.minutesBefore;
  if ("hoursBefore" in a) return "hoursBefore" in b && a.hoursBefore === b.hoursBefore;
  return "daysBefore" in b && a.daysBefore === b.daysBefore;
}

/** The moment a custom reminder is due for a given deadline. */
export function customReminderAt(deadline: Date, reminder: CustomReminder): Date {
  if ("minutesBefore" in reminder) return new Date(deadline.getTime() - reminder.minutesBefore * MS_PER_MINUTE);
  if ("hoursBefore" in reminder) return new Date(deadline.getTime() - reminder.hoursBefore * MS_PER_HOUR);
  const day = new Date(deadline.getFullYear(), deadline.getMonth(), deadline.getDate() - reminder.daysBefore);
  day.setHours(Math.floor(reminder.minute / 60), reminder.minute % 60, 0, 0);
  return day;
}

/** Reads the reminders stored for a task (JSON); anything invalid is dropped. */
export function parseCustomReminders(value: string | null): CustomReminder[] {
  if (!value) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const valid: CustomReminder[] = [];
  for (const item of parsed) {
    if (typeof item !== "object" || item === null) continue;
    const { daysBefore, minute, hoursBefore, minutesBefore } = item as Record<string, unknown>;
    let reminder: CustomReminder | null = null;
    if (Number.isInteger(minutesBefore) && (minutesBefore as number) > 0 && (minutesBefore as number) < 60) {
      reminder = { minutesBefore: minutesBefore as number };
    } else if (typeof hoursBefore === "number" && hoursBefore > 0 && hoursBefore <= 24 * 7) {
      reminder = { hoursBefore };
    } else if (
      Number.isInteger(daysBefore) &&
      (daysBefore as number) >= 0 &&
      (daysBefore as number) <= 30 &&
      Number.isInteger(minute) &&
      (minute as number) >= 0 &&
      (minute as number) < 24 * 60
    ) {
      reminder = { daysBefore: daysBefore as number, minute: minute as number };
    }
    if (reminder && !valid.some((other) => sameChoice(other, reminder)) && valid.length < MAX_CUSTOM_REMINDERS) {
      valid.push(reminder);
    }
  }
  return valid;
}

/** The latest hour of the day at which automatic reminders are sent, unless the user chooses another one. */
export const DEFAULT_REMINDER_HOUR = 17;

/** The hours offered for automatic reminders. */
export const REMINDER_HOURS = { min: 8, max: 22 } as const;

/**
 * Brings an automatic reminder to a useful hour. An evening moment moves
 * forward to `reminderHour`, a moment in the night to that hour of the evening
 * before. If that hour has already passed, the reminder is not lost: in the
 * evening it keeps its exact moment, in the night it waits for the morning
 * (no working time passes while the user sleeps).
 */
export function atUsefulHour(moment: Date, now: Date, startHour: number, reminderHour: number): Date {
  const on = (dayOffset: number, hour: number) =>
    new Date(moment.getFullYear(), moment.getMonth(), moment.getDate() + dayOffset, hour);
  const morning = on(0, Math.min(startHour, reminderHour));
  const atNight = moment.getTime() < morning.getTime();
  const at = atNight ? on(-1, reminderHour) : on(0, reminderHour);
  if (!atNight && moment.getTime() <= at.getTime()) return moment;
  if (at.getTime() > now.getTime()) return at;
  return atNight ? morning : moment;
}

export interface PlannedReminder {
  kind: ReminderKind;
  at: Date;
}

export interface ReminderOptions {
  /** The reminders the user chose for the task. */
  custom?: readonly CustomReminder[];
  /** Automatic reminders are sent at this hour of the day at the latest. */
  reminderHour?: number;
  /** True if the task is shown as Critical already (it does not fit next to the others): "at risk" would be old news. */
  late?: boolean;
}

/** The reminders of a task that still lie in the future, earliest first. */
export function plannedReminders(
  deadline: Date,
  workLeft: number,
  now: Date,
  time: WorkTime,
  { custom = [], reminderHour = DEFAULT_REMINDER_HOUR, late = false }: ReminderOptions = {},
): PlannedReminder[] {
  const reminders: PlannedReminder[] = [];
  if (workLeft > 0) {
    const reminderAt = (hoursLeft: number) => {
      const moment = momentWithHoursLeft(deadline, hoursLeft, now, time);
      const at = moment && atUsefulHour(moment, now, time.startHour, reminderHour);
      return at && at.getTime() < deadline.getTime() ? at : moment;
    };
    const atRisk = late ? null : reminderAt(workLeft / AT_RISK_RATIO);
    const critical = reminderAt(workLeft);
    if (atRisk && (!critical || atRisk.getTime() < critical.getTime())) reminders.push({ kind: "atRisk", at: atRisk });
    if (critical) reminders.push({ kind: "critical", at: critical });
  }
  for (const reminder of custom) {
    const at = customReminderAt(deadline, reminder);
    if (at.getTime() > now.getTime() && at.getTime() < deadline.getTime()) reminders.push({ kind: "custom", at });
  }

  // Sorting is stable, so reminders due at the same moment keep the order above.
  return reminders.sort((a, b) => a.at.getTime() - b.at.getTime());
}
