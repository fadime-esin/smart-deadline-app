import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";

import { fonts, radius, useColors } from "@/theme/colors";
import type { IconName } from "@/theme/icons";

interface Props {
  label?: string;
  onPress: () => void;
  /**
   * primary: the one main action of a screen (sunny yellow with a 3D edge);
   * soft: other actions; ghost: quiet text button; danger: deleting.
   */
  variant?: "primary" | "soft" | "ghost" | "danger";
  size?: "lg" | "md";
  icon?: IconName;
  disabled?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

/** Chunky rounded button that sinks a little when pressed. */
export function Button({
  label,
  onPress,
  variant = "soft",
  size = "md",
  icon,
  disabled,
  accessibilityLabel,
  style,
}: Props) {
  const colors = useColors();
  const look = {
    primary: { text: colors.primaryText, background: colors.primary, edge: colors.primaryEdge },
    soft: { text: colors.text, background: colors.surfaceRaised, edge: colors.border },
    ghost: { text: colors.text, background: "transparent", edge: "transparent" },
    danger: { text: colors.error, background: colors.surfaceRaised, edge: colors.border },
  }[variant];
  const large = size === "lg";
  const edge = variant === "ghost" ? 0 : large ? 5 : 3;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled }}
      style={[styles.wrap, style, disabled && styles.disabled]}
      hitSlop={4}
    >
      {({ pressed }) => (
        <View style={[styles.edge, { backgroundColor: look.edge, paddingBottom: pressed ? 0 : edge, marginTop: pressed ? edge : 0 }]}>
          <View
            style={[
              styles.face,
              large ? styles.faceLarge : styles.faceMedium,
              !label && (large ? styles.iconOnlyLarge : styles.iconOnly),
              { backgroundColor: look.background },
            ]}
          >
            {icon && <Ionicons name={icon} size={large ? 26 : 20} color={look.text} />}
            {!!label && (
              <Text style={[large ? styles.labelLarge : styles.label, { color: look.text }]} numberOfLines={1}>
                {label}
              </Text>
            )}
          </View>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: radius.pill,
  },
  disabled: {
    opacity: 0.45,
  },
  edge: {
    borderRadius: radius.pill,
  },
  face: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    borderRadius: radius.pill,
  },
  faceLarge: {
    minHeight: 62,
    paddingHorizontal: 28,
  },
  faceMedium: {
    minHeight: 48,
    paddingHorizontal: 20,
  },
  iconOnly: {
    width: 48,
    paddingHorizontal: 0,
  },
  iconOnlyLarge: {
    width: 62,
    paddingHorizontal: 0,
  },
  labelLarge: {
    fontSize: 22,
    fontFamily: fonts.heavy,
    flexShrink: 1,
  },
  label: {
    fontSize: 16,
    fontFamily: fonts.bold,
    flexShrink: 1,
  },
});
