import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Circle } from "react-native-svg";

import { useColors } from "@/theme/colors";

interface Props {
  size: number;
  /** 0 to 1; values outside are clamped. */
  progress: number;
  stroke?: number;
  color?: string;
  trackColor?: string;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * A circular progress ring with content in the middle (a number, a time).
 * The ring itself is decoration: the content or an accessibility label on the
 * parent must say what the progress means.
 */
export function Ring({ size, progress, stroke = Math.max(4, size * 0.09), color, trackColor, children, style }: Props) {
  const colors = useColors();
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const value = Math.min(1, Math.max(0, progress));

  return (
    <View style={[{ width: size, height: size }, style]}>
      <Svg width={size} height={size} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={trackColor ?? colors.ringTrack} strokeWidth={stroke} fill="none" />
        {value > 0 && (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={color ?? colors.ring}
            strokeWidth={stroke}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={circumference * (1 - value)}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    alignItems: "center",
    justifyContent: "center",
  },
});
