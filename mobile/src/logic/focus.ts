/**
 * Focus timer: the user starts working on one task and the app measures the
 * time. When the session is finished, the measured time is logged as a work
 * session, exactly like time entered by hand.
 *
 * A session can be paused and resumed. It is stored in the database, so it
 * keeps running when the app is closed: only the moment it was (re)started and
 * the time collected before that are saved, and the elapsed time is always
 * recalculated from the clock.
 *
 * The target of a session is the time the plan gives the task today; when the
 * plan gives it nothing today (e.g. the user starts a task from the list), the
 * target is the remaining work, at most DEFAULT_TARGET_HOURS.
 *
 * A timer is easily forgotten. When the measured time is far over the target,
 * the app asks how long the user really worked before it logs anything.
 *
 * All functions are pure, so they can be unit-tested.
 */

import { MS_PER_HOUR } from "./capacity";

/** Target used when the plan gives the task no time today. */
export const DEFAULT_TARGET_HOURS = 1;

/** Sessions shorter than this are not logged. */
export const MIN_LOGGED_MINUTES = 1;

export interface FocusSession {
  taskId: number;
  /** When the session was started or last resumed; null while paused. */
  startedAt: Date | null;
  /** Time collected before `startedAt` (from earlier running periods). */
  collectedMs: number;
  /** The "goal reached" notification scheduled for this session, if any. */
  notificationId: string | null;
}

export function startSession(taskId: number, now: Date): FocusSession {
  return { taskId, startedAt: now, collectedMs: 0, notificationId: null };
}

export function isRunning(session: FocusSession): boolean {
  return session.startedAt !== null;
}

/** Total time worked in the session up to `now`. */
export function elapsedMs(session: FocusSession, now: Date): number {
  const running = session.startedAt ? Math.max(0, now.getTime() - session.startedAt.getTime()) : 0;
  return session.collectedMs + running;
}

export function pauseSession(session: FocusSession, now: Date): FocusSession {
  if (!session.startedAt) return session;
  return { ...session, startedAt: null, collectedMs: elapsedMs(session, now) };
}

export function resumeSession(session: FocusSession, now: Date): FocusSession {
  if (session.startedAt) return session;
  return { ...session, startedAt: now };
}

/** The target of a session in hours (see the file comment). */
export function focusTargetHours(plannedTodayHours: number, workLeft: number): number {
  if (plannedTodayHours > 0) return plannedTodayHours;
  if (workLeft > 0) return Math.min(workLeft, DEFAULT_TARGET_HOURS);
  return DEFAULT_TARGET_HOURS;
}

/** Sessions longer than this are always checked, unless their target is about as long. */
const LONG_SESSION_HOURS = 6;

/** True if the measured time looks like a forgotten timer rather than real work. */
export function looksForgotten(ms: number, targetHours: number): boolean {
  const limit = Math.min(
    targetHours + Math.max(1, targetHours / 2),
    Math.max(LONG_SESSION_HOURS, targetHours + 1),
  );
  return ms / MS_PER_HOUR > limit;
}

/**
 * When the user stopped working if they worked only `hours` of a session that
 * kept running until `now`. A timer forgotten last night then counts for
 * yesterday, not for today.
 */
export function workedUntil(session: FocusSession, hours: number, now: Date): Date {
  if (!session.startedAt) return now;
  const end = session.startedAt.getTime() + Math.max(0, hours * MS_PER_HOUR - session.collectedMs);
  return new Date(Math.min(end, now.getTime()));
}

/** The moment the target is reached if the session keeps running, or null while paused. */
export function targetReachedAt(session: FocusSession, targetHours: number): Date | null {
  if (!session.startedAt) return null;
  const leftMs = targetHours * MS_PER_HOUR - session.collectedMs;
  return new Date(session.startedAt.getTime() + Math.max(0, leftMs));
}

/**
 * The hours to log for an elapsed time: whole minutes only, and 0 when the
 * session was shorter than MIN_LOGGED_MINUTES.
 */
export function loggableHours(ms: number): number {
  const minutes = Math.floor(ms / 60000);
  return minutes >= MIN_LOGGED_MINUTES ? minutes / 60 : 0;
}

/** "07:05", "47:12" or "1:02:03" (hours only when needed). */
export function formatClock(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  const two = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${two(m)}:${two(s)}`;
}

/** Stored form of a session (JSON in the settings table). */
export function serializeSession(session: FocusSession): string {
  return JSON.stringify({
    taskId: session.taskId,
    startedAt: session.startedAt ? session.startedAt.toISOString() : null,
    collectedMs: session.collectedMs,
    notificationId: session.notificationId,
  });
}

/** Reads a stored session; returns null for missing or damaged data. */
export function parseSession(raw: string | null | undefined): FocusSession | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Record<string, unknown>;
    const { taskId, startedAt, collectedMs, notificationId } = value;
    if (typeof taskId !== "number" || typeof collectedMs !== "number" || collectedMs < 0) return null;
    let started: Date | null = null;
    if (typeof startedAt === "string") {
      started = new Date(startedAt);
      if (Number.isNaN(started.getTime())) return null;
    } else if (startedAt !== null) {
      return null;
    }
    return {
      taskId,
      startedAt: started,
      collectedMs,
      notificationId: typeof notificationId === "string" ? notificationId : null,
    };
  } catch {
    return null;
  }
}
