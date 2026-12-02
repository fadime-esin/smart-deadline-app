import { useState } from "react";
import { StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";

import { Sparks, Underline } from "@/components/Doodle";
import { fonts, useColors } from "@/theme/colors";

interface Props {
  children: string;
  size?: number;
  /** Small hand-drawn sparks next to the title. */
  sparks?: boolean;
  /** Hand-drawn underline under the title. */
  underline?: boolean;
  align?: "left" | "center";
  numberOfLines?: number;
  color?: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}

/**
 * A big title. `size` is the design size the screens were laid out with; the
 * text is drawn a bit smaller (SCALE), since the title font has wide letters.
 */
export function Title({
  children,
  size = 40,
  sparks,
  underline = true,
  align = "left",
  numberOfLines,
  color,
  style,
  textStyle,
}: Props) {
  const colors = useColors();
  const [width, setWidth] = useState(0);
  const fontSize = Math.round(size * SCALE);

  return (
    <View style={[styles.row, align === "center" && styles.center, style]}>
      {sparks && align === "center" && <Sparks size={fontSize * 0.6} />}
      <View style={[styles.inner, align === "center" && styles.center]}>
        <Text
          accessibilityRole="header"
          numberOfLines={numberOfLines}
          onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
          style={[
            styles.text,
            { color: color ?? colors.text, fontSize, lineHeight: fontSize * 1.2, textAlign: align },
            textStyle,
          ]}
        >
          {children}
        </Text>
        {underline && width > 0 && <Underline width={Math.min(width * 0.7, 220)} />}
      </View>
      {sparks && <Sparks size={fontSize * 0.6} flip />}
    </View>
  );
}

/** Title text size relative to the size the screens ask for. */
const SCALE = 0.66;

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 4,
  },
  inner: {
    flexShrink: 1,
  },
  center: {
    alignSelf: "center",
    alignItems: "center",
  },
  text: {
    fontFamily: fonts.display,
    includeFontPadding: false,
    letterSpacing: -0.5,
  },
});
