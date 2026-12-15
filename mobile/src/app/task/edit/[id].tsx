import { router, useLocalSearchParams } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useEffect, useState } from "react";

import { Sheet } from "@/components/Sheet";
import { TaskForm } from "@/components/TaskForm";
import { getTask, listCategories, listCourses, type Category, type Task } from "@/db/tasks";
import { useI18n } from "@/i18n";
import { hapticSuccess } from "@/services/haptics";
import { checkWorkload, saveTask } from "@/services/taskService";

/** Sheet for changing a task's title, course, category, deadline, hours, urgency or note. */
export default function EditTaskSheet() {
  const db = useSQLiteContext();
  const { t } = useI18n();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [task, setTask] = useState<Task | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [courses, setCourses] = useState<string[]>([]);

  useEffect(() => {
    getTask(db, Number(id)).then(setTask);
    listCategories(db).then(setCategories);
    listCourses(db).then(setCourses);
  }, [db, id]);

  if (!task) return <Sheet>{null}</Sheet>;

  return (
    <Sheet tik={{ pose: "point" }}>
      <TaskForm
        key={task.id}
        heading={t("screen.editTask")}
        categories={categories}
        courses={courses}
        initial={{
          title: task.title,
          course: task.course,
          description: task.description,
          categoryId: task.categoryId,
          deadline: task.deadline,
          estimatedHours: task.estimatedHours,
          reminders: task.reminders,
          urgent: task.urgent,
        }}
        submitLabel={t("common.save")}
        onCheck={(input, weight) => checkWorkload(db, input, weight, task)}
        onSubmit={async (input) => {
          await saveTask(db, input, task);
          hapticSuccess();
          router.back();
        }}
      />
    </Sheet>
  );
}
