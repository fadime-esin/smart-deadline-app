/**
 * Task operations used by the screens. Each one keeps the database and the
 * scheduled reminders in step: reminders depend on the remaining work, the
 * deadline, the user's working hours, the hours already worked today and the
 * other tasks, so they are all rescheduled whenever any of these change, and
 * cancelled when a task is completed or deleted.
 *
 * A failure in the notification system never blocks saving data.
 */

import type { SQLiteDatabase } from "expo-sqlite";

import { replaceData } from "@/db/backup";
import { deleteSessionRow, hoursLoggedSince, insertSession } from "@/db/sessions";
import { getFocusSession, getSettings, saveSettings, setFocusSession, type Settings } from "@/db/settings";
import { notifyDataChanged } from "@/services/dataEvents";
import {
  deleteTaskRow,
  EXAM_CATEGORY,
  getTask,
  insertTask,
  listActiveTasks,
  setEstimatedHours,
  setNotificationIds,
  setStatus,
  updateTask,
  type Task,
  type TaskInput,
} from "@/db/tasks";
import { applyLanguageSetting } from "@/i18n";
import type { Backup } from "@/logic/backup";
import { startOfDay, workTime, type WorkTime } from "@/logic/capacity";
import { elapsedMs, loggableHours } from "@/logic/focus";
import { addedShortfalls, planWork, type PlanTask } from "@/logic/planner";
import { estimateFor, remainingWork } from "@/logic/priority";
import { cancelReminders, scheduleReminders } from "@/services/notifications";
import { applyThemeSetting } from "@/theme/colors";

/** The current working-time situation: the hours of each day, the start of the day and the hours worked today. */
export async function loadWorkTime(db: SQLiteDatabase, settings: Settings, now = new Date()): Promise<WorkTime> {
  return workTime(settings.weekdayHours, now, await hoursLoggedSince(db, startOfDay(now)), settings);
}

/** What the planner needs to know about a task. */
function planTaskOf(task: Task, safetyMargin: number): PlanTask {
  return {
    id: task.id,
    deadline: task.deadline,
    workLeft: remainingWork(task.estimatedHours, task.loggedHours, safetyMargin),
    weight: task.weight,
    urgent: task.urgent,
    fixed: task.categoryName === EXAM_CATEGORY,
  };
}

/**
 * Jobs that replace or cancel reminders run one after another: two at the
 * same time could both schedule a task's reminders, and one set would stay
 * behind on the phone with nobody knowing its ids.
 */
let lastJob: Promise<void> = Promise.resolve();

function inTurn(job: () => Promise<void>): Promise<void> {
  const result = lastJob.then(job);
  lastJob = result.catch(() => undefined);
  return result;
}

async function safeCancel(notificationIds: readonly string[]): Promise<void> {
  try {
    await cancelReminders(notificationIds);
  } catch (error) {
    console.warn("Could not cancel reminders", error);
  }
}

/**
 * Replaces the reminders of every active task with new ones based on its
 * current state. Needed whenever a task or the available time changes (tasks
 * share the working hours, so one task can change the state of the others),
 * and once at every app start: a new day brings fresh working hours, and the
 * permission may have been granted since the last time.
 */
export function refreshAllReminders(db: SQLiteDatabase): Promise<void> {
  return inTurn(async () => {
    const now = new Date();
    const settings = await getSettings(db);
    const [time, tasks] = await Promise.all([loadWorkTime(db, settings, now), listActiveTasks(db)]);
    const planTasks = tasks.map((task) => planTaskOf(task, settings.safetyMargin));
    const late = new Set(planWork(planTasks, now, time).shortfalls.map((s) => s.taskId));
    for (const [index, task] of tasks.entries()) {
      await safeCancel(task.notificationIds);
      let ids: string[] = [];
      try {
        const { workLeft } = planTasks[index];
        ids = await scheduleReminders({ ...task, workLeft, late: late.has(task.id) }, time, settings.reminderHour);
      } catch (error) {
        console.warn("Could not schedule reminders", error);
      }
      await setNotificationIds(db, task.id, ids);
    }
  });
}

/** Cancels the reminders of a task that is being completed or deleted. */
function dropReminders(db: SQLiteDatabase, taskId: number): Promise<void> {
  return inTurn(async () => {
    // Read again: the reminders may have been replaced since the screen loaded the task.
    const task = await getTask(db, taskId);
    if (!task) return;
    await safeCancel(task.notificationIds);
    await setNotificationIds(db, taskId, []);
  });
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
  const tasks = active.map((task) => planTaskOf(task, margin));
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
  await refreshAllReminders(db);
  return id;
}

/**
 * Closes the focus session of a task that is being completed (its time is
 * logged first) or deleted (its time is dropped with the task). The screens
 * ask about a forgotten timer before they complete a task (see looksForgotten).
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
  await dropReminders(db, task.id);
  await refreshAllReminders(db);
}

/** Moves a completed task back to the active list. */
export async function restoreTask(db: SQLiteDatabase, task: Task): Promise<void> {
  await setStatus(db, task.id, "active");
  await refreshAllReminders(db);
}

export async function deleteTask(db: SQLiteDatabase, task: Task): Promise<void> {
  await closeFocusOf(db, task.id, false);
  await dropReminders(db, task.id);
  await deleteTaskRow(db, task.id); // its work sessions are deleted with it (ON DELETE CASCADE)
  await refreshAllReminders(db);
}

/**
 * Records time spent on a task. This changes the task's remaining work and
 * also today's remaining working time for every task, so all reminders follow.
 */
export async function logWork(db: SQLiteDatabase, taskId: number, hours: number, at = new Date()): Promise<void> {
  await insertSession(db, taskId, hours, at);
  await refreshAllReminders(db);
}

/**
 * The estimate of a task is used up but the work is not finished: raises the
 * estimate so that `hours` of work are left, which puts the task back into the plan.
 */
export async function needMoreTime(db: SQLiteDatabase, taskId: number, hours: number): Promise<void> {
  const [task, { safetyMargin }] = await Promise.all([getTask(db, taskId), getSettings(db)]);
  if (!task) return;
  await setEstimatedHours(db, taskId, estimateFor(hours, task.loggedHours, safetyMargin));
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
  await refreshAllReminders(db);
}

/** Replaces all data with that of a backup file, and the reminders with those of its tasks. */
export async function restoreBackup(db: SQLiteDatabase, backup: Backup): Promise<void> {
  await inTurn(async () => {
    const [tasks, session] = await Promise.all([listActiveTasks(db), getFocusSession(db)]);
    await replaceData(db, backup);
    await safeCancel(tasks.flatMap((task) => task.notificationIds));
    if (session?.notificationId) await safeCancel([session.notificationId]);
  });
  const settings = await getSettings(db);
  applyLanguageSetting(settings.language);
  applyThemeSetting(settings.theme);
  notifyDataChanged();
  await refreshAllReminders(db);
}

/** Changes of single days are saved one after another, so none is lost. */
let lastDayChange: Promise<void> = Promise.resolve();

/** Gives one day working hours of its own, or (with null) those of its weekday again. */
export async function setDayHours(db: SQLiteDatabase, day: string, hours: number | null): Promise<void> {
  const change = lastDayChange.then(async () => {
    const settings = await getSettings(db);
    const dayHours = { ...settings.dayHours };
    if (hours === null) delete dayHours[day];
    else dayHours[day] = hours;
    await saveSettings(db, { ...settings, dayHours });
    notifyDataChanged();
  });
  lastDayChange = change.catch(() => undefined);
  await change;
  await refreshAllReminders(db);
}
