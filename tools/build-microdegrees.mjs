// 「2026학년도 마이크로디그리 과정」 PDF 텍스트 → src/data/microdegrees/2026.json
// 사용: node tools/build-microdegrees.mjs <pdfjs로 뽑은 텍스트.txt> <출력.json>
// (텍스트는 PDF를 pdfjs로 한 줄씩 뽑은 것: 같은 줄 조각은 " | "로 이어져 있어요)
import fs from 'node:fs';

const [, , input, output] = process.argv;
const lines = fs
  .readFileSync(input, 'utf8')
  .split('\n')
  .map((l) => l.replace(/\s*\|\s*/g, ' ').replace(/\s+/g, ' ').trim());

// PDF 순서대로 과정 이름·주관(참여) 학과. 표 머리가 여러 줄로 깨진 과정이 있어서 직접 적었어요.
const HEADERS = [
  ['기업교육전문가', ['평생교육상담학과']],
  ['청소년상담', ['평생교육상담학과']],
  ['에듀케어전문가', ['유아교육과']],
  ['사이버수사전문', ['경찰행정학과', '컴퓨터소프트웨어공학과']],
  ['빅데이터범죄분석전문', ['경찰행정학과', '산업경영빅데이터공학과']],
  ['과학수사전문', ['경찰행정학과', '화장품공학과']],
  ['크라임디펜더메타버스', ['경찰행정학과', '게임공학과']],
  ['크리에이티브콘텐츠제작', ['디지털콘텐츠학과', '영화학과']],
  ['물류관리사전문가양성', ['유통물류학과']],
  ['유통관리사전문가양성', ['유통물류학과']],
  ['미디어콘텐츠제작', ['e비즈니스학과']],
  ['에너지소재및공정기술', ['고분자나노공학과']],
  ['환경과신재생에너지', ['화학공학과', '환경공학과']],
  ['메타버스콘텐츠제작', ['게임공학과', '디지털콘텐츠학과']],
  ['메타버스엔진', ['게임공학과']],
  ['데이터사이언스', ['컴퓨터공학과']],
  ['스마트물류시스템', ['컴퓨터공학과', '스마트항만물류학과']],
  ['AIoT', ['컴퓨터공학과']],
  ['인공지능법윤리', ['컴퓨터소프트웨어공학과', '법학과']],
  ['클라우드', ['컴퓨터소프트웨어공학과']],
  ['데이터사이언스', ['응용소프트웨어공학과']],
  ['EHR데이터사이언스', ['응용소프트웨어공학과', '치위생학과']],
  ['디지털콘텐츠생성형인공지능', ['인공지능학과', '디지털콘텐츠학과']],
  ['초실감미디어콘텐츠제작', ['영화학과']],
  ['운동과학및운동재활전공', ['체육학과']],
  ['ESG환경', ['동의지천융합대학']],
  ['ESG사회', ['동의지천융합대학']],
  ['ESG거버넌스', ['동의지천융합대학']],
  ['지속가능로컬리티', ['동의지천융합대학']],
  ['로컬인더스트리', ['동의지천융합대학']],
  ['앙트레프레너십', ['동의지천융합대학']],
  ['커리어패스', ['동의지천융합대학']],
  ['포스트휴먼', ['동의지천융합대학']],
  ['메타버스교육공학', ['동의지천융합대학']],
  ['사물인터넷시스템디자인', ['전자공학과', '응용소프트웨어공학과']],
  ['메타버스프로그래밍과정', ['게임공학과', '컴퓨터공학과']],
  ['글로벌스마트관광', ['호텔·컨벤션경영학과', '국제관광경영학과']],
  ['스마트라이프케어', ['임상병리학과', '의생명공학과', '바이오헬스혁신융합대학']],
  ['지역사회안전문제해결리빙랩', ['소방방재행정학과', '평생교육상담학과', '경찰행정학과']],
  ['버츄얼휴먼어드버타이징', ['광고홍보학과', '디지털콘텐츠학과']],
  ['디지털헬스케어의료빅데이터', ['치위생학과', '의료경영학과']],
  ['데이터활용반도체소재및공정', ['화학공학과', '인공지능학과', '고분자나노공학과']],
  ['식품서비스융합', ['외식경영학과', '덕성여대 식품영양학과']],
  ['예비창업', ['RISE사업단', '한성대']],
  ['실전응용창업', ['RISE사업단', '한성대']],
  ['전력반도체기판소재및패키징기술', ['전력반도체융합전공', '첨단산업인재양성부트캠프반도체사업단']],
  ['전력반도체패키징및열공학', ['자동차공학과', '기계공학과']],
  ['식품(품질관리)', ['식품공학과', '식품영양학과']],
  ['화장품생명융합전공', ['화장품공학과', '바이오의약학과']],
  ['피지컬AI', ['인공지능학과', '로봇공학과']],
];
// 띄어쓰기를 보기 좋게 되돌릴 이름
const DISPLAY = { ESG환경: 'ESG 환경', ESG사회: 'ESG 사회', ESG거버넌스: 'ESG 거버넌스', EHR데이터사이언스: 'EHR 데이터사이언스', 피지컬AI: '피지컬 AI' };

const starts = lines.flatMap((l, i) => (l.includes('마이크로디그리명') ? [i] : []));
if (starts.length !== HEADERS.length) throw new Error(`과정 수가 달라요: PDF ${starts.length}, 목록 ${HEADERS.length}`);

const clean = (s) =>
  s
    .replace(/\s+/g, '')
    .replace(/\(키스톤디자인\)|\(키스톤디자 ?인\)/g, '(키스톤디자인)')
    .trim();

const programs = starts.map((start, n) => {
  const end = starts[n + 1] ?? lines.length;
  const block = lines.slice(start, end);
  const [rawName, depts] = HEADERS[n];
  const local = block.some((l) => l.includes('지방대학활성화사업')) || lines[start + 1]?.includes('지방대학활성화사업');
  // 편성 교과목: "교과목명 ( 학년 )" 또는 "편성 교과목"부터 "진로 및 전망" 전까지
  const from = block.findIndex((l) => /교과목명 \( 학년 \)|편성 교과목/.test(l));
  if (from < 0) throw new Error(`${rawName}: 편성 교과목을 못 찾았어요`);
  let text = '';
  for (let i = from; i < block.length; i++) {
    const l = block[i];
    if (/진로 및 전망/.test(l) && i > from) {
      text += ' ' + l.split('진로 및 전망')[0];
      break;
    }
    // 과목 목록이 시작된 뒤 (n) 없는 새 항목(•)이 나오면 과목 목록이 끝난 거예요
    if (i > from && /^•/.test(l) && !/\(\d\)/.test(l) && /\(\d\)/.test(text)) break;
    text += ' ' + l;
  }
  text = text.replace(/교과목명 \( 학년 \)/g, ' ').replace(/편성 교과목/g, ' ');
  const groups = text
    .split('•')
    .map((b) => b.trim())
    .filter((b) => /\(\d\)/.test(b))
    .map((b) => {
      const m = b.match(/^([^,()]+?)\s:\s(.*)$/s);
      const label = m ? clean(m[1]).replace(/^동의대학교/, '') : null;
      const body = m ? m[2] : b;
      const courses = [...body.matchAll(/([^,]+?)\s*\((\d)\)\s*(?:,|$)/g)].map((x) => ({ name: clean(x[1]), year: Number(x[2]) }));
      return { label, courses };
    })
    .filter((g) => g.courses.length);
  if (!groups.length) throw new Error(`${rawName}: 과목이 없어요`);
  return {
    id: `md${String(n + 1).padStart(2, '0')}`,
    name: DISPLAY[rawName] ?? rawName,
    depts,
    ...(local ? { note: '지방대학활성화사업' } : {}),
    groups,
  };
});

const out = {
  source: '2026학년도 마이크로디그리 과정 (전공설계지원센터)',
  rules: '마이크로디그리 과정의 신청 및 이수방법 (2026 학사공지 첨부)',
  programs,
};
fs.writeFileSync(output, JSON.stringify(out, null, 1) + '\n', 'utf8');
console.log(`${programs.length}개 과정, 과목 ${programs.reduce((s, p) => s + p.groups.reduce((t, g) => t + g.courses.length, 0), 0)}개`);
