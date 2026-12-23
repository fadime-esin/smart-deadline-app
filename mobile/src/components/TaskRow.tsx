import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { CategoryTile } from "@/components/CategoryTile";
import { Ring } from "@/components/Ring";
import { UrgencyMark } from "@/components/UrgencyMark";
import { useI18n } from "@/i18n";
import type { PriorityResult } from "@/logic/priority";
import type { TaskStatus } from "@/logic/status";
import { fonts, radius, useCategoryColors, useColors } from "@/theme/colors";

interface Props {
  title: string;
  category: string;
  course?: string | null;
  deadline: Date;
  now: Date;
  urgent: boolean;
  /** Missing for completed tasks. */
  priority?: PriorityResult;
  /** Whether the task will be finished in time, shown when its urgency mark is tapped. */
  explain?: () => TaskStatus;
  workLeft: number;
  workTotal: number;
  /** True if the estimated time is used up: the row then asks whether the task is finished. */
  usedUp?: boolean;
  completed?: boolean;
  onPress: () => void;
}

/**
 * One task in a list: category tile, title, the course (if any), the category
 * name and a short deadline, a ring with the
 * hours left (filled as the work gets done) and the urgency mark. Tasks that
 * need attention now sit on a soft yellow card.
 */
export function TaskRow({
  title,
  category,
  course,
  deadline,
  now,
  urgent,
  priority,
  explain,
  workLeft,
  workTotal,
  usedUp,
  completed,
  onPress,
}: Props) {
  const colors = useColors();
  const colorsOf = useCategoryColors();
  const { t, f, category: categoryLabel } = useI18n();
  const state = priority?.state ?? "normal";
  const highlight = !completed && (urgent || state === "critical" || state === "overdue");
  const done = workTotal > 0 ? 1 - workLeft / workTotal : 0;
  const overdue = state === "overdue";
  const when = f.relativeDay(deadline, now);

  const a11y = completed
    ? t("row.completed.a11y", { title, category: categoryLabel(category) })
    : t("row.a11y", {
        title,
        level: urgent ? `${t("urgency.urgent")}, ${t(`urgency.${state}`)}` : t(`urgency.${state}`),
        category: categoryLabel(category),
        deadline: f.dateTime(deadline),
        hours: f.hours(workLeft),
      });
  const extra = [course, usedUp && t("usedUp.row")].filter(Boolean).join(", ");

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={extra ? `${a11y} ${extra}` : a11y}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: highlight ? colors.primarySoft : colors.surface, borderColor: highlight ? colors.primary : colors.border },
        pressed && styles.pressed,
      ]}
    >
      <CategoryTile category={category} size={50} />
      <View style={styles.middle}>
        <Text
          style={[styles.title, { color: completed ? colors.textMuted : colors.text }, completed && styles.struck]}
          numberOfLines={2}
        >
          {title}
        </Text>
        {!!course && (
          <Text style={[styles.course, { color: colors.textMuted }]} numberOfLines={1}>
            {course}
          </Text>
        )}
        <View style={styles.when}>
          <Text style={[styles.categoryText, { color: colorsOf(category).icon }]} numberOfLines={1}>
            {categoryLabel(category)}
          </Text>
          {!completed && (
            <>
              <Text style={[styles.whenText, { color: colors.textMuted }]}>·</Text>
              <Ionicons name={overdue ? "alert-circle" : "flag-outline"} size={14} color={overdue ? colors.overdue : colors.textMuted} />
              <Text style={[styles.whenText, { color: overdue ? colors.overdue : colors.textMuted }]} numberOfLines={1}>
                {when}
              </Text>
            </>
          )}
        </View>
        {usedUp && (
          <View style={styles.when}>
            <Ionicons name="help-circle" size={16} color={colors.text} />
            <Text style={[styles.whenText, { color: colors.text }]} numberOfLines={1}>
              {t("usedUp.row")}
            </Text>
          </View>
        )}
      </View>
      {completed ? (
        <View style={[styles.check, { backgroundColor: colors.success + "26" }]}>
          <Ionicons name="checkmark" size={22} color={colors.success} />
        </View>
      ) : (
        <>
          <Ring size={54} stroke={5} progress={done}>
            <Text style={[styles.hours, { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit>
              {f.hoursShort(workLeft)}
            </Text>
          </Ring>
          <UrgencyMark state={state} urgent={urgent} size={34} explain={explain} />
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    paddingRight: 14,
    borderRadius: radius.lg,
    borderWidth: 1.5,
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
  middle: {
    flex: 1,
    gap: 3,
  },
  title: {
    fontSize: 17,
    fontFamily: fonts.bold,
    lineHeight: 21,
  },
  course: {
    fontSize: 13,
    fontFamily: fonts.semibold,
  },
  struck: {
    textDecorationLine: "line-through",
  },
  when: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  categoryText: {
    fontSize: 13,
    fontFamily: fonts.heavy,
  },
  whenText: {
    flexShrink: 1,
    fontSize: 13,
    fontFamily: fonts.semibold,
  },
  hours: {
    fontSize: 14,
    fontFamily: fonts.heavy,
    paddingHorizontal: 6,
  },
  check: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
});
