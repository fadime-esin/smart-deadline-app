import Ionicons from "@expo/vector-icons/Ionicons";
import { useSQLiteContext } from "expo-sqlite";
import { useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";

import { Button } from "@/components/Button";
import { Card } from "@/components/Card";
import { readBackup } from "@/db/backup";
import { listCategories } from "@/db/tasks";
import { useI18n, type TranslationKey } from "@/i18n";
import { parseBackup, serializeBackup, type Backup } from "@/logic/backup";
import { dayKey } from "@/logic/capacity";
import { openFile, saveFile } from "@/services/backupFile";
import { hapticSuccess } from "@/services/haptics";
import { restoreBackup } from "@/services/taskService";
import { fonts, useColors } from "@/theme/colors";

interface Props {
  /** Called before a backup is written or restored, so changes that are not saved yet are not lost. */
  onBefore: () => Promise<void>;
  /** Called after a backup has replaced all data (the settings too). */
  onRestored: () => Promise<void>;
}

/** Kept as a key, so it changes with the language (a backup can bring another one). */
interface Message {
  ok: boolean;
  key: TranslationKey;
  params?: Record<string, string | number>;
}

/**
 * Saves all data to a file the user keeps, and brings it back from one. A
 * file is checked first, and the user confirms before anything is replaced.
 */
export function BackupCard({ onBefore, onRestored }: Props) {
  const db = useSQLiteContext();
  const colors = useColors();
  const { t, f } = useI18n();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);

  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      await onBefore();
      const now = new Date();
      const name = t("settings.backup.fileName", { date: dayKey(now) });
      if (await saveFile(name, serializeBackup(await readBackup(db, now)))) {
        hapticSuccess();
        setMessage({ ok: true, key: "settings.backup.saved", params: { name } });
      }
    } catch (error) {
      console.warn("Could not save the backup", error);
      setMessage({ ok: false, key: "settings.backup.saveError" });
    } finally {
      setBusy(false);
    }
  }

  async function open() {
    setBusy(true);
    setMessage(null);
    try {
      const text = await openFile();
      if (text === null) return;
      const backup = parseBackup(text, (await listCategories(db)).map((category) => category.name));
      if (backup === null) setMessage({ ok: false, key: "settings.backup.invalid" });
      else if (backup === "newer") setMessage({ ok: false, key: "settings.backup.newer" });
      else confirm(backup);
    } catch (error) {
      console.warn("Could not open the backup", error);
      setMessage({ ok: false, key: "settings.backup.invalid" });
    } finally {
      setBusy(false);
    }
  }

  function confirm(backup: Backup) {
    Alert.alert(
      t("settings.backup.confirm.title"),
      t("settings.backup.confirm.body", { date: f.dateTime(new Date(backup.savedAt)), count: backup.tasks.length }),
      [
        { text: t("common.cancel"), style: "cancel" },
        { text: t("settings.backup.confirm.yes"), style: "destructive", onPress: () => void restore(backup) },
      ],
    );
  }

  async function restore(backup: Backup) {
    setBusy(true);
    try {
      await onBefore();
      await restoreBackup(db, backup);
      await onRestored();
      hapticSuccess();
      setMessage({ ok: true, key: "settings.backup.restored", params: { count: backup.tasks.length } });
    } catch (error) {
      console.warn("Could not restore the backup", error);
      setMessage({ ok: false, key: "settings.backup.restoreError" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card icon="save" title={t("settings.backup")}>
      <Text style={[styles.help, { color: colors.textMuted }]}>{t("settings.backup.help")}</Text>
      <Button label={t("settings.backup.save")} icon="download-outline" onPress={() => void save()} disabled={busy} />
      <Button label={t("settings.backup.restore")} icon="folder-open-outline" onPress={() => void open()} disabled={busy} />
      {message && (
        <View style={styles.message} accessibilityLiveRegion="polite">
          <Ionicons
            name={message.ok ? "checkmark-circle" : "alert-circle"}
            size={22}
            color={message.ok ? colors.success : colors.error}
          />
          <Text style={[styles.messageText, { color: colors.text }]}>{t(message.key, message.params)}</Text>
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  help: {
    fontSize: 14,
    lineHeight: 20,
    fontFamily: fonts.semibold,
  },
  message: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  messageText: {
    flex: 1,
    fontSize: 15,
    lineHeight: 21,
    fontFamily: fonts.bold,
  },
});
