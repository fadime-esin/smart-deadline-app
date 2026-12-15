import { router, useLocalSearchParams } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useEffect, useState } from "react";

import { Sheet } from "@/components/Sheet";
import { TaskForm } from "@/components/TaskForm";
import { listCategories, listCourses, type Category } from "@/db/tasks";
import { useI18n } from "@/i18n";
import { hapticSuccess } from "@/services/haptics";
import { checkWorkload, saveTask } from "@/services/taskService";

/**
 * Reads an optional "YYYY-MM-DD" date (e.g. a day chosen in the week view)
 * and returns that day at 23:59, or undefined if it is missing, invalid or
 * already over.
 */
function deadlineFromParam(value: string | undefined): Date | undefined {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return undefined;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 23, 59);
  return date.getTime() > Date.now() ? date : undefined;
}

/** Sheet for adding a new task ("+" in the dock; a long press starts it as urgent). */
export default function NewTaskSheet() {
  const db = useSQLiteContext();
  const { t } = useI18n();
  const { date, urgent } = useLocalSearchParams<{ date?: string; urgent?: string }>();
  const [categories, setCategories] = useState<Category[]>([]);
  const [courses, setCourses] = useState<string[]>([]);

  useEffect(() => {
    listCategories(db).then(setCategories);
    listCourses(db).then(setCourses);
  }, [db]);

  return (
    <Sheet tik={{ pose: "point" }}>
      <TaskForm
        heading={t(urgent === "1" ? "screen.urgentTask" : "screen.newTask")}
        categories={categories}
        courses={courses}
        initialDeadline={deadlineFromParam(date)}
        initialUrgent={urgent === "1"}
        submitLabel={t("form.add")}
        onCheck={(input, weight) => checkWorkload(db, input, weight)}
        onSubmit={async (input) => {
          await saveTask(db, input);
          hapticSuccess();
          router.back();
        }}
      />
    </Sheet>
  );
}
