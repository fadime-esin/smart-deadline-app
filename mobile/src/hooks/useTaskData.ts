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
import { listActiveTasks, type Task } from "@/db/tasks";
import { workTime, type WorkTime } from "@/logic/capacity";
import { overloadAdvice, planWork, type OverloadAdvice, type Plan } from "@/logic/planner";
import { plannedWork, rankTasks, remainingWork, type Ranked } from "@/logic/priority";
import type { FocusSession } from "@/logic/focus";
import { studyDays, studyStreak, weekActivity } from "@/logic/streak";
import { onDataChanged } from "@/services/dataEvents";
import { loadWorkTime } from "@/services/taskService";

const REFRESH_INTERVAL_MS = 60 * 1000;

export type TaskWithWork = Task & { workTotal: number; workLeft: number };
export type RankedTask = Ranked<TaskWithWork>;

export interface TaskData {
  now: Date;
  settings: Settings;
  time: WorkTime;
  tasks: TaskWithWork[];
  /** Active tasks in priority order (urgent first, then overdue, then by score). */
  ranked: RankedTask[];
  plan: Plan;
  advice: OverloadAdvice[];
  titles: ReadonlyMap<number, string>;
  /** Ids of the active tasks marked as urgent. */
  urgentIds: ReadonlySet<number>;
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
  const [time, setTime] = useState<WorkTime>(() => workTime(DEFAULT_SETTINGS.weekdayHours, new Date()));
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
    }));
    const ranked = rankTasks(tasks, now, time);
    const plan = planWork(tasks, now, time);
    return {
      now,
      settings,
      time,
      tasks,
      ranked,
      plan,
      advice: overloadAdvice(plan, tasks),
      titles: new Map(tasks.map((task) => [task.id, task.title])),
      urgentIds: new Set(tasks.filter((task) => task.urgent).map((task) => task.id)),
      focus,
      streak: studyStreak(days, now),
      week: weekActivity(days, now),
      loaded,
      reload,
    };
  }, [rawTasks, settings, now, time, loaded, reload, focus, days]);
}
