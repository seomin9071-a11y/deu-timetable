import type { Course, SemesterPlan } from '../types';
import { adviseCourse, prereqNote } from '../lib/prereq';

interface Props {
  course: Course;
  semKey: string;
  semesters: Record<string, SemesterPlan>;
  requirementId: string;
}

/** 선수과목 추천·권장 학기 안내 배지 */
export function AdviceFlags({ course, semKey, semesters, requirementId }: Props) {
  const { missing, early } = adviseCourse(course, semKey, semesters, requirementId);
  if (!missing.length && !early) return null;
  const note = prereqNote(requirementId);
  return (
    <span className="advice">
      {missing.length > 0 && (
        <span className="flag flag-amber" title={note}>
          먼저 들으면 좋아요: {missing.join(', ')}
        </span>
      )}
      {early && <span className="flag flag-gray">권장 {early}</span>}
    </span>
  );
}
