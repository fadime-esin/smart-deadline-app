/**
 * Focus sessions (see logic/focus.ts) kept in step with the database and the
 * "goal reached" notification. At most one session exists at a time.
 *
 * Finishing a session logs the measured time with logWork, so it counts
 * exactly like time entered by hand (remaining work, today's plan, reminders,
 * study streak).
 */

import type { SQLiteDatabase } from "expo-sqlite";

import { getFocusSession, setFocusSession } from "@/db/settings";
import {
  elapsedMs,
  loggableHours,
  pauseSession,
  resumeSession,
  startSession,
  targetReachedAt,
  type FocusSession,
} from "@/logic/focus";
import { cancelReminders, scheduleFocusDone } from "@/services/notifications";
import { logWork } from "@/services/taskService";

export { getFocusSession };

async function cancelNotification(session: FocusSession | null): Promise<void> {
  if (!session?.notificationId) return;
  try {
    await cancelReminders([session.notificationId]);
  } catch (error) {
    console.warn("Could not cancel the focus notification", error);
  }
}

/** Saves a running session together with a fresh "goal reached" notification. */
async function saveRunning(
  db: SQLiteDatabase,
  session: FocusSession,
  title: string,
  targetHours: number,
): Promise<FocusSession> {
  let notificationId: string | null = null;
  const at = targetReachedAt(session, targetHours);
  if (at) {
    try {
      notificationId = await scheduleFocusDone(session.taskId, title, at);
    } catch (error) {
      console.warn("Could not schedule the focus notification", error);
    }
  }
  const saved = { ...session, notificationId };
  await setFocusSession(db, saved);
  return saved;
}

/**
 * Starts a session for a task. A session of another task must be finished or
 * discarded first; for the same task the existing session is returned.
 */
export async function startFocus(
  db: SQLiteDatabase,
  taskId: number,
  title: string,
  targetHours: number,
  now = new Date(),
): Promise<FocusSession> {
  const existing = await getFocusSession(db);
  if (existing?.taskId === taskId) return existing;
  if (existing) throw new Error("Another focus session is still open");
  return saveRunning(db, startSession(taskId, now), title, targetHours);
}

export async function pauseFocus(db: SQLiteDatabase, session: FocusSession, now = new Date()): Promise<FocusSession> {
  await cancelNotification(session);
  const paused = { ...pauseSession(session, now), notificationId: null };
  await setFocusSession(db, paused);
  return paused;
}

export async function resumeFocus(
  db: SQLiteDatabase,
  session: FocusSession,
  title: string,
  targetHours: number,
  now = new Date(),
): Promise<FocusSession> {
  return saveRunning(db, resumeSession(session, now), title, targetHours);
}

/**
 * Ends the session and logs its time. Returns the hours logged (0 if it was
 * too short). `worked` replaces the measured time when the user corrected it
 * (a forgotten timer): the hours really worked and when that work ended.
 */
export async function finishFocus(
  db: SQLiteDatabase,
  session: FocusSession,
  worked?: { hours: number; until: Date },
): Promise<number> {
  await cancelNotification(session);
  await setFocusSession(db, null);
  const now = new Date();
  const hours = worked ? worked.hours : loggableHours(elapsedMs(session, now));
  if (hours > 0) await logWork(db, session.taskId, hours, worked?.until ?? now);
  return hours;
}

/** Ends the session without logging anything. */
export async function discardFocus(db: SQLiteDatabase): Promise<void> {
  const session = await getFocusSession(db);
  await cancelNotification(session);
  await setFocusSession(db, null);
}
