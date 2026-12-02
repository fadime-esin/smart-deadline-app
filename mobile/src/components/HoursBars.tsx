import { StyleSheet, Text, View } from "react-native";

import { useI18n, type TranslationKey } from "@/i18n";
import { MAX_DAILY_HOURS, type WeekdayHours } from "@/logic/capacity";
import { fonts, radius, useColors } from "@/theme/colors";

/** Columns Monday first; values are Date.getDay() indexes (0 = Sunday). */
const DAYS = [1, 2, 3, 4, 5, 6, 0] as const;
const STEP = 0.5;
const BAR_HEIGHT = 170;

interface Props {
  hours: WeekdayHours;
  onChange: (index: number, hours: number) => void;
  /** True while a finger is dragging a bar (the screen should stop scrolling). */
  onDragging?: (dragging: boolean) => void;
}

/**
 * Working hours per weekday as seven vertical bars: touch or drag a bar to
 * set the hours of that day (in half hours). Screen readers can swipe up and
 * down on a bar to change it.
 */
export function HoursBars({ hours, onChange, onDragging }: Props) {
  const colors = useColors();
  const { t, f } = useI18n();

  const valueAt = (y: number) => {
    const ratio = 1 - Math.min(1, Math.max(0, y / BAR_HEIGHT));
    return Math.round((ratio * MAX_DAILY_HOURS) / STEP) * STEP;
  };

  return (
    <View style={styles.row}>
      {DAYS.map((index) => {
        const value = hours[index];
        const day = t(`weekday.long.${index}` as TranslationKey);
        const set = (next: number) => {
          const clamped = Math.min(MAX_DAILY_HOURS, Math.max(0, next));
          if (clamped !== value) onChange(index, clamped);
        };
        return (
          <View key={index} style={styles.column}>
            <Text style={[styles.value, { color: value > 0 ? colors.text : colors.textMuted }]}>
              {value > 0 ? f.hoursShort(value) : "–"}
            </Text>
            <View
              style={[styles.track, { backgroundColor: colors.ringTrack }]}
              accessible
              accessibilityRole="adjustable"
              accessibilityLabel={day}
              accessibilityValue={{ text: value > 0 ? f.hours(value) : t("settings.hours.off") }}
              accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
              onAccessibilityAction={(event) => set(value + (event.nativeEvent.actionName === "increment" ? STEP : -STEP))}
              onStartShouldSetResponder={() => true}
              onMoveShouldSetResponder={() => true}
              onResponderTerminationRequest={() => false}
              onResponderGrant={(event) => {
                onDragging?.(true);
                set(valueAt(event.nativeEvent.locationY));
              }}
              onResponderMove={(event) => set(valueAt(event.nativeEvent.locationY))}
              onResponderRelease={() => onDragging?.(false)}
              onResponderTerminate={() => onDragging?.(false)}
            >
              <View
                pointerEvents="none"
                style={[
                  styles.fill,
                  { height: `${(value / MAX_DAILY_HOURS) * 100}%`, backgroundColor: value > 0 ? colors.success : "transparent" },
                ]}
              >
                {value > 0 && <View style={[styles.knob, { backgroundColor: colors.surface, borderColor: colors.success }]} />}
              </View>
            </View>
            <Text style={[styles.day, { color: colors.textMuted }]}>{t(`weekday.short.${index}` as TranslationKey)}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  column: {
    alignItems: "center",
    gap: 6,
    flex: 1,
  },
  value: {
    fontSize: 13,
    fontFamily: fonts.heavy,
  },
  track: {
    width: 30,
    height: BAR_HEIGHT,
    borderRadius: radius.pill,
    justifyContent: "flex-end",
    overflow: "visible",
  },
  fill: {
    width: "100%",
    borderRadius: radius.pill,
    alignItems: "center",
  },
  knob: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 3,
    marginTop: -4,
  },
  day: {
    fontSize: 13,
    fontFamily: fonts.bold,
  },
});
