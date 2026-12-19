/** DAP 수업계획서를 새 창으로 열어요 (DAP에 로그인돼 있어야 내용이 보여요) */
export function SyllabusLink({ url, compact }: { url: string; compact?: boolean }) {
  return (
    <a
      className={compact ? 'link-btn syllabus-link' : 'syllabus-btn'}
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      title="DAP 수업계획서 (DAP에 로그인돼 있어야 보여요)"
      onClick={(e) => e.stopPropagation()}
    >
      {compact ? '계획서' : '수업계획서'}
    </a>
  );
}
