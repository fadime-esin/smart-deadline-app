import { courseToSave, suggestCourses } from "../courses";

const COURSES = ["İstatistik", "Fizik 2", "Isı Transferi", "Fizik 1"];

describe("course names", () => {
  it("suggests earlier courses while typing", () => {
    expect(suggestCourses(COURSES, "", 3)).toEqual(["İstatistik", "Fizik 2", "Isı Transferi"]);
    expect(suggestCourses(COURSES, "fiz", 4)).toEqual(["Fizik 2", "Fizik 1"]);
    // The typed course itself is no suggestion.
    expect(suggestCourses(COURSES, "fizik 1", 4)).toEqual([]);
  });

  it("treats the Turkish letters i, ı, I and İ as the same", () => {
    expect(suggestCourses(COURSES, "ista", 4)).toEqual(["İstatistik"]);
    expect(suggestCourses(COURSES, "ısı", 4)).toEqual(["Isı Transferi"]);
    expect(courseToSave(COURSES, "istatistik")).toBe("İstatistik");
    expect(courseToSave(COURSES, "ISI TRANSFERİ")).toBe("Isı Transferi");
  });

  it("saves a new course as typed, and nothing for an empty field", () => {
    expect(courseToSave(COURSES, "  Kimya ")).toBe("Kimya");
    expect(courseToSave(COURSES, "   ")).toBeNull();
  });
});
