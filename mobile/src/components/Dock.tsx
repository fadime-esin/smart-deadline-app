import Ionicons from "@expo/vector-icons/Ionicons";
import { router, type Tabs } from "expo-router";
import type { ComponentProps } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { TourTarget } from "@/components/Tour";
import { useI18n, type TranslationKey } from "@/i18n";
import { dayKey } from "@/logic/capacity";
import { getChosenDay } from "@/services/chosenDay";
import { hapticLight, hapticSelection } from "@/services/haptics";
import { radius, useColors, useScheme } from "@/theme/colors";
import type { IconName } from "@/theme/icons";

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>["tabBar"]>>[0];

const ITEMS: Record<string, { icon: IconName; active: IconName; label: TranslationKey }> = {
  index: { icon: "home-outline", active: "home", label: "tab.focus" },
  tasks: { icon: "checkbox-outline", active: "checkbox", label: "tab.tasks" },
  week: {
    icon: "calendar-clear-outline",
    active: "calendar-clear",
    label: "tab.week",
  },
};

/**
 * The floating dock that replaces a classic tab bar: three icons in a pill
 * and a separate round "+" button for a new task. The selected icon is filled
 * and sits on a yellow spot, so it never depends on colour alone. In dark mode
 * a wooden chalk ledge runs above it.
 */
export function Dock({ state, emitter, navigateToTab }: TabBarProps) {
  const colors = useColors();
  const scheme = useScheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();

  /** Opens the form for a new task; from the Week tab with the day chosen there. */
  function add(urgent: boolean) {
    hapticLight();
    const day = state.routes[state.index]?.name === "week" ? getChosenDay() : null;
    router.push({
      pathname: "/task/new",
      params: { ...(day && { date: dayKey(day) }), ...(urgent && { urgent: "1" }) },
    });
  }

  return (
    <View style={[styles.wrap, { paddingBottom: insets.bottom + 14 }]} pointerEvents="box-none">
      {scheme === "dark" && <View style={[styles.ledge, { backgroundColor: colors.ledge }]} />}
      <View style={styles.row} pointerEvents="box-none">
        <View
          style={[
            styles.pill,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              shadowColor: colors.shadow,
            },
          ]}
          accessibilityRole="tablist"
        >
          {state.routes.map((route, index) => {
            const item = ITEMS[route.name];
            if (!item) return null;
            const focused = state.index === index;
            return (
              <Pressable
                key={route.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
                accessibilityLabel={t(item.label)}
                hitSlop={4}
                onPress={() => {
                  hapticSelection();
                  const event = emitter.emit({
                    type: "tabPress",
                    target: route.key,
                    canPreventDefault: true,
                  });
                  if (!focused && !event.defaultPrevented) navigateToTab(route.key);
                }}
                style={[styles.item, focused && { backgroundColor: colors.primarySoft }]}
              >
                <Ionicons
                  name={focused ? item.active : item.icon}
                  size={25}
                  color={focused ? colors.text : colors.textMuted}
                />
              </Pressable>
            );
          })}
        </View>
        <TourTarget id="dock.add">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("task.add")}
            accessibilityHint={t("task.add.hint")}
            onPress={() => add(false)}
            onLongPress={() => add(true)}
          >
            {({ pressed }) => (
              <View
                style={[
                  styles.addEdge,
                  {
                    backgroundColor: colors.primaryEdge,
                    paddingBottom: pressed ? 0 : 4,
                    marginTop: pressed ? 4 : 0,
                  },
                ]}
              >
                <View style={[styles.add, { backgroundColor: colors.primary }]}>
                  <Ionicons name="add" size={34} color={colors.primaryText} />
                </View>
              </View>
            )}
          </Pressable>
        </TourTarget>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 20,
  },
  ledge: {
    height: 5,
    borderRadius: 3,
    marginBottom: 10,
    marginHorizontal: 6,
    opacity: 0.9,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  pill: {
    flexDirection: "row",
    gap: 6,
    padding: 6,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    elevation: 6,
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  item: {
    width: 62,
    height: 50,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  addEdge: {
    borderRadius: 34,
  },
  add: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
  },
});
