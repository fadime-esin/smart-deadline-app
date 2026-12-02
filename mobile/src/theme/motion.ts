import { Easing, FadeIn, SlideInDown } from "react-native-reanimated";

/**
 * Entering animations used across the app. They are short and never
 * overshoot (no spring / bounce), so the user never waits for something
 * to settle before they can use it.
 */
const EASE_OUT = Easing.out(Easing.cubic);

/** Bottom sheets slide up and stop, without bouncing at the top. */
export const sheetIn = SlideInDown.duration(220).easing(EASE_OUT);

/** Content (cards, Tik, list rows) simply fades in. */
export const fadeIn = FadeIn.duration(160);
