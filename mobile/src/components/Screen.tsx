import type { ComponentRef, ReactNode, Ref } from "react";
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/theme/colors";

/** Space kept free at the bottom of tab screens for the floating dock. */
export const DOCK_SPACE = 112;

/** A mounted ScrollView (what a ref to it holds). */
export type ScrollHandle = ComponentRef<typeof ScrollView>;

interface Props {
  children: ReactNode;
  /** Wraps the content in a ScrollView. */
  scroll?: boolean;
  /** Leaves room for the floating dock at the bottom. */
  dock?: boolean;
  /** Adds the status bar height at the top (screens without a header). */
  safeTop?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  /** Gives access to the ScrollView (e.g. to scroll back to the top). */
  scrollRef?: Ref<ScrollHandle>;
}

/** The background and padding of every screen. */
export function Screen({ children, scroll, dock, safeTop, contentStyle, scrollRef }: Props) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const padding = [
    styles.content,
    { paddingTop: (safeTop ? insets.top : 0) + 12, paddingBottom: (dock ? DOCK_SPACE : 24) + insets.bottom },
    contentStyle,
  ];

  return (
    <View style={[styles.page, { backgroundColor: colors.background }]}>
      {scroll ? (
        <ScrollView ref={scrollRef} contentContainerStyle={padding} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.page, padding]}>{children}</View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    gap: 16,
  },
});
