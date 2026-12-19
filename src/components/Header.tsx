import { useRef } from 'react';
import type { SemesterPlan } from '../types';
import { REQUIREMENTS, SEMESTERS } from '../data';
import { EXPORT_APP_ID, useStore } from '../store';

export function Header({ notify }: { notify: (msg: string, kind?: 'info' | 'error') => void }) {
  const requirementId = useStore((s) => s.requirementId);
  const showSeasonal = useStore((s) => s.showSeasonal);
  const hiddenSeasonal = useStore((s) =>
    SEMESTERS.filter((d) => d.seasonal).reduce((n, d) => n + (s.semesters[d.key]?.courses.length ?? 0), 0),
  );
  const setRequirement = useStore((s) => s.setRequirement);
  const admissionYear = useStore((s) => s.admissionYear);
  const setAdmissionYear = useStore((s) => s.setAdmissionYear);
  const setShowSeasonal = useStore((s) => s.setShowSeasonal);
  const importData = useStore((s) => s.importData);
  const resetAll = useStore((s) => s.resetAll);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleExport = () => {
    const s = useStore.getState();
    const data = {
      app: EXPORT_APP_ID,
      version: 1,
      exportedAt: new Date().toISOString(),
      requirementId: s.requirementId,
      track: s.track,
      useAx: s.useAx,
      admissionYear: s.admissionYear,
      showSeasonal: s.showSeasonal,
      activeSemester: s.activeSemester,
      semesters: s.semesters,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const d = new Date();
    a.href = url;
    a.download = `시간표-백업-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    // 바로 지우면 일부 브라우저(Safari 등)에서 저장이 안 될 수 있어요
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify('백업 파일을 저장했어요.');
  };

  const handleImport = async (file: File) => {
    try {
      const data = JSON.parse(await file.text());
      if (data?.app !== EXPORT_APP_ID || !data.semesters || typeof data.semesters !== 'object') throw new Error();
      // 학기마다 courses 배열이 있는지 확인 (손상된 파일로 앱이 멈추지 않게)
      const semesters: Record<string, SemesterPlan> = {};
      for (const [k, p] of Object.entries(data.semesters as Record<string, any>)) {
        if (!SEMESTERS.some((s) => s.key === k) || !p || !Array.isArray(p.courses)) throw new Error();
        semesters[k] = p;
      }
      const year = Number(data.admissionYear);
      const showSeasonal = !!data.showSeasonal;
      const active = SEMESTERS.find((s) => s.key === data.activeSemester && (showSeasonal || !s.seasonal));
      importData({
        requirementId: REQUIREMENTS.some((r) => r.id === data.requirementId) ? data.requirementId : REQUIREMENTS[0].id,
        track: typeof data.track === 'string' ? data.track : 'single',
        useAx: data.useAx !== false,
        admissionYear: year >= 2023 && year <= 2027 ? year : 2026,
        showSeasonal,
        activeSemester: active?.key ?? '1-1',
        semesters,
      });
      notify('백업을 불러왔어요.');
    } catch {
      notify('이 앱의 백업 파일이 아니거나 손상된 파일이에요.', 'error');
    }
  };

  return (
    <header className="header">
      <div className="brand">
        <span className="brand-mark">DEU</span>
        <h1>시간표 시뮬레이터</h1>
      </div>
      <div className="header-actions">
        <label className="field-inline">
          <span>졸업요건</span>
          <select value={requirementId} onChange={(e) => setRequirement(e.target.value)}>
            {REQUIREMENTS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field-inline">
          <span>입학</span>
          <select value={admissionYear} onChange={(e) => setAdmissionYear(Number(e.target.value))}>
            {[2023, 2024, 2025, 2026, 2027].map((y) => (
              <option key={y} value={y}>
                {y}학번
              </option>
            ))}
          </select>
        </label>
        <label className="toggle">
          <input type="checkbox" checked={showSeasonal} onChange={(e) => setShowSeasonal(e.target.checked)} />
          <span>계절학기</span>
          {!showSeasonal && hiddenSeasonal > 0 && (
            <span className="muted" title="계절학기를 켜면 다시 계산에 들어가요">
              (과목 {hiddenSeasonal}개 계산 제외)
            </span>
          )}
        </label>
        <div className="btn-group">
          <button className="btn" onClick={handleExport}>
            백업 저장
          </button>
          <button className="btn" onClick={() => fileRef.current?.click()}>
            불러오기
          </button>
          <button
            className="btn btn-danger-ghost"
            onClick={() => {
              if (confirm('모든 학기의 시간표를 지울까요? 되돌릴 수 없어요.')) {
                resetAll();
                notify('전체 초기화했어요.');
              }
            }}
          >
            초기화
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleImport(f);
            e.target.value = '';
          }}
        />
      </div>
    </header>
  );
}
