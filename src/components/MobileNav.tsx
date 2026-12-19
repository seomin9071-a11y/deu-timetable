import { useEffect, useState } from 'react';

interface Item {
  id: string;
  label: string;
  sub?: string;
}

/** 휴대폰에서 화면 아래에 고정되는 이동 메뉴 (넓은 화면에서는 CSS로 숨김) */
export function MobileNav({ items }: { items: Item[] }) {
  const [current, setCurrent] = useState(items[0]?.id);

  useEffect(() => {
    const els = items.map((i) => document.getElementById(i.id)).filter((e): e is HTMLElement => !!e);
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]) setCurrent(visible[0].target.id);
      },
      { rootMargin: '-35% 0px -45% 0px', threshold: [0, 0.25, 0.5] },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [items.map((i) => i.id).join()]);

  return (
    <nav className="mobile-nav" aria-label="화면 이동">
      {items.map((i) => (
        <button
          key={i.id}
          className={current === i.id ? 'on' : ''}
          onClick={() => {
            setCurrent(i.id);
            document.getElementById(i.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
        >
          {i.label}
          {i.sub && <small>{i.sub}</small>}
        </button>
      ))}
    </nav>
  );
}
