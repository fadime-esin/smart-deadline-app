/**
 * User settings stored in the local database (report, Section 5.4):
 * the working hours per weekday and of single days, the hour the user starts
 * working, the hour of the automatic reminders, the optional safety margin,
 * the optional name used in the greeting, the language and the light/dark look.
 */

import type { SQLiteDatabase } from "expo-sqlite";

import { isLanguageSetting, type LanguageSetting } from "@/i18n/translate";
import { MAX_DAILY_HOURS, type DayHours, type WeekdayHours } from "@/logic/capacity";
import { parseSession, serializeSession, type FocusSession } from "@/logic/focus";
import { DEFAULT_REMINDER_HOUR, REMINDER_HOURS } from "@/logic/reminders";

/** "system" follows the phone's dark or light mode; "light" / "dark" fix it. */
export type ThemeSetting = "system" | "light" | "dark";

export const THEME_SETTINGS: readonly ThemeSetting[] = ["system", "light", "dark"];

export function isThemeSetting(value: unknown): value is ThemeSetting {
  return value === "system" || value === "light" || value === "dark";
}

export interface Settings {
  /** Hours available for work, indexed like Date.getDay() (0 = Sunday). */
  weekdayHours: WeekdayHours;
  /** Single days with working hours of their own (a free day, a long day), by dayKey. */
  dayHours: DayHours;
  /** The hour of the day the user starts working: nothing is planned before it. */
  startHour: number;
  /** Automatic reminders are sent at this hour of the day at the latest. */
  reminderHour: number;
  /** Extra time added to every estimate, e.g. 0.2 = +20%. 0 = off (the default). */
  safetyMargin: number;
  /** Optional first name for the greeting ("Good evening, ..."); empty = no name. */
  userName: string;
  /** "system" follows the phone's language; "en" / "tr" fix the language. */
  language: LanguageSetting;
  /** Light or dark look: follow the phone, or fixed. */
  theme: ThemeSetting;
}

/** Longest name accepted for the greeting. */
export const MAX_NAME_LENGTH = 30;

/** The hours offered as the start of the working day. */
export const START_HOURS = { min: 0, max: 14 } as const;

/** Starting values; the user can change them on the Settings screen. */
export const DEFAULT_SETTINGS: Settings = {
  weekdayHours: [5, 3, 3, 3, 3, 3, 5],
  dayHours: {},
  startHour: 8,
  reminderHour: DEFAULT_REMINDER_HOUR,
  safetyMargin: 0,
  userName: "",
  language: "system",
  theme: "system",
};

/** Margins offered on the Settings screen once the safety margin is switched on. */
export const SAFETY_MARGIN_OPTIONS = [0.1, 0.2, 0.3, 0.5, 0.75, 1] as const;

/** Margin selected when the user first switches the safety margin on. */
export const DEFAULT_ENABLED_MARGIN = 0.2;

const isDailyHours = (value: unknown): value is number =>
  typeof value === "number" && value >= 0 && value <= MAX_DAILY_HOURS;

function isWeekdayHours(value: unknown): value is WeekdayHours {
  return Array.isArray(value) && value.length === 7 && value.every(isDailyHours);
}

/** Keeps the valid entries of the stored hours of single days. */
function parseDayHours(value: unknown): DayHours {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter(([day, hours]) => /^\d{4}-\d{2}-\d{2}$/.test(day) && isDailyHours(hours)),
  );
}

const hourIn = (value: unknown, { min, max }: { min: number; max: number }, fallback: number) =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= max ? (value as number) : fallback;

/** Builds the settings from stored values, with the defaults for missing or damaged ones. */
export function parseSettings(values: Readonly<Record<string, unknown>>): Settings {
  const { weekdayHours, dayHours, startHour, reminderHour, safetyMargin, userName, language, theme } = values;
  return {
    weekdayHours: isWeekdayHours(weekdayHours) ? weekdayHours : DEFAULT_SETTINGS.weekdayHours,
    dayHours: parseDayHours(dayHours),
    startHour: hourIn(startHour, START_HOURS, DEFAULT_SETTINGS.startHour),
    reminderHour: hourIn(reminderHour, REMINDER_HOURS, DEFAULT_SETTINGS.reminderHour),
    safetyMargin:
      typeof safetyMargin === "number" && safetyMargin >= 0 && safetyMargin <= 1
        ? safetyMargin
        : DEFAULT_SETTINGS.safetyMargin,
    userName: typeof userName === "string" ? userName.slice(0, MAX_NAME_LENGTH) : DEFAULT_SETTINGS.userName,
    language: isLanguageSetting(language) ? language : DEFAULT_SETTINGS.language,
    theme: isThemeSetting(theme) ? theme : DEFAULT_SETTINGS.theme,
  };
}

/** Reads the settings from the database. */
export async function getSettings(db: SQLiteDatabase): Promise<Settings> {
  const rows = await db.getAllAsync<{ key: string; value: string }>("SELECT key, value FROM settings");
  const values: Record<string, unknown> = {};
  for (const { key, value } of rows) {
    try {
      values[key] = JSON.parse(value);
    } catch {
      // A damaged value is left out, so its default is used.
    }
  }
  return parseSettings(values);
}

/**
 * Whether the user confirmed the background setup ("autostart") on phones
 * that need it. Stored on its own, not in Settings, so that saving the other
 * settings can never overwrite it.
 */
export async function getBackgroundSetupDone(db: SQLiteDatabase): Promise<boolean> {
  const row = await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = ?", "backgroundSetupDone");
  return row?.value === "true";
}

export async function setBackgroundSetupDone(db: SQLiteDatabase, done: boolean): Promise<void> {
  await db.runAsync(
    "INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)",
    "backgroundSetupDone",
    JSON.stringify(done),
  );
}

/** True once the user has finished or skipped the first-run tour (components/Tour.tsx). */
export async function getTourDone(db: SQLiteDatabase): Promise<boolean> {
  const row = await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = ?", "tourDone");
  return row?.value === "true";
}

export async function setTourDone(db: SQLiteDatabase, done: boolean): Promise<void> {
  await db.runAsync("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)", "tourDone", JSON.stringify(done));
}

export async function saveSettings(db: SQLiteDatabase, settings: Settings): Promise<void> {
  const values: Settings = { ...settings, userName: settings.userName.trim().slice(0, MAX_NAME_LENGTH) };
  const entries = Object.entries(values);
  await db.runAsync(
    `INSERT OR REPLACE INTO settings (key, value) VALUES ${entries.map(() => "(?, ?)").join(", ")}`,
    ...entries.flatMap(([key, value]) => [key, JSON.stringify(value)]),
  );
}

/**
 * The running or paused focus session (at most one). Stored on its own, like
 * the background setup flag, so saving the settings never touches it.
 */
export async function getFocusSession(db: SQLiteDatabase): Promise<FocusSession | null> {
  const row = await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = ?", "focusSession");
  return parseSession(row?.value);
}

export async function setFocusSession(db: SQLiteDatabase, session: FocusSession | null): Promise<void> {
  if (session) {
    await db.runAsync(
      "INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)",
      "focusSession",
      serializeSession(session),
    );
  } else {
    await db.runAsync("DELETE FROM settings WHERE key = ?", "focusSession");
  }
}
