import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";

import { Chip } from "@/components/Chip";
import { CategoryTile } from "@/components/CategoryTile";
import { Screen, type ScrollHandle } from "@/components/Screen";
import { TaskRow } from "@/components/TaskRow";
import { Tik } from "@/components/Tik";
import { Title } from "@/components/Title";
import { getSettings } from "@/db/settings";
import { listCompletedTasks, type Task } from "@/db/tasks";
import { useTaskData, type RankedTask, type TaskData } from "@/hooks/useTaskData";
import { useI18n } from "@/i18n";
import { estimateUsedUp, plannedWork } from "@/logic/priority";
import { hapticSelection } from "@/services/haptics";
import { useColors } from "@/theme/colors";
import { CATEGORY_ORDER } from "@/theme/icons";
import { fadeIn } from "@/theme/motion";

const openTask = (id: number) => router.push({ pathname: "/task/[id]", params: { id: String(id) } });

/** How many completed tasks the list shows (newest first). */
const COMPLETED_SHOWN = 30;

/**
 * Tasks tab: every active task in the order of the plan (urgent tasks first,
 * then by deadline, so the first one is also the one on the Focus tab),
 * filterable by category with icon chips. Overdue tasks stand apart
 * in a section of their own at the top; the "overdue" warning on the Focus
 * tab opens this screen there. Completed tasks are folded
 * away behind one chip.
 */
export default function TasksScreen() {
  const db = useSQLiteContext();
  const colors = useColors();
  const { t, category: categoryLabel } = useI18n();
  const data = useTaskData();
  const [filter, setFilter] = useState<string | null>(null);
  const [completed, setCompleted] = useState<Task[]>([]);
  const [margin, setMargin] = useState(0);
  const [showCompleted, setShowCompleted] = useState(false);

  // Opened from the "overdue" warning: shows the overdue section of all categories.
  const scroll = useRef<ScrollHandle>(null);
  const { overdue: overdueRequest } = useLocalSearchParams<{ overdue?: string }>();
  useEffect(() => {
    if (!overdueRequest) return;
    setFilter(null);
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [overdueRequest]);

  useFocusEffect(
    useCallback(() => {
      listCompletedTasks(db).then(setCompleted);
      getSettings(db).then((settings) => setMargin(settings.safetyMargin));
    }, [db]),
  );

  const shown = data.ranked.filter((task) => !filter || task.categoryName === filter);
  const overdue = shown.filter((task) => task.priority.state === "overdue");
  const upcoming = shown.filter((task) => task.priority.state !== "overdue");
  const done = completed.filter((task) => !filter || task.categoryName === filter);

  return (
    <Screen scroll dock safeTop scrollRef={scroll}>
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

      {data.loaded && shown.length === 0 && (
        <View style={styles.empty}>
          <Tik pose="sleep" size={150} say={t(filter ? "tasks.empty.category" : "tasks.empty")} />
        </View>
      )}

      {overdue.length > 0 && (
        <View style={styles.list}>
          <View style={styles.sectionHead}>
            <Ionicons name="warning" size={22} color={colors.overdue} />
            <Title size={26} color={colors.overdue} underline={false}>
              {`${t("tasks.overdue")} · ${overdue.length}`}
            </Title>
          </View>
          <ActiveTasks tasks={overdue} now={data.now} statusOf={data.statusOf} />
        </View>
      )}

      {upcoming.length > 0 && (
        <View style={styles.list}>
          {/* Without overdue tasks there is only one list, which needs no name. */}
          {overdue.length > 0 && <Title size={26} underline={false}>{t("tasks.upcoming")}</Title>}
          <ActiveTasks tasks={upcoming} now={data.now} statusOf={data.statusOf} />
        </View>
      )}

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
              course={task.course}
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

function ActiveTasks({
  tasks,
  now,
  statusOf,
}: {
  tasks: RankedTask[];
  now: Date;
  statusOf: TaskData["statusOf"];
}) {
  return tasks.map((task) => (
    <Animated.View key={task.id} entering={fadeIn}>
      <TaskRow
        title={task.title}
        course={task.course}
        category={task.categoryName}
        deadline={task.deadline}
        usedUp={estimateUsedUp(task)}
        now={now}
        urgent={task.urgent}
        priority={task.priority}
        explain={() => statusOf(task)}
        workLeft={task.workLeft}
        workTotal={task.workTotal}
        onPress={() => openTask(task.id)}
      />
    </Animated.View>
  ));
}

const styles = StyleSheet.create({
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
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
