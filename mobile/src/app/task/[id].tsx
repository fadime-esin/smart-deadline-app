import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useLocalSearchParams } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useEffect, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";

import { Button } from "@/components/Button";
import { CategoryTile } from "@/components/CategoryTile";
import { Chip } from "@/components/Chip";
import { EstimateUsedUp } from "@/components/EstimateUsedUp";
import { Ring } from "@/components/Ring";
import { Sheet } from "@/components/Sheet";
import { Title } from "@/components/Title";
import { UrgencyMark } from "@/components/UrgencyMark";
import { WorkedQuestion } from "@/components/WorkedQuestion";
import { listSessions, type WorkSession } from "@/db/sessions";
import { getFocusSession } from "@/db/settings";
import { getTask, type Task } from "@/db/tasks";
import { useTaskData } from "@/hooks/useTaskData";
import { useI18n } from "@/i18n";
import { MS_PER_HOUR } from "@/logic/capacity";
import {
  elapsedMs,
  focusTargetHours,
  loggableHours,
  looksForgotten,
  workedUntil,
  type FocusSession,
} from "@/logic/focus";
import { estimateUsedUp, plannedWork, remainingWork } from "@/logic/priority";
import { discardFocus, finishFocus } from "@/services/focusService";
import { hapticLight, hapticSuccess } from "@/services/haptics";
import { completeTask, deleteTask, logWork, needMoreTime, removeSession, restoreTask } from "@/services/taskService";
import { fonts, radius, useColors } from "@/theme/colors";
import { fadeIn } from "@/theme/motion";
import type { IconName } from "@/theme/icons";

/** Quick amounts for logging time by hand, in hours. */
const QUICK_LOG = [0.25, 0.5, 1, 1.5, 2] as const;

/**
 * Details of one task in a sheet: a ring with the progress, the deadline and
 * the work left, and four round actions (start the focus timer, log time,
 * edit, mark as done). Logged sessions and deleting are one tap further.
 * When the estimated time is used up, it asks whether the task is finished.
 */
export default function TaskDetailSheet() {
  const db = useSQLiteContext();
  const colors = useColors();
  const { t, f, category } = useI18n();
  const { id } = useLocalSearchParams<{ id: string }>();
  const data = useTaskData();
  const [task, setTask] = useState<Task | null | undefined>(undefined);
  const [sessions, setSessions] = useState<WorkSession[]>([]);
  const [logging, setLogging] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [logged, setLogged] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  /** The open focus session of this task if its timer seems to have been forgotten, while the question is shown. */
  const [forgotten, setForgotten] = useState<{ session: FocusSession; at: Date } | null>(null);

  const load = useCallback(async () => {
    const taskId = Number(id);
    const [loadedTask, loadedSessions] = await Promise.all([getTask(db, taskId), listSessions(db, taskId)]);
    setTask(loadedTask);
    setSessions(loadedSessions);
  }, [db, id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (task === undefined) return <Sheet>{null}</Sheet>;
  if (task === null) {
    return (
      <Sheet tik={{ pose: "worried" }}>
        <Title size={32}>{t("edit.missing")}</Title>
      </Sheet>
    );
  }

  const current = task;
  const margin = data.settings.safetyMargin;
  const total = plannedWork(current.estimatedHours, margin);
  const left = remainingWork(current.estimatedHours, current.loggedHours, margin);
  const percent = current.status === "completed" ? 100 : Math.round(total > 0 ? (1 - left / total) * 100 : 0);
  const ranked = data.ranked.find((r) => r.id === current.id);
  const state = ranked?.priority.state ?? "normal";
  const active = current.status === "active";
  const pose = !active ? "cheer" : state === "overdue" ? "worried" : "point";
  // "Today 18:00" already has the time; other days get it added ("Thu · 23:59").
  const day = f.relativeDay(current.deadline, data.now);
  const deadlineLabel = /\d\d:\d\d$/.test(day) ? day : `${day} · ${f.time(current.deadline)}`;

  async function start() {
    const open = await getFocusSession(db);
    if (open && open.taskId !== current.id) {
      const other = data.titles.get(open.taskId) ?? t("task.fallbackTitle");
      Alert.alert(t("detail.otherFocus.title"), t("detail.otherFocus.body", { title: other }), [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("detail.otherFocus.open"),
          onPress: () => router.replace({ pathname: "/focus/[id]", params: { id: String(open.taskId) } }),
        },
      ]);
      return;
    }
    hapticLight();
    router.replace({ pathname: "/focus/[id]", params: { id: String(current.id) } });
  }

  async function log(hours: number) {
    hapticSuccess();
    await logWork(db, current.id, hours);
    setLogging(false);
    setLogged(hours);
    await Promise.all([load(), data.reload()]);
  }

  const plannedToday = data.plan.days[0].allocations.find((a) => a.taskId === current.id)?.hours ?? 0;
  const targetHours = focusTargetHours(plannedToday, left);

  async function complete() {
    if (busy) return;
    // An open timer of this task is logged with it, so a forgotten one is checked first.
    const session = await getFocusSession(db);
    const at = new Date();
    if (session?.taskId === current.id && looksForgotten(elapsedMs(session, at), targetHours)) {
      setForgotten({ session, at });
      return;
    }
    setBusy(true);
    hapticSuccess();
    await completeTask(db, current);
    router.back();
  }

  /** The time really worked in a forgotten session is known: logs it and marks the task as done. */
  async function completeAfter({ session, at }: { session: FocusSession; at: Date }, hours: number) {
    setBusy(true);
    const worked = loggableHours(Math.round(hours * MS_PER_HOUR));
    if (worked > 0) await finishFocus(db, session, { hours: worked, until: workedUntil(session, worked, at) });
    else await discardFocus(db);
    hapticSuccess();
    await completeTask(db, current);
    router.back();
  }

  async function addTime(hours: number) {
    setBusy(true);
    try {
      hapticSuccess();
      await needMoreTime(db, current.id, hours);
      await Promise.all([load(), data.reload()]);
    } finally {
      setBusy(false);
    }
  }

  if (forgotten) {
    return (
      <Sheet tik={{ pose: "worried" }} onClose={() => setForgotten(null)}>
        <WorkedQuestion
          measured={elapsedMs(forgotten.session, forgotten.at) / MS_PER_HOUR}
          target={targetHours}
          onAnswer={(hours) => void completeAfter(forgotten, hours)}
          disabled={busy}
        />
      </Sheet>
    );
  }

  function confirmDelete() {
    Alert.alert(t("delete.title"), t(sessions.length > 0 ? "delete.body.withTime" : "delete.body", { title: current.title }), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("common.delete"),
        style: "destructive",
        onPress: async () => {
          await deleteTask(db, current);
          router.back();
        },
      },
    ]);
  }

  function confirmRemoveSession(session: WorkSession) {
    Alert.alert(
      t("edit.removeSession.title"),
      t("edit.removeSession.body", { hours: f.hours(session.hours), date: f.dateTime(session.loggedAt) }),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("edit.remove"),
          style: "destructive",
          onPress: async () => {
            await removeSession(db, session.id);
            await Promise.all([load(), data.reload()]);
          },
        },
      ],
    );
  }

  return (
    <Sheet tik={{ pose }}>
      <View style={styles.header}>
        <CategoryTile category={current.categoryName} size={46} />
        <View style={styles.category}>
          <Text style={[styles.categoryText, { color: colors.textMuted }]} numberOfLines={1}>
            {category(current.categoryName)}
          </Text>
          {current.course && (
            <Text style={[styles.categoryText, { color: colors.text }]} numberOfLines={1}>
              {current.course}
            </Text>
          )}
        </View>
        {active && (
          <UrgencyMark
            state={state}
            urgent={current.urgent}
            size={32}
            labeled
            explain={ranked && (() => data.statusOf(ranked))}
          />
        )}
      </View>
      <Title size={38} numberOfLines={3}>
        {current.title}
      </Title>

      <View style={styles.middle}>
        <Ring size={126} stroke={11} progress={percent / 100} color={active ? undefined : colors.success}>
          <Text style={[styles.percent, { color: colors.text }]}>{percent}%</Text>
        </Ring>
        <View style={styles.facts}>
          <Chip
            icon={state === "overdue" ? "alert-circle" : "flag-outline"}
            iconColor={state === "overdue" ? colors.overdue : undefined}
            label={deadlineLabel}
            accessibilityLabel={t("detail.deadline.a11y", { date: f.dateTime(current.deadline) })}
          />
          {active && (
            <Chip icon="hourglass-outline" label={f.hours(left)} accessibilityLabel={t("detail.left.a11y", { hours: f.hours(left) })} />
          )}
          <Chip
            icon="checkmark-circle-outline"
            label={`${f.hours(current.loggedHours)} / ${f.hours(total)}`}
            accessibilityLabel={t("detail.logged.a11y", { logged: f.hours(current.loggedHours), total: f.hours(total) })}
          />
        </View>
      </View>

      {logged !== null && (
        <Animated.View entering={fadeIn}>
          <Chip icon="checkmark" label={`+${f.hours(logged)}`} style={styles.alignStart} accessibilityLabel={t("detail.logged.toast", { hours: f.hours(logged) })} />
        </Animated.View>
      )}

      {active && estimateUsedUp({ workLeft: left, loggedHours: current.loggedHours }) && (
        <EstimateUsedUp onDone={() => void complete()} onMore={(hours) => void addTime(hours)} disabled={busy} />
      )}

      {active ? (
        <View style={styles.actions}>
          <Action icon="play" label={t("detail.start")} primary onPress={start} />
          <Action icon="add-circle-outline" label={t("detail.log")} onPress={() => setLogging(!logging)} selected={logging} />
          <Action icon="pencil" label={t("detail.edit")} onPress={() => router.replace({ pathname: "/task/edit/[id]", params: { id: String(current.id) } })} />
          <Action icon="checkmark-done" label={t("detail.done")} onPress={complete} />
        </View>
      ) : (
        <Button
          variant="primary"
          size="lg"
          icon="arrow-undo"
          label={t("completed.restore")}
          onPress={async () => {
            await restoreTask(db, current);
            hapticSuccess();
            await Promise.all([load(), data.reload()]);
          }}
        />
      )}

      {logging && (
        <Animated.View entering={fadeIn} style={styles.quick}>
          {QUICK_LOG.map((hours) => (
            <Chip
              key={hours}
              label={`+${f.hoursShort(hours)}`}
              onPress={() => log(hours)}
              accessibilityLabel={t("log.quick.a11y", { hours: f.hours(hours) })}
            />
          ))}
        </Animated.View>
      )}

      {!!current.description && (
        <View style={[styles.note, { backgroundColor: colors.surfaceRaised }]}>
          <Ionicons name="document-text-outline" size={18} color={colors.textMuted} />
          <Text style={[styles.noteText, { color: colors.text }]}>{current.description}</Text>
        </View>
      )}

      <View style={styles.footer}>
        {sessions.length > 0 && (
          <Chip
            icon={showHistory ? "chevron-up" : "time-outline"}
            label={`${t("detail.history")} · ${sessions.length}`}
            tone="soft"
            onPress={() => setShowHistory(!showHistory)}
          />
        )}
        <Chip icon="trash-outline" iconColor={colors.error} onPress={confirmDelete} accessibilityLabel={t("edit.delete")} />
      </View>

      {showHistory &&
        sessions.map((session) => (
          <View key={session.id} style={[styles.session, { borderColor: colors.border }]}>
            <Text style={[styles.sessionDate, { color: colors.textMuted }]}>{f.dateTime(session.loggedAt)}</Text>
            <Text style={[styles.sessionHours, { color: colors.text }]}>{f.hours(session.hours)}</Text>
            <Pressable
              onPress={() => confirmRemoveSession(session)}
              accessibilityRole="button"
              accessibilityLabel={t("edit.remove.a11y", { hours: f.hours(session.hours), date: f.dateTime(session.loggedAt) })}
              hitSlop={10}
            >
              <Ionicons name="close-circle" size={24} color={colors.textMuted} />
            </Pressable>
          </View>
        ))}
    </Sheet>
  );
}

/** A round action button with a one-word label under it. */
function Action({
  icon,
  label,
  onPress,
  primary,
  selected,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  primary?: boolean;
  selected?: boolean;
}) {
  const colors = useColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={styles.action}>
      {({ pressed }) => (
        <>
          <View
            style={[
              styles.actionCircle,
              {
                backgroundColor: primary || selected ? colors.primary : colors.surfaceRaised,
                borderColor: primary || selected ? colors.primaryEdge : colors.border,
              },
              pressed && { transform: [{ scale: 0.94 }] },
            ]}
          >
            <Ionicons name={icon} size={28} color={primary || selected ? colors.primaryText : colors.text} />
          </View>
          <Text style={[styles.actionLabel, { color: colors.text }]} numberOfLines={1}>
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingRight: 96,
  },
  category: {
    flex: 1,
  },
  categoryText: {
    fontSize: 15,
    fontFamily: fonts.bold,
  },
  middle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 18,
  },
  percent: {
    fontSize: 30,
    fontFamily: fonts.heavy,
  },
  facts: {
    flex: 1,
    gap: 8,
    alignItems: "flex-start",
  },
  alignStart: {
    alignSelf: "flex-start",
  },
  actions: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  action: {
    alignItems: "center",
    gap: 6,
    width: 76,
  },
  actionCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  actionLabel: {
    fontSize: 13,
    fontFamily: fonts.bold,
  },
  quick: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  note: {
    flexDirection: "row",
    gap: 10,
    padding: 14,
    borderRadius: radius.lg,
  },
  noteText: {
    flex: 1,
    fontSize: 15,
    fontFamily: fonts.regular,
    lineHeight: 21,
  },
  footer: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  session: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  sessionDate: {
    flex: 1,
    fontSize: 14,
    fontFamily: fonts.semibold,
  },
  sessionHours: {
    fontSize: 15,
    fontFamily: fonts.heavy,
  },
});
