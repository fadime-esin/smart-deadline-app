import {
  formatDate,
  formatDateTime,
  formatDayMonth,
  formatDuration,
  formatHours,
  formatHoursShort,
  formatNumber,
  formatMonth,
  formatRelativeDay,
  formatRemaining,
  formatShortDate,
  formatTime,
  formatWeek,
  formattersFor,
  parseHours,
} from "../format";

describe("date formatting", () => {
  const date = new Date(2026, 9, 23, 9, 5); // Fri 23 Oct 2026, 09:05 local time

  it("formats dates, times and both together", () => {
    expect(formatDate(date)).toBe("Fri 23 Oct 2026");
    expect(formatTime(date)).toBe("09:05");
    expect(formatDateTime(date)).toBe("Fri 23 Oct 2026, 09:05");
  });
});

describe("month and week titles", () => {
  it("writes the month out in full", () => {
    expect(formatMonth(new Date(2026, 11, 16))).toBe("December 2026");
    expect(formatMonth(new Date(2027, 1, 1), "tr")).toBe("Şubat 2027");
    expect(formatDayMonth(new Date(2026, 11, 17))).toBe("17 December");
    expect(formatDayMonth(new Date(2026, 11, 17), "tr")).toBe("17 Aralık");
  });

  it("names the month of a week once, or both months and years when it spans two", () => {
    const plain = (text: string) => text.replace(/\u00a0/g, " ");
    expect(plain(formatWeek(new Date(2026, 11, 14)))).toBe("14–20 December 2026");
    expect(plain(formatWeek(new Date(2026, 11, 14), "tr"))).toBe("14–20 Aralık 2026");
    expect(plain(formatWeek(new Date(2026, 10, 30), "tr"))).toBe("30 Kasım – 6 Aralık 2026");
    expect(plain(formatWeek(new Date(2026, 11, 28), "tr"))).toBe("28 Aralık 2026 – 3 Ocak 2027");
  });

  it("lets a week title break only between its two dates", () => {
    expect(formatWeek(new Date(2026, 11, 28)).split(" ")).toHaveLength(2);
    expect(formatWeek(new Date(2026, 11, 14)).split(" ")).toHaveLength(1);
  });
});

describe("formatDuration and formatRemaining", () => {
  it("chooses sensible units", () => {
    expect(formatDuration(0.75)).toBe("45 min");
    expect(formatDuration(3)).toBe("3 h");
    expect(formatDuration(3.5)).toBe("3 h 30 min");
    expect(formatDuration(48)).toBe("2 d");
    expect(formatDuration(53)).toBe("2 d 5 h");
  });

  it("describes time left and overdue time", () => {
    expect(formatRemaining(5)).toBe("5 h left");
    expect(formatRemaining(-2)).toBe("Overdue by 2 h");
  });
});

describe("formatHours", () => {
  it("shows minutes below one hour and hours otherwise", () => {
    expect(formatHours(0.5)).toBe("30 min");
    expect(formatHours(1.5)).toBe("1.5 h");
    expect(formatHours(4)).toBe("4 h");
  });

  it("never shows 60 minutes instead of an hour", () => {
    expect(formatHours(0.995)).toBe("1 h");
    expect(formatHoursShort(0.995)).toBe("1h");
    expect(formatHoursShort(0.98)).toBe("59m");
  });
});

describe("parseHours", () => {
  it("accepts dot and comma decimals", () => {
    expect(parseHours("1.5")).toBe(1.5);
    expect(parseHours("1,5")).toBe(1.5);
    expect(parseHours(" 3 ")).toBe(3);
    expect(parseHours(".5")).toBe(0.5);
  });

  it("rejects zero, negatives, text and huge values", () => {
    expect(parseHours("0")).toBeNull();
    expect(parseHours("-2")).toBeNull();
    expect(parseHours("abc")).toBeNull();
    expect(parseHours("")).toBeNull();
    expect(parseHours("5000")).toBeNull();
  });
});

describe("Turkish formatting", () => {
  const date = new Date(2026, 9, 23, 9, 5); // Fri 23 Oct 2026, 09:05 local time

  it("formats dates in Turkish", () => {
    expect(formatDate(date, "tr")).toBe("23 Eki 2026 Cum");
    expect(formatShortDate(date, "tr")).toBe("23 Eki Cum");
    expect(formatShortDate(date)).toBe("Fri 23 Oct");
    expect(formatDateTime(date, "tr")).toBe("23 Eki 2026 Cum, 09:05");
  });

  it("formats durations and hours in Turkish, with a decimal comma", () => {
    expect(formatDuration(0.75, "tr")).toBe("45 dk");
    expect(formatDuration(3.5, "tr")).toBe("3 sa 30 dk");
    expect(formatDuration(53, "tr")).toBe("2 g 5 sa");
    expect(formatRemaining(5, "tr")).toBe("5 sa kaldı");
    expect(formatRemaining(-2, "tr")).toBe("2 sa gecikti");
    expect(formatHours(1.5, "tr")).toBe("1,5 sa");
    expect(formatHours(0.5, "tr")).toBe("30 dk");
    expect(formatNumber(0.754, 2, "tr")).toBe("0,75");
    expect(formatNumber(0.754, 2)).toBe("0.75");
  });

  it("offers the same functions bound to a language", () => {
    expect(formattersFor("tr").hours(2.5)).toBe("2,5 sa");
    expect(formattersFor("en").hours(2.5)).toBe("2.5 h");
    expect(formattersFor("tr")).toBe(formattersFor("tr"));
  });
});

describe("formatRelativeDay", () => {
  // Wednesday 4 Nov 2026, 12:00
  const now = new Date(2026, 10, 4, 12, 0);

  it("says today (with the time), tomorrow, a weekday, or the date", () => {
    expect(formatRelativeDay(new Date(2026, 10, 4, 18, 0), now)).toBe("Today 18:00");
    expect(formatRelativeDay(new Date(2026, 10, 5, 10, 0), now)).toBe("Tomorrow");
    expect(formatRelativeDay(new Date(2026, 10, 10, 9, 0), now)).toBe("Tue");
    expect(formatRelativeDay(new Date(2026, 10, 11, 9, 0), now)).toBe("11 Nov");
    expect(formatRelativeDay(new Date(2026, 10, 2, 9, 0), now)).toBe("2 Nov");
  });

  it("calls the coming midnight tonight, since only today is left for the work", () => {
    expect(formatRelativeDay(new Date(2026, 10, 5, 0, 0), now)).toBe("Tonight 00:00");
    expect(formatRelativeDay(new Date(2026, 10, 5, 0, 0), now, "tr")).toBe("Bu gece 00:00");
    expect(formatRelativeDay(new Date(2026, 10, 5, 0, 30), now)).toBe("Tomorrow");
  });

  it("speaks Turkish", () => {
    expect(formatRelativeDay(new Date(2026, 10, 4, 18, 0), now, "tr")).toBe("Bugün 18:00");
    expect(formatRelativeDay(new Date(2026, 10, 5, 10, 0), now, "tr")).toBe("Yarın");
    expect(formatRelativeDay(new Date(2026, 11, 20, 10, 0), now, "tr")).toBe("20 Ara");
  });
});

describe("formatHoursShort", () => {
  it("fits a workload into a few characters", () => {
    expect(formatHoursShort(6)).toBe("6h");
    expect(formatHoursShort(1.26)).toBe("1.5h");
    expect(formatHoursShort(14.4)).toBe("14h");
    expect(formatHoursShort(0.5)).toBe("30m");
    expect(formatHoursShort(0)).toBe("0h");
    expect(formatHoursShort(1.5, "tr")).toBe("1,5sa");
    expect(formatHoursShort(0.25, "tr")).toBe("15dk");
  });
});
