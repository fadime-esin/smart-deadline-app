/**
 * Course names the user typed before: suggested while typing, and recognised
 * when typed again in another way. Both functions are pure.
 */

/**
 * The name in small letters for comparing. "İ" and "ı" count as "i", so that
 * "istatistik" finds "İstatistik" (toLowerCase alone turns "İ" into an "i"
 * with a separate dot).
 */
const comparable = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .replace(/̇/g, "")
    .replace(/ı/g, "i");

/** Earlier courses that contain the typed text, at most `count` of them. */
export function suggestCourses(courses: readonly string[], typed: string, count: number): string[] {
  const text = comparable(typed);
  return courses.filter((name) => comparable(name).includes(text) && comparable(name) !== text).slice(0, count);
}

/** The course to save: the earlier spelling if it is the same course, or null if nothing was typed. */
export function courseToSave(courses: readonly string[], typed: string): string | null {
  const text = comparable(typed);
  if (!text) return null;
  return courses.find((name) => comparable(name) === text) ?? typed.trim();
}
