/** Reading and replacing all data of the user at once (see logic/backup.ts). */

import type { SQLiteDatabase } from "expo-sqlite";

import { getSettings, parseSettings, saveSettings, setFocusSession } from "@/db/settings";
import { listCategories } from "@/db/tasks";
import type { Backup, BackupTask } from "@/logic/backup";
import { parseCustomReminders } from "@/logic/reminders";

interface Row {
  id: number;
  title: string;
  course: string | null;
  description: string | null;
  category: string;
  deadline: string;
  estimated_hours: number;
  is_urgent: number;
  reminders: string | null;
  status: string;
  completed_at: string | null;
  created_at: string;
}

/** Everything that goes into a backup. A focus session that is still open is left out: its time is not logged yet. */
export async function readBackup(db: SQLiteDatabase, now: Date): Promise<Backup> {
  const [settings, rows, sessions] = await Promise.all([
    getSettings(db),
    db.getAllAsync<Row>(
      `SELECT t.id, t.title, t.course, t.description, c.name AS category, t.deadline, t.estimated_hours,
              t.is_urgent, t.reminders, t.status, t.completed_at, t.created_at
       FROM tasks t
       JOIN categories c ON c.id = t.category_id
       ORDER BY t.id`,
    ),
    db.getAllAsync<{ task_id: number; hours: number; logged_at: string }>(
      "SELECT task_id, hours, logged_at FROM work_sessions ORDER BY id",
    ),
  ]);
  const tasks = rows.map(
    (row): BackupTask => ({
      title: row.title,
      course: row.course,
      description: row.description,
      category: row.category,
      deadline: row.deadline,
      estimatedHours: row.estimated_hours,
      urgent: row.is_urgent === 1,
      reminders: parseCustomReminders(row.reminders),
      completed: row.status === "completed",
      completedAt: row.completed_at,
      createdAt: row.created_at,
      sessions: sessions
        .filter((session) => session.task_id === row.id)
        .map((session) => ({ hours: session.hours, loggedAt: session.logged_at })),
    }),
  );
  return { savedAt: now.toISOString(), settings: { ...settings }, tasks };
}

/**
 * Replaces all tasks, logged time and settings with those of a backup. It is
 * one transaction: if anything fails, everything stays as it was.
 */
export async function replaceData(db: SQLiteDatabase, backup: Backup): Promise<void> {
  const categories = new Map((await listCategories(db)).map((category) => [category.name, category.id]));
  await db.withTransactionAsync(async () => {
    await db.runAsync("DELETE FROM work_sessions");
    await db.runAsync("DELETE FROM tasks");
    for (const task of backup.tasks) {
      const { lastInsertRowId } = await db.runAsync(
        `INSERT INTO tasks (category_id, title, course, description, deadline, estimated_hours, is_urgent, reminders,
                            status, completed_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        categories.get(task.category)!,
        task.title,
        task.course,
        task.description,
        task.deadline,
        task.estimatedHours,
        task.urgent ? 1 : 0,
        task.reminders.length > 0 ? JSON.stringify(task.reminders) : null,
        task.completed ? "completed" : "active",
        task.completedAt,
        task.createdAt,
      );
      for (const session of task.sessions) {
        await db.runAsync(
          "INSERT INTO work_sessions (task_id, hours, logged_at) VALUES (?, ?, ?)",
          lastInsertRowId,
          session.hours,
          session.loggedAt,
        );
      }
    }
    await setFocusSession(db, null);
    await saveSettings(db, parseSettings(backup.settings));
  });
}
