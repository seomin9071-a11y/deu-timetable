import type { Day, TimeSlot } from '../types';

export const DAY_LABELS = ['월', '화', '수', '목', '금', '토'] as const;

/**
 * 동의대 교시 → 시각 (DAP 개인시간표 양식 기준, 2026 확인)
 * 1~9교시: 정시 시작 50분 수업 (09:00-09:50 … 17:00-17:50)
 * 10~14교시(야간): 18:00부터 45분 수업 + 5분 휴식 (18:00-18:45 … 21:20-22:05)
 */
const DAY_PERIODS = 9;
const NIGHT_START = 18 * 60;
export const PERIOD_COUNT = 14;

export const periodStart = (p: number) =>
  p <= DAY_PERIODS ? 9 * 60 + (p - 1) * 60 : NIGHT_START + (p - DAY_PERIODS - 1) * 50;
export const periodEnd = (p: number) => periodStart(p) + (p <= DAY_PERIODS ? 50 : 45);
/** 시간표 칸의 아래 경계 (다음 교시 시작) */
export const periodRowEnd = (p: number) => periodStart(p + 1);
/** 임의의 분(minute)이 속한 교시 */
export const periodAt = (m: number) => {
  for (let p = PERIOD_COUNT; p >= 1; p--) if (m >= periodStart(p)) return p;
  return 1;
};

const dayIndex = (d: string) => DAY_LABELS.indexOf(d as (typeof DAY_LABELS)[number]) as Day;

const CLOCK_RE = /([월화수목금토])\s*(\d{1,2}):(\d{2})\s*[-~]\s*(\d{1,2}):(\d{2})/g;
const PORTAL_RE = /([^\[\],]*)\[\s*([월화수목금토])\s*(\d{1,2})(?:\s*-\s*(\d{1,2}))?\s*\]/g;
const PERIOD_RE = /([월화수목금토])\s*(\d{1,2})(?:\s*-\s*(\d{1,2}))?(?![\d:])/g;

/**
 * 수업 시간 문자열 → TimeSlot[]
 * - 포털: "산학협력관-811[화 8], 지천관-620[수 1-2]", "2인206[월5-6],[금3]" (강의실 생략 시 앞 강의실)
 * - 교시: "월 1-2, 수 3"
 * - 시각: "월 09:00-10:15"
 */
export function parseTimeText(text: string | undefined): TimeSlot[] {
  if (!text) return [];
  const slots: TimeSlot[] = [];

  for (const m of text.matchAll(CLOCK_RE)) {
    const start = Number(m[2]) * 60 + Number(m[3]);
    const end = Number(m[4]) * 60 + Number(m[5]);
    if (end > start) slots.push({ day: dayIndex(m[1]), start, end });
  }
  if (slots.length) return slots;

  const pushPeriod = (d: string, a: string, b: string | undefined, room?: string) => {
    const p1 = Number(a);
    const p2 = Number(b ?? a);
    if (p2 < p1) return;
    slots.push({ day: dayIndex(d), start: periodStart(p1), end: periodEnd(p2), p1, p2, room });
  };

  if (text.includes('[')) {
    let lastRoom: string | undefined;
    for (const m of text.matchAll(PORTAL_RE)) {
      const room = m[1].replace(/^[\s,]+/, '').trim() || lastRoom;
      lastRoom = room;
      pushPeriod(m[2], m[3], m[4], room);
    }
  } else {
    for (const m of text.matchAll(PERIOD_RE)) pushPeriod(m[1], m[2], m[3]);
  }
  return slots;
}

export const fmtMin = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

export function formatSlot(s: TimeSlot): string {
  if (s.p1 != null) return `${DAY_LABELS[s.day]}${s.p1 === s.p2 ? s.p1 : `${s.p1}-${s.p2}`}교시`;
  return `${DAY_LABELS[s.day]} ${fmtMin(s.start)}-${fmtMin(s.end)}`;
}

export const formatSlots = (slots: TimeSlot[]) => slots.map(formatSlot).join(', ');

export const roomsOf = (slots: TimeSlot[]) => [...new Set(slots.map((s) => s.room).filter(Boolean))].join(', ');

/** 강의실 "산학협력관-811" → 건물 "산학협력관" */
export const buildingOf = (room: string | undefined) => room?.split('-')[0]?.trim() || '';
export const buildingsOf = (slots: TimeSlot[]) => [...new Set(slots.map((s) => buildingOf(s.room)).filter(Boolean))];

export const slotsOverlap = (a: TimeSlot, b: TimeSlot) => a.day === b.day && a.start < b.end && b.start < a.end;

export const coursesOverlap = (a: { slots: TimeSlot[] }, b: { slots: TimeSlot[] }) =>
  a.slots.some((x) => b.slots.some((y) => slotsOverlap(x, y)));

/** 0.25 같은 학점 표기 */
export const fmtCredits = (n: number) => String(Math.round(n * 100) / 100);
