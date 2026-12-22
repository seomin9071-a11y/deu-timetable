import { useEffect, useRef, useState } from 'react';

const HINT_KEY = 'deu-ui:syllabus-hint-seen';
const DAP_HOME = 'https://dap.deu.ac.kr/';

const isTouch = () => window.matchMedia('(pointer: coarse)').matches;

/**
 * DAP 수업계획서를 화면 가운데 작은 창으로 열어요 (DAP의 '조회' 버튼과 같은 방식).
 * DAP는 다른 사이트 안에 넣으면 로그인이 풀려서, 페이지 안 팝업 대신 별도 창으로 띄워요.
 * DAP에 로그인돼 있어야 내용이 보여요. 휴대폰은 새 탭으로 열어요.
 */
export function openSyllabus(url: string) {
  if (isTouch()) {
    window.open(url, '_blank', 'noopener');
    return;
  }
  const w = Math.min(920, window.screen.availWidth - 40);
  const h = Math.min(960, window.screen.availHeight - 60);
  const left = Math.round((window.screen.availWidth - w) / 2);
  const top = Math.round((window.screen.availHeight - h) / 2);
  const win = window.open(url, 'deu-syllabus', `width=${w},height=${h},left=${left},top=${top},scrollbars=yes,resizable=yes`);
  // 팝업이 막히면 새 탭으로
  if (!win) window.open(url, '_blank', 'noopener');
  else win.focus();
}

const hintSeen = () => {
  try {
    return localStorage.getItem(HINT_KEY) === '1';
  } catch {
    return true;
  }
};

export function SyllabusLink({ url }: { url: string }) {
  const [hint, setHint] = useState(false);

  return (
    <>
      <a
        className="syllabus-btn"
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        title="DAP 수업계획서 (DAP에 로그인돼 있어야 보여요)"
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          if (hintSeen()) openSyllabus(url);
          else setHint(true);
        }}
      >
        수업계획서
      </a>
      {hint && (
        <SyllabusHint
          onClose={() => setHint(false)}
          onOpen={() => {
            try {
              localStorage.setItem(HINT_KEY, '1');
            } catch {}
            setHint(false);
            openSyllabus(url);
          }}
        />
      )}
    </>
  );
}

function SyllabusHint({ onClose, onOpen }: { onClose: () => void; onOpen: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);

  return (
    // 목록 항목 안에 있어서 클릭이 과목 담기로 번지지 않게 막아요
    <dialog
      ref={ref}
      className="dialog syllabus-hint"
      onClose={(e) => {
        e.stopPropagation(); // 과목 정보 창 안에서 열렸을 때 그 창까지 닫히지 않게
        onClose();
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === ref.current) ref.current?.close(); // 바깥(배경) 클릭
      }}
    >
      <div className="dialog-body">
        <h2>수업계획서는 DAP에서 열려요</h2>
        <p>
          수업계획서는 학교 DAP 화면을 그대로 띄워요. <b>DAP에 로그인돼 있어야</b> 내용이 보여요.
        </p>
        <ul>
          <li>같은 브라우저에서 DAP에 한 번 로그인해 두면, 그 뒤로는 바로 열려요.</li>
          <li>
            <b>로그인 화면이 뜨면</b> 로그인한 뒤, 여기로 돌아와 수업계획서를 다시 눌러 주세요.
          </li>
          <li>한동안 안 쓰거나 브라우저를 닫으면 DAP 로그인이 풀릴 수 있어요.</li>
        </ul>
        <div className="dialog-actions">
          <a className="btn" href={DAP_HOME} target="_blank" rel="noopener noreferrer">
            DAP 로그인하러 가기
          </a>
          <button type="button" className="btn btn-primary" onClick={onOpen} autoFocus>
            알겠어요, 열기
          </button>
        </div>
        <div className="hint-foot muted">이 안내는 처음 한 번만 보여요.</div>
      </div>
    </dialog>
  );
}
