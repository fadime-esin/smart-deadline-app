import Ionicons from "@expo/vector-icons/Ionicons";
import { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { useRef, useState, type ComponentRef } from "react";
import { Alert, Platform, Pressable, StyleSheet, Switch, Text, TextInput, View } from "react-native";

import { Button } from "@/components/Button";
import { CategoryTile } from "@/components/CategoryTile";
import { Chip } from "@/components/Chip";
import { ReminderPicker } from "@/components/ReminderPicker";
import { Title } from "@/components/Title";
import { EXAM_CATEGORY, type Category, type TaskInput } from "@/db/tasks";
import { useI18n } from "@/i18n";
import { courseToSave, suggestCourses } from "@/logic/courses";
import { parseHours } from "@/logic/format";
import type { CustomReminder } from "@/logic/reminders";
import { hapticSelection } from "@/services/haptics";
import type { WorkloadWarning } from "@/services/taskService";
import { fonts, radius, useColors } from "@/theme/colors";
import { CATEGORY_ORDER, URGENT_ICON } from "@/theme/icons";

interface Props {
  heading: string;
  categories: Category[];
  /** Courses used before, offered as suggestions. */
  courses: string[];
  initial?: TaskInput;
  /** Starting deadline for a new task (e.g. a day chosen in the week view). */
  initialDeadline?: Date;
  /** A new task that starts as urgent (long press on "+"). */
  initialUrgent?: boolean;
  submitLabel: string;
  /** Checks whether the working hours are enough; null if they are. */
  onCheck: (input: TaskInput, weight: number) => Promise<WorkloadWarning | null>;
  onSubmit: (input: TaskInput) => Promise<void>;
}

interface Errors {
  title?: string;
  category?: string;
  deadline?: string;
  hours?: string;
  save?: string;
}

/** Default deadline for a new task: the end of tomorrow. */
function defaultDeadline(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 23, 59);
}

/** Until the user chooses a time, work is due at the end of the day and an exam starts in the morning. */
const EXAM_TIME = { hour: 9, minute: 0 };
const DUE_TIME = { hour: 23, minute: 59 };

const HOURS_STEP = 0.5;

/** Estimated hours a new task starts with (the user can change them). */
const DEFAULT_HOURS = 1;

/** At most this many other late tasks are named in the overload question. */
const LATE_SHOWN = 3;

const MAX_COURSE_LENGTH = 60;

/** At most this many courses are suggested at once. */
const COURSES_SHOWN = 4;

/** Shows a number of hours for the input: "2", "1.5" (Turkish: "1,5"). */
function hoursText(value: number, decimal: string): string {
  return String(Number(value.toFixed(2))).replace(".", decimal);
}

/**
 * The short form used to create and edit tasks, inside a sheet: a title, an
 * optional course (earlier ones are suggested), four category tiles, the
 * deadline as two chips (date and time), the hours with a stepper, the urgent
 * switch and an optional note. If the working hours are not enough for the
 * task, the form asks before saving it; it offers another date, except for an
 * exam, which cannot be postponed.
 * Problems are always written out with a "✗" symbol, never shown by colour alone.
 */
export function TaskForm({
  heading,
  categories,
  courses,
  initial,
  initialDeadline,
  initialUrgent,
  submitLabel,
  onCheck,
  onSubmit,
}: Props) {
  const colors = useColors();
  const { t, f, language, category: categoryLabel } = useI18n();
  const decimal = language === "tr" ? "," : ".";
  const [title, setTitle] = useState(initial?.title ?? "");
  const [course, setCourse] = useState(initial?.course ?? "");
  const [suggesting, setSuggesting] = useState(false);
  const [description, setDescription] = useState(initial?.description ?? "");
  const [showNote, setShowNote] = useState(!!initial?.description);
  const [categoryId, setCategoryId] = useState<number | null>(initial?.categoryId ?? null);
  const [deadline, setDeadline] = useState<Date>(() => initial?.deadline ?? initialDeadline ?? defaultDeadline());
  /** True once the user has chosen the time, which then no longer follows the category. */
  const [timeChosen, setTimeChosen] = useState(!!initial);
  const hoursInput = useRef<ComponentRef<typeof TextInput>>(null);
  const [hours, setHours] = useState(hoursText(initial ? initial.estimatedHours : DEFAULT_HOURS, decimal));
  const [urgent, setUrgent] = useState(initial?.urgent ?? initialUrgent ?? false);
  const [reminders, setReminders] = useState<CustomReminder[]>(initial?.reminders ?? []);
  const [showReminders, setShowReminders] = useState(reminders.length > 0);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

  const deadlineChanged = !initial || initial.deadline.getTime() !== deadline.getTime();
  const ordered = CATEGORY_ORDER.map((name) => categories.find((c) => c.name === name)).filter(
    (c): c is Category => !!c,
  );
  const isExam = categories.find((c) => c.id === categoryId)?.name === EXAM_CATEGORY;
  const suggestions = suggesting ? suggestCourses(courses, course, COURSES_SHOWN) : [];

  function chooseCategory(category: Category) {
    hapticSelection();
    setCategoryId(category.id);
    if (timeChosen) return;
    const { hour, minute } = category.name === EXAM_CATEGORY ? EXAM_TIME : DUE_TIME;
    const next = new Date(deadline);
    next.setHours(hour, minute, 0, 0);
    if (next.getTime() > Date.now()) setDeadline(next);
  }

  /** "Tomorrow, Thu 17 Dec", or only the date when it is further away. */
  function dayLabel(day: Date): string {
    const date = f.shortDate(day);
    const relative = f.relativeDay(day, new Date()).replace(/ \d\d:\d\d$/, "");
    return date.includes(relative) ? date : `${relative}, ${date}`;
  }

  function pick(mode: "date" | "time") {
    if (Platform.OS !== "android") return;
    DateTimePickerAndroid.open({
      value: deadline,
      mode,
      is24Hour: true,
      minimumDate: mode === "date" ? new Date() : undefined,
      onValueChange: (_event, selected) => {
        const next = new Date(deadline);
        if (mode === "date") next.setFullYear(selected.getFullYear(), selected.getMonth(), selected.getDate());
        else {
          next.setHours(selected.getHours(), selected.getMinutes(), 0, 0);
          setTimeChosen(true);
        }
        setDeadline(next);
      },
    });
  }

  function step(delta: number) {
    hapticSelection();
    const current = parseHours(hours) ?? 0;
    const next = Math.max(HOURS_STEP, Math.round((current + delta) / HOURS_STEP) * HOURS_STEP);
    setHours(hoursText(next, decimal));
  }

  async function submit() {
    const estimated = parseHours(hours);
    const found: Errors = {
      title: title.trim() ? undefined : t("form.error.title"),
      category: categoryId !== null ? undefined : t("form.error.category"),
      deadline: deadlineChanged && deadline.getTime() <= Date.now() ? t("form.error.deadline") : undefined,
      hours: estimated !== null ? undefined : t("form.error.hours"),
    };
    setErrors(found);
    if (found.title || found.category || found.deadline || estimated === null || categoryId === null) return;

    const input: TaskInput = {
      title: title.trim(),
      course: courseToSave(courses, course),
      description: description.trim() || null,
      categoryId,
      deadline,
      estimatedHours: estimated,
      urgent,
      reminders,
    };
    setSaving(true);
    const weight = categories.find((c) => c.id === categoryId)?.weight ?? 1;
    const warning = await onCheck(input, weight).catch((error) => {
      // The check is only a help: if it fails, the task can still be saved.
      console.warn("Could not check the workload", error);
      return null;
    });
    if (warning) {
      setSaving(false);
      confirmOverload(warning, input);
    } else {
      await save(input);
    }
  }

  /**
   * The work does not fit: says by how much, and lets the user change the
   * date (or, for an exam, the hours) or save anyway.
   */
  function confirmOverload({ hoursShort, alsoLate }: WorkloadWarning, input: TaskInput) {
    const names = alsoLate.slice(0, LATE_SHOWN).map((name) => `• ${name}`);
    if (alsoLate.length > LATE_SHOWN) names.push(t("form.overload.more", { count: alsoLate.length - LATE_SHOWN }));
    const message = [
      hoursShort > 0 &&
        t("form.overload.own", { hours: f.hours(hoursShort < 1 ? hoursShort : Math.round(hoursShort * 2) / 2) }),
      names.length > 0 && [t("form.overload.others"), ...names].join("\n"),
      isExam && t("form.overload.exam"),
    ]
      .filter(Boolean)
      .join("\n\n");
    Alert.alert(
      t("form.overload.title"),
      message,
      [
        isExam
          ? { text: t("form.overload.changeHours"), style: "cancel", onPress: () => hoursInput.current?.focus() }
          : { text: t("form.overload.changeDate"), style: "cancel", onPress: () => pick("date") },
        { text: t(initial ? "form.overload.saveAnyway" : "form.overload.addAnyway"), onPress: () => void save(input) },
      ],
      { cancelable: true },
    );
  }

  async function save(input: TaskInput) {
    setSaving(true);
    try {
      await onSubmit(input);
    } catch (error) {
      console.warn(error);
      setErrors({ save: t("form.error.save") });
      setSaving(false);
    }
  }

  return (
    <>
      <Title size={40} sparks>
        {heading}
      </Title>
      {!!errors.save && <ErrorText text={errors.save} />}

      <View>
        <View style={[styles.inputRow, { backgroundColor: colors.surfaceRaised, borderColor: errors.title ? colors.error : colors.border }]}>
          <Ionicons name="pencil" size={22} color={colors.textMuted} />
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder={t("form.title.placeholder")}
            placeholderTextColor={colors.textMuted}
            style={[styles.input, { color: colors.text }]}
            maxLength={200}
            autoFocus={!initial}
            accessibilityLabel={t("form.title")}
          />
        </View>
        {!!errors.title && <ErrorText text={errors.title} />}
      </View>

      <View style={styles.course}>
        <View style={[styles.inputRow, { backgroundColor: colors.surfaceRaised, borderColor: colors.border }]}>
          <Ionicons name="book-outline" size={22} color={colors.textMuted} />
          <TextInput
            value={course}
            onChangeText={setCourse}
            onFocus={() => setSuggesting(true)}
            placeholder={t("form.course.placeholder")}
            placeholderTextColor={colors.textMuted}
            style={[styles.courseInput, { color: colors.text }]}
            maxLength={MAX_COURSE_LENGTH}
            autoCapitalize="words"
            accessibilityLabel={t("form.course")}
          />
        </View>
        {suggestions.length > 0 && (
          <View style={styles.extras}>
            {suggestions.map((name) => (
              <Chip
                key={name}
                label={name}
                tone="soft"
                onPress={() => {
                  hapticSelection();
                  setCourse(name);
                  setSuggesting(false);
                }}
                accessibilityLabel={t("form.course.choose.a11y", { course: name })}
                style={styles.suggestion}
              />
            ))}
          </View>
        )}
      </View>

      <View>
        <View style={styles.categories} accessibilityRole="radiogroup" accessibilityLabel={t("form.category")}>
          {ordered.map((category) => {
            const selected = category.id === categoryId;
            return (
              <Pressable
                key={category.id}
                onPress={() => chooseCategory(category)}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={categoryLabel(category.name)}
                style={[
                  styles.category,
                  {
                    backgroundColor: selected ? colors.primarySoft : colors.surfaceRaised,
                    borderColor: selected ? colors.primary : colors.border,
                  },
                ]}
              >
                <CategoryTile category={category.name} size={44} />
                <Text style={[styles.categoryLabel, { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit>
                  {categoryLabel(category.name)}
                </Text>
                {selected && (
                  <View style={[styles.tick, { backgroundColor: colors.primary }]}>
                    <Ionicons name="checkmark" size={14} color={colors.primaryText} />
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
        {!!errors.category && <ErrorText text={errors.category} />}
      </View>

      <View>
        <Label text={t(isExam ? "form.deadline.exam" : "form.deadline")} />
        <View style={styles.row}>
          <Chip
            icon="calendar-outline"
            label={dayLabel(deadline)}
            onPress={() => pick("date")}
            accessibilityLabel={t("form.deadline.date.a11y", { date: f.date(deadline) })}
            style={styles.flex}
          />
          <Chip
            icon="time-outline"
            label={f.time(deadline)}
            onPress={() => pick("time")}
            accessibilityLabel={t("form.deadline.time.a11y", { time: f.time(deadline) })}
          />
        </View>
        {!!errors.deadline && <ErrorText text={errors.deadline} />}
      </View>

      <View>
        <Label text={t(isExam ? "form.hours.exam" : "form.hours")} />
        <View style={styles.row}>
          <View style={[styles.stepper, { backgroundColor: colors.surfaceRaised, borderColor: errors.hours ? colors.error : colors.border }]}>
            <Pressable onPress={() => step(-HOURS_STEP)} accessibilityRole="button" accessibilityLabel={t("form.hours.less")} hitSlop={8} style={styles.stepButton}>
              <Ionicons name="remove" size={24} color={colors.text} />
            </Pressable>
            <TextInput
              ref={hoursInput}
              value={hours}
              onChangeText={setHours}
              placeholder="0"
              placeholderTextColor={colors.textMuted}
              keyboardType="decimal-pad"
              style={[styles.hoursInput, { color: colors.text }]}
              accessibilityLabel={t("form.hours.a11y")}
              maxLength={6}
            />
            <Text style={[styles.unit, { color: colors.textMuted }]}>{t("form.hours.unit")}</Text>
            <Pressable onPress={() => step(HOURS_STEP)} accessibilityRole="button" accessibilityLabel={t("form.hours.more")} hitSlop={8} style={styles.stepButton}>
              <Ionicons name="add" size={24} color={colors.text} />
            </Pressable>
          </View>
        </View>
        {!!errors.hours && <ErrorText text={errors.hours} />}
      </View>

      <View style={[styles.switchRow, { backgroundColor: urgent ? colors.urgent + "1f" : colors.surfaceRaised, borderColor: urgent ? colors.urgent : colors.border }]}>
        <Ionicons name={URGENT_ICON} size={24} color={colors.urgent} />
        <Text style={[styles.switchLabel, { color: colors.text }]}>{t("form.urgent")}</Text>
        <Switch
          value={urgent}
          onValueChange={(value) => {
            hapticSelection();
            setUrgent(value);
          }}
          accessibilityLabel={t("form.urgent.a11y")}
          trackColor={{ false: colors.ringTrack, true: colors.urgent }}
          thumbColor={colors.surface}
        />
      </View>

      {showReminders && <ReminderPicker deadline={deadline} value={reminders} onChange={setReminders} />}

      {showNote && (
        <TextInput
          value={description}
          onChangeText={setDescription}
          placeholder={t("form.description.placeholder")}
          placeholderTextColor={colors.textMuted}
          style={[styles.note, { color: colors.text, backgroundColor: colors.surfaceRaised, borderColor: colors.border }]}
          multiline
          maxLength={1000}
          accessibilityLabel={t("form.description.a11y")}
        />
      )}

      {(!showReminders || !showNote) && (
        <View style={styles.extras}>
          {!showReminders && (
            <Chip icon="notifications-outline" label={t("form.reminders.add")} tone="soft" onPress={() => setShowReminders(true)} />
          )}
          {!showNote && (
            <Chip icon="document-text-outline" label={t("form.addNote")} tone="soft" onPress={() => setShowNote(true)} />
          )}
        </View>
      )}

      <Button variant="primary" size="lg" icon="checkmark" label={saving ? t("common.saving") : submitLabel} onPress={submit} disabled={saving} />
    </>
  );
}

/** Says what the field below it is. */
function Label({ text }: { text: string }) {
  const colors = useColors();
  return <Text style={[styles.label, { color: colors.textMuted }]}>{text}</Text>;
}

function ErrorText({ text }: { text: string }) {
  const colors = useColors();
  return (
    <Text style={[styles.error, { color: colors.error }]} accessibilityRole="alert">
      ✗ {text}
    </Text>
  );
}

const styles = StyleSheet.create({
  extras: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    borderRadius: radius.lg,
    borderWidth: 1.5,
  },
  input: {
    flex: 1,
    fontSize: 18,
    fontFamily: fonts.bold,
    paddingVertical: 14,
  },
  label: {
    fontSize: 14,
    fontFamily: fonts.bold,
    marginBottom: 6,
    marginLeft: 4,
  },
  course: {
    gap: 8,
    marginTop: -8,
  },
  courseInput: {
    flex: 1,
    fontSize: 16,
    fontFamily: fonts.semibold,
    paddingVertical: 10,
  },
  suggestion: {
    maxWidth: "100%",
  },
  categories: {
    flexDirection: "row",
    gap: 8,
  },
  category: {
    flex: 1,
    alignItems: "center",
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 4,
    borderRadius: radius.lg,
    borderWidth: 2,
  },
  categoryLabel: {
    fontSize: 12,
    fontFamily: fonts.bold,
  },
  tick: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  row: {
    flexDirection: "row",
    gap: 10,
  },
  flex: {
    flex: 1,
  },
  stepper: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: radius.pill,
    borderWidth: 1.5,
    paddingHorizontal: 6,
  },
  stepButton: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  hoursInput: {
    flex: 1,
    minWidth: 0,
    textAlign: "right",
    fontSize: 24,
    fontFamily: fonts.heavy,
    paddingVertical: 6,
  },
  unit: {
    flex: 1,
    fontSize: 18,
    fontFamily: fonts.bold,
    marginLeft: 6,
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: radius.lg,
    borderWidth: 1.5,
  },
  switchLabel: {
    flex: 1,
    fontSize: 17,
    fontFamily: fonts.bold,
  },
  note: {
    minHeight: 80,
    padding: 14,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    fontSize: 15,
    fontFamily: fonts.regular,
    textAlignVertical: "top",
  },
  error: {
    fontSize: 14,
    fontFamily: fonts.semibold,
    marginTop: 6,
  },
});
