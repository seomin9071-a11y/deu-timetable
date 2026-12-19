import { useEffect, useRef, useState } from 'react';
import type { SemesterPlan } from '../types';
import { activeVariantId, useStore, variantsOf } from '../store';
import { fmtCredits } from '../lib/time';

interface Props {
  semKey: string;
  plan: SemesterPlan;
  notify: (msg: string, kind?: 'info' | 'error') => void;
}

/** 한 학기 안에서 시간표를 A안·B안 …으로 나눠 비교 */
export function VariantTabs({ semKey, plan, notify }: Props) {
  const addVariant = useStore((s) => s.addVariant);
  const switchVariant = useStore((s) => s.switchVariant);
  const renameVariant = useStore((s) => s.renameVariant);
  const deleteVariant = useStore((s) => s.deleteVariant);
  const [menuOpen, setMenuOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  // 메뉴 바깥을 누르면 닫기 (휴대폰에서도 동작하도록 pointerdown 사용)
  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [menuOpen]);

  const list = variantsOf(plan);
  const active = activeVariantId(plan);
  const activeName = list.find((v) => v.id === active)?.name ?? 'A안';

  return (
    <div className="variants" role="tablist" aria-label="시간표 안">
      {list.map((v) => {
        const credits = v.courses.reduce((s, c) => s + c.credits, 0);
        return (
          <button
            key={v.id}
            role="tab"
            aria-selected={v.id === active}
            className={`variant ${v.id === active ? 'on' : ''}`}
            onClick={() => switchVariant(semKey, v.id)}
            title={`${v.name} · ${v.courses.length}과목`}
          >
            {v.name}
            <span className="variant-cr">{fmtCredits(credits)}</span>
          </button>
        );
      })}
      <div className="variant-menu-wrap" ref={wrapRef}>
        <button className="variant variant-add" onClick={() => setMenuOpen((o) => !o)} aria-expanded={menuOpen}>
          + 안
        </button>
        {menuOpen && (
          <div className="variant-menu" role="menu">
            <button
              onClick={() => {
                addVariant(semKey, true);
                setMenuOpen(false);
                notify(`${activeName}을 복제한 새 안을 만들었어요.`);
              }}
            >
              지금 안 복제
            </button>
            <button
              onClick={() => {
                addVariant(semKey, false);
                setMenuOpen(false);
                notify('빈 안을 만들었어요.');
              }}
            >
              빈 안 만들기
            </button>
            <hr />
            <button
              onClick={() => {
                setMenuOpen(false);
                const name = prompt('안 이름', activeName);
                if (name) renameVariant(semKey, active, name);
              }}
            >
              {activeName} 이름 바꾸기
            </button>
            <button
              className="danger"
              disabled={list.length <= 1}
              onClick={() => {
                setMenuOpen(false);
                if (confirm(`${activeName}을 삭제할까요? 이 안에 담은 과목도 함께 사라져요.`)) {
                  deleteVariant(semKey, active);
                  notify(`${activeName}을 삭제했어요.`);
                }
              }}
            >
              {activeName} 삭제
            </button>
          </div>
        )}
      </div>
      {list.length > 1 && <span className="variant-hint">졸업요건은 선택한 안 기준이에요</span>}
    </div>
  );
}
