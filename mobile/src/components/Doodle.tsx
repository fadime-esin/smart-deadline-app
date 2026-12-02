import Svg, { Path } from "react-native-svg";

import { useColors } from "@/theme/colors";

interface Props {
  size?: number;
  color?: string;
  /** Mirrors the sparks so they point the other way (for the right side of a title). */
  flip?: boolean;
}

/**
 * Three short hand-drawn strokes, like the marks a student draws around an
 * important word. Decoration only: hidden from screen readers.
 */
export function Sparks({ size = 18, color, flip }: Props) {
  const colors = useColors();
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      style={flip ? { transform: [{ scaleX: -1 }] } : undefined}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Path
        d="M14 3 L16 8 M7 7 L11 11 M3 15 L8 15"
        stroke={color ?? colors.doodle}
        strokeWidth={2.6}
        strokeLinecap="round"
        fill="none"
      />
    </Svg>
  );
}

/** A slightly curved hand-drawn underline. Decoration only. */
export function Underline({ width, color }: { width: number; color?: string }) {
  const colors = useColors();
  return (
    <Svg
      width={width}
      height={8}
      viewBox={`0 0 ${width} 8`}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Path
        d={`M3 5 Q ${width * 0.3} 2 ${width * 0.55} 4.5 T ${width - 3} 3.5`}
        stroke={color ?? colors.doodle}
        strokeWidth={3}
        strokeLinecap="round"
        fill="none"
      />
    </Svg>
  );
}
