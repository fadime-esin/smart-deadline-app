import { Image } from "expo-image";
import { router } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
} from "react";
import {
  BackHandler,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { Button } from "@/components/Button";
import { UrgencyMark } from "@/components/UrgencyMark";
import { getTourDone, setTourDone } from "@/db/settings";
import { useI18n, type TranslationKey } from "@/i18n";
import { hapticSelection } from "@/services/haptics";
import { fonts, radius, useColors } from "@/theme/colors";

/**
 * First-run tour: Tik walks the user through the real screens. Each step
 * dims the app, cuts a bright hole around one part of a screen (a "target")
 * and explains it in a card with Next / Skip buttons. It starts by itself
 * the first time the app opens, and can be watched again from Settings.
 *
 * Screens mark the parts the tour points at with <TourTarget id="...">.
 */

type Route = "/" | "/tasks" | "/week";

interface Step {
  /** The tab that must be open for this step. */
  route: Route;
  /** The part of the screen to point at; none for the welcome and goodbye cards. */
  target?: string;
  text: TranslationKey;
  pose: keyof typeof POSES;
  /** Shows the urgency marks with their names (step about the marks). */
  legend?: boolean;
}

const POSES = {
  wave: require("../../assets/tik/wave.png"),
  point: require("../../assets/tik/point.png"),
  read: require("../../assets/tik/read.png"),
  cheer: require("../../assets/tik/cheer.png"),
  clipboard: require("../../assets/tik/clipboard.png"),
} as const;

const STEPS: readonly Step[] = [
  { route: "/", text: "tour.welcome", pose: "wave" },
  { route: "/", target: "focus.hero", text: "tour.hero", pose: "point" },
  { route: "/", target: "focus.streak", text: "tour.streak", pose: "cheer" },
  { route: "/", target: "focus.week", text: "tour.days", pose: "point" },
  { route: "/", target: "dock.tabs", text: "tour.tabs", pose: "point" },
  { route: "/", target: "dock.add", text: "tour.add", pose: "point" },
  { route: "/tasks", target: "tasks.filters", text: "tour.filters", pose: "clipboard" },
  { route: "/tasks", text: "tour.marks", pose: "read", legend: true },
  { route: "/week", target: "week.strip", text: "tour.strip", pose: "point" },
  { route: "/week", target: "week.plan", text: "tour.plan", pose: "read" },
  { route: "/", target: "focus.settings", text: "tour.settings", pose: "point" },
  { route: "/", text: "tour.done", pose: "cheer" },
];

/** A mounted view (what a ref to <View> holds). */
type Target = ComponentRef<typeof View>;

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface TourApi {
  register: (id: string, view: Target | null) => void;
  /** Starts the tour from the first step. */
  start: () => void;
}

const TourContext = createContext<TourApi>({ register: () => undefined, start: () => undefined });

export const useTour = () => useContext(TourContext);

/** Marks a part of a screen the tour can point at. */
export function TourTarget({ id, children, style }: { id: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { register } = useTour();
  const ref = useRef<Target>(null);
  useEffect(() => {
    register(id, ref.current);
    return () => register(id, null);
  }, [id, register]);
  return (
    <View ref={ref} collapsable={false} style={style}>
      {children}
    </View>
  );
}

/** How long the tour keeps re-measuring a target after a step starts (screens may still be moving). */
const MEASURE_FOR_MS = 1500;
const MEASURE_EVERY_MS = 100;
/** Space between a target and its bright frame. */
const PAD = 8;

export function TourProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const targets = useRef(new Map<string, Target>());
  const [step, setStep] = useState<number | null>(null);

  const register = useCallback((id: string, view: Target | null) => {
    if (view) targets.current.set(id, view);
    else targets.current.delete(id);
  }, []);

  const start = useCallback(() => setStep(0), []);

  // The first time the app opens, the tour starts by itself.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    getTourDone(db)
      .then((done) => {
        if (!done) timer = setTimeout(() => setStep((current) => current ?? 0), 700);
      })
      .catch((error) => console.warn("Could not read the tour state", error));
    return () => clearTimeout(timer);
  }, [db]);

  const finish = useCallback(() => {
    setStep(null);
    router.navigate("/");
    setTourDone(db, true).catch((error) => console.warn("Could not save the tour state", error));
  }, [db]);

  const api = useMemo(() => ({ register, start }), [register, start]);

  return (
    <TourContext.Provider value={api}>
      {children}
      {step !== null && (
        <TourOverlay
          step={step}
          targets={targets.current}
          onNext={() => (step + 1 < STEPS.length ? setStep(step + 1) : finish())}
          onSkip={finish}
        />
      )}
    </TourContext.Provider>
  );
}

function TourOverlay({
  step,
  targets,
  onNext,
  onSkip,
}: {
  step: number;
  targets: ReadonlyMap<string, Target>;
  onNext: () => void;
  onSkip: () => void;
}) {
  const colors = useColors();
  const { t } = useI18n();
  const { width, height } = useWindowDimensions();
  const current = STEPS[step];
  const last = step === STEPS.length - 1;
  // Where the target of a step is. The step is kept with it, so a position that
  // belongs to the previous step is never used: the card then appears in its
  // final place at once, and its buttons are where the user sees them.
  const [found, setFound] = useState<{ step: number; rect: Rect } | null>(null);
  const rect = found && found.step === step ? found.rect : null;

  // Opens the step's tab, then finds where its target is on the screen.
  useEffect(() => {
    router.navigate(current.route);
    if (!current.target) return;
    const started = Date.now();
    const timer = setInterval(() => {
      if (Date.now() - started > MEASURE_FOR_MS) clearInterval(timer);
      targets.get(current.target!)?.measureInWindow((x, y, w, h) => {
        if (w <= 0 || h <= 0) return;
        setFound((old) =>
          old &&
          old.step === step &&
          old.rect.x === x &&
          old.rect.y === y &&
          old.rect.width === w &&
          old.rect.height === h
            ? old
            : { step, rect: { x, y, width: w, height: h } },
        );
      });
    }, MEASURE_EVERY_MS);
    return () => clearInterval(timer);
  }, [current, step, targets]);

  // The back button skips the tour instead of leaving the app underneath it.
  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      onSkip();
      return true;
    });
    return () => subscription.remove();
  }, [onSkip]);

  const hole = rect && {
    left: Math.max(0, rect.x - PAD),
    top: Math.max(0, rect.y - PAD),
    right: Math.min(width, rect.x + rect.width + PAD),
    bottom: Math.min(height, rect.y + rect.height + PAD),
  };
  const dim = "rgba(0,0,0,0.62)";
  // The card goes below a target in the top half of the screen, above one in the bottom half.
  const below = hole && (hole.top + hole.bottom) / 2 < height / 2;
  const cardPlace: ViewStyle = !hole
    ? { top: 0, bottom: 0, justifyContent: "center" }
    : below
      ? { top: hole.bottom + 14 }
      : { bottom: height - hole.top + 14 };

  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      {hole ? (
        <>
          <View style={[styles.shade, { backgroundColor: dim, left: 0, right: 0, top: 0, height: hole.top }]} />
          <View style={[styles.shade, { backgroundColor: dim, left: 0, right: 0, top: hole.bottom, bottom: 0 }]} />
          <View style={[styles.shade, { backgroundColor: dim, left: 0, width: hole.left, top: hole.top, height: hole.bottom - hole.top }]} />
          <View style={[styles.shade, { backgroundColor: dim, left: hole.right, right: 0, top: hole.top, height: hole.bottom - hole.top }]} />
          <View
            pointerEvents="none"
            style={[
              styles.frame,
              { borderColor: colors.primary, left: hole.left, top: hole.top, width: hole.right - hole.left, height: hole.bottom - hole.top },
            ]}
          />
        </>
      ) : (
        // On the goodbye card, a tap next to the card ends the tour as well.
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: dim }]}
          onPress={last ? onNext : undefined}
          accessible={false}
        />
      )}

      {/* No entering animation here: Android holds back position changes while one
          runs, which can leave the buttons out of reach of the user's taps. */}
      <View key={step} style={[styles.cardSlot, cardPlace]} pointerEvents="box-none">
        <View
          style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, shadowColor: colors.shadow }]}
          accessible={false}
        >
          <View style={styles.top}>
            <Image source={POSES[current.pose]} style={styles.tik} contentFit="contain" accessible={false} />
            <Text style={[styles.text, { color: colors.text }]} accessibilityLiveRegion="polite">
              {t(current.text)}
            </Text>
          </View>

          {current.legend && (
            <View style={styles.legend}>
              <UrgencyMark state="critical" size={30} labeled />
              <UrgencyMark state="atRisk" size={30} labeled />
              <UrgencyMark state="normal" size={30} labeled />
              <UrgencyMark state="overdue" size={30} labeled />
              <UrgencyMark state="normal" urgent size={30} labeled />
            </View>
          )}

          <View style={styles.buttons}>
            {!last && <Button variant="ghost" label={t("tour.skip")} onPress={onSkip} />}
            <Text style={[styles.count, { color: colors.textMuted }]}>
              {step + 1} / {STEPS.length}
            </Text>
            <Button
              variant="primary"
              label={last ? t("tour.finish") : t("tour.next")}
              icon={last ? "checkmark" : "arrow-forward"}
              onPress={() => {
                hapticSelection();
                onNext();
              }}
            />
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shade: {
    position: "absolute",
  },
  frame: {
    position: "absolute",
    borderWidth: 3,
    borderRadius: radius.lg,
  },
  cardSlot: {
    position: "absolute",
    left: 16,
    right: 16,
  },
  card: {
    borderRadius: radius.xl,
    borderWidth: 1.5,
    padding: 16,
    gap: 14,
    elevation: 8,
    shadowOpacity: 0.25,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
  },
  top: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  tik: {
    width: 76,
    height: 76,
  },
  text: {
    flex: 1,
    fontSize: 16,
    lineHeight: 22,
    fontFamily: fonts.semibold,
  },
  legend: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  buttons: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  count: {
    flex: 1,
    textAlign: "center",
    fontSize: 14,
    fontFamily: fonts.bold,
  },
});
