import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";

import { Chip } from "@/components/Chip";
import { CategoryTile } from "@/components/CategoryTile";
import { DayHours } from "@/components/DayHours";
import { MonthCalendar } from "@/components/MonthCalendar";
import { OverloadHint } from "@/components/OverloadHint";
import { Screen } from "@/components/Screen";
import { Tik } from "@/components/Tik";
import { Title } from "@/components/Title";
import { TourTarget } from "@/components/Tour";
import { UrgencyMark } from "@/components/UrgencyMark";
import { useTaskData } from "@/hooks/useTaskData";
import { useI18n, type TranslationKey } from "@/i18n";
import { dayKey, startOfWeek } from "@/logic/calendar";
import { dailyHours, startOfDay } from "@/logic/capacity";
import { setChosenDay } from "@/services/chosenDay";
import { hapticSelection } from "@/services/haptics";
import { fonts, radius, useCategoryColors, useColors } from "@/theme/colors";
import { fadeIn } from "@/theme/motion";

const openTask = (id: number) => router.push({ pathname: "/task/[id]", params: { id: String(id) } });

const addDays = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

/** Height of one planned hour in the day's blocks. */
const HOUR_HEIGHT = 46;

/** Late tasks named in the warning before "and n more", and tasks suggested to reduce. */
const LATE_SHOWN = 2;
const REDUCE_SHOWN = 3;

/**
 * Week tab: a strip with the days of a week (flags mark deadlines) under its
 * dates, which open a month calendar for jumping to any day, and for
 * the chosen day the planned study blocks (their height shows how long they
 * are) and the deadlines due. The working hours of that one day can be changed
 * here, and "+" starts a new task on it. When the workload does not fit, Tik
 * looks worried and the shortfall is shown with the tasks to reduce first.
 * Short captions say in words what each part means, for first-time users.
 */
export default function WeekScreen() {
  const colors = useColors();
  const colorsOf = useCategoryColors();
  const { t, f, category: categoryLabel } = useI18n();
  const data = useTaskData();
  const { now, plan, ranked, advice } = data;
  const [selected, setSelected] = useState(() => startOfDay(new Date()));
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [allLate, setAllLate] = useState(false);
  const [editHours, setEditHours] = useState(false);
  useEffect(() => setChosenDay(selected), [selected]);
  // When a new day starts while the screen stays open, "today" moves with it.
  const todayKey = dayKey(now);
  const lastToday = useRef(todayKey);
  useEffect(() => {
    const previous = lastToday.current;
    if (previous === todayKey) return;
    lastToday.current = todayKey;
    setSelected((day) => (dayKey(day) === previous ? startOfDay(new Date()) : day));
  }, [todayKey]);
  const monday = startOfWeek(selected);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const byId = new Map(ranked.map((task) => [task.id, task]));

  const planDay = plan.days.find((day) => day.date.getTime() === selected.getTime());
  const blocks = (planDay?.allocations ?? []).filter((a) => byId.has(a.taskId));
  const plannedHours = blocks.reduce((sum, a) => sum + a.hours, 0);
  const due = ranked
    .filter((task) => dayKey(task.deadline) === dayKey(selected))
    .sort((a, b) => a.deadline.getTime() - b.deadline.getTime());
  const deadlinesOn = (day: Date) => ranked.filter((task) => dayKey(task.deadline) === dayKey(day)).length;
  const isPast = selected.getTime() < startOfDay(now).getTime();
  const isToday = dayKey(selected) === dayKey(now);
  const hoursOfDay = dailyHours(selected, data.time);
  const planTitle = isToday
    ? t("week.plan.today")
    : t("week.plan.day", {
        date: f.dayMonth(selected),
        weekday: t(`weekday.long.${selected.getDay()}` as TranslationKey),
      });

  function select(day: Date) {
    hapticSelection();
    setSelected(day);
  }

  return (
    <Screen scroll dock safeTop>
      <View style={styles.header}>
        <Title size={46} sparks style={styles.flex}>
          {t("tab.week")}
        </Title>
        <Chip
          icon="chevron-back"
          onPress={() => select(addDays(selected, -7))}
          accessibilityLabel={t("week.previous")}
        />
        <Chip
          icon="calendar-outline"
          onPress={() => setCalendarOpen(true)}
          accessibilityLabel={t("week.calendar")}
        />
        <Chip icon="chevron-forward" onPress={() => select(addDays(selected, 7))} accessibilityLabel={t("week.next")} />
      </View>

      <View style={styles.dates}>
        <Pressable
          onPress={() => setCalendarOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={t("week.calendar.a11y", { week: f.week(monday) })}
          hitSlop={6}
          style={({ pressed }) => [styles.datesButton, pressed && { opacity: 0.7 }]}
        >
          <Text style={[styles.datesText, { color: colors.text }]}>{f.week(monday)}</Text>
          <Ionicons name="chevron-down" size={18} color={colors.textMuted} />
        </Pressable>
        {!isToday && (
          <Chip
            icon="return-up-back"
            label={t("week.today")}
            onPress={() => select(startOfDay(new Date()))}
            accessibilityLabel={t("week.today.a11y")}
          />
        )}
      </View>

      {calendarOpen && (
        <MonthCalendar
          selected={selected}
          today={now}
          deadlinesOn={deadlinesOn}
          onSelect={(day) => {
            select(day);
            setCalendarOpen(false);
          }}
          onClose={() => setCalendarOpen(false)}
        />
      )}

      <View style={[styles.strip, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        {days.map((day) => {
          const isSelected = day.getTime() === selected.getTime();
          const isToday = dayKey(day) === dayKey(now);
          const count = deadlinesOn(day);
          return (
            <Pressable
              key={day.getTime()}
              onPress={() => select(day)}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={t("week.day.a11y", {
                date: f.date(day),
                count,
              })}
              style={[
                styles.day,
                isSelected && { backgroundColor: colors.primary },
                isToday &&
                  !isSelected && {
                    borderColor: colors.primary,
                    borderWidth: 2,
                  },
              ]}
            >
              <Text
                style={[
                  styles.dayName,
                  {
                    color: isSelected ? colors.primaryText : colors.textMuted,
                  },
                ]}
              >
                {t(`weekday.short.${day.getDay()}` as TranslationKey)}
              </Text>
              <Text style={[styles.dayNumber, { color: isSelected ? colors.primaryText : colors.text }]}>
                {day.getDate()}
              </Text>
              <View style={styles.flagSlot}>
                {count > 0 && (
                  <Ionicons name="flag" size={14} color={isSelected ? colors.primaryText : colors.critical} />
                )}
              </View>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.legend}>
        <Ionicons name="flag" size={14} color={colors.critical} />
        <Text style={[styles.caption, { color: colors.textMuted }]}>{t("week.legend")}</Text>
      </View>

      {advice.length > 0 && (
        <Animated.View
          entering={fadeIn}
          style={[styles.overload, { backgroundColor: colors.surface, borderColor: colors.critical }]}
        >
          <Tik pose="worried" size={92} />
          <View style={styles.overloadBody}>
            <Text style={[styles.overloadTitle, { color: colors.text }]}>{t("week.overload.title")}</Text>
            {data.hoursAdvice && <OverloadHint advice={data.hoursAdvice} titles={data.titles} />}
            <View style={styles.overloadItem}>
              {(allLate ? advice : advice.slice(0, LATE_SHOWN)).map((item) => (
                <Chip
                  key={item.taskId}
                  tone="danger"
                  icon="alert-circle"
                  label={`+${f.hoursShort(item.hoursShort)} · ${byId.get(item.taskId)?.title ?? ""}`}
                  onPress={() => openTask(item.taskId)}
                  accessibilityLabel={t("week.short.a11y", {
                    hours: f.hours(item.hoursShort),
                    title: byId.get(item.taskId)?.title ?? "",
                    date: f.dateTime(item.deadline),
                  })}
                  style={styles.overloadChip}
                />
              ))}
              {advice.length > LATE_SHOWN && (
                <Chip
                  icon={allLate ? "chevron-up" : "chevron-down"}
                  tone="soft"
                  label={
                    allLate ? t("week.overload.less") : t("week.overload.more", { count: advice.length - LATE_SHOWN })
                  }
                  onPress={() => {
                    hapticSelection();
                    setAllLate(!allLate);
                  }}
                  style={styles.overloadChip}
                />
              )}
            </View>
            {data.reduce.length > 0 && (
              <View style={styles.overloadItem}>
                <Text style={[styles.caption, { color: colors.textMuted }]}>{t("week.overload.reduce")}</Text>
                {data.reduce.slice(0, REDUCE_SHOWN).map(({ taskId, hours }) => (
                  <Chip
                    key={taskId}
                    icon="remove-circle-outline"
                    label={`${f.hoursShort(hours)} · ${byId.get(taskId)?.title ?? ""}`}
                    tone="soft"
                    onPress={() => openTask(taskId)}
                    accessibilityLabel={t("week.reduce.a11y", {
                      title: byId.get(taskId)?.title ?? "",
                    })}
                    style={styles.overloadChip}
                  />
                ))}
              </View>
            )}
          </View>
        </Animated.View>
      )}

      {!isPast && (
        <TourTarget id="week.plan" style={styles.planHead}>
          <Title size={28}>{planTitle}</Title>
          <Text style={[styles.caption, { color: colors.textMuted }]}>{t("week.plan.hint")}</Text>
          <View style={styles.capacity}>
            {planDay && planDay.capacity > 0 ? (
              <View
                style={styles.capacityFacts}
                accessible
                accessibilityLabel={t("week.capacity.a11y", {
                  planned: f.hours(plannedHours),
                  capacity: f.hours(planDay.capacity),
                })}
              >
                <Text style={[styles.capacityText, { color: colors.text }]}>
                  {t(planDay.capacity < hoursOfDay ? "week.capacity.left" : "week.capacity", {
                    planned: f.hoursShort(plannedHours),
                    capacity: f.hoursShort(planDay.capacity),
                  })}
                </Text>
                <View style={[styles.bar, { backgroundColor: colors.ringTrack }]}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        backgroundColor: colors.success,
                        width: `${Math.min(100, (plannedHours / planDay.capacity) * 100)}%`,
                      },
                    ]}
                  />
                </View>
              </View>
            ) : (
              <Text style={[styles.capacityFacts, styles.capacityText, { color: colors.text }]}>
                {t(isToday && hoursOfDay > 0 ? "week.capacity.over" : "week.hours")}
              </Text>
            )}
            <Chip
              icon={editHours ? "chevron-up" : "pencil"}
              label={hoursOfDay > 0 ? f.hoursShort(hoursOfDay) : t("dayHours.free")}
              selected={editHours}
              onPress={() => {
                hapticSelection();
                setEditHours(!editHours);
              }}
              accessibilityLabel={t("week.hours.a11y", { hours: f.hours(hoursOfDay) })}
            />
          </View>
        </TourTarget>
      )}
      {!isPast && editHours && data.loaded && (
        <DayHours
          key={dayKey(selected)}
          day={selected}
          isToday={isToday}
          hours={hoursOfDay}
          usual={data.time.weekdayHours[selected.getDay()]}
          special={dayKey(selected) in data.time.dayHours}
        />
      )}

      <View style={styles.blocks}>
        {blocks.map((block, index) => {
          const task = byId.get(block.taskId)!;
          const { tile, icon } = colorsOf(task.categoryName);
          return (
            <Animated.View key={block.taskId} entering={fadeIn}>
              <Pressable
                onPress={() => openTask(task.id)}
                accessibilityRole="button"
                accessibilityLabel={t("week.block.a11y", {
                  title: task.title,
                  hours: f.hours(block.hours),
                })}
                style={({ pressed }) => [
                  styles.block,
                  {
                    backgroundColor: tile,
                    minHeight: Math.max(64, block.hours * HOUR_HEIGHT),
                  },
                  pressed && { opacity: 0.85 },
                ]}
              >
                <View style={styles.blockTop}>
                  <CategoryTile category={task.categoryName} size={40} />
                  <View style={styles.blockText}>
                    <Text style={[styles.blockTitle, { color: colors.text }]} numberOfLines={2}>
                      {task.title}
                    </Text>
                    <Text style={[styles.blockCategory, { color: icon }]} numberOfLines={1}>
                      {categoryLabel(task.categoryName)}
                    </Text>
                  </View>
                  <UrgencyMark state={task.priority.state} urgent={task.urgent} size={28} explain={() => data.statusOf(task)} />
                  <View style={[styles.blockHours, { backgroundColor: colors.surface }]}>
                    <Text style={[styles.blockHoursText, { color: icon }]}>{f.hoursShort(block.hours)}</Text>
                  </View>
                </View>
              </Pressable>
            </Animated.View>
          );
        })}
        {!isPast && data.loaded && blocks.length === 0 && (
          <View style={styles.free}>
            <Tik pose="sleep" size={120} say={t("week.free")} />
          </View>
        )}
      </View>

      {due.length > 0 && (
        <View style={styles.due}>
          <Title size={26}>{t("week.due")}</Title>
          {due.map((task) => (
            <Pressable
              key={task.id}
              onPress={() => openTask(task.id)}
              accessibilityRole="button"
              accessibilityLabel={t("week.due.a11y", {
                title: task.title,
                time: f.time(task.deadline),
              })}
              style={({ pressed }) => [
                styles.dueRow,
                { backgroundColor: colors.surface, borderColor: colors.border },
                pressed && { opacity: 0.85 },
              ]}
            >
              <Ionicons name="flag" size={20} color={colors.critical} />
              <Text style={[styles.dueTitle, { color: colors.text }]} numberOfLines={1}>
                {task.title}
              </Text>
              <Text style={[styles.dueTime, { color: colors.textMuted }]}>{f.time(task.deadline)}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  flex: {
    flex: 1,
  },
  dates: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    // As high as the "Today" chip, so nothing moves when it appears.
    minHeight: 40,
    marginBottom: -4,
  },
  datesButton: {
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 1,
    gap: 6,
    paddingHorizontal: 4,
  },
  datesText: {
    fontSize: 18,
    fontFamily: fonts.heavy,
    flexShrink: 1,
  },
  strip: {
    flexDirection: "row",
    justifyContent: "space-between",
    padding: 6,
    borderRadius: radius.lg,
    borderWidth: 1.5,
  },
  day: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 8,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: "transparent",
    gap: 2,
  },
  dayName: {
    fontSize: 12,
    fontFamily: fonts.bold,
  },
  dayNumber: {
    fontSize: 18,
    fontFamily: fonts.heavy,
  },
  flagSlot: {
    height: 16,
  },
  legend: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: -6,
    paddingHorizontal: 4,
  },
  caption: {
    fontSize: 14,
    fontFamily: fonts.regular,
    flexShrink: 1,
  },
  planHead: {
    gap: 2,
  },
  overloadTitle: {
    fontSize: 16,
    fontFamily: fonts.heavy,
  },
  overload: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 12,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderStyle: "dashed",
  },
  overloadBody: {
    flex: 1,
    gap: 10,
  },
  overloadItem: {
    gap: 6,
    alignItems: "flex-start",
  },
  overloadChip: {
    // Long task titles are cut off with "..." inside the box.
    maxWidth: "100%",
  },
  capacity: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 10,
  },
  capacityFacts: {
    flex: 1,
    gap: 6,
  },
  capacityText: {
    fontSize: 16,
    fontFamily: fonts.heavy,
  },
  bar: {
    height: 12,
    borderRadius: 6,
    overflow: "hidden",
  },
  barFill: {
    height: "100%",
    borderRadius: 6,
  },
  blocks: {
    gap: 10,
  },
  block: {
    borderRadius: radius.lg,
    padding: 12,
  },
  blockTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  blockText: {
    flex: 1,
  },
  blockCategory: {
    fontSize: 13,
    fontFamily: fonts.heavy,
  },
  blockTitle: {
    fontSize: 17,
    fontFamily: fonts.bold,
  },
  blockHours: {
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  blockHoursText: {
    fontSize: 15,
    fontFamily: fonts.heavy,
  },
  free: {
    alignItems: "center",
    paddingVertical: 12,
  },
  due: {
    gap: 10,
  },
  dueRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: radius.lg,
    borderWidth: 1.5,
  },
  dueTitle: {
    flex: 1,
    fontSize: 16,
    fontFamily: fonts.bold,
  },
  dueTime: {
    fontSize: 15,
    fontFamily: fonts.bold,
  },
});
