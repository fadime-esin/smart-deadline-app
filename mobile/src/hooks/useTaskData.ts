/**
 * Shared data for the Focus, Tasks and Week tabs: active tasks, settings,
 * the working-time situation, and everything derived from them (priority
 * ranking, work plan, overload advice), plus the open focus session and the
 * study streak. Reloads whenever the screen comes into view, when the app
 * returns to the foreground, when another screen saves a change (for example
 * new working hours), and every minute (which also starts a fresh day's
 * working hours after midnight).
 */

import { useFocusEffect } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";

import { listSessionTimes } from "@/db/sessions";
import { DEFAULT_SETTINGS, getFocusSession, getSettings, type Settings } from "@/db/settings";
import { EXAM_CATEGORY, listActiveTasks, type Task } from "@/db/tasks";
import { dailyHours, workTime, type WorkTime } from "@/logic/capacity";
import {
  hoursAdvice,
  overloadAdvice,
  planWork,
  reduceFirst,
  type HoursAdvice,
  type OverloadAdvice,
  type Plan,
} from "@/logic/planner";
import { plannedWork, rankTasks, remainingWork, type Ranked } from "@/logic/priority";
import type { FocusSession } from "@/logic/focus";
import { taskStatus, type TaskStatus } from "@/logic/status";
import { studyDays, studyStreak, weekActivity } from "@/logic/streak";
import { onDataChanged } from "@/services/dataEvents";
import { loadWorkTime } from "@/services/taskService";

const REFRESH_INTERVAL_MS = 60 * 1000;

export type TaskWithWork = Task & {
  workTotal: number;
  workLeft: number;
  /** True if the deadline cannot be moved (an exam). */
  fixed: boolean;
};
export type RankedTask = Ranked<TaskWithWork>;

export interface TaskData {
  now: Date;
  settings: Settings;
  time: WorkTime;
  tasks: TaskWithWork[];
  /** Active tasks in the order of the plan (urgent first, then by deadline, so overdue tasks lead the rest). */
  ranked: RankedTask[];
  plan: Plan;
  /** The tasks that do not fit before their deadlines. */
  advice: OverloadAdvice[];
  /** What to reduce or postpone first to make room for them. */
  reduce: ReturnType<typeof reduceFirst>;
  /** Which working hours would solve the overload (null if there is none). */
  hoursAdvice: HoursAdvice | null;
  titles: ReadonlyMap<number, string>;
  /** Whether a task will be finished in time, next to all the others (see logic/status.ts). */
  statusOf: (task: TaskWithWork) => TaskStatus;
  /** The running or paused focus session, if any. */
  focus: FocusSession | null;
  /** Days in a row with logged work (see logic/streak.ts). */
  streak: number;
  /** Days of the current week with logged work, Monday first. */
  week: boolean[];
  loaded: boolean;
  reload: () => Promise<void>;
}

export function useTaskData(): TaskData {
  const db = useSQLiteContext();
  const [rawTasks, setRawTasks] = useState<Task[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [now, setNow] = useState(() => new Date());
  const [time, setTime] = useState<WorkTime>(() =>
    workTime(DEFAULT_SETTINGS.weekdayHours, new Date(), 0, DEFAULT_SETTINGS),
  );
  const [loaded, setLoaded] = useState(false);
  const [focus, setFocus] = useState<FocusSession | null>(null);
  const [days, setDays] = useState<ReadonlySet<string>>(() => new Set());

  /** Counts reloads, so an older reload that finishes late cannot overwrite newer data. */
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const request = ++latest.current;
    const current = new Date();
    const [activeTasks, loadedSettings, session, times] = await Promise.all([
      listActiveTasks(db),
      getSettings(db),
      getFocusSession(db),
      listSessionTimes(db),
    ]);
    const loadedTime = await loadWorkTime(db, loadedSettings, current);
    if (request !== latest.current) return;
    setRawTasks(activeTasks);
    setFocus(session);
    setDays(studyDays(times));
    setTime(loadedTime);
    setSettings(loadedSettings);
    setNow(current);
    setLoaded(true);
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") reload();
    });
    const timer = setInterval(reload, REFRESH_INTERVAL_MS);
    const stopListening = onDataChanged(reload);
    return () => {
      stopListening();
      subscription.remove();
      clearInterval(timer);
    };
  }, [reload]);

  return useMemo(() => {
    const margin = settings.safetyMargin;
    const tasks = rawTasks.map((task) => ({
      ...task,
      workTotal: plannedWork(task.estimatedHours, margin),
      workLeft: remainingWork(task.estimatedHours, task.loggedHours, margin),
      fixed: task.categoryName === EXAM_CATEGORY,
    }));
    const plan = planWork(tasks, now, time);
    const ranked = rankTasks(tasks, now, time, new Set(plan.shortfalls.map((s) => s.taskId)));
    const advice = overloadAdvice(plan, tasks);
    return {
      now,
      settings,
      time,
      tasks,
      ranked,
      plan,
      advice,
      reduce: reduceFirst(advice, tasks),
      hoursAdvice: hoursAdvice(tasks, now, time),
      titles: new Map(tasks.map((task) => [task.id, task.title])),
      statusOf: (task: TaskWithWork) => taskStatus(task, tasks, now, time),
      focus,
      streak: studyStreak(days, now, (day) => dailyHours(day, time) === 0),
      week: weekActivity(days, now),
      loaded,
      reload,
    };
  }, [rawTasks, settings, now, time, loaded, reload, focus, days]);
}
