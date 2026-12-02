/**
 * Visual theme "Focus + Tik": colours, fonts, corner radii.
 *
 *   Light mode = warm cream paper, ink-blue text, one sunny-yellow accent.
 *   Dark mode  = a calm green-black chalkboard, chalk-white text, yellow chalk.
 *
 * The look follows the phone's dark or light mode, unless the user fixed it in
 * Settings (applyThemeSetting).
 *
 * Accessibility rule: colour is never the only signal. Urgency is always shown
 * with its own symbol too (see UrgencyMark) and announced as a word to screen
 * readers, and every colour pair used for text meets WCAG AA contrast.
 */

import { useSyncExternalStore } from "react";
import { useColorScheme } from "react-native";

import type { ThemeSetting } from "@/db/settings";

export interface Palette {
  /** Page colour: paper (light) or board (dark). */
  background: string;
  /** Cards, sheets, inputs and the dock. */
  surface: string;
  /** Rows, chips and other raised parts inside a card. */
  surfaceRaised: string;
  text: string;
  textMuted: string;
  border: string;
  /** Sunny yellow: primary buttons, selected items, today. */
  primary: string;
  primaryText: string;
  /** Darker edge under primary buttons (the "3D" bottom). */
  primaryEdge: string;
  /** Soft yellow behind highlighted cards and icons. */
  primarySoft: string;
  /** Progress rings and timers: ink (light) / yellow chalk (dark). */
  ring: string;
  ringTrack: string;
  /** Small hand-drawn sparks and underlines. */
  doodle: string;
  success: string;
  error: string;
  overdue: string;
  critical: string;
  atRisk: string;
  normal: string;
  urgent: string;
  /** Dimmed background behind sheets. */
  backdrop: string;
  shadow: string;
  /** Wooden chalk ledge above the dock (dark mode only). */
  ledge: string;
}

export const palettes: Record<Scheme, Palette> = {
  light: {
    background: "#fbf5e8",
    surface: "#fffdf8",
    surfaceRaised: "#f4ecd9",
    text: "#1d2740",
    textMuted: "#62677a",
    border: "#e8ddc4",
    primary: "#f6c945",
    primaryText: "#1d2740",
    primaryEdge: "#d9a62b",
    primarySoft: "#fcefc3",
    ring: "#1d2740",
    ringTrack: "#e8e0ca",
    doodle: "#f0b400",
    success: "#2e8b57",
    error: "#b3261e",
    overdue: "#b3261e",
    critical: "#d23a47",
    atRisk: "#c98a12",
    normal: "#2f5daa",
    urgent: "#7a4fd0",
    backdrop: "rgba(29, 39, 64, 0.45)",
    shadow: "#8a7a52",
    ledge: "transparent",
  },
  dark: {
    background: "#17302a",
    surface: "#203e36",
    surfaceRaised: "#2a4b42",
    text: "#f3f0e6",
    textMuted: "#b8c8bf",
    border: "#38594f",
    primary: "#f2d36b",
    primaryText: "#1c2a24",
    primaryEdge: "#c3a23c",
    primarySoft: "#3a5747",
    ring: "#f2d36b",
    ringTrack: "#2f5148",
    doodle: "#f2d36b",
    success: "#8fd9a8",
    error: "#ffb4a9",
    overdue: "#ff9b90",
    critical: "#ff8a94",
    atRisk: "#f7c66b",
    normal: "#9ccaff",
    urgent: "#d6b8ff",
    backdrop: "rgba(0, 0, 0, 0.55)",
    shadow: "#000000",
    ledge: "#8a5e33",
  },
};

export type Scheme = "light" | "dark";

/** Colours of each category: a tinted tile and its icon colour. */
export interface CategoryColors {
  tile: string;
  icon: string;
}

const CATEGORY_COLORS: Record<Scheme, Record<string, CategoryColors>> = {
  light: {
    Exam: { tile: "#fde3e1", icon: "#c3404b" },
    Assignment: { tile: "#dde8fb", icon: "#3463bd" },
    Project: { tile: "#dcf1e2", icon: "#2b8050" },
    Personal: { tile: "#ece3fa", icon: "#7448c4" },
  },
  dark: {
    Exam: { tile: "#4a2e33", icon: "#ff9aa2" },
    Assignment: { tile: "#26395a", icon: "#9cc2ff" },
    Project: { tile: "#21483a", icon: "#8fe0ae" },
    Personal: { tile: "#3a2f55", icon: "#cdb4ff" },
  },
};

// The look chosen in Settings, shared by every screen (like the language in i18n).
let themeSetting: ThemeSetting = "system";
const listeners = new Set<() => void>();

/** Applies the light/dark setting from Settings; screens update automatically. */
export function applyThemeSetting(setting: ThemeSetting): void {
  if (setting === themeSetting) return;
  themeSetting = setting;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The current colour scheme: the user's choice, or the phone's dark or light mode. */
export function useScheme(): Scheme {
  const system = useColorScheme();
  const setting = useSyncExternalStore(subscribe, () => themeSetting);
  if (setting !== "system") return setting;
  return system === "dark" ? "dark" : "light";
}

export function useColors(): Palette {
  return palettes[useScheme()];
}

export function useCategoryColors(): (categoryName: string) => CategoryColors {
  const colors = CATEGORY_COLORS[useScheme()];
  return (name) => colors[name] ?? colors.Personal;
}

/**
 * Font family names, loaded in the root layout. On Android every weight is a
 * separate font, so weights are chosen by family, not by fontWeight.
 * The whole app uses Lexend, a typeface designed to be easy to read (wide
 * letters, open shapes), so it stays clear even when small. `display` is
 * the weight for big titles.
 */
export const fonts = {
  regular: "Lexend_400Regular",
  semibold: "Lexend_500Medium",
  bold: "Lexend_600SemiBold",
  heavy: "Lexend_700Bold",
  display: "Lexend_600SemiBold",
} as const;

export const radius = {
  sm: 10,
  md: 16,
  lg: 24,
  xl: 32,
  pill: 999,
} as const;
