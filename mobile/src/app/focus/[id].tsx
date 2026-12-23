import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useLocalSearchParams } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/Button";
import { Chip } from "@/components/Chip";
import { Sparks } from "@/components/Doodle";
import { EstimateUsedUp } from "@/components/EstimateUsedUp";
import { Ring } from "@/components/Ring";
import { Tik } from "@/components/Tik";
import { Title } from "@/components/Title";
import { UrgencyMark } from "@/components/UrgencyMark";
import { WorkedQuestion } from "@/components/WorkedQuestion";
import { getTask, type Task } from "@/db/tasks";
import { useTaskData } from "@/hooks/useTaskData";
import { useI18n } from "@/i18n";
import { MS_PER_HOUR } from "@/logic/capacity";
import {
  elapsedMs,
  focusTargetHours,
  formatClock,
  isRunning,
  loggableHours,
  looksForgotten,
  workedUntil,
  type FocusSession,
} from "@/logic/focus";
import { MIN_WORK_HOURS, remainingWork } from "@/logic/priority";
import {
  discardFocus,
  finishFocus,
  getFocusSession,
  pauseFocus,
  resumeFocus,
  startFocus,
} from "@/services/focusService";
import { hapticLight, hapticSuccess } from "@/services/haptics";
import { completeTask, needMoreTime } from "@/services/taskService";
import { fonts, radius, useColors } from "@/theme/colors";
import { fadeIn, sheetIn } from "@/theme/motion";

/** What the Done sheet shows after a session was finished. */
interface Finished {
  hours: number;
  /** True when the estimated work of the task is now done. */
  workDone: boolean;
}

/** A session that looks forgotten: the state in which the user ended it, and when. */
interface Forgotten {
  session: FocusSession;
  at: Date;
}

/**
 * Focus timer for one task. Opening the screen starts the session (or shows
 * the one already open); leaving it keeps the session running in the
 * background. The ring fills towards the session's target: the time today's
 * plan gives the task. Finishing logs the time (after a question when the
 * timer seems to have been forgotten) and shows the Done sheet with the study
 * streak and the next task.
 */
export default function FocusTimerScreen() {
  const db = useSQLiteContext();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t, f } = useI18n();
  const { id } = useLocalSearchParams<{ id: string }>();
  const taskId = Number(id);
  const data = useTaskData();

  const [task, setTask] = useState<Task | null>(null);
  const [session, setSession] = useState<FocusSession | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [finished, setFinished] = useState<Finished | null>(null);
  const [forgotten, setForgotten] = useState<Forgotten | null>(null);
  const [busy, setBusy] = useState(false);

  const plannedToday = data.plan.days[0].allocations.find((a) => a.taskId === taskId)?.hours ?? 0;
  const workLeft = task ? remainingWork(task.estimatedHours, task.loggedHours, data.settings.safetyMargin) : 0;
  const targetHours = focusTargetHours(plannedToday, workLeft);

  // Open (or start) the session once the task and the plan are known.
  const open = useCallback(async () => {
    const loaded = await getTask(db, taskId);
    if (!loaded || loaded.status !== "active") {
      router.back();
      return;
    }
    setTask(loaded);
    const existing = await getFocusSession(db);
    if (existing && existing.taskId !== taskId) {
      // Only one session at a time: show the open one instead.
      router.replace({ pathname: "/focus/[id]", params: { id: String(existing.taskId) } });
      return;
    }
    setSession(existing ?? (await startFocus(db, taskId, loaded.title, targetHours)));
    // targetHours is only needed for a new session; later changes do not restart it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, taskId]);

  useEffect(() => {
    if (data.loaded && !session && !finished) void open();
  }, [data.loaded, session, finished, open]);

  useEffect(() => {
    if (!session || !isRunning(session) || finished) return;
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, [session, finished]);

  if (!task || (!session && !finished)) {
    return <View style={[styles.page, { backgroundColor: colors.background }]} />;
  }

  const elapsed = session ? elapsedMs(session, now) : 0;
  const targetMs = targetHours * MS_PER_HOUR;
  const left = targetMs - elapsed;
  const reached = left <= 0;
  const clockText = reached ? `+${formatClock(elapsed - targetMs)}` : formatClock(left);
  const running = !!session && isRunning(session);
  const ranked = data.ranked.find((r) => r.id === task.id);
  const state = ranked?.priority.state ?? "normal";

  async function togglePause() {
    if (!session || !task) return;
    hapticLight();
    setBusy(true);
    try {
      setSession(running ? await pauseFocus(db, session) : await resumeFocus(db, session, task.title, targetHours));
      setNow(new Date());
    } finally {
      setBusy(false);
    }
  }

  async function finish() {
    if (!session) return;
    const at = new Date();
    // Nothing changes until the question is answered; closing it keeps the session as it was.
    if (looksForgotten(elapsedMs(session, at), targetHours)) setForgotten({ session, at });
    else await log();
  }

  /** Logs the session: the measured time, or the time the user really worked. */
  async function log(worked?: { hours: number; until: Date }) {
    if (!session || !task) return;
    setBusy(true);
    try {
      const hours = await finishFocus(db, session, worked);
      hapticSuccess();
      const updated = await getTask(db, task.id);
      const leftAfter = updated ? remainingWork(updated.estimatedHours, updated.loggedHours, data.settings.safetyMargin) : 0;
      setForgotten(null);
      setSession(null);
      setFinished({ hours, workDone: leftAfter < MIN_WORK_HOURS });
      await data.reload();
    } finally {
      setBusy(false);
    }
  }

  async function answer(forgot: Forgotten, hours: number) {
    if (hours <= 0) {
      await discardFocus(db);
      router.back();
      return;
    }
    // Whole minutes, like every measured time.
    const worked = loggableHours(Math.round(hours * MS_PER_HOUR));
    await log({ hours: worked, until: workedUntil(forgot.session, worked, forgot.at) });
  }

  function discard() {
    Alert.alert(t("timer.discard.title"), t("timer.discard.body"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("timer.discard.confirm"),
        style: "destructive",
        onPress: async () => {
          await discardFocus(db);
          router.back();
        },
      },
    ]);
  }

  const pose = finished ? "cheer" : !running ? "sleep" : reached ? "cheer" : "read";
  const say = !running && !finished ? t("tik.paused") : reached && !finished ? t("tik.goal") : undefined;

  return (
    <View style={[styles.page, { backgroundColor: colors.background, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 24 }]}>
      <View style={styles.topBar}>
        <Chip icon="chevron-down" onPress={() => router.back()} accessibilityLabel={t("timer.minimize")} />
        <Chip icon="close" onPress={discard} accessibilityLabel={t("timer.discard.title")} />
      </View>

      <View style={styles.titleRow}>
        <Title size={42} align="center" numberOfLines={2} sparks>
          {task.title}
        </Title>
        <UrgencyMark
          state={state}
          urgent={task.urgent}
          size={36}
          explain={ranked && (() => data.statusOf(ranked))}
        />
      </View>

      <View style={styles.center}>
        <Ring size={260} stroke={16} progress={elapsed / targetMs} color={reached ? colors.success : colors.ring}>
          <Text
            style={[styles.clock, clockText.length > 8 && styles.clockLong, { color: colors.text }]}
            accessibilityRole="timer"
            accessibilityLabel={
              reached
                ? t("timer.over.a11y", { time: f.duration((elapsed - targetMs) / MS_PER_HOUR) })
                : t("timer.left.a11y", { time: f.duration(left / MS_PER_HOUR) })
            }
          >
            {clockText}
          </Text>
          <View style={styles.under}>
            <Ionicons name={reached ? "trophy" : "hourglass"} size={22} color={reached ? colors.success : colors.doodle} />
            <Text style={[styles.target, { color: colors.textMuted }]}>{f.hoursShort(targetHours)}</Text>
          </View>
        </Ring>
        <Tik pose={pose} size={150} say={say} style={styles.tik} />
      </View>

      <View style={styles.controls}>
        <Button
          size="lg"
          icon={running ? "pause" : "play"}
          onPress={togglePause}
          disabled={busy}
          accessibilityLabel={running ? t("timer.pause") : t("timer.resume")}
        />
        <Button
          variant="primary"
          size="lg"
          icon="checkmark"
          label={t("timer.finish")}
          onPress={finish}
          disabled={busy}
          style={styles.finish}
        />
      </View>

      {forgotten && (
        <BottomCard onClose={() => setForgotten(null)}>
          <WorkedQuestion
            measured={elapsedMs(forgotten.session, forgotten.at) / MS_PER_HOUR}
            target={targetHours}
            onAnswer={(hours) => void answer(forgotten, hours)}
            disabled={busy}
          />
        </BottomCard>
      )}
      {finished && <DoneSheet finished={finished} task={task} data={data} />}
    </View>
  );
}

/** A card at the bottom, over the dimmed timer. It scrolls on small screens. */
function BottomCard({ children, top, onClose }: { children: ReactNode; top?: ReactNode; onClose?: () => void }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t } = useI18n();

  return (
    <View style={StyleSheet.absoluteFill}>
      <Animated.View entering={fadeIn} style={[StyleSheet.absoluteFill, { backgroundColor: colors.backdrop }]}>
        {onClose && (
          <Pressable style={styles.fill} onPress={onClose} accessibilityRole="button" accessibilityLabel={t("common.close")} />
        )}
      </Animated.View>
      <View style={styles.fill} pointerEvents="none" />
      <Animated.View
        entering={sheetIn}
        style={[styles.sheet, { backgroundColor: colors.surface, paddingBottom: insets.bottom + 24 }]}
      >
        {top}
        <ScrollView style={styles.sheetScroll} contentContainerStyle={styles.sheetContent} bounces={false}>
          {children}
        </ScrollView>
      </Animated.View>
    </View>
  );
}

/** Shown after finishing: the logged time, the streak, and what comes next. */
function DoneSheet({ finished, task, data }: { finished: Finished; task: Task; data: ReturnType<typeof useTaskData> }) {
  const db = useSQLiteContext();
  const colors = useColors();
  const { t, f } = useI18n();
  const [busy, setBusy] = useState(false);
  /** The extra time the user gave the task (null until the question is answered). */
  const [more, setMore] = useState<number | null>(null);
  const asking = finished.workDone && more === null;
  const next = data.plan.days[0].allocations
    .map((a) => data.ranked.find((r) => r.id === a.taskId))
    .find((r) => r && r.id !== task.id);

  return (
    <BottomCard
      top={
        <View style={styles.cheer}>
          <Sparks size={30} />
          <Tik pose={finished.hours > 0 ? "cheer" : "worried"} size={150} />
          <Sparks size={30} flip />
        </View>
      }
    >
      <Title size={44} align="center">
        {finished.hours > 0 ? t("done.logged", { time: f.duration(finished.hours) }) : t("done.tooShort")}
      </Title>
      {data.streak > 0 && (
        <Chip
          icon="flame"
          iconColor="#f08a24"
          label={String(data.streak)}
          style={styles.alignCenter}
          accessibilityLabel={t("streak.a11y", { count: data.streak })}
        />
      )}

      {asking && (
        <EstimateUsedUp
          disabled={busy}
          onDone={async () => {
            setBusy(true);
            hapticSuccess();
            await completeTask(db, task);
            router.back();
          }}
          onMore={async (hours) => {
            setBusy(true);
            try {
              await needMoreTime(db, task.id, hours);
              setMore(hours);
              await data.reload();
            } finally {
              setBusy(false);
            }
          }}
        />
      )}
      {more !== null && (
        <Chip icon="checkmark" label={t("usedUp.added", { hours: f.hours(more) })} style={styles.alignCenter} />
      )}

      {next && (
        <View style={styles.nextBlock}>
          <Title size={24}>{t("focus.next")}</Title>
          <Pressable
            onPress={() => router.replace({ pathname: "/focus/[id]", params: { id: String(next.id) } })}
            accessibilityRole="button"
            accessibilityLabel={t("done.startNext.a11y", { title: next.title })}
            style={({ pressed }) => [
              styles.nextCard,
              { backgroundColor: colors.surfaceRaised, borderColor: colors.border },
              pressed && { opacity: 0.8 },
            ]}
          >
            <Text style={[styles.nextTitle, { color: colors.text }]} numberOfLines={1}>
              {next.title}
            </Text>
            <UrgencyMark state={next.priority.state} urgent={next.urgent} size={30} />
            <Ionicons name="play-circle" size={34} color={colors.ring} />
          </Pressable>
        </View>
      )}

      <Button variant={asking || next ? "ghost" : "primary"} size="lg" icon="home" label={t("done.home")} onPress={() => router.back()} />
    </BottomCard>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    paddingHorizontal: 24,
  },
  fill: {
    flex: 1,
  },
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  titleRow: {
    alignItems: "center",
    gap: 6,
    marginTop: 8,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  clock: {
    fontSize: 58,
    fontFamily: fonts.heavy,
    fontVariant: ["tabular-nums"],
    letterSpacing: -1,
  },
  /** "+14:00:05": ten hours and more still fit inside the ring. */
  clockLong: {
    fontSize: 44,
  },
  under: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  target: {
    fontSize: 16,
    fontFamily: fonts.bold,
  },
  tik: {
    marginTop: -28,
  },
  controls: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  finish: {
    flex: 1,
  },
  sheet: {
    maxHeight: "85%",
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingTop: 24,
  },
  sheetScroll: {
    flexGrow: 0,
  },
  sheetContent: {
    paddingHorizontal: 24,
    gap: 16,
  },
  cheer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "flex-start",
    marginTop: -110,
    marginBottom: 12,
  },
  alignCenter: {
    alignSelf: "center",
  },
  nextBlock: {
    gap: 8,
  },
  nextCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: radius.lg,
    borderWidth: 1.5,
  },
  nextTitle: {
    flex: 1,
    fontSize: 17,
    fontFamily: fonts.bold,
  },
});
