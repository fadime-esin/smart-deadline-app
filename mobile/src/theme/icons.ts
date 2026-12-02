/**
 * Icons (Ionicons from @expo/vector-icons). Every icon that carries meaning
 * also has a text or an accessibility label, so meaning never depends on the
 * icon alone.
 */

import type Ionicons from "@expo/vector-icons/Ionicons";
import type { ComponentProps } from "react";

export type IconName = ComponentProps<typeof Ionicons>["name"];

const CATEGORY_ICONS: Record<string, IconName> = {
  Exam: "school",
  Assignment: "document-text",
  Project: "layers",
  Personal: "person",
};

/** Icon for a category (by its stored, English name). */
export function categoryIcon(categoryName: string): IconName {
  return CATEGORY_ICONS[categoryName] ?? "pricetag";
}

/** The fixed category order used by filters and the task form. */
export const CATEGORY_ORDER = ["Exam", "Assignment", "Project", "Personal"] as const;

/** Icon that marks urgent tasks. */
export const URGENT_ICON: IconName = "flash";
