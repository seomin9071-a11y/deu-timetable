import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { PlannedCourse } from '../types';
import { BALANCE_AREAS, CATEGORY_META, CATEGORY_ORDER, findCurriculumCourse } from '../data';
import { parseTimeText } from '../lib/time';

interface Props {
  open: boolean;
  onClose: () => void;
  onSubmit: (c: PlannedCourse) => void;
}

const EMPTY = { name: '', code: '', credits: '3', category: 'MAJOR_ELEC', area: '', time: '', professor: '' };

export function ManualCourseDialog({ open, onClose, onSubmit }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [f, setF] = useState(EMPTY);
  const [err, setErr] = useState('');

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      setF(EMPTY);
      setErr('');
      d.showModal();
    } else if (!open && d.open) d.close();
  }, [open]);

  const set = (k: keyof typeof EMPTY) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  // 교과목번호를 넣으면 편람 정보로 자동 채움
  const onCode = (e: { target: { value: string } }) => {
    const code = e.target.value;
    const cur = findCurriculumCourse(code.trim());
    setF(
      cur
        ? { ...f, code, name: cur.name, credits: String(cur.credits), category: cur.category, area: cur.area ?? '' }
        : { ...f, code },
    );
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const name = f.name.trim();
    const credits = Number(f.credits);
    if (!name) return setErr('과목명을 입력하세요.');
    if (!Number.isFinite(credits) || credits < 0 || credits > 9) return setErr('학점은 0~9 사이로 입력하세요.');
    const slots = parseTimeText(f.time);
    if (f.time.trim() && slots.length === 0) return setErr('시간 형식을 확인하세요. 예: 월 1-2, 수 3');
    onSubmit({
      key: `manual-${Date.now()}`,
      code: f.code.trim() || `#${name}`,
      name,
      section: '-',
      credits,
      category: f.category,
      area: (f.category === 'BALANCE' || f.category === 'SERIES') && f.area ? f.area : undefined,
      professor: f.professor.trim() || undefined,
      slots,
      source: 'manual',
    });
  };

  return (
    <dialog ref={ref} className="dialog" onClose={onClose}>
      <form onSubmit={submit}>
        <h2>과목 직접 입력</h2>
        <p className="muted">이미 들은 과목이나 목록에 없는 과목을 추가할 때 사용하세요.</p>
        <label className="field">
          <span>교과목번호 (선택 · 넣으면 편람 정보로 자동 채움)</span>
          <input value={f.code} onChange={onCode} placeholder="예: 503125" autoFocus />
        </label>
        <label className="field">
          <span>과목명 *</span>
          <input value={f.name} onChange={set('name')} />
        </label>
        <div className="field-grid">
          <label className="field">
            <span>학점 *</span>
            <input type="number" min={0} max={9} step={0.25} value={f.credits} onChange={set('credits')} />
          </label>
          <label className="field">
            <span>이수구분 *</span>
            <select value={f.category} onChange={set('category')}>
              {CATEGORY_ORDER.map((id) => (
                <option key={id} value={id}>
                  {CATEGORY_META[id].label}
                </option>
              ))}
            </select>
          </label>
        </div>
        {f.category === 'BALANCE' && (
          <label className="field">
            <span>균형교양 영역</span>
            <select value={f.area} onChange={set('area')}>
              <option value="">선택 안 함</option>
              {BALANCE_AREAS.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="field">
          <span>수업 시간 (선택 · 교시 또는 포털 형식)</span>
          <input value={f.time} onChange={set('time')} placeholder="예: 월 1-2, 수 3  또는  산학협력관-811[화 8]" />
        </label>
        <label className="field">
          <span>교수 (선택)</span>
          <input value={f.professor} onChange={set('professor')} />
        </label>
        {err && <div className="form-error">{err}</div>}
        <div className="dialog-actions">
          <button type="button" className="btn" onClick={onClose}>
            취소
          </button>
          <button type="submit" className="btn btn-primary">
            추가
          </button>
        </div>
      </form>
    </dialog>
  );
}
