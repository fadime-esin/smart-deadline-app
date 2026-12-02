import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useFocusEffect } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Linking, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { Chip } from "@/components/Chip";
import { HoursBars } from "@/components/HoursBars";
import { useTour } from "@/components/Tour";
import {
  DEFAULT_ENABLED_MARGIN,
  getBackgroundSetupDone,
  getSettings,
  MAX_NAME_LENGTH,
  SAFETY_MARGIN_OPTIONS,
  THEME_SETTINGS,
  type Settings,
  type ThemeSetting,
} from "@/db/settings";
import { applyLanguageSetting, useI18n, type LanguageSetting, type TranslationKey } from "@/i18n";
import { LANGUAGE_SETTINGS } from "@/i18n/translate";
import { VENDOR_LABELS } from "@/logic/backgroundSetup";
import type { WeekdayHours } from "@/logic/capacity";
import { currentVendor } from "@/services/backgroundSetup";
import { hapticSelection } from "@/services/haptics";
import {
  ensureNotificationPermission,
  getNotificationStatus,
  sendTestNotification,
  type NotificationStatus,
} from "@/services/notifications";
import { refreshAllReminders, updateSettings } from "@/services/taskService";
import { applyThemeSetting, fonts, radius, useColors } from "@/theme/colors";
import type { IconName } from "@/theme/icons";

const LANGUAGE_LABELS: Record<LanguageSetting, TranslationKey> = {
  system: "settings.language.system",
  tr: "settings.language.tr",
  en: "settings.language.en",
};

const THEME_LOOK: Record<ThemeSetting, { icon: IconName; label: TranslationKey }> = {
  system: { icon: "phone-portrait-outline", label: "settings.theme.system" },
  light: { icon: "sunny", label: "settings.theme.light" },
  dark: { icon: "moon", label: "settings.theme.dark" },
};

const STATUS_TEXT: Record<NotificationStatus, TranslationKey> = {
  granted: "settings.reminders.granted",
  undetermined: "settings.reminders.undetermined",
  denied: "settings.reminders.denied",
  unavailable: "settings.reminders.unavailable",
};

/** How long to wait after the last change before saving. */
const SAVE_DELAY_MS = 600;

type SaveState = "idle" | "pending" | "saved" | "error";

/**
 * Settings: the optional name for the greeting, the language, the light/dark
 * look, how many hours the user can work on each weekday, the optional safety
 * margin (off by default) and the state of the reminders.
 *
 * There is no save button: every change is saved automatically. Changes are
 * collected for a short moment (so typing a name or dragging a bar leads to
 * one save), then saved, which also reschedules all reminders. Language and
 * look switch on screen immediately.
 */
export default function SettingsScreen() {
  const db = useSQLiteContext();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t, f } = useI18n();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [status, setStatus] = useState<NotificationStatus | null>(null);
  const [setupDone, setSetupDone] = useState(false);
  const [dragging, setDragging] = useState(false);
  const vendor = currentVendor();
  const tour = useTour();

  /** Settings changed but not saved yet, and the timer that will save them. */
  const pending = useRef<Settings | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Saves run one after another, so two saves never reschedule reminders at the same time. */
  const queue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    getSettings(db).then(setSettings);
  }, [db]);

  /** Saves the pending change (if any) after the earlier saves have finished. */
  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const next = pending.current;
    if (!next) return;
    pending.current = null;
    queue.current = queue.current
      .then(() => updateSettings(db, next))
      .then(
        () => setSaveState(pending.current ? "pending" : "saved"),
        (e) => {
          console.warn("Could not save the settings", e);
          setSaveState("error");
        },
      );
  }, [db]);

  // A change made just before leaving the screen is still saved.
  useEffect(() => flush, [flush]);

  // The permission can change in the phone's settings, so it is re-read whenever this screen is shown.
  useFocusEffect(
    useCallback(() => {
      getNotificationStatus().then(setStatus);
      getBackgroundSetupDone(db).then(setSetupDone);
    }, [db]),
  );

  if (!settings) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator accessibilityLabel={t("settings.loading")} />
      </View>
    );
  }

  const current = settings;
  const weeklyTotal = current.weekdayHours.reduce((sum, h) => sum + h, 0);
  const marginOn = current.safetyMargin > 0;

  /** Shows a change at once and saves it automatically shortly afterwards. */
  function change(next: Settings) {
    setSettings(next);
    setSaveState("pending");
    pending.current = next;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, SAVE_DELAY_MS);
  }

  function changeDay(index: number, hours: number) {
    hapticSelection();
    const next = [...current.weekdayHours] as [number, number, number, number, number, number, number];
    next[index] = hours;
    change({ ...current, weekdayHours: next as WeekdayHours });
  }

  /** Asks Android for the notification permission and schedules the reminders if it is given. */
  async function allowReminders() {
    hapticSelection();
    const granted = await ensureNotificationPermission();
    setStatus(await getNotificationStatus());
    if (granted) await refreshAllReminders(db);
  }

  return (
    <View style={[styles.page, { backgroundColor: colors.background }]}>
      <ScrollView
        scrollEnabled={!dragging}
        contentContainerStyle={[styles.container, { paddingBottom: insets.bottom + 40 }]}
        keyboardShouldPersistTaps="handled"
      >
        {saveState !== "idle" && (
          <View style={styles.saveRow} accessibilityLiveRegion="polite">
            <Chip
              icon={saveState === "saved" ? "checkmark" : saveState === "error" ? "close" : "ellipsis-horizontal"}
              tone={saveState === "error" ? "danger" : "soft"}
              label={
                saveState === "pending" ? t("common.saving") : saveState === "saved" ? t("settings.saved") : t("settings.error")
              }
            />
          </View>
        )}

        <Card icon="person" title={t("settings.name")}>
          <TextInput
            value={current.userName}
            onChangeText={(userName) => change({ ...current, userName })}
            placeholder={t("settings.name.placeholder")}
            placeholderTextColor={colors.textMuted}
            maxLength={MAX_NAME_LENGTH}
            autoCapitalize="words"
            accessibilityLabel={t("settings.name")}
            style={[styles.input, { color: colors.text, backgroundColor: colors.surfaceRaised, borderColor: colors.border }]}
          />
        </Card>

        <Card icon="language" title={t("settings.language")}>
          <View style={styles.chips} accessibilityRole="radiogroup">
            {LANGUAGE_SETTINGS.map((language) => (
              <Chip
                key={language}
                label={t(LANGUAGE_LABELS[language])}
                selected={language === current.language}
                onPress={() => {
                  hapticSelection();
                  // The screen switches language at once; the choice is saved like every other change.
                  applyLanguageSetting(language);
                  change({ ...current, language });
                }}
              />
            ))}
          </View>
        </Card>

        <Card icon="color-palette" title={t("settings.theme")}>
          <View style={styles.chips} accessibilityRole="radiogroup">
            {THEME_SETTINGS.map((theme) => (
              <Chip
                key={theme}
                icon={THEME_LOOK[theme].icon}
                label={t(THEME_LOOK[theme].label)}
                selected={theme === current.theme}
                onPress={() => {
                  hapticSelection();
                  applyThemeSetting(theme);
                  change({ ...current, theme });
                }}
              />
            ))}
          </View>
        </Card>

        <Card
          icon="time"
          title={t("settings.hours")}
          right={<Chip label={t("settings.hours.total", { hours: f.hoursShort(weeklyTotal) })} tone="soft" />}
        >
          <Text style={[styles.help, { color: colors.textMuted }]}>{t("settings.hours.help")}</Text>
          <HoursBars hours={current.weekdayHours} onChange={changeDay} onDragging={setDragging} />
        </Card>

        <Card
          icon="shield-checkmark"
          title={t("settings.margin")}
          right={
            <Switch
              value={marginOn}
              onValueChange={(on) => {
                hapticSelection();
                change({ ...current, safetyMargin: on ? DEFAULT_ENABLED_MARGIN : 0 });
              }}
              accessibilityLabel={t("settings.margin")}
              trackColor={{ false: colors.ringTrack, true: colors.success }}
              thumbColor={colors.surface}
            />
          }
        >
          <Text style={[styles.help, { color: colors.textMuted }]}>{t("settings.margin.help")}</Text>
          {marginOn && (
            <>
              <View style={styles.chips} accessibilityRole="radiogroup">
                {SAFETY_MARGIN_OPTIONS.map((margin) => {
                  const label = `+${Math.round(margin * 100)}%`;
                  return (
                    <Chip
                      key={margin}
                      label={label}
                      accessibilityLabel={t("settings.margin.option.a11y", { percent: label })}
                      selected={Math.abs(margin - current.safetyMargin) < 1e-9}
                      onPress={() => {
                        hapticSelection();
                        change({ ...current, safetyMargin: margin });
                      }}
                    />
                  );
                })}
              </View>
              <Text style={[styles.help, { color: colors.textMuted }]}>
                {t("settings.margin.example", { hours: f.hours(10 * (1 + current.safetyMargin)) })}
              </Text>
            </>
          )}
        </Card>

        <Card icon="notifications" title={t("settings.reminders")}>
          <Text style={[styles.help, { color: colors.textMuted }]}>{t("settings.reminders.help")}</Text>
          {status !== null && (
            <View style={styles.statusRow} accessibilityLiveRegion="polite">
              <Ionicons
                name={status === "granted" ? "checkmark-circle" : "alert-circle"}
                size={22}
                color={status === "granted" ? colors.success : colors.atRisk}
              />
              <Text style={[styles.status, { color: colors.text }]}>{t(STATUS_TEXT[status])}</Text>
            </View>
          )}
          {status === "undetermined" && (
            <Button variant="primary" label={t("settings.reminders.allow")} icon="notifications-outline" onPress={allowReminders} />
          )}
          {status === "denied" && (
            <Button label={t("settings.reminders.openSettings")} icon="open-outline" onPress={() => void Linking.openSettings()} />
          )}
          {vendor !== null && status !== null && status !== "unavailable" && (
            <View style={[styles.subBox, { backgroundColor: colors.surfaceRaised }]}>
              <View style={styles.statusRow}>
                <Ionicons
                  name={setupDone ? "checkmark-circle" : "warning"}
                  size={22}
                  color={setupDone ? colors.success : colors.atRisk}
                />
                <Text style={[styles.status, { color: colors.text }]}>{t("settings.background.title")}</Text>
              </View>
              <Text style={[styles.help, { color: colors.textMuted }]}>
                {t("settings.background.help", { brand: VENDOR_LABELS[vendor] })}
              </Text>
              <Button label={t("settings.background.open")} icon="construct-outline" onPress={() => router.push("/reminder-setup")} />
            </View>
          )}
          {/* TEMPORARY (testing only): remove this component and TestReminderButtons below when no longer needed. */}
          <TestReminderButtons onDone={() => getNotificationStatus().then(setStatus)} />
        </Card>

        <Card icon="map" title={t("settings.tour")}>
          <Text style={[styles.help, { color: colors.textMuted }]}>{t("settings.tour.help")}</Text>
          <Button
            label={t("settings.tour.start")}
            icon="play-circle-outline"
            onPress={() => {
              hapticSelection();
              router.back();
              setTimeout(tour.start, 300);
            }}
          />
        </Card>
      </ScrollView>
    </View>
  );
}

/**
 * TEMPORARY (testing only): buttons that send a test notification, so the
 * reminder system can be checked on the phone. To remove: delete this
 * function, its use above, `sendTestNotification` in services/notifications.ts
 * and the "settings.test.*" and "notify.test.*" texts in i18n/en.ts and tr.ts.
 */
function TestReminderButtons({ onDone }: { onDone: () => void }) {
  const colors = useColors();
  const { t } = useI18n();
  const [message, setMessage] = useState<string | null>(null);

  async function send(seconds: number, sentText: TranslationKey) {
    hapticSelection();
    try {
      const sent = await sendTestNotification(seconds);
      setMessage(sent ? `✓ ${t(sentText)}` : `✗ ${t("settings.test.failed")}`);
    } catch (e) {
      console.warn(e);
      setMessage(`✗ ${t("settings.test.failed")}`);
    }
    onDone();
  }

  return (
    <View style={[styles.subBox, { backgroundColor: colors.surfaceRaised }]}>
      <Text style={[styles.status, { color: colors.text }]}>{t("settings.test.title")}</Text>
      <View style={styles.chips}>
        <Chip icon="flask-outline" label={t("settings.test.now")} onPress={() => send(5, "settings.test.sent.now")} />
        <Chip icon="hourglass-outline" label={t("settings.test.minute")} onPress={() => send(60, "settings.test.sent.minute")} />
      </View>
      {message !== null && (
        <Text style={[styles.help, { color: colors.textMuted }]} accessibilityLiveRegion="polite">
          {message}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  container: {
    padding: 20,
    paddingTop: 4,
    gap: 14,
  },
  saveRow: {
    alignItems: "flex-end",
  },
  input: {
    fontSize: 17,
    fontFamily: fonts.bold,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: radius.md,
    borderWidth: 1.5,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  help: {
    fontSize: 14,
    lineHeight: 20,
    fontFamily: fonts.semibold,
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  status: {
    flex: 1,
    fontSize: 15,
    fontFamily: fonts.bold,
  },
  subBox: {
    gap: 10,
    padding: 14,
    borderRadius: radius.md,
  },
});
