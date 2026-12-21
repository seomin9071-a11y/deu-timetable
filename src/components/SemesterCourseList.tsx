import type { PlannedCourse, Requirement, SemesterPlan, SemesterStatus } from '../types';
import { AdviceFlags } from './AdviceFlags';
import { fmtCredits, formatSlots, roomsOf } from '../lib/time';
import { limitCredits } from '../lib/check';
import { GRADES, computeGpa, fmtGpa, isFailed } from '../lib/grades';
import { SEMESTERS, syllabusFor } from '../data';
import { courseColor } from '../lib/color';
import { CategoryBadge } from './CategoryBadge';
import { SyllabusLink } from './SyllabusLink';

interface Props {
  courses: PlannedCourse[];
  semKey: string;
  status: SemesterStatus;
  semesters: Record<string, SemesterPlan>;
  req: Requirement;
  minCredits: number;
  maxCredits: number;
  /** 직전 학기 성적에 따라 늘어날 수 있는 최대 신청학점 (성적이 아직 없을 때) */
  potentialMax?: number;
  /** 최대 신청학점 근거 (직전 학기 평점) */
  limitReason?: string;
  onRemove: (key: string) => void;
  onGrade: (key: string, grade: string | undefined) => void;
}

export function SemesterCourseList({
  courses,
  semKey,
  status,
  semesters,
  req,
  minCredits,
  maxCredits,
  potentialMax,
  limitReason,
  onRemove,
  onGrade,
}: Props) {
  const total = courses.reduce((s, c) => s + c.credits, 0);
  const limit = limitCredits(courses, req);
  // 직전 학기 성적이 아직 없으면 늘어날 수 있는 학점(23)까지는 초과로 보지 않아요
  const over = limit > (potentialMax ?? maxCredits);
  const maybeOver = !over && limit > maxCredits;
  const under = courses.length > 0 && minCredits > 0 && limit < minCredits;
  const done = status === 'done';
  const gpa = done ? computeGpa(courses) : null;
  // 앞 학기에 이미 담았던 과목은 재수강 (재수강은 학기당 6학점까지, 2026-2 수강신청편람)
  const semIdx = SEMESTERS.findIndex((s) => s.key === semKey);
  const earlier = new Set(
    SEMESTERS.slice(0, Math.max(semIdx, 0)).flatMap((s) => (semesters[s.key]?.courses ?? []).map((c) => c.code)),
  );
  const retakeCredits = courses.filter((c) => earlier.has(c.code)).reduce((s, c) => s + c.credits, 0);

  return (
    <div className="sem-list">
      <div className="sem-list-head">
        <h3>담은 과목</h3>
        <div className={`sem-total ${over ? 'over' : ''}`}>
          합계 <b>{fmtCredits(total)}</b>학점
          <span className="muted">
            · 신청 기준 {fmtCredits(limit)} / {minCredits ? `${minCredits}~` : '최대 '}
            {maxCredits}
            {potentialMax ? ` (성적 우수 시 ${potentialMax})` : ''}
          </span>
          {over && <span className="flag flag-red">최대 학점 초과</span>}
          {maybeOver && <span className="flag flag-amber">평점 4.3 이상일 때만</span>}
          {under && <span className="flag flag-amber">기준보다 적음</span>}
          {retakeCredits > 6 && <span className="flag flag-red">재수강 6학점 초과</span>}
        </div>
      </div>
      {limitReason && <div className="limit-reason">📈 {limitReason}</div>}
      {done && courses.length > 0 && (
        <div className="gpa-bar">
          {gpa?.gpa != null ? (
            <>
              이 학기 평점 <b>{fmtGpa(gpa.gpa)}</b> <span className="muted">/ 4.5 · {fmtCredits(gpa.gpaCredits)}학점 기준</span>
            </>
          ) : (
            <span className="muted">과목마다 받은 등급을 고르면 학기 평점과 다음 학기 최대 신청학점이 계산돼요.</span>
          )}
          {gpa && gpa.graded > 0 && gpa.graded < gpa.total && (
            <span className="muted"> · 성적 {gpa.graded}/{gpa.total}과목 입력</span>
          )}
        </div>
      )}
      {courses.length === 0 ? (
        <div className="empty">왼쪽 목록에서 과목을 클릭하면 시간표에 바로 들어가요.</div>
      ) : (
        <table className={`sem-table ${done ? 'with-grade' : ''}`}>
          <thead>
            <tr>
              <th>과목</th>
              <th>이수구분</th>
              <th className="num">학점</th>
              <th>시간 · 강의실</th>
              {done && <th>성적</th>}
              <th />
            </tr>
          </thead>
          <tbody>
            {courses.map((c) => {
              const syllabus = syllabusFor(c);
              return (
                <tr key={c.key} className={done && isFailed(c.grade) ? 'failed' : ''}>
                  <td>
                    <span className="ci-color inline" style={{ background: courseColor(c.code).border }} />
                    {c.name}
                    {c.section !== '-' && <span className="muted"> {c.section}</span>}
                    {c.source === 'manual' && <span className="tag">직접 입력</span>}
                    {c.source === 'curriculum' && <span className="tag">교육과정</span>}
                    {earlier.has(c.code) && <span className="tag">재수강</span>}
                    {req.axMicrodegree?.codes.includes(c.code) && <span className="flag flag-violet">AX 마이크로디그리</span>}
                    <AdviceFlags course={c} semKey={semKey} semesters={semesters} requirementId={req.id} />
                  </td>
                  <td>
                    <CategoryBadge category={c.category} />
                    {c.area && <span className="area"> {c.area}</span>}
                  </td>
                  <td className="num">{fmtCredits(c.credits)}</td>
                  <td className="muted">
                    {c.slots.length ? formatSlots(c.slots) : c.online ? '온라인' : '시간 없음'}
                    {roomsOf(c.slots) && ` · ${roomsOf(c.slots)}`}
                  </td>
                  {done && (
                    <td className="grade-cell">
                      <select
                        className={`grade-select ${c.grade ? 'set' : ''}`}
                        value={c.grade ?? ''}
                        onChange={(e) => onGrade(c.key, e.target.value || undefined)}
                        aria-label={`${c.name} 성적`}
                      >
                        <option value="">성적</option>
                        {GRADES.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.id}
                          </option>
                        ))}
                      </select>
                    </td>
                  )}
                  <td className="num row-actions">
                    {syllabus && <SyllabusLink url={syllabus} compact />}
                    <button className="link-btn" onClick={() => onRemove(c.key)}>
                      빼기
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
