import type { Course, PlannedCourse, Requirement, SemesterPlan } from '../types';
import { SEMESTERS } from '../data';
import { coursesOverlap } from './time';
import { isFailed } from './grades';

export interface CourseCheck {
  /** 이 학기에 이미 같은 분반이 들어 있음 */
  added: boolean;
  /** 같은 과목(교과목번호)이 다른 분반·다른 출처로 이 학기에 있음 */
  otherSection: PlannedCourse | null;
  /** 시간이 겹치는 과목들 */
  conflicts: PlannedCourse[];
  /** 다른 학기에서 이미 담은 경우 그 학기 key 목록 */
  takenIn: string[];
  /** 그중 '이수 완료' 학기에서 이수한 학기 key 목록 (F·NP는 다시 들어야 해서 제외) */
  completedIn: string[];
}

export function checkCourse(
  course: Course,
  semKey: string,
  semesters: Record<string, SemesterPlan>,
): CourseCheck {
  const here = semesters[semKey]?.courses ?? [];
  const added = here.some((c) => c.key === course.key);
  const otherSection = here.find((c) => c.code === course.code && c.key !== course.key) ?? null;
  const conflicts = here.filter((c) => c.key !== course.key && coursesOverlap(c, course));
  const takenIn = SEMESTERS.filter(
    (s) => s.key !== semKey && semesters[s.key]?.courses.some((c) => c.code === course.code),
  ).map((s) => s.key);
  const completedIn = takenIn.filter((k) => {
    const p = semesters[k];
    return p?.status === 'done' && p.courses.some((c) => c.code === course.code && !isFailed(c.grade));
  });
  return { added, otherSection, conflicts, takenIn, completedIn };
}

export const semesterCredits = (plan: SemesterPlan | undefined) =>
  (plan?.courses ?? []).reduce((sum, c) => sum + c.credits, 0);

/** 수강신청 학점 제한 기준 학점 (지도교수멘토링 등 제외) */
export const limitCredits = (courses: { code: string; credits: number }[], req: Requirement) => {
  const ex = new Set(req.creditsExcludedFromLimit ?? []);
  return courses.reduce((sum, c) => sum + (ex.has(c.code) ? 0 : c.credits), 0);
};
