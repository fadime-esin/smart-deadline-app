/**
 * Backup file: everything the user entered (tasks with their logged time, and
 * the settings) as readable JSON. Categories are stored by name and dates as
 * ISO 8601 text, so a file does not depend on the ids of one database.
 *
 * A file is checked completely before anything is replaced: one wrong value
 * and the whole file is refused, so a damaged file can never cost the user
 * their data.
 *
 * All functions are pure, so they can be unit-tested.
 */

import { parseCustomReminders, type CustomReminder } from "./reminders";

/** Marks our own files, so another JSON file is not taken for a backup. */
const APP = "smart-deadline";
/** Raised when the content of the file changes in a way older versions of the app cannot read. */
const FORMAT = 1;

export interface BackupSession {
  hours: number;
  loggedAt: string;
}

export interface BackupTask {
  title: string;
  course: string | null;
  description: string | null;
  /** Name of the category as stored in the database (English). */
  category: string;
  deadline: string;
  estimatedHours: number;
  urgent: boolean;
  reminders: CustomReminder[];
  completed: boolean;
  completedAt: string | null;
  createdAt: string;
  sessions: BackupSession[];
}

export interface Backup {
  savedAt: string;
  /** Stored settings by key (checked again when they are read). */
  settings: Record<string, unknown>;
  tasks: BackupTask[];
}

export function serializeBackup(backup: Backup): string {
  return JSON.stringify({ app: APP, format: FORMAT, ...backup }, null, 2);
}

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;
const isTextOrNull = (value: unknown): value is string | null => value === null || typeof value === "string";
const isHours = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;
const isDate = (value: unknown): value is string =>
  typeof value === "string" && /^\d{4}-\d\d-\d\dT/.test(value) && !Number.isNaN(Date.parse(value));

function isSession(value: unknown): value is BackupSession {
  return isObject(value) && isHours(value.hours) && isDate(value.loggedAt);
}

function isTask(value: unknown, categories: readonly string[]): value is BackupTask {
  return (
    isObject(value) &&
    isText(value.title) &&
    isTextOrNull(value.course) &&
    isTextOrNull(value.description) &&
    typeof value.category === "string" &&
    categories.includes(value.category) &&
    isDate(value.deadline) &&
    isHours(value.estimatedHours) &&
    typeof value.urgent === "boolean" &&
    Array.isArray(value.reminders) &&
    typeof value.completed === "boolean" &&
    (value.completedAt === null || isDate(value.completedAt)) &&
    isDate(value.createdAt) &&
    Array.isArray(value.sessions) &&
    value.sessions.every(isSession)
  );
}

/**
 * Reads a backup file. Returns "newer" for a file written by a newer version
 * of the app, and null for anything that is not a complete, correct backup.
 */
export function parseBackup(text: string, categories: readonly string[]): Backup | "newer" | null {
  let file: unknown;
  try {
    // Some editors put an invisible mark in front of the text.
    file = JSON.parse(text.replace(/^﻿/, ""));
  } catch {
    return null;
  }
  if (!isObject(file) || file.app !== APP || !Number.isInteger(file.format)) return null;
  if ((file.format as number) > FORMAT) return "newer";
  const { savedAt, settings, tasks } = file;
  if (!isDate(savedAt) || !isObject(settings) || !Array.isArray(tasks)) return null;
  if (!tasks.every((task): task is BackupTask => isTask(task, categories))) return null;
  return {
    savedAt,
    settings,
    tasks: tasks.map((task) => ({ ...task, reminders: parseCustomReminders(JSON.stringify(task.reminders)) })),
  };
}
