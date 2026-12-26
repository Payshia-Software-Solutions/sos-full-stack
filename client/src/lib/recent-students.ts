export type RecentStudent = { username: string; name: string };

export const RECENT_STUDENTS_KEY = "recent-students";
const LIMIT = 8;

/** The students that were opened in this browser tab, the last one first. They are gone when the tab closes and at the logout. */
export const readRecentStudents = (): RecentStudent[] => {
  try {
    const saved = JSON.parse(sessionStorage.getItem(RECENT_STUDENTS_KEY) ?? "[]");
    return Array.isArray(saved) ? saved.filter((s) => typeof s?.username === "string" && typeof s?.name === "string") : [];
  } catch {
    return [];
  }
};

export const saveRecentStudent = (student: RecentStudent): RecentStudent[] => {
  const recent = [student, ...readRecentStudents().filter((s) => s.username !== student.username)].slice(0, LIMIT);
  try {
    sessionStorage.setItem(RECENT_STUDENTS_KEY, JSON.stringify(recent));
  } catch {
    // Storage is full or blocked: the list lasts until the page closes
  }
  return recent;
};
