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
  /** 1년에 1과목만 들을 수 있는 이수구분(자율교양)을 같은 학년에 이미 담은 경우 */
  yearLimit: { course: PlannedCourse; semKey: string } | null;
}

export function checkCourse(
  course: Course,
  semKey: string,
  semesters: Record<string, SemesterPlan>,
  onePerYear: string[] = [],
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
  let yearLimit: CourseCheck['yearLimit'] = null;
  if (onePerYear.includes(course.category)) {
    const year = SEMESTERS.find((s) => s.key === semKey)?.year;
    for (const s of SEMESTERS) {
      if (s.year !== year) continue;
      // 같은 과목을 같은 해 다른 학기에 또 담는 것도 1과목을 넘어요
      const hit = semesters[s.key]?.courses.find(
        (c) => c.category === course.category && !(s.key === semKey && c.key === course.key),
      );
      if (hit) {
        yearLimit = { course: hit, semKey: s.key };
        break;
      }
    }
  }
  return { added, otherSection, conflicts, takenIn, completedIn, yearLimit };
}

export const semesterCredits = (plan: SemesterPlan | undefined) =>
  (plan?.courses ?? []).reduce((sum, c) => sum + c.credits, 0);

/** 수강신청 학점 제한 기준 학점 (지도교수멘토링 등 제외) */
export const limitCredits = (courses: { code: string; credits: number }[], req: Requirement) => {
  const ex = new Set(req.creditsExcludedFromLimit ?? []);
  return courses.reduce((sum, c) => sum + (ex.has(c.code) ? 0 : c.credits), 0);
};
