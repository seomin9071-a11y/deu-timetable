import type { PlannedCourse, Requirement, SemesterPlan } from '../types';
import { AdviceFlags } from './AdviceFlags';
import { fmtCredits, formatSlots, roomsOf } from '../lib/time';
import { limitCredits } from '../lib/check';
import { courseColor } from '../lib/color';
import { CategoryBadge } from './CategoryBadge';

interface Props {
  courses: PlannedCourse[];
  semKey: string;
  semesters: Record<string, SemesterPlan>;
  req: Requirement;
  minCredits: number;
  maxCredits: number;
  onRemove: (key: string) => void;
}

export function SemesterCourseList({ courses, semKey, semesters, req, minCredits, maxCredits, onRemove }: Props) {
  const total = courses.reduce((s, c) => s + c.credits, 0);
  const limit = limitCredits(courses, req);
  const over = limit > maxCredits;
  const under = courses.length > 0 && minCredits > 0 && limit < minCredits;

  return (
    <div className="sem-list">
      <div className="sem-list-head">
        <h3>담은 과목</h3>
        <div className={`sem-total ${over ? 'over' : ''}`}>
          합계 <b>{fmtCredits(total)}</b>학점
          <span className="muted">
            · 신청 기준 {fmtCredits(limit)} / {minCredits ? `${minCredits}~` : '최대 '}
            {maxCredits}
          </span>
          {over && <span className="flag flag-red">최대 학점 초과</span>}
          {under && <span className="flag flag-amber">기준보다 적음</span>}
        </div>
      </div>
      {courses.length === 0 ? (
        <div className="empty">왼쪽 목록에서 과목을 클릭하면 시간표에 바로 들어가요.</div>
      ) : (
        <table className="sem-table">
          <thead>
            <tr>
              <th>과목</th>
              <th>이수구분</th>
              <th className="num">학점</th>
              <th>시간 · 강의실</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {courses.map((c) => (
              <tr key={c.key}>
                <td>
                  <span className="ci-color inline" style={{ background: courseColor(c.code).border }} />
                  {c.name}
                  {c.section !== '-' && <span className="muted"> {c.section}</span>}
                  {c.source === 'manual' && <span className="tag">직접 입력</span>}
                  {c.source === 'curriculum' && <span className="tag">교육과정</span>}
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
                <td className="num">
                  <button className="link-btn" onClick={() => onRemove(c.key)}>
                    빼기
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
