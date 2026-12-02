import { Image } from "expo-image";
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import Animated from "react-native-reanimated";

import { fonts, radius, useColors } from "@/theme/colors";
import { fadeIn } from "@/theme/motion";

/**
 * Tik, the owl study buddy. Tik reacts to what is happening on the screen:
 * pointing at the task to do now, reading during a focus session, cheering
 * after work, worrying about an overload, sleeping when there is nothing to do.
 */
const POSES = {
  point: require("../../assets/tik/point.png"),
  read: require("../../assets/tik/read.png"),
  cheer: require("../../assets/tik/cheer.png"),
  worried: require("../../assets/tik/worried.png"),
  sleep: require("../../assets/tik/sleep.png"),
  wave: require("../../assets/tik/wave.png"),
  clipboard: require("../../assets/tik/clipboard.png"),
} as const;

export type TikPose = keyof typeof POSES;

interface Props {
  pose: TikPose;
  size: number;
  /** A speech bubble of a few words (it wraps to at most three lines). */
  say?: string;
  /** Side of the bubble relative to Tik. */
  bubbleSide?: "left" | "right";
  style?: StyleProp<ViewStyle>;
}

export function Tik({ pose, size, say, bubbleSide = "right", style }: Props) {
  const colors = useColors();

  return (
    <View
      style={[styles.row, bubbleSide === "left" && styles.reverse, style]}
      accessible={!!say}
      accessibilityLabel={say}
    >
      <Animated.View entering={fadeIn} key={pose}>
        <Image
          source={POSES[pose]}
          style={{ width: size, height: size }}
          contentFit="contain"
          accessibilityIgnoresInvertColors
          accessible={false}
        />
      </Animated.View>
      {!!say && (
        <Animated.View
          entering={fadeIn}
          style={[
            styles.bubble,
            { backgroundColor: colors.surface, borderColor: colors.border, shadowColor: colors.shadow },
            bubbleSide === "left" ? styles.bubbleLeft : styles.bubbleRight,
          ]}
        >
          <Text style={[styles.say, { color: colors.text }]} numberOfLines={3}>
            {say}
          </Text>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
  },
  reverse: {
    flexDirection: "row-reverse",
  },
  bubble: {
    maxWidth: 200,
    flexShrink: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    elevation: 2,
    shadowOpacity: 0.15,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    marginBottom: 24,
  },
  bubbleRight: {
    marginLeft: -6,
    borderBottomLeftRadius: 6,
  },
  bubbleLeft: {
    marginRight: -6,
    borderBottomRightRadius: 6,
  },
  say: {
    fontFamily: fonts.display,
    fontSize: 15,
    lineHeight: 20,
    textAlign: "center",
  },
});
