import { StyleSheet, Text } from "react-native";

import { useI18n, type TranslationKey } from "@/i18n";
import { dayKey } from "@/logic/capacity";
import type { HoursAdvice } from "@/logic/planner";
import { fonts, useColors } from "@/theme/colors";

interface Props {
  advice: HoursAdvice;
  /** Titles of the active tasks by id. */
  titles: ReadonlyMap<number, string>;
}

/**
 * One sentence under an overload warning: which working hours would make all
 * the work fit, how much work has to go when no realistic day is long enough,
 * or that no setting can help because too little time is left. It never
 * suggests postponing an exam.
 */
export function OverloadHint({ advice, titles }: Props) {
  const colors = useColors();
  const { t, f } = useI18n();

  let text: string;
  switch (advice.kind) {
    case "day":
      text =
        dayKey(advice.date) === dayKey(new Date())
          ? t("overload.today", { hours: f.hours(advice.hours) })
          : t("overload.day", {
              date: f.dayMonth(advice.date),
              weekday: t(`weekday.long.${advice.date.getDay()}` as TranslationKey),
              hours: f.hours(advice.hours),
            });
      break;
    case "everyDay":
      text = t(advice.freeDays ? `overload.everyDay.${advice.freeDays}` : "overload.everyDay", {
        hours: f.hours(advice.hours),
      });
      break;
    case "tooMuch":
      text = t(advice.fixed ? "overload.tooMuch.exam" : "overload.tooMuch", {
        hours: f.hours(advice.hours),
        cut: f.hours(advice.cut),
      });
      break;
    case "noTime":
      text = t(advice.fixed ? "overload.noTime.exam" : "overload.noTime", {
        title: titles.get(advice.taskId) ?? "",
        hours: f.hours(advice.hoursLeft),
      });
  }

  return <Text style={[styles.text, { color: colors.textMuted }]}>{text}</Text>;
}

const styles = StyleSheet.create({
  text: {
    fontSize: 14,
    lineHeight: 20,
    fontFamily: fonts.regular,
  },
});
