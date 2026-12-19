import { CATEGORY_META } from '../data';

export function CategoryBadge({ category }: { category: string }) {
  const meta = CATEGORY_META[category];
  return <span className={`badge tone-${meta?.tone ?? 'gray'}`}>{meta?.label ?? category}</span>;
}
