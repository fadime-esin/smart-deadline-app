import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/Button";
import { Chip } from "@/components/Chip";
import { OverloadHint } from "@/components/OverloadHint";
import { Ring } from "@/components/Ring";
import { Screen } from "@/components/Screen";
import { Tik, type TikPose } from "@/components/Tik";
import { Title } from "@/components/Title";
import { TourTarget } from "@/components/Tour";
import { UrgencyMark } from "@/components/UrgencyMark";
import { useTaskData, type RankedTask } from "@/hooks/useTaskData";
import { useI18n, type TranslationKey } from "@/i18n";
import { elapsedMs, formatClock, isRunning } from "@/logic/focus";
import { estimateUsedUp } from "@/logic/priority";
import type { TaskStatus } from "@/logic/status";
import { hapticLight } from "@/services/haptics";
import { fonts, radius, useColors } from "@/theme/colors";
import { fadeIn } from "@/theme/motion";

/** Weekday keys Monday first (values are Date.getDay() indexes). */
const WEEK: TranslationKey[] = [
  "weekday.short.1",
  "weekday.short.2",
  "weekday.short.3",
  "weekday.short.4",
  "weekday.short.5",
  "weekday.short.6",
  "weekday.short.0",
];

function greetingKey(hour: number): TranslationKey {
  if (hour < 5) return "greeting.night";
  if (hour < 12) return "greeting.morning";
  if (hour < 18) return "greeting.afternoon";
  return "greeting.evening";
}

/** Below this height (without the system bars) the Focus tab is drawn smaller, so the Start button stays above the dock. */
const COMPACT_HEIGHT = 740;

const openTask = (id: number) => router.push({ pathname: "/task/[id]", params: { id: String(id) } });
const openFocus = (id: number) => router.push({ pathname: "/focus/[id]", params: { id: String(id) } });

/**
 * Focus tab, the home screen: ONE thing to do now. A big card shows the task
 * the plan gives the first working time today (urgent tasks first, then the
 * nearest deadline) with a Start button for the focus timer. Everything else
 * is small: the week's study days, the streak, the next tasks as chips, tasks
 * whose estimated time is used up (finished or not?), and a warning chip when
 * the workload does not fit.
 */
export default function FocusScreen() {
  const colors = useColors();
  const { t, f } = useI18n();
  const data = useTaskData();
  const insets = useSafeAreaInsets();
  const compact = useWindowDimensions().height - insets.top - insets.bottom < COMPACT_HEIGHT;
  const { ranked, plan, now, focus, advice } = data;
  const byId = new Map(ranked.map((task) => [task.id, task]));

  const today = plan.days[0];
  const planned = today.allocations.filter((a) => byId.has(a.taskId));
  const hero = focus ? byId.get(focus.taskId) : planned[0] ? byId.get(planned[0].taskId) : undefined;
  const plannedFor = (id: number) => today.allocations.find((a) => a.taskId === id)?.hours ?? 0;
  const overdue = ranked.filter((task) => task.priority.state === "overdue");
  const next = (planned.length > 0 ? planned.map((a) => byId.get(a.taskId)!) : ranked)
    .filter((task) => task.id !== hero?.id && task.priority.state !== "overdue")
    .slice(0, 3);
  // Not in the plan any more (no work left), but nobody has said that they are finished.
  const usedUp = ranked.filter(
    (task) => estimateUsedUp(task) && task.priority.state !== "overdue" && task.id !== hero?.id,
  );

  const name = data.settings.userName.trim();
  const greeting = t(greetingKey(now.getHours()));

  let pose: TikPose = "point";
  let say = t("tik.start");
  if (!data.loaded) {
    say = "";
  } else if (ranked.length === 0) {
    pose = "wave";
    say = t("tik.empty");
  } else if (focus) {
    pose = "read";
    say = t("tik.focus");
  } else if (!hero && overdue.length > 0) {
    // Overdue tasks are not in the plan, but the day is not "all done" while there are any.
    pose = "worried";
    say = t("tik.overdue");
  } else if (!hero) {
    pose = data.time.workedToday > 0 ? "cheer" : "sleep";
    say = t(data.time.workedToday > 0 ? "tik.doneToday" : "tik.free");
  } else if (hero.urgent) {
    say = t("tik.urgent");
  }

  return (
    <Screen scroll dock safeTop>
      <View style={styles.header}>
        <Title size={36} underline={false} style={styles.greeting} numberOfLines={2}>
          {name ? t("greeting.withName", { greeting, name }) : greeting}
        </Title>
        <Chip
          icon="flame"
          iconColor={data.streak > 0 ? "#f08a24" : colors.textMuted}
          label={String(data.streak)}
          accessibilityLabel={t("streak.a11y", { count: data.streak })}
        />
        <TourTarget id="focus.settings">
          <Chip
            icon="settings-outline"
            onPress={() => router.push("/settings")}
            accessibilityLabel={t("screen.settings")}
          />
        </TourTarget>
      </View>

      <View
        style={styles.week}
        accessible
        accessibilityLabel={t("week.studied.a11y", {
          days:
            WEEK.filter((_, i) => data.week[i])
              .map((key) => t(key))
              .join(", ") || "-",
        })}
      >
        {WEEK.map((key, index) => {
          const isToday = (now.getDay() + 6) % 7 === index;
          const studied = data.week[index];
          return (
            <View key={key} style={styles.day}>
              <Text style={[styles.dayLetter, { color: isToday ? colors.text : colors.textMuted }]}>{t(key)}</Text>
              <View
                style={[
                  styles.dot,
                  {
                    backgroundColor: studied ? colors.ring : colors.ringTrack,
                  },
                  isToday && {
                    borderColor: colors.primary,
                    borderWidth: 3,
                    backgroundColor: studied ? colors.ring : colors.primary,
                  },
                ]}
              >
                {studied && <Ionicons name="checkmark" size={12} color={colors.background} />}
              </View>
            </View>
          );
        })}
      </View>

      {overdue.length > 0 && (
        <Chip
          tone="danger"
          icon="warning"
          label={t("focus.overdue", { count: overdue.length })}
          onPress={() =>
            // Overdue tasks are the first section there. The time makes every tap a new request.
            router.navigate({ pathname: "/tasks", params: { overdue: String(Date.now()) } })
          }
          accessibilityLabel={t("focus.overdue.a11y", { count: overdue.length })}
          style={styles.alignStart}
        />
      )}

      <TourTarget id="focus.hero" style={styles.heroArea}>
        <Tik
          pose={pose}
          size={compact && hero ? 72 : pose === "point" || pose === "read" ? 112 : 132}
          say={say || undefined}
          style={styles.tik}
        />
        {hero ? (
          <HeroCard
            task={hero}
            plannedToday={plannedFor(hero.id)}
            running={focus?.taskId === hero.id ? focus : null}
            compact={compact}
            explain={() => data.statusOf(hero)}
          />
        ) : data.loaded && ranked.length === 0 ? (
          <Animated.View
            entering={fadeIn}
            style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Button
              variant="primary"
              size="lg"
              icon="add"
              label={t("task.add")}
              onPress={() => router.push("/task/new")}
            />
          </Animated.View>
        ) : null}
      </TourTarget>

      {advice.length > 0 && (
        <View style={styles.overload}>
          <Chip
            tone="danger"
            icon="alert-circle"
            label={t("focus.overload", {
              hours: f.hoursShort(advice.reduce((sum, a) => sum + a.hoursShort, 0)),
              day: f.relativeDay(advice[0].deadline, now),
            })}
            accessibilityLabel={t("focus.overload.a11y", {
              hours: f.hours(advice.reduce((sum, a) => sum + a.hoursShort, 0)),
            })}
            onPress={() => router.push("/week")}
            style={styles.alignStart}
          />
          {data.hoursAdvice && <OverloadHint advice={data.hoursAdvice} titles={data.titles} />}
        </View>
      )}

      {usedUp.length > 0 && (
        <View style={styles.nextRow}>
          {usedUp.map((task) => (
            <Chip
              key={task.id}
              icon="help-circle"
              tone="soft"
              label={t("usedUp.home", { title: task.title })}
              onPress={() => openTask(task.id)}
              accessibilityLabel={t("usedUp.home.a11y", { title: task.title })}
              style={styles.nextChip}
            />
          ))}
        </View>
      )}

      {next.length > 0 && (
        <View style={styles.nextBlock}>
          <Title size={24} underline sparks={false}>
            {t("focus.next")}
          </Title>
          <View style={styles.nextRow}>
            {next.map((task) => (
              <Chip
                key={task.id}
                label={task.title}
                right={<UrgencyMark state={task.priority.state} urgent={task.urgent} size={24} />}
                onPress={() => openTask(task.id)}
                style={styles.nextChip}
                accessibilityLabel={`${task.title}, ${t(`urgency.${task.priority.state}`)}`}
              />
            ))}
          </View>
        </View>
      )}
    </Screen>
  );
}

/** The one task to work on now, with its ring and the Start (or Continue) button. */
function HeroCard({
  task,
  plannedToday,
  running,
  compact,
  explain,
}: {
  task: RankedTask;
  plannedToday: number;
  running: ReturnType<typeof useTaskData>["focus"];
  compact: boolean;
  explain: () => TaskStatus;
}) {
  const colors = useColors();
  const { t, f, category } = useI18n();
  const [clock, setClock] = useState(() => new Date());
  const done = task.workTotal > 0 ? 1 - task.workLeft / task.workTotal : 0;

  // A running session shows its live time.
  useEffect(() => {
    if (!running || !isRunning(running)) return;
    const timer = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(timer);
  }, [running]);

  return (
    <Animated.View
      entering={fadeIn}
      style={[
        styles.hero,
        compact && styles.heroCompact,
        { backgroundColor: colors.primarySoft, borderColor: colors.primary },
      ]}
    >
      <Pressable
        onPress={() => openTask(task.id)}
        accessibilityRole="button"
        accessibilityLabel={t("focus.hero.a11y", {
          title: task.title,
          category: category(task.categoryName),
          level: t(`urgency.${task.priority.state}`),
        })}
        style={compact ? styles.heroTopCompact : styles.heroTop}
      >
        <Title size={compact ? 28 : 38} underline numberOfLines={compact ? 1 : 2}>
          {task.title}
        </Title>
        {!!task.course && (
          <Text style={[styles.course, { color: colors.textMuted }]} numberOfLines={1}>
            {task.course}
          </Text>
        )}
        <UrgencyMark state={task.priority.state} urgent={task.urgent} size={compact ? 26 : 34} labeled explain={explain} />
      </Pressable>

      <View style={styles.heroMiddle}>
        <Ring size={compact ? 96 : 132} stroke={compact ? 9 : 11} progress={done}>
          {running ? (
            <>
              <Text style={[styles.ringBig, compact && styles.ringBigCompact, { color: colors.text }]}>
                {formatClock(elapsedMs(running, clock))}
              </Text>
              <Text style={[styles.ringSmall, { color: colors.textMuted }]}>
                {isRunning(running) ? t("focus.running") : t("focus.paused")}
              </Text>
            </>
          ) : (
            <>
              <Text style={[styles.ringBig, compact && styles.ringBigCompact, { color: colors.text }]}>
                {f.hoursShort(plannedToday || task.workLeft)}
              </Text>
              <Text style={[styles.ringSmall, { color: colors.textMuted }]}>
                {plannedToday > 0 ? t("focus.today") : t("focus.left")}
              </Text>
            </>
          )}
        </Ring>
        <View style={styles.facts}>
          <Chip
            icon="hourglass-outline"
            label={f.hoursShort(task.workLeft)}
            accessibilityLabel={t("detail.left.a11y", {
              hours: f.hours(task.workLeft),
            })}
          />
          <Chip
            icon="flag-outline"
            label={f.relativeDay(task.deadline, new Date())}
            accessibilityLabel={t("detail.deadline.a11y", {
              date: f.dateTime(task.deadline),
            })}
          />
        </View>
      </View>

      <View style={styles.actions}>
        <Button
          variant="primary"
          size="lg"
          icon={running ? "play-forward" : "play"}
          label={running ? t("focus.continue") : t("focus.start")}
          onPress={() => {
            hapticLight();
            openFocus(task.id);
          }}
          style={styles.flex}
        />
        <Button
          size="lg"
          icon="ellipsis-horizontal"
          onPress={() => openTask(task.id)}
          accessibilityLabel={t("focus.more.a11y")}
        />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  greeting: {
    flex: 1,
  },
  week: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 4,
  },
  day: {
    alignItems: "center",
    gap: 6,
  },
  dayLetter: {
    fontSize: 13,
    fontFamily: fonts.bold,
  },
  dot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  alignStart: {
    alignSelf: "flex-start",
  },
  overload: {
    gap: 6,
  },
  heroArea: {
    marginTop: 4,
  },
  tik: {
    marginLeft: 8,
    marginBottom: -14,
    zIndex: 2,
  },
  hero: {
    borderRadius: radius.xl,
    borderWidth: 2,
    padding: 22,
    gap: 18,
  },
  heroCompact: {
    padding: 16,
    gap: 12,
  },
  heroTop: {
    gap: 10,
  },
  heroTopCompact: {
    gap: 4,
  },
  course: {
    fontSize: 15,
    fontFamily: fonts.bold,
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  flex: {
    flex: 1,
  },
  heroMiddle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 18,
  },
  ringBig: {
    fontSize: 30,
    fontFamily: fonts.heavy,
    fontVariant: ["tabular-nums"],
  },
  ringBigCompact: {
    fontSize: 22,
  },
  ringSmall: {
    fontSize: 14,
    fontFamily: fonts.bold,
    marginTop: -2,
  },
  facts: {
    flex: 1,
    gap: 10,
    alignItems: "flex-start",
  },
  emptyCard: {
    borderRadius: radius.xl,
    borderWidth: 2,
    padding: 28,
  },
  nextBlock: {
    gap: 10,
  },
  nextRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  nextChip: {
    maxWidth: "100%",
  },
});
