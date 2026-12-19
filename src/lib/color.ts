const PALETTE = [
  { bg: '#e0ecff', border: '#8db4f7', text: '#1e3a8a' },
  { bg: '#dcf5e8', border: '#7fcfa4', text: '#14532d' },
  { bg: '#fff1d6', border: '#f2c26b', text: '#7c4a03' },
  { bg: '#fde2e7', border: '#f29bb0', text: '#881337' },
  { bg: '#ece4ff', border: '#b29cf5', text: '#4c1d95' },
  { bg: '#d9f4f7', border: '#74c7d2', text: '#134e4a' },
  { bg: '#ffe6d5', border: '#f5a878', text: '#7c2d12' },
  { bg: '#eef3d2', border: '#bccc6e', text: '#3f4a0b' },
  { bg: '#f6e0f5', border: '#d99bd6', text: '#701a75' },
  { bg: '#e3e8ef', border: '#9aa8bb', text: '#1e293b' },
];

export function courseColor(code: string) {
  let h = 0;
  for (let i = 0; i < code.length; i++) h = (h * 31 + code.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length];
}
