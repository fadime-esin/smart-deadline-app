import {
  Lexend_400Regular,
  Lexend_500Medium,
  Lexend_600SemiBold,
  Lexend_700Bold,
  useFonts,
} from "@expo-google-fonts/lexend";
import { router, Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { SQLiteProvider, useSQLiteContext, type SQLiteDatabase } from "expo-sqlite";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";

import { DATABASE_NAME, migrateDbIfNeeded } from "@/db/database";
import { StatusBubbleProvider } from "@/components/StatusBubble";
import { TourProvider } from "@/components/Tour";
import { getBackgroundSetupDone, getSettings, getTourDone } from "@/db/settings";
import { applyLanguageSetting, useI18n } from "@/i18n";
import { currentVendor } from "@/services/backgroundSetup";
import {
  configureNotificationHandler,
  ensureNotificationPermission,
  isExpoGo,
  listenForReminderTaps,
} from "@/services/notifications";
import { refreshAllReminders } from "@/services/taskService";
import { applyThemeSetting, fonts, useColors, useScheme } from "@/theme/colors";

void configureNotificationHandler();
// Keep the splash screen visible until the fonts are loaded.
void SplashScreen.preventAutoHideAsync().catch(() => undefined);

/** Prepares the database and applies the saved language and look before any screen is shown. */
async function initDatabase(db: SQLiteDatabase): Promise<void> {
  await migrateDbIfNeeded(db);
  const settings = await getSettings(db);
  applyLanguageSetting(settings.language);
  applyThemeSetting(settings.theme);
}

/**
 * Root of the app: loads the fonts, opens (and if needed creates or
 * upgrades) the local database before any screen is shown, and defines the
 * screens: the three tabs (see (tabs)/_layout.tsx), the focus timer, the
 * sheets for tasks, and Settings. The first-run tour (components/Tour.tsx)
 * is drawn on top of all of them.
 */
export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Lexend_400Regular,
    Lexend_500Medium,
    Lexend_600SemiBold,
    Lexend_700Bold,
  });
  const ready = fontsLoaded || !!fontError;

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync().catch(() => undefined);
  }, [ready]);

  if (!ready) return null;

  return (
    <SQLiteProvider databaseName={DATABASE_NAME} onInit={initDatabase}>
      <ThemedStatusBar />
      <TourProvider>
        <Reminders />
        <StatusBubbleProvider>
          <Screens />
        </StatusBubbleProvider>
      </TourProvider>
    </SQLiteProvider>
  );
}

function ThemedStatusBar() {
  const scheme = useScheme();
  return <StatusBar style={scheme === "dark" ? "light" : "dark"} />;
}

/**
 * Keeps the reminders working: asks for the notification permission as soon
 * as the app opens (reminders are a core feature, so the question should not
 * wait until the first reminder is scheduled), reschedules the reminders at
 * every app start (a new day brings fresh working hours), shows the
 * background setup guide on phones that need it (until the user confirms it)
 * and opens the task (or its focus timer) when a notification is tapped.
 */
function Reminders() {
  const db = useSQLiteContext();

  useEffect(() => {
    // Android only shows the permission question while the user has not refused it for good.
    ensureNotificationPermission()
      .catch((error) => {
        console.warn("Could not ask for the notification permission", error);
        return false;
      })
      .then(async (granted) => {
        await refreshAllReminders(db);
        // The guide is pointless without the permission, and inside Expo Go (no reminders there).
        // Not during the first-run tour: the guide then waits until the next start.
        if (
          granted &&
          !isExpoGo &&
          currentVendor() !== null &&
          !(await getBackgroundSetupDone(db)) &&
          (await getTourDone(db))
        ) {
          setTimeout(() => router.push("/reminder-setup"), 500);
        }
      })
      .catch((error) => console.warn("Could not refresh reminders", error));

    let stop: (() => void) | undefined;
    let cancelled = false;
    listenForReminderTaps(({ taskId, focus }) => {
      // A short delay lets the screens finish loading when the tap started the app.
      setTimeout(() => {
        const params = { id: String(taskId) };
        if (focus) router.push({ pathname: "/focus/[id]", params });
        else router.push({ pathname: "/task/[id]", params });
      }, 300);
    }).then((unsubscribe) => {
      if (cancelled) unsubscribe();
      else stop = unsubscribe;
    });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [db]);

  return null;
}

/** Sheets open as transparent screens over the current one (see components/Sheet). */
const SHEET = {
  presentation: "transparentModal",
  animation: "fade",
  headerShown: false,
  contentStyle: { backgroundColor: "transparent" },
} as const;

function Screens() {
  const colors = useColors();
  const { t } = useI18n();

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerShadowVisible: false,
        headerTintColor: colors.text,
        headerTitleStyle: { fontFamily: fonts.display, fontSize: 21 },
        contentStyle: { backgroundColor: colors.background },
        animation: "slide_from_right",
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false, title: t("app.name") }} />
      <Stack.Screen name="focus/[id]" options={{ headerShown: false, animation: "slide_from_bottom" }} />
      <Stack.Screen name="task/new" options={SHEET} />
      <Stack.Screen name="task/[id]" options={SHEET} />
      <Stack.Screen name="task/edit/[id]" options={SHEET} />
      <Stack.Screen name="settings" options={{ title: t("screen.settings") }} />
      <Stack.Screen name="reminder-setup" options={{ title: t("setup.screenTitle"), presentation: "modal" }} />
    </Stack>
  );
}
