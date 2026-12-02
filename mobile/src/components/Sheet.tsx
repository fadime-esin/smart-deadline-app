import { router } from "expo-router";
import type { ReactNode } from "react";
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Tik, type TikPose } from "@/components/Tik";
import { useI18n } from "@/i18n";
import { radius, useColors } from "@/theme/colors";
import { fadeIn, sheetIn } from "@/theme/motion";

interface Props {
  children: ReactNode;
  /** Tik peeking over the top edge of the sheet. */
  tik?: { pose: TikPose; say?: string };
  /** Called instead of going back when the backdrop is tapped. */
  onClose?: () => void;
}

const TIK_SIZE = 96;

/**
 * A card that slides up from the bottom over the dimmed screen. Used by the
 * screens that show details or a short form (they open as transparent
 * modals). Tapping the dimmed area closes it.
 */
export function Sheet({ children, tik, onClose }: Props) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  const close = onClose ?? (() => router.back());

  return (
    <KeyboardAvoidingView style={styles.fill} behavior="padding">
      <Animated.View entering={fadeIn} style={[StyleSheet.absoluteFill, { backgroundColor: colors.backdrop }]}>
        <Pressable
          style={styles.fill}
          onPress={close}
          accessibilityRole="button"
          accessibilityLabel={t("common.close")}
        />
      </Animated.View>
      <View style={styles.fill} pointerEvents="box-none" />
      <Animated.View
        entering={sheetIn}
        style={[styles.card, { backgroundColor: colors.surface, paddingBottom: insets.bottom + 20 }]}
      >
        {tik && (
          <View style={styles.tik} pointerEvents="none">
            <Tik pose={tik.pose} size={TIK_SIZE} say={tik.say} bubbleSide="left" />
          </View>
        )}
        <View style={[styles.handle, { backgroundColor: colors.border }]} />
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          {children}
        </ScrollView>
      </Animated.View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  card: {
    maxHeight: "90%",
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingTop: 10,
  },
  tik: {
    position: "absolute",
    right: 20,
    top: -TIK_SIZE * 0.78,
    zIndex: 2,
  },
  handle: {
    alignSelf: "center",
    width: 44,
    height: 5,
    borderRadius: 3,
    marginBottom: 8,
  },
  content: {
    paddingHorizontal: 22,
    paddingTop: 8,
    gap: 18,
  },
});
