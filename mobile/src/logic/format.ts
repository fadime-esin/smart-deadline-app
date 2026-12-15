/**
 * Text helpers for dates, durations and numbers shown in the app, in English
 * and Turkish. Written without Intl so the output is identical on every device.
 *
 * Every function takes the language as its last argument (English by default).
 * Screens normally use the ready-made set from `formattersFor(language)`.
 */

import type { Language } from "../i18n/translate";

interface FormatTexts {
  weekdays: readonly string[];
  months: readonly string[];
  monthsLong: readonly string[];
  day: string;
  hour: string;
  minute: string;
  decimal: string;
  date: (weekday: string, day: number, month: string, year: number) => string;
  shortDate: (weekday: string, day: number, month: string) => string;
  left: (duration: string) => string;
  overdueBy: (duration: string) => string;
  today: string;
  tomorrow: string;
  tonight: string;
}

const TEXTS: Record<Language, FormatTexts> = {
  en: {
    weekdays: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    months: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
    monthsLong: [
      "January",
      "February",
      "March",
      "April",
      "May",
      "June",
      "July",
      "August",
      "September",
      "October",
      "November",
      "December",
    ],
    day: "d",
    hour: "h",
    minute: "min",
    decimal: ".",
    date: (weekday, day, month, year) => `${weekday} ${day} ${month} ${year}`,
    shortDate: (weekday, day, month) => `${weekday} ${day} ${month}`,
    left: (duration) => `${duration} left`,
    overdueBy: (duration) => `Overdue by ${duration}`,
    today: "Today",
    tomorrow: "Tomorrow",
    tonight: "Tonight",
  },
  tr: {
    weekdays: ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"],
    months: ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"],
    monthsLong: [
      "Ocak",
      "Şubat",
      "Mart",
      "Nisan",
      "Mayıs",
      "Haziran",
      "Temmuz",
      "Ağustos",
      "Eylül",
      "Ekim",
      "Kasım",
      "Aralık",
    ],
    day: "g",
    hour: "sa",
    minute: "dk",
    decimal: ",",
    date: (weekday, day, month, year) => `${day} ${month} ${year} ${weekday}`,
    shortDate: (weekday, day, month) => `${day} ${month} ${weekday}`,
    left: (duration) => `${duration} kaldı`,
    overdueBy: (duration) => `${duration} gecikti`,
    today: "Bugün",
    tomorrow: "Yarın",
    tonight: "Bu gece",
  },
};

const pad = (n: number) => String(n).padStart(2, "0");

/** "Fri 24 Oct 2026" / "24 Eki 2026 Cum" (local time). */
export function formatDate(date: Date, language: Language = "en"): string {
  const text = TEXTS[language];
  return text.date(text.weekdays[date.getDay()], date.getDate(), text.months[date.getMonth()], date.getFullYear());
}

/** The date without the year: "Fri 24 Oct" / "24 Eki Cum". */
export function formatShortDate(date: Date, language: Language = "en"): string {
  const text = TEXTS[language];
  return text.shortDate(text.weekdays[date.getDay()], date.getDate(), text.months[date.getMonth()]);
}

/** The month and year: "December 2026" / "Aralık 2026". */
export function formatMonth(date: Date, language: Language = "en"): string {
  return `${TEXTS[language].monthsLong[date.getMonth()]} ${date.getFullYear()}`;
}

/** The day with the full month name: "17 December" / "17 Aralık". */
export function formatDayMonth(date: Date, language: Language = "en"): string {
  return `${date.getDate()} ${TEXTS[language].monthsLong[date.getMonth()]}`;
}

/**
 * The seven days from `monday` on: "14–20 December 2026", over two months
 * "30 November – 6 December 2026", over two years
 * "28 December 2026 – 3 January 2027". Only the space after the dash may
 * break, so a narrow screen never splits a date over two lines.
 */
export function formatWeek(monday: Date, language: Language = "en"): string {
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
  const together = (text: string) => text.replace(/ /g, "\u00a0");
  const end = together(`${formatDayMonth(sunday, language)} ${sunday.getFullYear()}`);
  if (monday.getMonth() === sunday.getMonth()) return `${monday.getDate()}–${end}`;
  const year = monday.getFullYear() === sunday.getFullYear() ? "" : ` ${monday.getFullYear()}`;
  return `${together(`${formatDayMonth(monday, language)}${year} –`)} ${end}`;
}

/** "14:30" (local time, 24-hour clock). */
export function formatTime(date: Date): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** "Fri 24 Oct 2026, 14:30". */
export function formatDateTime(date: Date, language: Language = "en"): string {
  return `${formatDate(date, language)}, ${formatTime(date)}`;
}

/**
 * A short, relative day for chips: "Today 18:00", "Tomorrow", "Thu" (within
 * the next 6 days) or "20 Dec". Days in the past get the date ("20 Dec").
 * The coming midnight is "Tonight 00:00", not "Tomorrow": a task due then
 * can only be done today.
 */
export function formatRelativeDay(date: Date, now: Date, language: Language = "en"): string {
  const text = TEXTS[language];
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOf(date) - startOf(now)) / (24 * 60 * 60 * 1000));
  if (days === 0) return `${text.today} ${formatTime(date)}`;
  if (days === 1 && date.getHours() === 0 && date.getMinutes() === 0) return `${text.tonight} ${formatTime(date)}`;
  if (days === 1) return text.tomorrow;
  if (days > 1 && days < 7) return text.weekdays[date.getDay()];
  return `${date.getDate()} ${text.months[date.getMonth()]}`;
}

/** A duration in hours as text, e.g. "45 min", "3 h 20 min", "2 d 5 h". */
export function formatDuration(hours: number, language: Language = "en"): string {
  const text = TEXTS[language];
  const totalMinutes = Math.max(0, Math.round(Math.abs(hours) * 60));
  const days = Math.floor(totalMinutes / (24 * 60));
  const h = Math.floor((totalMinutes % (24 * 60)) / 60);
  const m = totalMinutes % 60;

  if (days > 0) return h > 0 ? `${days} ${text.day} ${h} ${text.hour}` : `${days} ${text.day}`;
  if (h > 0) return m > 0 ? `${h} ${text.hour} ${m} ${text.minute}` : `${h} ${text.hour}`;
  return `${m} ${text.minute}`;
}

/** "5 h left" or "Overdue by 2 h". */
export function formatRemaining(remainingHours: number, language: Language = "en"): string {
  const text = TEXTS[language];
  const duration = formatDuration(remainingHours, language);
  return remainingHours > 0 ? text.left(duration) : text.overdueBy(duration);
}

/** Workload such as "1.5 h" or "30 min" (Turkish: "1,5 sa", "30 dk"). */
export function formatHours(hours: number, language: Language = "en"): string {
  const text = TEXTS[language];
  if (Math.round(hours * 60) < 60) return `${Math.round(hours * 60)} ${text.minute}`;
  return `${String(Number(Math.max(1, hours).toFixed(2))).replace(".", text.decimal)} ${text.hour}`;
}

/** Compact workload for small spaces such as rings: "6h", "1.5h", "30m" (Turkish: "6sa", "1,5sa", "30dk"). */
export function formatHoursShort(hours: number, language: Language = "en"): string {
  const text = TEXTS[language];
  const short = language === "en" ? { hour: "h", minute: "m" } : { hour: text.hour, minute: text.minute };
  if (hours <= 0) return `0${short.hour}`;
  if (Math.round(hours * 60) < 60) return `${Math.max(1, Math.round(hours * 60))}${short.minute}`;
  const rounded = hours >= 10 ? Math.round(hours) : Math.round(hours * 2) / 2;
  return `${String(rounded).replace(".", text.decimal)}${short.hour}`;
}

/** A number with the language's decimal sign, e.g. 0.75 -> "0,75" in Turkish. */
export function formatNumber(value: number, digits: number, language: Language = "en"): string {
  return value.toFixed(digits).replace(".", TEXTS[language].decimal);
}

/**
 * Reads an hours value typed by the user. Accepts "1.5" and "1,5".
 * Returns null if it is not a number greater than 0 (or unreasonably large).
 */
export function parseHours(text: string): number | null {
  const normalized = text.trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$|^\.\d+$/.test(normalized)) return null;
  const value = Number(normalized);
  return value > 0 && value <= 1000 ? value : null;
}

/** The formatting functions bound to one language. */
export interface Formatters {
  date: (date: Date) => string;
  shortDate: (date: Date) => string;
  month: (date: Date) => string;
  dayMonth: (date: Date) => string;
  week: (monday: Date) => string;
  time: (date: Date) => string;
  dateTime: (date: Date) => string;
  duration: (hours: number) => string;
  remaining: (remainingHours: number) => string;
  hours: (hours: number) => string;
  hoursShort: (hours: number) => string;
  number: (value: number, digits: number) => string;
  relativeDay: (date: Date, now: Date) => string;
}

function build(language: Language): Formatters {
  return {
    date: (date) => formatDate(date, language),
    shortDate: (date) => formatShortDate(date, language),
    month: (date) => formatMonth(date, language),
    dayMonth: (date) => formatDayMonth(date, language),
    week: (monday) => formatWeek(monday, language),
    time: formatTime,
    dateTime: (date) => formatDateTime(date, language),
    duration: (hours) => formatDuration(hours, language),
    remaining: (hours) => formatRemaining(hours, language),
    hours: (hours) => formatHours(hours, language),
    hoursShort: (hours) => formatHoursShort(hours, language),
    number: (value, digits) => formatNumber(value, digits, language),
    relativeDay: (date, now) => formatRelativeDay(date, now, language),
  };
}

const FORMATTERS: Record<Language, Formatters> = { en: build("en"), tr: build("tr") };

/** The formatters for a language (always the same object for the same language). */
export function formattersFor(language: Language): Formatters {
  return FORMATTERS[language];
}
