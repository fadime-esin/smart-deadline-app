<div align="center">

<img src="mobile/assets/images/icon.png" alt="Smart Deadline icon" width="112" />

# Smart Deadline

**An offline Android planner that tells you what to work on today, so every deadline is met.**

![Platform](https://img.shields.io/badge/platform-Android-3DDC84?logo=android&logoColor=white)
![Expo](https://img.shields.io/badge/Expo-SDK%2058-000020?logo=expo&logoColor=white)
![React Native](https://img.shields.io/badge/React%20Native-0.88-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?logo=typescript&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-local-003B57?logo=sqlite&logoColor=white)
![Tests](https://img.shields.io/badge/tests-150%20passing-2EA44F)
![Languages](https://img.shields.io/badge/languages-English%20%7C%20T%C3%BCrk%C3%A7e-blue)

[Features](#features) · [How it works](#how-it-works) · [Tech stack](#tech-stack) · [Getting started](#getting-started) · [Project structure](#project-structure)

</div>

---

## Overview

Students rarely miss deadlines because they forget them. They miss them because they start too late.
Ordinary to-do lists sort by date, but they know neither how long a task takes nor how much time
you actually have.

**Smart Deadline** compares the remaining work of every task with the working hours you really have
before its deadline. It puts tasks in the order in which they should be done, builds a day-by-day plan,
warns you early when the workload no longer fits, and reminds you while you can still start.

Everything runs on the phone: **no account, no server, no internet connection required**, and no
personal data ever leaves the device.

> Senior graduation project (CENG499), Department of Computer Engineering, Hasan Kalyoncu University.

## Features

| Feature | What it does |
|---|---|
| **One order everywhere** | The home screen, the task list and the week plan all show the same order: urgent tasks first, then the nearest deadline; category and priority score decide between equal deadlines. |
| **One thing now** | The home screen shows the single task to work on now, with a ring for today's planned hours and one Start button. |
| **Focus timer** | Start a study session from any task; the time is logged automatically when you finish, and a notification tells you when today's goal is reached. A timer that ran far too long is checked with you before its time is logged. |
| **Honest estimates** | When the estimated time is used up, the app asks whether the task is done or how much longer it needs, and plans the extra time. |
| **Study streak** | Counts the days in a row you have studied and marks this week's study days. Free days do not break the streak. |
| **Daily plan** | Splits each day's working hours across tasks using the Earliest Deadline First rule. |
| **Overload warnings** | Asks before saving a task that does not fit into your working hours, detects when the workload cannot be finished in time, and suggests which working hours to raise or which less important work to reduce. Above 10 hours a day it says how much work has to go instead, and it never suggests postponing an exam. |
| **Will it be done in time?** | Tap the mark of a task (Critical, At Risk, ...) and a small bubble says whether it will be finished in time, how many hours are missing, and how much time the tasks before it take. |
| **Urgent tasks** | One tap adds a task that is planned before everything else; the rest of the plan adapts around it. |
| **Courses** | Add the course to a task; courses you used before are suggested. |
| **Smart reminders** | Notifies you when a task becomes *At Risk* and when it becomes *Critical*, at a useful hour of the day (17:00 at the latest by default), plus any reminders you choose for a task (for example one day before at 20:00), even when the app is closed. |
| **Progress tracking** | Log the time you spend on a task; remaining work, urgency and the plan update instantly. |
| **Your working hours** | Set how many hours you can work on each weekday and from which hour on. Give a single day hours of its own: a free day, or a longer one before an exam. |
| **Safety margin** | Optionally plan 10% to 100% extra time for every task to counter optimistic estimates. |
| **Week plan** | A week strip with its dates and deadline flags, a month calendar to jump to any day, the work planned for each day as blocks, and overload advice. |
| **Backup** | Save all tasks, logged time and settings to a file and restore them on another phone. A file is checked completely before anything is replaced. |
| **English and Turkish** | Follows the phone's language or can be switched in the settings at any time. |
| **Tik, the study owl** | A mascot that reacts to what is happening: pointing at the next task, reading while you focus, cheering after work. |
| **Light and dark look** | A warm cream page in light mode and a chalkboard in dark mode; follows the phone or can be fixed in the settings. |
| **Little text, still accessible** | Screens use symbols, rings and numbers instead of long text; no information is shown by colour alone, and screen readers get every detail in words. |

## How it works

Each active task receives a **Priority Score** that grows as its deadline approaches. It decides between
tasks with the same deadline and category:

$$
PS = \frac{W_r \times U_f}{\max(T_a,\ \varepsilon)}
$$

| Symbol | Meaning |
|---|---|
| $W_r$ | Remaining work in hours: the estimate (plus the optional safety margin) minus the hours already logged |
| $U_f$ | Category weight: Exam 1.5 · Project 1.3 · Assignment 1.2 · Personal 1.0 |
| $T_a$ | Working hours available until the deadline, from the user's hours per weekday, special days and start hour |
| $\varepsilon$ | 0.01 h, keeps the score finite right before a deadline |

The load ratio $R = W_r / T_a$ sets each task's urgency level:

| Level | Condition | Meaning |
|---|---|---|
| ⚠ **Overdue** | deadline passed | Shown at the top, ready to complete, reschedule or delete |
| ‼ **Critical** | $R \ge 1$, or the task does not fit into the plan with the others | The work only fits if you start now, or not at all |
| ! **At Risk** | $0.5 \le R < 1$ | The work needs at least half of the time left |
| ● **Normal** | $R < 0.5$ | On track |

**Daily plan.** Each day's working hours are assigned to the task with the nearest deadline first
(*Earliest Deadline First*). If any order of work can meet all deadlines, this one does too; so when
the plan still leaves work unfinished, the workload is genuinely too large, and the app says so early.
Tasks marked as **urgent** are the one deliberate exception and are always planned first.

```mermaid
flowchart LR
    A[Tasks and<br/>working hours] --> C[Planner<br/>urgent first, then EDF]
    A --> B[Priority engine<br/>score + urgency level]
    C --> B
    C --> D[Focus screen<br/>the one task to do now]
    B --> D
    C --> E[Overload warning]
    B --> F[Reminders<br/>At Risk · Critical · your own]
```

## Tech stack

| Layer | Technology |
|---|---|
| Language | TypeScript |
| Framework | React Native 0.88 with Expo SDK 58 |
| Navigation | Expo Router (file-based routing, bottom tabs) |
| Local database | SQLite via `expo-sqlite`, versioned migrations |
| Reminders | Local notifications via `expo-notifications` |
| UI | Ionicons, `react-native-svg`, Lexend typeface, Reanimated, `expo-haptics` |
| Device integration | `expo-device`, `expo-intent-launcher`, `expo-file-system` (backup file) |
| Testing | Jest (`jest-expo`) |
| Build | EAS Build (installable APK) |

## Getting started

### Requirements

- Windows PC with [Node.js](https://nodejs.org) (LTS)
- Android phone with the [Expo Go](https://expo.dev/go) app for development
- A free [Expo](https://expo.dev) account for building the APK

### Get the latest version

The project is maintained on GitHub. Double-click **`update.bat`** to download the latest version into
your project folder. Installed packages are kept, and new ones are installed only when the package list
has changed.

### Run on your phone

Double-click **`start.bat`** in the project folder. On the first run it installs all packages, then shows a
QR code. Scan it with Expo Go; code changes appear on the phone within seconds.

If the phone is on a different network than the computer, use **`start-tunnel.bat`** instead.

> Reminders are not available inside Expo Go. They work in the installed APK.

### Build the installable APK

Double-click **`build-apk.bat`**. The build runs on Expo's cloud build service and ends with a download
link and a QR code for the `.apk` file.

### Run the tests

Double-click **`run-tests.bat`** to run the 150 automated unit tests of the priority engine, the planner,
the reminder timing, the calendar logic, the focus timer, the study streak, the backup file, the settings,
the formatting and the translations.

<details>
<summary>Equivalent commands (inside the <code>mobile</code> folder)</summary>

```bash
npm install             # install packages
npx expo start          # start the development server
npm test                # run the tests
npm run typecheck       # check the TypeScript code
npx expo install <pkg>  # add a library with a compatible version
```

</details>

## Project structure

```
smart-deadline-app/
├── update.bat             # download the latest version from GitHub
├── start.bat              # start the development server (QR code for Expo Go)
├── start-tunnel.bat       # same, for a phone on another network
├── build-apk.bat          # build the installable APK in the cloud
├── run-tests.bat          # run the automated tests
├── setup-packages.bat     # install missing packages (used by the scripts above)
├── design/concepts/       # design concept images of the "Focus + Tik" look
└── mobile/
    ├── app.json           # app name, icon, Android package, plugins
    ├── eas.json           # APK build settings
    ├── assets/            # app icon, splash image and the poses of Tik the owl
    └── src/
        ├── app/           # screens (file-based routing)
        │   ├── (tabs)/    # Focus, Tasks, Week (with the floating dock)
        │   ├── focus/     # focus timer
        │   ├── task/      # new task, task details, edit task (bottom sheets)
        │   ├── settings.tsx
        │   └── reminder-setup.tsx
        ├── components/    # dock, sheets, rings, chips, task form, Tik
        ├── db/            # SQLite schema, migrations, queries and settings (+ tests)
        ├── hooks/         # shared data for the tabs
        ├── i18n/          # English and Turkish texts (+ tests)
        ├── logic/         # priority formula, planner, reminders, timer, streak, backup format (+ tests)
        ├── services/      # task operations, notifications, backup file, device setup
        └── theme/         # colours, fonts and icons (light and dark)
```

## Privacy

All data is stored in the app's private storage on the phone. The app has no account, no analytics and
no server, and it never sends data over the network. A backup file is only written when you ask for it,
to the folder you choose; it is not encrypted, so keep it in a place only you can open.

## Author

**Fadime Esin** · Computer Engineering, Hasan Kalyoncu University
Advisor: Cihan Kuzudişli

---

<div align="center">
<sub>© 2026 Fadime Esin. All rights reserved.</sub>
</div>
