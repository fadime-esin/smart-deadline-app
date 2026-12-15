import { useState } from "react";
import { StyleSheet, Text } from "react-native";

import { Button } from "@/components/Button";
import { Stepper } from "@/components/Stepper";
import { Title } from "@/components/Title";
import { useI18n } from "@/i18n";
import { fonts, useColors } from "@/theme/colors";

/** Steps of a quarter of an hour. */
const STEP = 0.25;

interface Props {
  /** The time the timer shows, in hours. */
  measured: number;
  /** The goal of the session: the likely answer. */
  target: number;
  /** The hours really worked (0 = log nothing). */
  onAnswer: (hours: number) => void;
  disabled?: boolean;
}

/**
 * Asked before a suspiciously long session is logged (see looksForgotten):
 * "Did you really work this long?" The answer starts at the goal of the
 * session; the full time is one tap away as well.
 */
export function WorkedQuestion({ measured, target, onAnswer, disabled }: Props) {
  const colors = useColors();
  const { t, f } = useI18n();
  const [hours, setHours] = useState(() =>
    Math.max(STEP, Math.round(Math.min(target, measured) / STEP) * STEP),
  );

  return (
    <>
      <Title size={34}>{t("worked.title")}</Title>
      <Text style={[styles.text, { color: colors.textMuted }]}>{t("worked.body", { time: f.duration(measured) })}</Text>
      <Stepper
        value={hours}
        min={STEP}
        max={Math.max(STEP, Math.floor(measured / STEP) * STEP)}
        step={STEP}
        format={f.duration}
        onChange={setHours}
        label={t("worked.hours")}
      />
      <Button
        variant="primary"
        size="lg"
        icon="checkmark"
        label={t("worked.log", { time: f.duration(hours) })}
        onPress={() => onAnswer(hours)}
        disabled={disabled}
      />
      <Button label={t("worked.all", { time: f.duration(measured) })} onPress={() => onAnswer(measured)} disabled={disabled} />
      <Button variant="ghost" label={t("worked.none")} onPress={() => onAnswer(0)} disabled={disabled} />
    </>
  );
}

const styles = StyleSheet.create({
  text: {
    fontSize: 16,
    lineHeight: 22,
    fontFamily: fonts.semibold,
  },
});
