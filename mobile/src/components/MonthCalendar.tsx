import Ionicons from "@expo/vector-icons/Ionicons";
import { useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";

import { Chip } from "@/components/Chip";
import { useI18n, type TranslationKey } from "@/i18n";
import { dayKey, monthGrid } from "@/logic/calendar";
import { hapticLight } from "@/services/haptics";
import { fonts, radius, useColors } from "@/theme/colors";

interface Props {
  /** The day shown on the Week screen; the calendar opens on its month. */
  selected: Date;
  today: Date;
  /** How many deadlines a day has (days with one get a flag). */
  deadlinesOn: (day: Date) => number;
  onSelect: (day: Date) => void;
  onClose: () => void;
}

/** Date.getDay() indexes, Monday first. */
const WEEKDAYS = [1, 2, 3, 4, 5, 6, 0];

/**
 * A month at a glance over the Week screen: flags mark the days with a
 * deadline, the arrows change the month, and tapping a day goes to it.
 */
export function MonthCalendar({ selected, today, deadlinesOn, onSelect, onClose }: Props) {
  const colors = useColors();
  const { t, f } = useI18n();
  const [month, setMonth] = useState(() => new Date(selected.getFullYear(), selected.getMonth(), 1));

  function move(months: number) {
    hapticLight();
    setMonth((current) => new Date(current.getFullYear(), current.getMonth() + months, 1));
  }

  return (
    <Modal visible transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={onClose}>
      <View style={styles.page}>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t("common.close")}
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.backdrop }]}
        />
        <View
          accessibilityViewIsModal
          style={[styles.card, { backgroundColor: colors.background, borderColor: colors.border }]}
        >
          <View style={styles.header}>
            <Chip icon="chevron-back" onPress={() => move(-1)} accessibilityLabel={t("calendar.previous")} />
            <Text
              accessibilityRole="header"
              accessibilityLiveRegion="polite"
              style={[styles.title, { color: colors.text }]}
            >
              {f.month(month)}
            </Text>
            <Chip icon="chevron-forward" onPress={() => move(1)} accessibilityLabel={t("calendar.next")} />
          </View>

          <View style={styles.row}>
            {WEEKDAYS.map((day) => (
              <Text key={day} style={[styles.weekday, { color: colors.textMuted }]}>
                {t(`weekday.short.${day}` as TranslationKey)}
              </Text>
            ))}
          </View>

          <View style={styles.grid}>
            {monthGrid(month.getFullYear(), month.getMonth()).map((week, index) => (
              <View key={index} style={styles.row}>
                {week.map((day, column) => {
                  if (!day) return <View key={column} style={styles.day} />;
                  const isSelected = dayKey(day) === dayKey(selected);
                  const isToday = dayKey(day) === dayKey(today);
                  const count = deadlinesOn(day);
                  const text = isSelected ? colors.primaryText : colors.text;
                  return (
                    <Pressable
                      key={column}
                      onPress={() => onSelect(day)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isSelected }}
                      accessibilityLabel={t("week.day.a11y", { date: f.date(day), count })}
                      style={({ pressed }) => [
                        styles.day,
                        isSelected && { backgroundColor: colors.primary },
                        isToday && !isSelected && { borderColor: colors.primary },
                        pressed && { opacity: 0.6 },
                      ]}
                    >
                      <Text style={[styles.dayNumber, { color: text }]}>{day.getDate()}</Text>
                      {count > 0 && (
                        <Ionicons
                          name="flag"
                          size={11}
                          color={isSelected ? colors.primaryText : colors.critical}
                          style={styles.flag}
                        />
                      )}
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>

          <View style={styles.legend}>
            <Ionicons name="flag" size={14} color={colors.critical} />
            <Text style={[styles.legendText, { color: colors.textMuted }]}>{t("calendar.legend")}</Text>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const DAY_HEIGHT = 48;

const styles = StyleSheet.create({
  page: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
  },
  card: {
    width: "100%",
    maxWidth: 420,
    gap: 10,
    padding: 14,
    borderRadius: radius.lg,
    borderWidth: 1.5,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  title: {
    flex: 1,
    textAlign: "center",
    fontSize: 20,
    fontFamily: fonts.heavy,
  },
  row: {
    flexDirection: "row",
  },
  weekday: {
    flex: 1,
    textAlign: "center",
    fontSize: 13,
    fontFamily: fonts.bold,
  },
  grid: {
    // Room for six weeks, so the arrows stay in place when the month changes.
    minHeight: DAY_HEIGHT * 6,
  },
  day: {
    flex: 1,
    height: DAY_HEIGHT,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: "transparent",
  },
  dayNumber: {
    fontSize: 16,
    lineHeight: 20,
    fontFamily: fonts.heavy,
  },
  flag: {
    position: "absolute",
    bottom: 1,
  },
  legend: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  legendText: {
    flexShrink: 1,
    fontSize: 14,
    fontFamily: fonts.regular,
  },
});
