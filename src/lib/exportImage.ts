import type { PlannedCourse } from '../types';
import { courseColor } from './color';
import { DAY_LABELS, fmtCredits, fmtMin, periodAt, periodRowEnd, periodStart } from './time';

interface ExportOptions {
  title: string; // 예: 1학년 1학기 · 2026-1 · A안
  courses: PlannedCourse[];
  totalCredits: number;
  fileName: string;
}

const FONT = "'Pretendard Variable', Pretendard, 'Malgun Gothic', -apple-system, sans-serif";
const W = 1080;
const PAD = 32;
const TIME_W = 56;
const HEAD_H = 34;
const PX_PER_MIN = 1.05;

/** 시간표를 PNG로 그려서 내려받기 (외부 라이브러리 없이 canvas로 직접 그림) */
export async function exportTimetableImage({ title, courses, totalCredits, fileName }: ExportOptions) {
  await document.fonts?.ready;
  const timed = courses.filter((c) => c.slots.length > 0);
  const offGrid = courses.filter((c) => c.slots.length === 0);
  const slots = timed.flatMap((c) => c.slots);
  const first = Math.min(1, ...slots.map((s) => periodAt(s.start)));
  const last = Math.max(9, ...slots.map((s) => periodAt(s.end - 1)));
  const days = slots.some((s) => s.day === 5) ? 6 : 5;
  const startMin = periodStart(first);
  const gridH = (periodRowEnd(last) - startMin) * PX_PER_MIN;
  const offH = offGrid.length ? 30 + Math.ceil(offGrid.length / 3) * 46 : 0;
  const H = PAD + 56 + HEAD_H + gridH + (offH ? offH + 12 : 0) + 40;

  const dpr = 2;
  const canvas = document.createElement('canvas');
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  // 제목
  ctx.fillStyle = '#0f172a';
  ctx.font = `700 24px ${FONT}`;
  ctx.textBaseline = 'top';
  ctx.fillText(title, PAD, PAD);
  ctx.font = `600 16px ${FONT}`;
  ctx.fillStyle = '#2251d1';
  const tot = `합계 ${fmtCredits(totalCredits)}학점`;
  ctx.fillText(tot, W - PAD - ctx.measureText(tot).width, PAD + 6);

  // 표 틀
  const gx = PAD;
  const gy = PAD + 56;
  const gw = W - PAD * 2;
  const colW = (gw - TIME_W) / days;
  const top = (m: number) => gy + HEAD_H + (m - startMin) * PX_PER_MIN;

  ctx.fillStyle = '#f5f7fb';
  ctx.fillRect(gx, gy, gw, HEAD_H);
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  ctx.font = `600 14px ${FONT}`;
  ctx.fillStyle = '#475569';
  ctx.textBaseline = 'middle';
  for (let d = 0; d < days; d++) {
    const x = gx + TIME_W + d * colW;
    ctx.fillText(DAY_LABELS[d], x + colW / 2 - ctx.measureText(DAY_LABELS[d]).width / 2, gy + HEAD_H / 2);
  }
  // 가로줄 + 교시 라벨
  for (let p = first; p <= last; p++) {
    const y = top(periodStart(p));
    line(ctx, gx, y, gx + gw, y);
    ctx.fillStyle = '#475569';
    ctx.font = `700 13px ${FONT}`;
    ctx.textBaseline = 'top';
    const label = String(p);
    ctx.fillText(label, gx + TIME_W / 2 - ctx.measureText(label).width / 2, y + 5);
    ctx.font = `400 10px ${FONT}`;
    ctx.fillStyle = '#94a3b8';
    const t = fmtMin(periodStart(p));
    ctx.fillText(t, gx + TIME_W / 2 - ctx.measureText(t).width / 2, y + 21);
  }
  // 세로줄
  for (let d = 0; d <= days; d++) line(ctx, gx + TIME_W + d * colW, gy, gx + TIME_W + d * colW, gy + HEAD_H + gridH);
  ctx.strokeRect(gx + 0.5, gy + 0.5, gw - 1, HEAD_H + gridH - 1);

  // 과목 블록
  for (const c of timed) {
    const col = courseColor(c.code);
    for (const s of c.slots) {
      const x = gx + TIME_W + s.day * colW + 3;
      const y = top(s.start) + 1;
      const h = (s.end - s.start) * PX_PER_MIN - 2;
      const w = colW - 6;
      roundRect(ctx, x, y, w, h, 6, col.bg, col.border);
      ctx.fillStyle = col.border;
      ctx.fillRect(x, y + 3, 3, h - 6);
      ctx.fillStyle = col.text;
      ctx.textBaseline = 'top';
      ctx.font = `700 13px ${FONT}`;
      let ty = y + 6;
      for (const ln of wrap(ctx, c.name, w - 14, h > 60 ? 2 : 1)) {
        ctx.fillText(ln, x + 9, ty);
        ty += 16;
      }
      ctx.font = `400 11px ${FONT}`;
      if (s.room && ty + 13 < y + h) {
        ctx.fillText(clip(ctx, s.room, w - 14), x + 9, ty + 1);
        ty += 14;
      }
      if (c.professor && ty + 13 < y + h) ctx.fillText(clip(ctx, c.professor, w - 14), x + 9, ty + 1);
    }
  }

  // 사이버 · 시간 없는 과목
  let y = gy + HEAD_H + gridH + 12;
  if (offGrid.length) {
    ctx.fillStyle = '#475569';
    ctx.font = `600 13px ${FONT}`;
    ctx.textBaseline = 'top';
    ctx.fillText('사이버 · 시간 없는 과목', gx, y);
    y += 22;
    const bw = (gw - 16) / 3;
    offGrid.forEach((c, i) => {
      const x = gx + (i % 3) * (bw + 8);
      const by = y + Math.floor(i / 3) * 46;
      const col = courseColor(c.code);
      roundRect(ctx, x, by, bw, 38, 6, col.bg, col.border);
      ctx.fillStyle = col.text;
      ctx.font = `700 13px ${FONT}`;
      ctx.fillText(clip(ctx, `${c.online ? '[사이버] ' : ''}${c.name}`, bw - 16), x + 9, by + 5);
      ctx.font = `400 11px ${FONT}`;
      ctx.fillText(clip(ctx, `${fmtCredits(c.credits)}학점${c.professor ? ` · ${c.professor}` : ''}`, bw - 16), x + 9, by + 22);
    });
  }

  ctx.fillStyle = '#94a3b8';
  ctx.font = `400 11px ${FONT}`;
  ctx.textBaseline = 'bottom';
  ctx.fillText('DEU 시간표 시뮬레이터', PAD, H - 14);

  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
  if (!blob) throw new Error('이미지를 만들지 못했어요');
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function line(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) {
  ctx.strokeStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.moveTo(Math.round(x1) + 0.5, Math.round(y1) + 0.5);
  ctx.lineTo(Math.round(x2) + 0.5, Math.round(y2) + 0.5);
  ctx.stroke();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string, stroke: string) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.stroke();
}

function clip(ctx: CanvasRenderingContext2D, text: string, max: number) {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + '…').width > max) t = t.slice(0, -1);
  return t + '…';
}

/** 글자 단위 줄바꿈 (한글은 공백이 없어도 끊어야 해서) */
function wrap(ctx: CanvasRenderingContext2D, text: string, max: number, maxLines: number) {
  const lines: string[] = [];
  let cur = '';
  for (const ch of text) {
    if (ctx.measureText(cur + ch).width > max && cur) {
      lines.push(cur);
      cur = ch;
      if (lines.length === maxLines) break;
    } else cur += ch;
  }
  if (lines.length < maxLines) lines.push(cur);
  else if (cur) lines[maxLines - 1] = clip(ctx, lines[maxLines - 1] + cur, max);
  return lines;
}
