/**
 * Task operations used by the screens. Each one keeps the database and the
 * scheduled reminders in step: reminders depend on the remaining work, the
 * deadline, the user's working hours and the hours already worked today, so
 * they are rescheduled whenever any of these change, and cancelled when a
 * task is completed or deleted.
 *
 * A failure in the notification system never blocks saving data.
 */

import type { SQLiteDatabase } from "expo-sqlite";

import { deleteSessionRow, hoursLoggedSince, insertSession } from "@/db/sessions";
import { getFocusSession, getSettings, saveSettings, setFocusSession, type Settings } from "@/db/settings";
import { notifyDataChanged } from "@/services/dataEvents";
import {
  deleteTaskRow,
  getTask,
  insertTask,
  listActiveTasks,
  setNotificationIds,
  setStatus,
  updateTask,
  type Task,
  type TaskInput,
} from "@/db/tasks";
import { applyLanguageSetting } from "@/i18n";
import { startOfDay, workTime, type WorkTime } from "@/logic/capacity";
import { elapsedMs, loggableHours } from "@/logic/focus";
import { addedShortfalls, type PlanTask } from "@/logic/planner";
import { remainingWork } from "@/logic/priority";
import { cancelReminders, scheduleReminders } from "@/services/notifications";

/** The current working-time situation: weekday hours and hours worked today. */
export async function loadWorkTime(db: SQLiteDatabase, settings?: Settings, now = new Date()): Promise<WorkTime> {
  const { weekdayHours } = settings ?? (await getSettings(db));
  return workTime(weekdayHours, now, await hoursLoggedSince(db, startOfDay(now)));
}

async function safeCancel(notificationIds: readonly string[]): Promise<void> {
  try {
    await cancelReminders(notificationIds);
  } catch (error) {
    console.warn("Could not cancel reminders", error);
  }
}

/** Replaces a task's reminders with new ones based on its current state. */
async function reschedule(db: SQLiteDatabase, task: Task, time: WorkTime, safetyMargin: number): Promise<void> {
  await safeCancel(task.notificationIds);
  let ids: string[] = [];
  try {
    ids = await scheduleReminders(
      {
        id: task.id,
        title: task.title,
        deadline: task.deadline,
        workLeft: remainingWork(task.estimatedHours, task.loggedHours, safetyMargin),
        urgent: task.urgent,
        reminders: task.reminders,
      },
      time,
    );
  } catch (error) {
    console.warn("Could not schedule reminders", error);
  }
  await setNotificationIds(db, task.id, ids);
}

/** Reloads a task from the database and reschedules its reminders. */
async function refreshReminders(db: SQLiteDatabase, taskId: number): Promise<void> {
  const task = await getTask(db, taskId);
  if (task && task.status === "active") {
    const settings = await getSettings(db);
    await reschedule(db, task, await loadWorkTime(db, settings), settings.safetyMargin);
  }
}

/**
 * Reschedules the reminders of every active task. Needed after the available
 * time changed, and once at every app start: a new day brings fresh working
 * hours, and the permission may have been granted since the last time.
 */
export async function refreshAllReminders(db: SQLiteDatabase, settings?: Settings): Promise<void> {
  const current = settings ?? (await getSettings(db));
  const time = await loadWorkTime(db, current);
  for (const task of await listActiveTasks(db)) {
    await reschedule(db, task, time, current.safetyMargin);
  }
}

/** Why the working hours would not be enough if a task were saved (see checkWorkload). */
export interface WorkloadWarning {
  /** Hours of the task itself that do not fit before its deadline (0 = it fits). */
  hoursShort: number;
  /** Titles of other tasks that would become late (or later) because of it. */
  alsoLate: string[];
}

/** Stands for the id of a task that is not saved yet; larger than any real id. */
const NEW_TASK_ID = Number.MAX_SAFE_INTEGER;

/**
 * Checks, before a task is saved, whether the work still fits into the
 * user's working hours. Returns null if it does. The result is only a
 * warning: the deadline is real even when the time is short, so the user may
 * still save the task.
 */
export async function checkWorkload(
  db: SQLiteDatabase,
  input: TaskInput,
  weight: number,
  existing?: Task,
): Promise<WorkloadWarning | null> {
  const now = new Date();
  const settings = await getSettings(db);
  const [time, active] = await Promise.all([loadWorkTime(db, settings, now), listActiveTasks(db)]);
  const margin = settings.safetyMargin;
  const tasks: PlanTask[] = active.map((task) => ({
    id: task.id,
    deadline: task.deadline,
    workLeft: remainingWork(task.estimatedHours, task.loggedHours, margin),
    weight: task.weight,
    urgent: task.urgent,
  }));
  const id = existing?.id ?? NEW_TASK_ID;
  const candidate: PlanTask = {
    id,
    deadline: input.deadline,
    workLeft: remainingWork(input.estimatedHours, existing?.loggedHours ?? 0, margin),
    weight,
    urgent: input.urgent,
  };
  const added = addedShortfalls(tasks, candidate, now, time);
  if (added.length === 0) return null;
  const titles = new Map(active.map((task) => [task.id, task.title]));
  return {
    hoursShort: added.find((s) => s.taskId === id)?.hoursShort ?? 0,
    alsoLate: added.filter((s) => s.taskId !== id).map((s) => titles.get(s.taskId) ?? ""),
  };
}

/** Creates a task (when `existing` is undefined) or updates it. Returns its id. */
export async function saveTask(db: SQLiteDatabase, input: TaskInput, existing?: Task): Promise<number> {
  let id: number;
  if (existing) {
    await updateTask(db, existing.id, input);
    id = existing.id;
  } else {
    id = await insertTask(db, input);
  }
  await refreshReminders(db, id);
  return id;
}

/**
 * Closes the focus session of a task that is being completed (its time is
 * logged first) or deleted (its time is dropped with the task).
 */
async function closeFocusOf(db: SQLiteDatabase, taskId: number, logTime: boolean): Promise<void> {
  const session = await getFocusSession(db);
  if (session?.taskId !== taskId) return;
  if (session.notificationId) await safeCancel([session.notificationId]);
  await setFocusSession(db, null);
  const hours = loggableHours(elapsedMs(session, new Date()));
  if (logTime && hours > 0) await logWork(db, taskId, hours);
}

export async function completeTask(db: SQLiteDatabase, task: Task): Promise<void> {
  await closeFocusOf(db, task.id, true);
  await setStatus(db, task.id, "completed");
  await safeCancel(task.notificationIds);
  await setNotificationIds(db, task.id, []);
}

/** Moves a completed task back to the active list. */
export async function restoreTask(db: SQLiteDatabase, task: Task): Promise<void> {
  await setStatus(db, task.id, "active");
  await refreshReminders(db, task.id);
}

export async function deleteTask(db: SQLiteDatabase, task: Task): Promise<void> {
  await closeFocusOf(db, task.id, false);
  await safeCancel(task.notificationIds);
  await deleteTaskRow(db, task.id); // its work sessions are deleted with it (ON DELETE CASCADE)
}

/**
 * Records time spent on a task. This changes the task's remaining work and
 * also today's remaining working time for every task, so all reminders follow.
 */
export async function logWork(db: SQLiteDatabase, taskId: number, hours: number): Promise<void> {
  await insertSession(db, taskId, hours);
  await refreshAllReminders(db);
}

/** Removes a logged session (e.g. one entered by mistake). */
export async function removeSession(db: SQLiteDatabase, sessionId: number): Promise<void> {
  await deleteSessionRow(db, sessionId);
  await refreshAllReminders(db);
}

/**
 * Saves new settings, switches the language if it changed, and reschedules
 * every active task's reminders to match (their texts use the new language).
 */
export async function updateSettings(db: SQLiteDatabase, settings: Settings): Promise<void> {
  await saveSettings(db, settings);
  notifyDataChanged();
  applyLanguageSetting(settings.language);
  await refreshAllReminders(db, settings);
}
