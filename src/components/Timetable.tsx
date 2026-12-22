import type { KeyboardEvent } from 'react';
import type { Course, PlannedCourse } from '../types';
import { DAY_LABELS, fmtCredits, fmtMin, formatSlot, periodAt, periodRowEnd, periodStart } from '../lib/time';
import { courseColor } from '../lib/color';

const PX_PER_MIN = 0.95;
const DEFAULT_FIRST = 1;
const DEFAULT_LAST = 9;

interface Props {
  courses: PlannedCourse[];
  preview: Course | null;
  previewConflict: boolean;
  onRemove: (key: string) => void;
  /** 과목을 눌렀을 때 (과목 정보·수업계획서 창) */
  onOpen: (key: string) => void;
}

/** 과목 칸을 누르거나 Enter로 여는 공통 속성 */
const openProps = (c: PlannedCourse, onOpen: (key: string) => void) => ({
  role: 'button',
  tabIndex: 0,
  'aria-label': `${c.name} 정보 보기`,
  onClick: () => onOpen(c.key),
  onKeyDown: (e: KeyboardEvent) => {
    if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    onOpen(c.key);
  },
});

export function Timetable({ courses, preview, previewConflict, onRemove, onOpen }: Props) {
  const allSlots = [...courses, ...(preview ? [preview] : [])].flatMap((c) => c.slots);
  const first = Math.min(DEFAULT_FIRST, ...allSlots.map((s) => periodAt(s.start)));
  const last = Math.max(DEFAULT_LAST, ...allSlots.map((s) => periodAt(s.end - 1)));
  const startMin = periodStart(first);
  const endMin = periodRowEnd(last);
  const dayCount = allSlots.some((s) => s.day === 5) ? 6 : 5;
  const periods: number[] = [];
  for (let p = first; p <= last; p++) periods.push(p);
  const height = (endMin - startMin) * PX_PER_MIN;
  const top = (m: number) => (m - startMin) * PX_PER_MIN;

  return (
    <div className="tt" style={{ ['--days' as string]: dayCount }}>
      <div className="tt-head">
        <div />
        {DAY_LABELS.slice(0, dayCount).map((d) => (
          <div key={d} className="tt-day-label">
            {d}
          </div>
        ))}
      </div>
      <div className="tt-body" style={{ height }}>
        <div className="tt-times">
          {periods.map((p) => (
            <div key={p} className="tt-time" style={{ top: top(periodStart(p)) }}>
              <b>{p}</b>
              <span>{fmtMin(periodStart(p))}</span>
            </div>
          ))}
        </div>
        <div className="tt-lines" aria-hidden>
          {periods.slice(1).map((p) => (
            <div key={p} className="tt-line" style={{ top: top(periodStart(p)) }} />
          ))}
        </div>
        {Array.from({ length: dayCount }, (_, d) => (
          <div key={d} className="tt-col">
            {courses.flatMap((c) =>
              c.slots
                .filter((s) => s.day === d)
                .map((s, i) => {
                  const col = courseColor(c.code);
                  const h = (s.end - s.start) * PX_PER_MIN;
                  return (
                    <div
                      key={`${c.key}-${i}`}
                      className="tt-block"
                      {...openProps(c, onOpen)}
                      style={{ top: top(s.start), height: h, background: col.bg, borderColor: col.border, color: col.text }}
                      title={`${c.name} · ${formatSlot(s)}${s.room ? ` · ${s.room}` : ''} · 누르면 수업계획서`}
                    >
                      <div className="tt-block-name">{c.name}</div>
                      {h > 40 && s.room && <div className="tt-block-sub">{s.room}</div>}
                      {h > 58 && c.professor && <div className="tt-block-sub tt-block-prof">{c.professor}</div>}
                      <button
                        className="tt-remove"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemove(c.key);
                        }}
                        aria-label={`${c.name} 빼기`}>
                        ×
                      </button>
                    </div>
                  );
                }),
            )}
            {preview?.slots
              .filter((s) => s.day === d)
              .map((s, i) => (
                <div
                  key={`preview-${i}`}
                  className={`tt-preview ${previewConflict ? 'conflict' : ''}`}
                  style={{ top: top(s.start), height: (s.end - s.start) * PX_PER_MIN }}
                >
                  {preview.name}
                </div>
              ))}
          </div>
        ))}
      </div>
      <OffGrid courses={courses.filter((c) => c.slots.length === 0)} onRemove={onRemove} onOpen={onOpen} />
    </div>
  );
}

const offGridTag = (c: PlannedCourse) =>
  c.online ? '사이버' : c.source === 'curriculum' ? '분반 미정' : c.source === 'manual' ? '직접 입력' : '시간 미정';

/** 시간표 칸에 들어가지 않는 과목 (사이버강좌, 시간 미정, 교육과정에서 담은 과목) */
function OffGrid({ courses, onRemove, onOpen }: Pick<Props, 'courses' | 'onRemove' | 'onOpen'>) {
  return (
    <div className="tt-offgrid">
      <div className="tt-offgrid-label">
        <b>사이버</b>
        <span>시간 없음</span>
      </div>
      <div className="tt-offgrid-body">
        {courses.length === 0 ? (
          <span className="tt-offgrid-empty">사이버강좌나 시간이 정해지지 않은 과목을 담으면 여기에 들어가요.</span>
        ) : (
          courses.map((c) => {
            const col = courseColor(c.code);
            return (
              <div
                key={c.key}
                className="tt-offgrid-item"
                {...openProps(c, onOpen)}
                style={{ background: col.bg, borderColor: col.border, color: col.text }}
                title={`${c.name}${c.professor ? ` · ${c.professor}` : ''}`}
              >
                <span className="tt-offgrid-tag">{offGridTag(c)}</span>
                <span className="tt-block-name">{c.name}</span>
                <span className="tt-block-sub">
                  {fmtCredits(c.credits)}학점{c.professor ? ` · ${c.professor}` : ''}
                </span>
                <button
                  className="tt-remove"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemove(c.key);
                  }}
                  aria-label={`${c.name} 빼기`}>
                  ×
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
