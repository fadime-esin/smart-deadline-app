/**
 * Saving and opening a backup file with Android's own file screens. The app
 * needs no storage permission: the user points at one folder or one file.
 */

import { Directory, File } from "expo-file-system";

/** True if the user closed Android's folder screen without choosing one. */
const isCancelled = (error: unknown) => /cancel/i.test(String((error as { code?: unknown } | null)?.code ?? error));

/** Writes a new file into a folder the user chooses. Returns false if none was chosen. */
export async function saveFile(name: string, content: string): Promise<boolean> {
  let folder: Directory;
  try {
    folder = await Directory.pickDirectoryAsync();
  } catch (error) {
    if (isCancelled(error)) return false;
    throw error;
  }
  const file = folder.createFile(name, "application/json");
  await file.write(content);
  // Read back, so "saved" is only said about a complete file.
  if ((await file.text()) !== content) throw new Error("The backup file was not written completely");
  return true;
}

/** The text of a file the user chooses, or null if none was chosen. */
export async function openFile(): Promise<string | null> {
  const picked = await File.pickFileAsync();
  return picked.canceled ? null : picked.result.text();
}
