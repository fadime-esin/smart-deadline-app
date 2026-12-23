import Ionicons from "@expo/vector-icons/Ionicons";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { BackHandler, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useI18n } from "@/i18n";
import { readableStatus, type TaskStatus, type Verdict } from "@/logic/status";
import { hapticSelection } from "@/services/haptics";
import { fonts, radius, useColors, type Palette } from "@/theme/colors";
import type { IconName } from "@/theme/icons";

/**
 * A small speech bubble next to an urgency mark that says what the level means
 * for this task: whether it will be finished in time, and why. It is drawn
 * over the whole app (like the tour), so it takes no room on the screens. A
 * tap anywhere or the back button closes it.
 */

interface Anchor {
  x: number;
  y: number;
  width: number;
  height: number;
}

type ShowStatus = (status: TaskStatus, anchor: Anchor) => void;

const StatusBubbleContext = createContext<ShowStatus>(() => undefined);

/** Opens the bubble at a place on the screen (window coordinates). */
export const useStatusBubble = () => useContext(StatusBubbleContext);

export function StatusBubbleProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState<{ status: TaskStatus; anchor: Anchor } | null>(null);
  const show = useCallback<ShowStatus>((status, anchor) => {
    hapticSelection();
    setOpen({ status, anchor });
  }, []);
  const close = useCallback(() => setOpen(null), []);

  return (
    <StatusBubbleContext.Provider value={show}>
      {children}
      {open && <Bubble status={open.status} anchor={open.anchor} onClose={close} />}
    </StatusBubbleContext.Provider>
  );
}

const LOOK: Record<Verdict, { icon: IconName; color: keyof Palette }> = {
  late: { icon: "close-circle", color: "critical" },
  tight: { icon: "alert-circle", color: "atRisk" },
  fits: { icon: "checkmark-circle", color: "success" },
  unknown: { icon: "help-circle", color: "normal" },
  overdue: { icon: "warning", color: "overdue" },
};

const MAX_WIDTH = 290;
/** The least space between the bubble and the edge of the screen. */
const EDGE = 14;
const ARROW = 14;
const GAP = 10;

function Bubble({ status, anchor, onClose }: { status: TaskStatus; anchor: Anchor; onClose: () => void }) {
  const colors = useColors();
  const { t, f } = useI18n();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  /** Known after the first layout; the bubble stays invisible until then. */
  const [bubbleHeight, setBubbleHeight] = useState(0);

  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      onClose();
      return true;
    });
    return () => subscription.remove();
  }, [onClose]);

  const { verdict, work, room, others, short, urgent } = readableStatus(status);
  const look = LOOK[verdict];
  /** "10 h 15 min" is easier to read here than "10.25 h". */
  const time = (hours: number) => {
    const rest = hours % 1;
    return hours > 1 && rest > 0 ? `${f.hours(hours - rest)} ${f.duration(rest)}` : f.hours(hours);
  };
  const params = { work: time(work), room: time(room), others: time(others), short: time(short) };
  const title = t(`status.${verdict}`, params);
  let body: string;
  if (verdict === "overdue") body = t("status.overdue.body");
  else if (verdict === "unknown") body = t("status.unknown.body");
  else body = t(others > 0 ? "status.body.others" : "status.body", params);
  const extra = urgent && verdict !== "overdue" ? t("status.urgent") : null;

  const bubbleWidth = Math.min(MAX_WIDTH, width - 2 * EDGE);
  const center = anchor.x + anchor.width / 2;
  const left = Math.min(Math.max(EDGE, center - bubbleWidth / 2), width - EDGE - bubbleWidth);
  const arrowLeft = Math.min(Math.max(radius.md, center - left - ARROW / 2), bubbleWidth - radius.md - ARROW);
  const bottom = anchor.y + anchor.height;
  const below = bottom + GAP + bubbleHeight + EDGE <= height - insets.bottom;
  const top = below ? bottom + GAP : Math.max(insets.top + EDGE, anchor.y - GAP - bubbleHeight);

  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel={t("common.close")}
      />
      <View
        pointerEvents="none"
        accessible
        accessibilityLiveRegion="polite"
        accessibilityLabel={[title, body, extra].filter(Boolean).join(". ")}
        onLayout={(event) => setBubbleHeight(event.nativeEvent.layout.height)}
        style={[
          styles.bubble,
          {
            left,
            top,
            width: bubbleWidth,
            opacity: bubbleHeight > 0 ? 1 : 0,
            backgroundColor: colors.surface,
            borderColor: colors[look.color],
            shadowColor: colors.shadow,
          },
        ]}
      >
        <View
          style={[
            styles.arrow,
            below ? styles.arrowUp : styles.arrowDown,
            { left: arrowLeft, backgroundColor: colors.surface, borderColor: colors[look.color] },
          ]}
        />
        <View style={styles.head}>
          <Ionicons name={look.icon} size={20} color={colors[look.color]} />
          <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
        </View>
        <Text style={[styles.body, { color: colors.text }]}>{body}</Text>
        {extra && <Text style={[styles.body, { color: colors.textMuted }]}>{extra}</Text>}
      </View>
    </View>
  );
}

const BORDER = 1.5;

const styles = StyleSheet.create({
  bubble: {
    position: "absolute",
    borderRadius: radius.md,
    borderWidth: BORDER,
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 4,
    elevation: 8,
    shadowOpacity: 0.25,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
  },
  arrow: {
    position: "absolute",
    width: ARROW,
    height: ARROW,
    transform: [{ rotate: "45deg" }],
  },
  arrowUp: {
    top: -ARROW / 2 - BORDER / 2,
    borderTopWidth: BORDER,
    borderLeftWidth: BORDER,
  },
  arrowDown: {
    bottom: -ARROW / 2 - BORDER / 2,
    borderBottomWidth: BORDER,
    borderRightWidth: BORDER,
  },
  head: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  title: {
    flex: 1,
    fontSize: 16,
    lineHeight: 21,
    fontFamily: fonts.bold,
  },
  body: {
    fontSize: 14,
    lineHeight: 20,
    fontFamily: fonts.regular,
  },
});
