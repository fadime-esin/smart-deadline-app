import Ionicons from "@expo/vector-icons/Ionicons";
import type { ReactNode } from "react";
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";

import { fonts, radius, useColors } from "@/theme/colors";
import type { IconName } from "@/theme/icons";

interface Props {
  children: ReactNode;
  icon?: IconName;
  title?: string;
  /** Content on the right of the title (e.g. a switch). */
  right?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** A rounded surface that groups related content, with an optional icon + title header. */
export function Card({ children, icon, title, right, style }: Props) {
  const colors = useColors();
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, style]}>
      {(icon || title) && (
        <View style={styles.header}>
          {icon && (
            <View style={[styles.icon, { backgroundColor: colors.primarySoft }]}>
              <Ionicons name={icon} size={20} color={colors.text} />
            </View>
          )}
          {title && (
            <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
              {title}
            </Text>
          )}
          {right}
        </View>
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: 1.5,
    padding: 16,
    gap: 14,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  icon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    flex: 1,
    fontSize: 18,
    fontFamily: fonts.heavy,
  },
});
