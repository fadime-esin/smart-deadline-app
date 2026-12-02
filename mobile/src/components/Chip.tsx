import Ionicons from "@expo/vector-icons/Ionicons";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";

import { fonts, radius, useColors } from "@/theme/colors";
import type { IconName } from "@/theme/icons";

interface Props {
  label?: string;
  icon?: IconName;
  iconColor?: string;
  /** Content before the label (e.g. a category tile). */
  left?: ReactNode;
  /** Content after the label (e.g. an urgency mark). */
  right?: ReactNode;
  selected?: boolean;
  /** "danger" draws a red, striped-looking warning chip. */
  tone?: "default" | "danger" | "soft";
  onPress?: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

/** A small rounded pill: a fact (hours, date) or, with onPress, a filter or shortcut. */
export function Chip({ label, icon, iconColor, left, right, selected, tone = "default", onPress, accessibilityLabel, style }: Props) {
  const colors = useColors();
  const background = selected
    ? colors.primary
    : tone === "danger"
      ? colors.surface
      : tone === "soft"
        ? colors.surfaceRaised
        : colors.surface;
  const border = selected ? colors.primaryEdge : tone === "danger" ? colors.critical : colors.border;
  const text = selected ? colors.primaryText : tone === "danger" ? colors.critical : colors.text;

  const content = (
    <View style={[styles.chip, { backgroundColor: background, borderColor: border }, !label && styles.iconOnly]}>
      {left}
      {icon && <Ionicons name={icon} size={17} color={iconColor ?? text} />}
      {!!label && (
        <Text style={[styles.label, { color: text }]} numberOfLines={1}>
          {label}
        </Text>
      )}
      {right}
    </View>
  );

  if (!onPress) {
    return (
      <View style={style} accessible={!!accessibilityLabel} accessibilityLabel={accessibilityLabel}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected: !!selected }}
      hitSlop={6}
      style={({ pressed }) => [style, pressed && { opacity: 0.7, transform: [{ scale: 0.97 }] }]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1.5,
  },
  iconOnly: {
    width: 48,
    paddingHorizontal: 0,
    justifyContent: "center",
  },
  label: {
    fontSize: 15,
    fontFamily: fonts.bold,
    flexShrink: 1,
  },
});
