import { useFocusEffect } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Chip } from "@/components/Chip";
import { Stepper } from "@/components/Stepper";
import { useI18n, type TranslationKey } from "@/i18n";
import { dayKey, MAX_DAILY_HOURS } from "@/logic/capacity";
import { hapticSelection } from "@/services/haptics";
import { setDayHours } from "@/services/taskService";
import { fonts, radius, useColors } from "@/theme/colors";

/** How long to wait after the last tap before saving. */
const SAVE_DELAY_MS = 500;

interface Props {
  day: Date;
  isToday: boolean;
  /** The working hours of this day. */
  hours: number;
  /** The working hours of its weekday. */
  usual: number;
  /** True if the day has hours of its own. */
  special: boolean;
}

/**
 * Working hours of one single day (a free day, or a longer one before an
 * exam), without changing the same weekday of the other weeks. Every change is
 * saved automatically. Give it the day as its key.
 */
export function DayHours({ day, isToday, hours, usual, special }: Props) {
  const db = useSQLiteContext();
  const colors = useColors();
  const { t, f } = useI18n();
  const [value, setValue] = useState(hours);
  const [own, setOwn] = useState(special);
  const pending = useRef<{ hours: number | null } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const key = dayKey(day);

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const change = pending.current;
    if (!change) return;
    pending.current = null;
    setDayHours(db, key, change.hours).catch((error) => console.warn("Could not save the hours of the day", error));
  }, [db, key]);

  // A change made just before leaving the day or the screen is still saved.
  useFocusEffect(useCallback(() => flush, [flush]));

  function change(next: number | null) {
    setValue(next ?? usual);
    setOwn(next !== null);
    pending.current = { hours: next };
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, SAVE_DELAY_MS);
  }

  const title = isToday
    ? t("dayHours.today")
    : t("dayHours.title", {
        date: f.dayMonth(day),
        weekday: t(`weekday.long.${day.getDay()}` as TranslationKey),
      });

  return (
    <View style={[styles.box, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
      <Stepper
        value={value}
        min={0}
        max={MAX_DAILY_HOURS}
        step={0.5}
        format={(h) => (h > 0 ? f.hours(h) : t("dayHours.free"))}
        onChange={(next) => change(next)}
        label={title}
      />
      <Text style={[styles.help, { color: colors.textMuted }]}>{t("dayHours.help")}</Text>
      {own && (
        <Chip
          icon="arrow-undo"
          tone="soft"
          label={t("dayHours.reset", { hours: f.hours(usual) })}
          onPress={() => {
            hapticSelection();
            change(null);
          }}
          style={styles.reset}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    gap: 10,
    padding: 14,
    borderRadius: radius.lg,
    borderWidth: 1.5,
  },
  title: {
    fontSize: 16,
    lineHeight: 22,
    fontFamily: fonts.bold,
  },
  help: {
    fontSize: 14,
    lineHeight: 20,
    fontFamily: fonts.regular,
  },
  reset: {
    alignSelf: "flex-start",
    maxWidth: "100%",
  },
});
