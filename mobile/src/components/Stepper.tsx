import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useI18n } from "@/i18n";
import { hapticSelection } from "@/services/haptics";
import { fonts, radius, useColors } from "@/theme/colors";

interface Props {
  value: number;
  min: number;
  max: number;
  step: number;
  /** How the value is shown, e.g. "3 h" or "17:00". */
  format: (value: number) => string;
  onChange: (value: number) => void;
  /** What is being set (for screen readers). */
  label: string;
}

/** A value between a minus and a plus button. */
export function Stepper({ value, min, max, step, format, onChange, label }: Props) {
  const colors = useColors();
  const { t } = useI18n();

  const button = (delta: number) => {
    const next = Math.min(max, Math.max(min, value + delta));
    const disabled = next === value;
    return (
      <Pressable
        onPress={() => {
          hapticSelection();
          onChange(next);
        }}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={t(delta < 0 ? "stepper.less.a11y" : "stepper.more.a11y", { label })}
        accessibilityState={{ disabled }}
        hitSlop={8}
        style={[styles.button, disabled && styles.disabled]}
      >
        <Ionicons name={delta < 0 ? "remove" : "add"} size={24} color={colors.text} />
      </Pressable>
    );
  };

  return (
    <View style={[styles.box, { backgroundColor: colors.surfaceRaised, borderColor: colors.border }]}>
      {button(-step)}
      <Text
        style={[styles.value, { color: colors.text }]}
        accessibilityLabel={`${label}: ${format(value)}`}
        accessibilityLiveRegion="polite"
      >
        {format(value)}
      </Text>
      {button(step)}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: radius.pill,
    borderWidth: 1.5,
    paddingHorizontal: 6,
  },
  button: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  disabled: {
    opacity: 0.35,
  },
  value: {
    flex: 1,
    textAlign: "center",
    fontSize: 22,
    fontFamily: fonts.heavy,
    fontVariant: ["tabular-nums"],
  },
});
