// DAP 수업계획서조회 수집 스니펫 (브라우저 개발자도구 콘솔용)
// 1) DAP에 로그인 → 수강정보 → 수업계획서조회 페이지를 연다.
// 2) 이 파일 내용을 콘솔에 붙여 넣고, 예: await deuCollect(2027, 10)  (10=1학기, 20=2학기)
// 3) 끝나면 dump.json 내용이 클립보드에 복사된다 → 파일로 저장 후
//    node tools/build-catalog.mjs dump.json 2027 1 src/data/catalogs/2027-1.json
// 학교 서버 부담을 줄이려고 요청 사이에 잠깐씩 쉰다 (학기당 약 400쪽, 몇 분 걸림).

async function deuScrape(year, smt, dept) {
  const url = location.href.split('#')[0];
  const parse = (h) => new DOMParser().parseFromString(h, 'text/html');
  const fd = (doc, o) => {
    const p = new URLSearchParams();
    for (const e of doc.forms[0].elements) {
      if (!e.name || ['submit', 'button', 'image'].includes(e.type)) continue;
      p.set(e.name, e.value);
    }
    p.set('__EVENTTARGET', '');
    p.set('__EVENTARGUMENT', '');
    for (const [k, v] of Object.entries(o)) p.set(k, v);
    return p;
  };
  const post = async (doc, o) => {
    await new Promise((r) => setTimeout(r, 60));
    return parse(await (await fetch(url, { method: 'POST', body: fd(doc, o) })).text());
  };
  // 행: 교과목번호|분반|과목명|교수|시간|담당교원번호|grad_div (뒤의 둘은 수업계획서 주소용)
  const rowsOf = (doc) =>
    [...doc.querySelectorAll('tr')]
      .map((tr) => {
        const td = [...tr.querySelectorAll('td')].map((t) => t.textContent.trim().replace(/\s+/g, ' '));
        const oc = tr.querySelector('a[onclick*="Popup01"]')?.getAttribute('onclick') ?? '';
        const emp = (oc.match(/emp_id=([^&']*)/) || [])[1] ?? '';
        const grad = (oc.match(/grad_div=([^&']*)/) || [])[1] ?? '';
        return td.length >= 5 ? [...td.slice(0, 5), emp, grad] : td;
      })
      .filter((r) => r.length >= 5 && /^\d{6}$/.test(r[0]) && /^\w{3}$/.test(r[1]));

  let doc = parse(await (await fetch(url)).text());
  // 학기를 바꾸면 학과 목록이 다시 그려지므로 학기 → 학과 → 조회 순서로 postback
  doc = await post(doc, { 'ctl00$CP1$txt_year': String(year), 'ctl00$CP1$ddl_smt': String(smt), __EVENTTARGET: 'ctl00$CP1$ddl_smt' });
  if (dept) doc = await post(doc, { 'ctl00$CP1$ddl_dept_cd': dept, __EVENTTARGET: 'ctl00$CP1$ddl_dept_cd' });
  doc = await post(doc, { 'ctl00$CP1$ddl_dept_cd': dept, 'ctl00$CP1$BtnOk': '조회' });
  const total = +((doc.body.textContent.match(/총\s*(\d+)\s*건/) || [])[1] || 0);
  let all = rowsOf(doc);
  while (all.length < total) {
    doc = await post(doc, { __EVENTTARGET: 'ctl00$CP1$COM_Paging_Deu$lBtn_next' });
    const r = rowsOf(doc);
    if (!r.length) break;
    all = all.concat(r);
    console.log(`${smt} ${dept || '전체'} ${all.length}/${total}`);
  }
  return { total, rows: all.map((r) => r.slice(0, 7).join('|')) };
}

async function deuCollect(year, smt) {
  const out = {
    ai: await deuScrape(year, smt, '02971'), // 인공지능학과
    free: await deuScrape(year, smt, '03075'), // 소프트웨어융합대학(자유전공)
    all: await deuScrape(year, smt, ''), // 전체 (교양 추출용)
  };
  const text = '<<BEGIN>>' + JSON.stringify(out) + '<<END>>';
  copy(text); // DevTools 콘솔 전용 함수
  console.log('클립보드에 복사됨', text.length, '자');
  return out;
}
