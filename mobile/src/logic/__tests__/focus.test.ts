import {
  DEFAULT_TARGET_HOURS,
  elapsedMs,
  focusTargetHours,
  formatClock,
  isRunning,
  loggableHours,
  parseSession,
  pauseSession,
  resumeSession,
  serializeSession,
  startSession,
  targetReachedAt,
} from "../focus";
import { at } from "../__fixtures__/time";

const MIN = 60 * 1000;

describe("focus timer", () => {
  it("measures running time and keeps it while paused", () => {
    let session = startSession(7, at(2, 9));
    expect(isRunning(session)).toBe(true);
    expect(elapsedMs(session, at(2, 9, 25))).toBe(25 * MIN);

    session = pauseSession(session, at(2, 9, 25));
    expect(isRunning(session)).toBe(false);
    // Time passing while paused does not count.
    expect(elapsedMs(session, at(2, 11))).toBe(25 * MIN);

    session = resumeSession(session, at(2, 11));
    expect(elapsedMs(session, at(2, 11, 10))).toBe(35 * MIN);
  });

  it("ignores pausing a paused session and resuming a running one", () => {
    const running = startSession(1, at(2, 9));
    expect(resumeSession(running, at(2, 10))).toBe(running);
    const paused = pauseSession(running, at(2, 9, 30));
    expect(pauseSession(paused, at(2, 10))).toBe(paused);
  });

  it("uses today's planned time as the target, otherwise the work left (capped)", () => {
    expect(focusTargetHours(2, 6)).toBe(2);
    expect(focusTargetHours(0, 0.5)).toBe(0.5);
    expect(focusTargetHours(0, 6)).toBe(DEFAULT_TARGET_HOURS);
    expect(focusTargetHours(0, 0)).toBe(DEFAULT_TARGET_HOURS);
  });

  it("finds when the target is reached, taking earlier running time into account", () => {
    let session = startSession(1, at(2, 9));
    expect(targetReachedAt(session, 2)).toEqual(at(2, 11));
    session = pauseSession(session, at(2, 9, 30));
    expect(targetReachedAt(session, 2)).toBeNull();
    session = resumeSession(session, at(2, 14));
    expect(targetReachedAt(session, 2)).toEqual(at(2, 15, 30));
  });

  it("logs whole minutes only, and nothing for very short sessions", () => {
    expect(loggableHours(30 * 1000)).toBe(0);
    expect(loggableHours(90 * MIN + 59 * 1000)).toBe(1.5);
  });

  it("formats the clock with hours only when needed", () => {
    expect(formatClock(0)).toBe("00:00");
    expect(formatClock(47 * MIN + 12 * 1000)).toBe("47:12");
    expect(formatClock(62 * MIN + 3 * 1000)).toBe("1:02:03");
    expect(formatClock(-5000)).toBe("00:00");
  });

  it("stores and reads a session, and rejects damaged data", () => {
    const session = { ...pauseSession(startSession(3, at(2, 9)), at(2, 9, 5)), notificationId: "n1" };
    expect(parseSession(serializeSession(session))).toEqual(session);
    const running = startSession(4, at(2, 9));
    expect(parseSession(serializeSession(running))).toEqual(running);
    expect(parseSession(null)).toBeNull();
    expect(parseSession("not json")).toBeNull();
    expect(parseSession('{"taskId":"x","startedAt":null,"collectedMs":0}')).toBeNull();
    expect(parseSession('{"taskId":1,"startedAt":"nonsense","collectedMs":0}')).toBeNull();
  });
});
