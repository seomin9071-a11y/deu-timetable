import { SEMESTERS, termLabel } from '../data';
import { semesterCredits } from '../lib/check';
import { fmtCredits } from '../lib/time';
import { useStore } from '../store';

export function SemesterTabs() {
  const semesters = useStore((s) => s.semesters);
  const active = useStore((s) => s.activeSemester);
  const showSeasonal = useStore((s) => s.showSeasonal);
  const admissionYear = useStore((s) => s.admissionYear);
  const setActive = useStore((s) => s.setActive);

  return (
    <nav className="sem-tabs" aria-label="학기 선택">
      {[1, 2, 3, 4].map((y) => (
        <div className="sem-year" key={y}>
          <div className="sem-year-label">
            {y}학년 <span className="muted">{admissionYear + y - 1}</span>
          </div>
          <div className="sem-year-tabs">
            {SEMESTERS.filter((s) => s.year === y && (showSeasonal || !s.seasonal)).map((s) => {
              const plan = semesters[s.key];
              const credits = semesterCredits(plan);
              const done = plan?.status === 'done';
              return (
                <button
                  key={s.key}
                  className={`sem-tab ${active === s.key ? 'active' : ''} ${s.seasonal ? 'seasonal' : ''} ${done ? 'done' : ''}`}
                  onClick={() => setActive(s.key)}
                  title={termLabel(s, admissionYear)}
                >
                  <span className="sem-tab-name">
                    {done && <span className="check">✓</span>}
                    {s.short}
                  </span>
                  <span className="sem-tab-credits">{credits ? `${fmtCredits(credits)}학점` : '—'}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}
