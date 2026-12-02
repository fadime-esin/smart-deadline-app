import { Tabs } from "expo-router";

import { Dock } from "@/components/Dock";
import { useI18n } from "@/i18n";
import { useColors } from "@/theme/colors";

/**
 * The three main sections: Focus (what to do now), Tasks and Week. Instead of
 * a classic tab bar they share the floating Dock with its "+" button.
 */
export default function TabsLayout() {
  const colors = useColors();
  const { t } = useI18n();

  return (
    <Tabs
      tabBar={(props) => <Dock {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.background } }}
    >
      <Tabs.Screen name="index" options={{ title: t("tab.focus") }} />
      <Tabs.Screen name="tasks" options={{ title: t("tab.tasks") }} />
      <Tabs.Screen name="week" options={{ title: t("tab.week") }} />
    </Tabs>
  );
}
