import { parseBackup, serializeBackup, type Backup } from "../backup";

const CATEGORIES = ["Exam", "Assignment", "Project", "Personal"];

const backup: Backup = {
  savedAt: "2026-12-16T09:30:00.000Z",
  settings: { weekdayHours: [5, 3, 3, 3, 3, 3, 5], dayHours: { "2026-12-24": 0 }, userName: "Ada" },
  tasks: [
    {
      title: "Fizik ödevi “3”",
      course: "Fizik 101",
      description: null,
      category: "Assignment",
      deadline: "2026-12-20T20:59:00.000Z",
      estimatedHours: 2.5,
      urgent: true,
      reminders: [{ daysBefore: 1, minute: 1200 }],
      completed: false,
      completedAt: null,
      createdAt: "2026-12-10T08:00:00.000Z",
      sessions: [{ hours: 0.75, loggedAt: "2026-12-11T18:00:00.000Z" }],
    },
    {
      title: "Sunum",
      course: null,
      description: "10 dakika",
      category: "Project",
      deadline: "2026-12-12T09:00:00.000Z",
      estimatedHours: 1,
      urgent: false,
      reminders: [],
      completed: true,
      completedAt: "2026-12-12T07:00:00.000Z",
      createdAt: "2026-12-09T08:00:00.000Z",
      sessions: [],
    },
  ],
};

/** The saved file with one value replaced, e.g. change((file) => { file.tasks[0].title = ""; }). */
const change = (edit: (file: any) => void) => {
  const file = JSON.parse(serializeBackup(backup));
  edit(file);
  return parseBackup(JSON.stringify(file), CATEGORIES);
};

describe("backup file", () => {
  it("gives back exactly what was saved", () => {
    expect(parseBackup(serializeBackup(backup), CATEGORIES)).toEqual(backup);
    expect(parseBackup(`﻿${serializeBackup(backup)}`, CATEGORIES)).toEqual(backup);
  });

  it("accepts a backup without tasks", () => {
    expect(parseBackup(serializeBackup({ ...backup, tasks: [] }), CATEGORIES)).toEqual({ ...backup, tasks: [] });
  });

  it("refuses other files", () => {
    expect(parseBackup("", CATEGORIES)).toBeNull();
    expect(parseBackup("not json", CATEGORIES)).toBeNull();
    expect(parseBackup("[]", CATEGORIES)).toBeNull();
    expect(parseBackup('{"tasks": []}', CATEGORIES)).toBeNull();
    expect(parseBackup(serializeBackup(backup).slice(0, -40), CATEGORIES)).toBeNull();
  });

  it("refuses the whole file when one value is wrong", () => {
    expect(change((file) => (file.tasks[0].title = " "))).toBeNull();
    expect(change((file) => (file.tasks[1].deadline = "tomorrow"))).toBeNull();
    expect(change((file) => (file.tasks[1].estimatedHours = 0))).toBeNull();
    expect(change((file) => (file.tasks[0].category = "Sport"))).toBeNull();
    expect(change((file) => (file.tasks[0].sessions[0].hours = "1"))).toBeNull();
    expect(change((file) => delete file.settings)).toBeNull();
    expect(change(() => undefined)).toEqual(backup);
  });

  it("recognises a file from a newer version of the app", () => {
    expect(change((file) => (file.format = 2))).toBe("newer");
  });
});
