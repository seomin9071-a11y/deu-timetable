import { useEffect, useRef } from 'react';
import type { PlannedCourse } from '../types';
import { syllabusFor } from '../data';
import { fmtCredits, formatSlot } from '../lib/time';
import { courseColor } from '../lib/color';
import { CategoryBadge } from './CategoryBadge';
import { SyllabusLink } from './SyllabusLink';

interface Props {
  course: PlannedCourse;
  onClose: () => void;
  onRemove: (key: string) => void;
}

/** 시간표에서 과목을 누르면 뜨는 창: 과목 정보, 수업계획서, 빼기 */
export function CourseDetailDialog({ course: c, onClose, onRemove }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);
  const syllabus = syllabusFor(c);

  return (
    <dialog
      ref={ref}
      className="dialog course-detail"
      aria-label={`${c.name} 정보`}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) ref.current?.close(); // 바깥(배경) 클릭
      }}
    >
      <div className="dialog-body">
        <div className="cd-head">
          <h2>
            <span className="ci-color inline" style={{ background: courseColor(c.code).border }} />
            {c.name}
            {c.section !== '-' && <span className="ci-sec">{c.section}분반</span>}
          </h2>
          <button className="cd-close" onClick={() => ref.current?.close()} aria-label="닫기">
            ×
          </button>
        </div>
        <div className="ci-meta">
          <CategoryBadge category={c.category} />
          {c.area && <span className="area">{c.area}</span>}
          <span>{fmtCredits(c.credits)}학점</span>
          {c.professor && <span>· {c.professor}</span>}
        </div>
        {c.slots.length ? (
          <ul className="cd-slots">
            {c.slots.map((s, i) => (
              <li key={i}>
                {formatSlot(s)}
                {s.room && <span className="muted"> · {s.room}</span>}
              </li>
            ))}
          </ul>
        ) : (
          <div>{c.online ? '온라인 강의' : '시간이 정해지지 않은 과목이에요.'}</div>
        )}
        {!syllabus && (
          <div className="muted">
            {c.source === 'catalog'
              ? '이 과목은 수업계획서 주소를 찾지 못했어요.'
              : '개설강좌에서 분반을 골라 담으면 수업계획서를 볼 수 있어요.'}
          </div>
        )}
        <div className="dialog-actions">
          <button className="btn btn-danger-ghost" onClick={() => onRemove(c.key)}>
            시간표에서 빼기
          </button>
          {syllabus && <SyllabusLink url={syllabus} />}
        </div>
      </div>
    </dialog>
  );
}
