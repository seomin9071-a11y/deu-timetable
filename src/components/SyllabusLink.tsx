/**
 * DAP 수업계획서를 화면 가운데 작은 창으로 열어요 (DAP의 '조회' 버튼과 같은 방식).
 * DAP는 다른 사이트 안에 넣으면 로그인이 풀려서, 페이지 안 팝업 대신 별도 창으로 띄워요.
 * DAP에 로그인돼 있어야 내용이 보여요.
 */
export function openSyllabus(url: string) {
  const w = Math.min(920, window.screen.availWidth - 40);
  const h = Math.min(960, window.screen.availHeight - 60);
  const left = Math.round((window.screen.availWidth - w) / 2);
  const top = Math.round((window.screen.availHeight - h) / 2);
  const win = window.open(url, 'deu-syllabus', `width=${w},height=${h},left=${left},top=${top},scrollbars=yes,resizable=yes`);
  // 팝업이 막히면 새 탭으로
  if (!win) window.open(url, '_blank', 'noopener');
  else win.focus();
}

export function SyllabusLink({ url, compact }: { url: string; compact?: boolean }) {
  return (
    <a
      className={compact ? 'link-btn syllabus-link' : 'syllabus-btn'}
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      title="DAP 수업계획서 (DAP에 로그인돼 있어야 보여요)"
      onClick={(e) => {
        e.stopPropagation();
        // 휴대폰은 새 탭이 더 편해요
        if (window.matchMedia('(pointer: coarse)').matches) return;
        e.preventDefault();
        openSyllabus(url);
      }}
    >
      {compact ? '계획서' : '수업계획서'}
    </a>
  );
}
