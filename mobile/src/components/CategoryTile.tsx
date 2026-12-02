import Ionicons from "@expo/vector-icons/Ionicons";
import { StyleSheet, View } from "react-native";

import { radius, useCategoryColors } from "@/theme/colors";
import { categoryIcon } from "@/theme/icons";

/** The icon of a category on its own tinted tile. Decoration: the category name is said elsewhere. */
export function CategoryTile({ category, size = 48 }: { category: string; size?: number }) {
  const colorsOf = useCategoryColors();
  const { tile, icon } = colorsOf(category);
  return (
    <View
      style={[styles.tile, { width: size, height: size, backgroundColor: tile }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Ionicons name={categoryIcon(category)} size={size * 0.5} color={icon} />
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
});
