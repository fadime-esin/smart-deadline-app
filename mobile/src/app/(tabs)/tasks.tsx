import { router, useFocusEffect } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";

import { Chip } from "@/components/Chip";
import { CategoryTile } from "@/components/CategoryTile";
import { Screen } from "@/components/Screen";
import { TaskRow } from "@/components/TaskRow";
import { Tik } from "@/components/Tik";
import { Title } from "@/components/Title";
import { TourTarget } from "@/components/Tour";
import { getSettings } from "@/db/settings";
import { listCompletedTasks, type Task } from "@/db/tasks";
import { useTaskData } from "@/hooks/useTaskData";
import { useI18n } from "@/i18n";
import { plannedWork } from "@/logic/priority";
import { hapticSelection } from "@/services/haptics";
import { CATEGORY_ORDER } from "@/theme/icons";
import { fadeIn } from "@/theme/motion";

const openTask = (id: number) => router.push({ pathname: "/task/[id]", params: { id: String(id) } });

/** How many completed tasks the list shows (newest first). */
const COMPLETED_SHOWN = 30;

/**
 * Tasks tab: every active task in priority order (urgent, overdue, then by
 * score), filterable by category with icon chips. Completed tasks are folded
 * away behind one chip.
 */
export default function TasksScreen() {
  const db = useSQLiteContext();
  const { t, category: categoryLabel } = useI18n();
  const data = useTaskData();
  const [filter, setFilter] = useState<string | null>(null);
  const [completed, setCompleted] = useState<Task[]>([]);
  const [margin, setMargin] = useState(0);
  const [showCompleted, setShowCompleted] = useState(false);

  useFocusEffect(
    useCallback(() => {
      listCompletedTasks(db).then(setCompleted);
      getSettings(db).then((settings) => setMargin(settings.safetyMargin));
    }, [db]),
  );

  const shown = data.ranked.filter((task) => !filter || task.categoryName === filter);
  const done = completed.filter((task) => !filter || task.categoryName === filter);

  return (
    <Screen scroll dock safeTop>
      <View style={styles.header}>
        <Title size={46} sparks style={styles.title}>
          {t("tab.tasks")}
        </Title>
        <Tik
          pose="clipboard"
          size={96}
          say={completed.length > 0 ? `✓ ${completed.length}` : undefined}
          bubbleSide="left"
        />
      </View>

      <TourTarget id="tasks.filters">
        <View style={styles.filters} accessibilityRole="radiogroup">
          <Chip
            label={t("tasks.all")}
            selected={filter === null}
            onPress={() => {
              hapticSelection();
              setFilter(null);
            }}
            accessibilityLabel={t("tasks.filter.all.a11y")}
          />
          {CATEGORY_ORDER.map((name) => (
            <Chip
              key={name}
              left={<CategoryTile category={name} size={26} />}
              label={categoryLabel(name)}
              selected={filter === name}
              onPress={() => {
                hapticSelection();
                setFilter(filter === name ? null : name);
              }}
              accessibilityLabel={t("tasks.filter.a11y", {
                category: categoryLabel(name),
              })}
            />
          ))}
        </View>
      </TourTarget>

      {data.loaded && shown.length === 0 && (
        <View style={styles.empty}>
          <Tik pose="sleep" size={150} say={t(filter ? "tasks.empty.category" : "tasks.empty")} />
        </View>
      )}

      <View style={styles.list}>
        {shown.map((task, index) => (
          <Animated.View key={task.id} entering={fadeIn}>
            <TaskRow
              title={task.title}
              category={task.categoryName}
              deadline={task.deadline}
              now={data.now}
              urgent={task.urgent}
              priority={task.priority}
              workLeft={task.workLeft}
              workTotal={task.workTotal}
              onPress={() => openTask(task.id)}
            />
          </Animated.View>
        ))}
      </View>

      {done.length > 0 && (
        <Chip
          icon={showCompleted ? "chevron-up" : "checkmark-done"}
          label={`${t("tasks.completed")} · ${done.length}`}
          onPress={() => {
            hapticSelection();
            setShowCompleted(!showCompleted);
          }}
          tone="soft"
          style={styles.alignStart}
          accessibilityLabel={t(showCompleted ? "tasks.completed.hide.a11y" : "tasks.completed.show.a11y", {
            count: done.length,
          })}
        />
      )}
      {showCompleted && (
        <View style={styles.list}>
          {done.slice(0, COMPLETED_SHOWN).map((task) => (
            <TaskRow
              key={task.id}
              title={task.title}
              category={task.categoryName}
              deadline={task.deadline}
              now={data.now}
              urgent={task.urgent}
              workLeft={0}
              workTotal={plannedWork(task.estimatedHours, margin)}
              completed
              onPress={() => openTask(task.id)}
            />
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
  },
  title: {
    flex: 1,
    paddingBottom: 12,
  },
  filters: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  empty: {
    alignItems: "center",
    paddingVertical: 24,
  },
  list: {
    gap: 12,
  },
  alignStart: {
    alignSelf: "flex-start",
  },
});
