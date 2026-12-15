import Ionicons from "@expo/vector-icons/Ionicons";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/Button";
import { Chip } from "@/components/Chip";
import { useI18n } from "@/i18n";
import { fonts, radius, useColors } from "@/theme/colors";

/** The choices for "how much longer?", in hours. */
const MORE_HOURS = [0.5, 1, 2, 3, 5] as const;

interface Props {
  onDone: () => void;
  /** The work the task still needs, in hours. */
  onMore: (hours: number) => void;
  disabled?: boolean;
}

/**
 * Shown when the estimated time of a task is used up. Only the user knows
 * whether it is finished: either it is done, or the app asks how much longer
 * it needs, so that the task comes back into the plan.
 */
export function EstimateUsedUp({ onDone, onMore, disabled }: Props) {
  const colors = useColors();
  const { t, f } = useI18n();
  const [asking, setAsking] = useState(false);

  return (
    <View style={[styles.box, { backgroundColor: colors.surfaceRaised, borderColor: colors.border }]}>
      <View style={styles.head}>
        <Ionicons name="help-circle" size={24} color={colors.text} />
        <Text style={[styles.title, { color: colors.text }]} accessibilityLiveRegion="polite">
          {t(asking ? "usedUp.howMuch" : "usedUp.title")}
        </Text>
      </View>
      {asking ? (
        <View style={styles.choices}>
          {MORE_HOURS.map((hours) => (
            <Chip
              key={hours}
              label={f.hours(hours)}
              onPress={disabled ? undefined : () => onMore(hours)}
              accessibilityLabel={t("usedUp.more.a11y", { hours: f.hours(hours) })}
            />
          ))}
        </View>
      ) : (
        <>
          <Button variant="primary" icon="checkmark-done" label={t("done.markDone")} onPress={onDone} disabled={disabled} />
          <Button variant="ghost" icon="hourglass-outline" label={t("usedUp.notDone")} onPress={() => setAsking(true)} disabled={disabled} />
        </>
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
  head: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  title: {
    flex: 1,
    fontSize: 16,
    lineHeight: 22,
    fontFamily: fonts.bold,
  },
  choices: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
});
