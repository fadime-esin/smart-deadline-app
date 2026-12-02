import Ionicons from "@expo/vector-icons/Ionicons";
import { StyleSheet, Text, View } from "react-native";

import { useI18n } from "@/i18n";
import type { UrgencyState } from "@/logic/priority";
import { fonts, useColors } from "@/theme/colors";
import { URGENT_ICON } from "@/theme/icons";

interface Props {
  state: UrgencyState;
  urgent?: boolean;
  size?: number;
  /** Also writes the level as a word next to the mark (for the big cards). */
  labeled?: boolean;
}

/**
 * The urgency of a task as a small round mark. Each level has its own shape,
 * not only its own colour: !! critical (red), ! at risk (orange), ● normal,
 * ⚠ overdue, and ⚡ for tasks marked as urgent. Screen readers hear
 * the level as a word; with `labeled` the word is also written next to it.
 */
export function UrgencyMark({ state, urgent, size = 34, labeled }: Props) {
  const colors = useColors();
  const { t } = useI18n();
  const kind = urgent ? "urgent" : state;
  const color = {
    urgent: colors.urgent,
    overdue: colors.overdue,
    critical: colors.critical,
    atRisk: colors.atRisk,
    normal: colors.normal,
  }[kind];
  const icon = size * 0.52;
  const label = urgent ? `${t("urgency.urgent")}, ${t(`urgency.${state}`)}` : t(`urgency.${state}`);

  const mark = (
    <View
      style={[styles.mark, { width: size, height: size, borderRadius: size / 2, backgroundColor: color + "22" }]}
      accessible={!labeled}
      accessibilityRole="image"
      accessibilityLabel={label}
    >
      {kind === "critical" || kind === "atRisk" ? (
        <Text style={[styles.bang, { color, fontSize: size * 0.55, lineHeight: size * 0.7 }]}>
          {kind === "critical" ? "!!" : "!"}
        </Text>
      ) : (
        <Ionicons
          name={
            kind === "urgent" ? URGENT_ICON : kind === "overdue" ? "warning" : "ellipse"
          }
          size={kind === "normal" ? icon * 0.75 : icon}
          color={color}
        />
      )}
    </View>
  );

  if (!labeled) return mark;
  return (
    <View
      style={[styles.pill, { backgroundColor: color + "22", borderRadius: size / 2 }]}
      accessible
      accessibilityRole="text"
      accessibilityLabel={label}
    >
      {mark}
      <Text style={[styles.word, { color, fontSize: Math.max(14, size * 0.42) }]} numberOfLines={1}>
        {urgent ? t("urgency.urgent") : t(`urgency.${state}`)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  mark: {
    alignItems: "center",
    justifyContent: "center",
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    paddingRight: 12,
  },
  word: {
    fontFamily: fonts.heavy,
  },
  bang: {
    fontFamily: fonts.heavy,
    includeFontPadding: false,
    letterSpacing: -1,
  },
});
