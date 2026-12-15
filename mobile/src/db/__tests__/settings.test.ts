import { DEFAULT_SETTINGS, parseSettings } from "../settings";

describe("parseSettings", () => {
  it("uses the defaults for a new user and for settings saved by an older version", () => {
    expect(parseSettings({})).toEqual(DEFAULT_SETTINGS);
    const old = { weekdayHours: [1, 2, 3, 4, 5, 6, 7], safetyMargin: 0.2, userName: "Ada", language: "tr", theme: "dark" };
    expect(parseSettings(old)).toEqual({ ...DEFAULT_SETTINGS, ...old });
  });

  it("reads the hours of single days and drops damaged ones", () => {
    const dayHours = { "2026-12-24": 0, "2026-12-25": 7.5, "2026-12-26": 30, "2026-12-27": "4", tomorrow: 3 };
    expect(parseSettings({ dayHours }).dayHours).toEqual({ "2026-12-24": 0, "2026-12-25": 7.5 });
    expect(parseSettings({ dayHours: [3] }).dayHours).toEqual({});
  });

  it("accepts only sensible hours of the day", () => {
    expect(parseSettings({ startHour: 10, reminderHour: 19 })).toMatchObject({ startHour: 10, reminderHour: 19 });
    expect(parseSettings({ startHour: 20, reminderHour: 3 })).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings({ startHour: 8.5, reminderHour: "17" })).toEqual(DEFAULT_SETTINGS);
  });
});
