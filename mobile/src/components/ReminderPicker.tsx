import Ionicons from "@expo/vector-icons/Ionicons";
import { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import type { Dispatch, SetStateAction } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";

import { Chip } from "@/components/Chip";
import { useI18n, type I18n } from "@/i18n";
import { customReminderAt, REMINDER_CHOICES, sameChoice, type CustomReminder } from "@/logic/reminders";
import { hapticSelection } from "@/services/haptics";
import { fonts, radius, useColors } from "@/theme/colors";

interface Props {
  deadline: Date;
  value: CustomReminder[];
  onChange: Dispatch<SetStateAction<CustomReminder[]>>;
}

/** "1 min before", "1 hour before", "On the due day", "1 day before", "1 week before" ... */
export function reminderLabel(reminder: CustomReminder, t: I18n["t"]): string {
  if ("minutesBefore" in reminder) return t("reminder.minutes", { count: reminder.minutesBefore });
  if ("hoursBefore" in reminder) return t("reminder.hours", { count: reminder.hoursBefore });
  if (reminder.daysBefore === 0) return t("reminder.sameDay");
  if (reminder.daysBefore === 7) return t("reminder.week");
  return t(reminder.daysBefore === 1 ? "reminder.day" : "reminder.days", { count: reminder.daysBefore });
}

const timeOf = (minute: number) => {
  const date = new Date();
  date.setHours(Math.floor(minute / 60), minute % 60, 0, 0);
  return date;
};

/**
 * Reminders of the user's own for a task: a row of choices to switch on and
 * off, and for each chosen day a chip with its clock time (tap to change).
 * The automatic At Risk / Critical reminders are always sent as well; the
 * hint says so. A reminder that would fall in the past or after the deadline
 * is marked with "✗", because it will not be sent.
 */
export function ReminderPicker({ deadline, value, onChange }: Props) {
  const colors = useColors();
  const { t, f } = useI18n();

  function toggle(choice: CustomReminder) {
    hapticSelection();
    onChange((current) => {
      const chosen = current.find((reminder) => sameChoice(reminder, choice));
      const next = chosen ? current.filter((reminder) => reminder !== chosen) : [...current, choice];
      // Keep the order of the choices, so the list reads from the nearest to the furthest.
      return REMINDER_CHOICES.flatMap((c) => next.filter((reminder) => sameChoice(reminder, c)));
    });
  }

  function pickTime(reminder: CustomReminder & { minute: number }) {
    if (Platform.OS !== "android") return;
    DateTimePickerAndroid.open({
      value: timeOf(reminder.minute),
      mode: "time",
      is24Hour: true,
      onValueChange: (_event, selected) => {
        const minute = selected.getHours() * 60 + selected.getMinutes();
        onChange((current) => current.map((r) => (sameChoice(r, reminder) ? { ...reminder, minute } : r)));
      },
    });
  }

  const now = Date.now();
  /** Why a reminder will not be sent, or null if it will. */
  const problem = (reminder: CustomReminder) => {
    const at = customReminderAt(deadline, reminder).getTime();
    if (at >= deadline.getTime()) return t("form.reminders.afterDeadline");
    if (at <= now) return t("form.reminders.passed");
    return null;
  };

  return (
    <View style={[styles.box, { backgroundColor: colors.surfaceRaised, borderColor: colors.border }]}>
      <View style={styles.head}>
        <Ionicons name="notifications-outline" size={22} color={colors.text} />
        <Text style={[styles.title, { color: colors.text }]}>{t("form.reminders")}</Text>
      </View>
      <Text style={[styles.hint, { color: colors.textMuted }]}>
        {t(value.length > 0 ? "form.reminders.hint.more" : "form.reminders.hint")}
      </Text>

      <View style={styles.choices}>
        {REMINDER_CHOICES.map((choice) => {
          const selected = value.some((reminder) => sameChoice(reminder, choice));
          return (
            <Chip
              key={reminderLabel(choice, t)}
              icon={selected ? "checkmark" : "add"}
              label={reminderLabel(choice, t)}
              selected={selected}
              tone="soft"
              onPress={() => toggle(choice)}
            />
          );
        })}
      </View>

      {value.map((reminder) => {
        const label = reminderLabel(reminder, t);
        const why = problem(reminder);
        const ok = why === null;
        return (
          <View key={label} style={styles.item}>
            <Ionicons name="alarm-outline" size={20} color={ok ? colors.text : colors.error} />
            <Text style={[styles.itemLabel, { color: ok ? colors.text : colors.error }]} numberOfLines={2}>
              {ok ? label : `✗ ${label} (${why})`}
            </Text>
            {"minute" in reminder ? (
              <Chip
                icon="time-outline"
                label={f.time(timeOf(reminder.minute))}
                onPress={() => pickTime(reminder)}
                accessibilityLabel={t("form.reminders.time.a11y", { choice: label, time: f.time(timeOf(reminder.minute)) })}
              />
            ) : (
              <Text style={[styles.itemTime, { color: colors.textMuted }]}>{f.time(customReminderAt(deadline, reminder))}</Text>
            )}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderRadius: radius.lg,
    borderWidth: 1.5,
    padding: 14,
    gap: 10,
  },
  head: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  title: {
    fontSize: 17,
    fontFamily: fonts.bold,
  },
  hint: {
    fontSize: 14,
    fontFamily: fonts.regular,
    marginTop: -4,
  },
  choices: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  itemLabel: {
    flex: 1,
    fontSize: 15,
    fontFamily: fonts.bold,
  },
  itemTime: {
    fontSize: 15,
    fontFamily: fonts.bold,
    paddingHorizontal: 12,
  },
});
