/* =========================================================
   vocas.js — 학생 › 단어 출제 (원본: Vocas.html)
   · 탭: 단어장 | 암기장 | 단어 시험 | 학생별 출제 | 시험지 책
   · 화면(설정 상자·미리보기 틀·표)은 style.css 의 테마 변수만 써서 설정 > 테마를 따라간다.
     종이(암기장·시험지·정답지) 색과 모양은 아래 PAPER_CSS 에 고정 → 테마와 상관없이 원본과 똑같이 인쇄된다.
   · 저장:
       단어장 → 서버(mg77_files) + 이 기기 사본 IndexedDB 'mg77_voca' (자동 동기화, 2026-12-29 · 로그아웃하면 app.js 가 Vocas.wipe() 로 사본만 지움)
       단어장 순서 → 동기화 저장(meta 'VOCA_ORDER')
       설정·학생 목록 (이 기기에만) → localStorage mg77_voca_* (mg77_ 접두사 → 로그아웃하면 함께 지워짐)
   · 인쇄는 다른 화면(출석부·단어 기록·표지+양식)과 같은 방식: 숨은 iframe 에 종이만 넣고 그 iframe 을 인쇄
   · 엑셀 해석(SheetJS, xlsx.js)은 단어장을 등록할 때만 불러온다
   ========================================================= */
const Vocas = (() => {
  'use strict';

  /* ---------- 설정값 (원본과 같음) ---------- */
  const DEFAULT_SETTINGS = { memo: '암기장', quiz: '시험지', answer: true, duplex: true };
  const MIN_WORDS = 20;        // 암기장: Day당 최소 단어 수
  const SET_MAX = 20;          // 한 세트(한 장)의 최대 단어 수. 넘으면 세트를 늘려 고르게 나눔
  const MAX_ERR_SHOW = 300;    // 오류 창에 보여 줄 최대 줄 수
  const LS_SET = 'mg77_voca_set';
  const LS_SLOTS = 'mg77_voca_slots';
  const LS_ORDER = 'mg77_voca_order';      // 단어장 순서 (단어장 탭에서 끌어서 정함)
  const LS_SYNC = 'mg77_voca_sync';        // 서버 동기화: 처음 맞추기를 끝냈는지 · 서버와 같다고 확인한 내용
  const LS_DEL = 'mg77_voca_del';          // 아직 서버에 보내지 못한 지움 { 이름: 지운 시각 }
  const IDB_NAME = 'mg77_voca';
  const XLSX_SRC = 'xlsx.js?v=0.18.5';

  // 페이지 치수 (mm)
  const PAGE_CONTENT_H = 296.5 - 20; // 위아래 여백 10mm씩
  const HEAD_H = 14;
  const SEC_FIXED = 3 + 6 + 5.5;     // 섹션 위 간격 + 회차줄 + 열이름줄
  const SAFETY = 5;
  const FONT_RATIO = 0.68;           // 줄 높이 대비 글자 크기
  const FONT_MAX_PT = 13;
  const WORD_MIN_RATIO = 0.22;       // 철자 칸 최소 비율 (번호 칸 제외한 너비 기준)
  const WORD_MAX_RATIO = 0.62;       // 철자 칸 최대 비율
  const TABLE_W = 186;               // 표 전체 너비 (210 - 좌우 여백 12mm×2) — 좌우 2단은 사이 간격 없이 붙임

  // 단어 시험지 (고정 양식)
  const TEST_PER_PAGE = 50;          // 한 장 50문항
  const TEST_ROWS = 25;              // 좌우 각 25줄
  const TEST_ROW_H = (PAGE_CONTENT_H - HEAD_H - 3 - 8 - 3 - 6.5 - 4) / TEST_ROWS;
  const TEST_FONT_PT = 12;
  const TEST_N_DEFAULT = 50;         // 단어 시험: 문항 수 기본값 (범위 안 단어가 이보다 적으면 그 수)
  const TEST_COPY_MAX = 50;          // 단어 시험: 한 번에 만들 수 있는 최대 부수 (부마다 다른 시험지)
  const TEST_COL_NO = 8;             // 번호 칸(mm). 문제·답 칸은 단어장 전체 글자 길이로 자동 계산 (testWidths)
  const TEST_Q_ROOM = 3;             // 시험지: 가장 긴 문제 글자 뒤에 둘 여유(mm), 나머지는 답 칸
  const TEST_Q_MIN = 0.30, TEST_Q_MAX = 0.55;   // 시험지: 문제 칸 비율 범위 (답 칸이 너무 넓거나 좁아지지 않게)
  const TYPE_NAMES = { ek: '영→한', ke: '한→영', mix: '혼합' };
  // 시험지 열 이름: 영어 철자 칸은 '단어', 한글 뜻 칸은 '뜻' (혼합은 한 칸에 둘이 섞이므로 '문제', '정답')
  const TEST_HEAD = { ek: ['단어', '뜻'], ke: ['뜻', '단어'], mix: ['문제', '정답'] };
  const BOOK_WIN = 7;                // 시험지 책: 한 회차 최대 과 수
  const BOOK_W_NEW = 6;              // 시험지 책: 아직 안 나온 단어의 뽑힐 비중
  const BOOK_W_GAP = [0, 0.05, 0.25, 0.6, 1, 1.3, 1.6];   // 시험지 책: 1회 전 · 2회 전 … 6회 이상 전에 나온 단어의 뽑힐 비중

  /* ---------- 종이 전용 글꼴 · CSS (테마와 무관하게 고정) ---------- */
  const PAPER_FONT = `"Malgun Gothic","맑은 고딕","Apple SD Gothic Neo","Noto Sans CJK KR","Noto Sans KR",sans-serif`;
  const PAPER_CSS = `
.vc-page{width:210mm;height:296.5mm;padding:10mm 12mm;background:#fff;color:#000;overflow:hidden;display:flex;flex-direction:column;box-sizing:border-box;
  font-family:${PAPER_FONT};font-size:16px;font-weight:400;line-height:normal;letter-spacing:normal;text-align:left;white-space:normal}
.vc-page *{box-sizing:border-box}
.vc-page.vc-blank{align-items:center;justify-content:center}
.vc-blank-note{color:#9aa3b5;font-size:13pt;border:1px dashed #c3c9d6;padding:6mm 10mm;border-radius:3mm}
.vc-ph{display:grid;grid-template-columns:1fr auto 1fr;align-items:end;height:14mm;border-bottom:.6mm solid #000;padding-bottom:1.5mm}
.vc-ph .lab{font-size:20pt;font-weight:700}
.vc-ph .ttl{font-size:24pt;font-weight:700;text-align:center;white-space:nowrap;overflow:hidden;padding:0 3mm}
.vc-ph .day{font-size:22pt;font-weight:700;text-align:right;white-space:nowrap}
.vc-ph .part{font-size:14pt;font-weight:400}
.vc-ph2{grid-template-columns:auto 1fr auto;column-gap:4mm}
.vc-ph2 .lab{font-size:17pt;white-space:nowrap}
.vc-ph2 .ttl{font-size:18pt;text-overflow:ellipsis;padding:0}
.vc-ph2 .day{font-size:14pt}
.vc-ph2 .part{font-size:12pt}
.vc-sec{margin-top:3mm}
.vc-sec table{width:100%;border-collapse:collapse;table-layout:fixed}
.vc-sec td,.vc-sec th{border:.25mm solid #000;padding:0 1.2mm;white-space:nowrap;overflow:hidden;vertical-align:middle}
.vc-sec .rt th{height:6mm;font-size:11pt;font-weight:700;background:#d6d6d6;text-align:center}
.vc-sec .ch th{height:5.5mm;font-size:9.5pt;font-weight:700;background:#e2e2e2;text-align:center}
.vc-sec table,.vc-tinfo{border:.5mm solid #000}
.vc-sec .mid{border-left:.5mm solid #000}
.vc-sec td.no{text-align:center;background:#ececec}
.vc-sec .ch th.no{font-size:8.5pt;padding:0 .4mm}
.vc-sec td.gap,.vc-sec th.gap{border:none;background:none}
.vc-sec td.w{font-weight:600}
.vc-sec tr.d{height:var(--rh);font-size:var(--fs)}
.vc-sec .c{height:calc(var(--rh) - .35mm);line-height:calc(var(--rh) - .35mm);overflow:hidden;white-space:nowrap}
.vc-sec .c.two{white-space:normal;word-break:keep-all;overflow-wrap:anywhere;line-height:calc((var(--rh) - .35mm) / 2)}
.vc-tinfo{width:100%;border-collapse:collapse;table-layout:fixed;margin-top:3mm}
.vc-tinfo th,.vc-tinfo td{border:.25mm solid #000;height:8mm;padding:0 2mm;font-size:11pt;white-space:nowrap;overflow:hidden}
.vc-tinfo th{background:#dedede;font-weight:700;text-align:center}
.vc-tinfo td.sc{text-align:right}
.vc-tsec .ch th{height:6.5mm;font-size:10.5pt}
.vc-tsec td.q{font-weight:600}
.vc-tsec td.a{color:#000}
.vc-mk{display:inline-block;font-size:.68em;font-weight:700;line-height:1.3;padding:0 .7mm;margin-right:1.2mm;border:.25mm solid #000;border-radius:.8mm;vertical-align:.1em}
.vc-page.vc-key .vc-tsec td.a{font-weight:700}
.vc-sec .rt th,.vc-sec .ch th,.vc-sec td.no,.vc-tinfo th{-webkit-print-color-adjust:exact;print-color-adjust:exact}
`;
  function ensureCss() {
    if (document.getElementById('vc-paper-css')) return;
    const st = document.createElement('style');
    st.id = 'vc-paper-css';
    st.textContent = PAPER_CSS;
    document.head.appendChild(st);
  }

  /* =========================================================
     상태 (화면을 다시 그려도 그대로 남도록 모두 여기에)
     ========================================================= */
  let tab = 'test';                      // test | stu | memo | book | lib (기본: 단어 시험)
  let settings = loadSettings();
  let slots = loadSlots();
  let bookOrder = loadBookOrder();
  let books = new Map();
  let loaded = false, loadP = null, storeOk = true, loadErr = false;
  const memo = { book: '', db: null, day: '', cur: null, mode: 'day', range: '' };   // mode: day(Day 하나) | range(범위)
  const tf = { book: '', range: '', count: '50', want: '', copies: '1', type: 'ek' };   // want: 직접 입력한 문항 수 ('' = 기본값)
  let testDoc = null;
  let stuDocs = null;
  const bf = { book: '', type: 'ek', mode: 'split' };
  let bookDoc = null;
  const cache = { memo: '', test: '', stu: '', book: '' };       // 글자 맞춤까지 끝난 미리보기 HTML
  const stat = { lib: null, memo: null, test: null, stu: null, book: null };
  let ro = null, dropHooked = false;

  /* =========================================================
     DB 해석 (A: Day | B: 영어 | C: 뜻. 1행은 헤더가 있어도 없어도 됨)
     ========================================================= */
  const DAY_RE = /^\s*(day|unit|chapter|lesson)\s*[-_.]?\s*(\d+)\s*$/i;
  // 같은 단어인지 비교할 때(시험지 책): [발음], (발음) 같은 괄호 부분을 빼고 본 단어만 남김 (화면 표시는 원래 그대로)
  function coreWord(w) {
    return w.replace(/\[[^\]]*\]|\([^)]*\)|［[^］]*］|（[^）]*）/g, ' ').replace(/\s+/g, ' ').trim();
  }
  // 시험용: [발음]만 뺌 (괄호 ( )는 숙어 일부일 수 있어 그대로 둠)
  function stripPron(s) {
    return s.replace(/\[[^\]]*\]|［[^］]*］/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function cellStr(v) {
    if (v === null || v === undefined) return '';
    return String(v).trim();
  }

  // DB 형식 검사 (Day 형식 · 빈칸만 봄. B·C열은 적힌 그대로 받고, 같은 단어가 또 있어도 받음): 문제가 하나라도 있으면 errors에 담고, 호출한 쪽에서 파일 전체를 거부
  // (Day당 최소 개수는 암기장에서만 따로 검사)
  function parseRows(rows) {
    const errors = [];
    // 1행이 'Day 1' 같은 데이터면 헤더 없는 파일 → 1행부터 읽음
    const noHeader = DAY_RE.test(cellStr((rows[0] || [])[0]));
    const header = noHeader ? ['없음'] : (rows[0] || []).slice(0, 3).map(cellStr);
    let prefix = null;
    const map = new Map();

    const a2 = cellStr((rows[1] || [])[0]);
    if (!noHeader && !DAY_RE.test(a2)) {
      errors.push(`2행: 첫 데이터가 아닙니다. A2 값이 "${a2 || '(빈칸)'}"입니다. 헤더 다음 행부터 Day 데이터가 시작되어야 합니다.`);
    }

    for (let r = noHeader ? 0 : 1; r < rows.length; r++) {
      const row = rows[r] || [];
      const a = cellStr(row[0]), w = cellStr(row[1]), m = cellStr(row[2]);
      if (!a && !w && !m) continue;            // 완전히 빈 행은 무시
      const line = r + 1;
      const mt = a.match(DAY_RE);
      if (!mt) {
        errors.push(`${line}행 A열: "${a || '(빈칸)'}"은(는) Day 번호 형식이 아닙니다. (예: Day 01, Unit 3, Chapter 12)`);
        continue;
      }
      const pf = mt[1];
      if (prefix === null) prefix = pf;
      else if (pf.toLowerCase() !== prefix.toLowerCase()) {
        errors.push(`${line}행 A열: "${a}" - 앞 행의 "${prefix}"와 다른 이름이 섞여 있습니다.`);
      }
      if (!w) errors.push(`${line}행 B열: 영어 단어가 비어 있습니다.`);
      if (!m) errors.push(`${line}행 C열: 뜻이 비어 있습니다.`);
      const day = parseInt(mt[2], 10);
      if (!map.has(day)) map.set(day, []);
      map.get(day).push({ w, m, line });
    }

    const days = [...map.keys()].sort((x, y) => x - y);
    const pfx = prefix || 'Day';
    if (!days.length && !errors.length) errors.push('데이터가 없습니다. Day 데이터를 넣어 주세요.');
    return { header, prefix: pfx, map, days, errors };
  }
  function dayLabel(d) {
    return `${memo.db ? memo.db.parsed.prefix : 'Day'} ${d}`;
  }

  /* =========================================================
     섞기
     ========================================================= */
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  function sameOrder(a, b) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i].w !== b[i].w) return false;
    return true;
  }
  // 기준(ref)과 똑같은 순서가 나오면 다시 섞기
  function shuffleDistinct(arr, ref, makeFn) {
    const make = makeFn || (() => shuffle(arr));
    let r = make();
    const distinctCount = new Set(arr.map(x => x.w)).size;
    if (distinctCount < 2) return r;
    for (let t = 0; t < 50 && sameOrder(r, ref); t++) r = make();
    return r;
  }
  // A·B 번갈아 (A부터), 남는 쪽은 끝에
  function interleave(a, b) {
    const out = [];
    const n = Math.max(a.length, b.length);
    for (let i = 0; i < n; i++) {
      if (i < a.length) out.push(a[i]);
      if (i < b.length) out.push(b[i]);
    }
    return out;
  }

  /* =========================================================
     암기장 출제 (원래 엑셀 매크로와 같은 방식)
     1회차: A그룹 랜덤          2회차: 1회차를 다시 섞음
     3회차: (1회차 섞음)·(5회차 섞음) 번갈아
     4회차: (2회차 섞음)·(6회차 섞음) 번갈아
     5회차: B그룹 랜덤          6회차: 5회차를 다시 섞음
     (암기장만 만든다. 따로 시험지는 없음)
     ========================================================= */
  function buildDay(words) {
    const n = words.length;
    const na = Math.ceil(n / 2);
    const A = words.slice(0, na), B = words.slice(na);

    const s1 = shuffle(A);
    const s2 = shuffleDistinct(s1, s1);
    const s5 = shuffle(B);
    const s6 = shuffleDistinct(s5, s5);
    const s3 = interleave(shuffle(s1), shuffle(s5));
    const s4 = shuffleDistinct(s3, s3, () => interleave(shuffle(s2), shuffle(s6)));

    const memoSecs = [
      { names: ['1회차', '2회차'], cols: [s1, s2], start: 1 },
      { names: ['3회차', '4회차'], cols: [s3, s4], start: 1 },
      { names: ['5회차', '6회차'], cols: [s5, s6], start: na + 1 },
    ].filter(s => s.cols[0].length > 0);
    return { n, memo: memoSecs };
  }

  /* =========================================================
     암기장 페이지 나누기와 크기 계산
     ========================================================= */
  // 세트 나누기: 엑셀 순서대로, SET_MAX 이하로 고르게 (나머지는 앞 세트부터 1개씩)
  function splitSets(words) {
    const p = Math.ceil(words.length / SET_MAX);
    const q = Math.floor(words.length / p), r = words.length % p;
    const sets = [];
    let i = 0;
    for (let k = 0; k < p; k++) {
      const len = q + (k < r ? 1 : 0);
      sets.push(words.slice(i, i + len));
      i += len;
    }
    return sets;
  }
  // Day 전체 출제: 세트마다 독립적으로 6회차 구조 적용
  function buildDayAll(words) {
    return { n: words.length, sets: splitSets(words).map(buildDay) };
  }
  // 한 장(세트)의 줄 높이: 페이지를 위아래로 꽉 채움
  function rowHeightFor(sections) {
    const rows = sections.reduce((t, s) => t + s.cols[0].length, 0);
    const avail = PAGE_CONTENT_H - HEAD_H - sections.length * SEC_FIXED - SAFETY;
    return avail / rows;
  }

  /* =========================================================
     그리기 (공통)
     ========================================================= */
  // 양면 프린터용 빈 면 (화면에서만 안내 글자가 보임)
  function blankPage() {
    return `<div class="vc-page vc-blank"><div class="vc-blank-note vc-screen-only">빈 면 (양면 인쇄용)</div></div>`;
  }
  // 양면 프린터 사용 시, 묶음이 홀수 장이면 빈 면을 더해 다음 묶음이 새 종이에서 시작하게 함
  function padDuplex(pagesHtml) {
    if (settings.duplex && pagesHtml.length % 2 === 1) pagesHtml.push(blankPage());
    return pagesHtml.join('');
  }
  // 글자 크기에 맞춰 번호·철자 칸 너비(mm) 계산
  function textWidthMM(text, fontPt, weight) {
    const cv = textWidthMM.cv || (textWidthMM.cv = document.createElement('canvas'));
    const ctx = cv.getContext('2d');
    ctx.font = `${weight} ${fontPt}pt ${PAPER_FONT}`;
    return ctx.measureText(text).width * 25.4 / 96;
  }
  // 철자·뜻 칸 너비: 그 Day의 실제 글자 길이를 재서, 글자를 줄여야 하는 칸이 가장 적어지도록 나눔
  // (발음이 철자 쪽에 있든 뜻 쪽에 있든 자동으로 균형)
  const CELL_PAD = 2.4 + 0.5;                            // 좌우 안쪽 여백 + 선
  const CELL_ROOM = 1.2;                                 // 글자 뒤에 남길 여유(mm)
  function colWidths(fontPt, items) {
    const pad = CELL_PAD;
    const no = Math.max(5.5, textWidthMM('000', fontPt, 400) + pad, textWidthMM('번호', 8.5, 700) + 1.3);
    const half = TABLE_W / 2;
    const avail = half - no;
    const room = CELL_ROOM;
    const ws = items.map(it => textWidthMM(it.w, fontPt, 600) + pad + room);
    const ms = items.map(it => textWidthMM(it.m, fontPt, 400) + pad + room);
    const word = splitWidth(avail, ws, ms);
    return { no, word, meaning: avail - word };
  }
  // 왼쪽 칸(ws)·오른쪽 칸(ms)에 필요한 너비 목록으로, 글자를 줄여야 하는 칸이 가장 적어지는 왼쪽 칸 너비
  function splitWidth(avail, ws, ms) {
    const lo = avail * WORD_MIN_RATIO, hi = avail * WORD_MAX_RATIO, step = 0.25;
    // 후보 너비마다 [넘치는 칸 수, 넘치는 정도 합] 계산
    const cands = [];
    for (let word = lo; word <= hi + 1e-9; word += step) {
      const mean = avail - word;
      let cnt = 0, exc = 0;
      for (const w of ws) if (w > word) { cnt++; exc += w / word - 1; }
      for (const m of ms) if (m > mean) { cnt++; exc += m / mean - 1; }
      cands.push({ word, cnt, exc });
    }
    const best = Math.min(...cands.map(c => c.cnt));
    let pool = cands.filter(c => c.cnt === best);
    const bestExc = Math.min(...pool.map(c => c.exc));
    pool = pool.filter(c => c.exc <= bestExc + 1e-6);
    // 같은 조건이면 그 범위의 가운데 → 두 칸에 여유를 고르게
    return (pool[0].word + pool[pool.length - 1].word) / 2;
  }
  // 단어 시험 양식(단어 시험·학생별 출제·시험지 책)의 칸 너비 — 단어장 전체 단어 + 유형 기준이라
  // 같은 단어장·유형이면 학생·회차·페이지가 달라도 양식이 똑같다.
  //   정답지: 문제·답 글자 길이를 함께 재서 암기장과 같은 방식으로 고르게 나눔
  //   시험지: 가장 긴 문제 + 여유만 문제 칸, 나머지는 학생이 답을 쓰는 칸 (비율 범위 안에서)
  const twCache = new Map();
  function testWidths(book, type) {
    const key = `${book.name}|${book.savedAt}|${type}`;
    if (twCache.has(key)) return twCache.get(key);
    const pt = TEST_FONT_PT, no = TEST_COL_NO;
    const avail = TABLE_W / 2 - no;
    const en = [], kr = [];
    for (const [, ws] of book.days) for (const it of ws) { en.push(stripPron(it.w)); kr.push(stripPron(it.m)); }
    const qs = type === 'ek' ? en : type === 'ke' ? kr : en.concat(kr);
    const as = type === 'ek' ? kr : type === 'ke' ? en : en.concat(kr);
    const need = (list, weight) => list.map(s => textWidthMM(s, pt, weight) + CELL_PAD + CELL_ROOM);
    const qNeed = need(qs, 600);
    // 정답지
    const kq = splitWidth(avail, qNeed, need(as, 700));
    // 시험지
    const longest = qNeed.reduce((m, v) => Math.max(m, v), 0) + TEST_Q_ROOM;
    const tq = Math.min(avail * TEST_Q_MAX, Math.max(avail * TEST_Q_MIN, longest));
    const r = { test: { no, q: tq, a: avail - tq }, key: { no, q: kq, a: avail - kq } };
    twCache.set(key, r);
    return r;
  }
  function sectionHTML(s, showMeaning, rowH, fontPt, cw) {
    const len = s.cols[0].length;
    const cols = `<col style="width:${cw.no.toFixed(2)}mm"><col style="width:${cw.word.toFixed(2)}mm"><col style="width:${cw.meaning.toFixed(2)}mm">`;
    const cell = t => `<div class="c">${t}</div>`;
    let h = `<div class="vc-sec"><table style="--rh:${rowH.toFixed(3)}mm;--fs:${fontPt.toFixed(2)}pt">
      <colgroup>${cols}${cols}</colgroup>
      <tr class="rt"><th colspan="3">${s.names[0]}</th><th colspan="3" class="mid">${s.names[1]}</th></tr>
      <tr class="ch"><th class="no">번호</th><th>단어</th><th>뜻</th><th class="no mid">번호</th><th>단어</th><th>뜻</th></tr>`;
    for (let i = 0; i < len; i++) {
      const L = s.cols[0][i], R = s.cols[1][i];
      const no = s.start + i;
      h += `<tr class="d">
        <td class="no">${cell(no)}</td><td class="w fit">${cell(esc(L.w))}</td><td class="fit">${cell(showMeaning ? esc(L.m) : '')}</td>
        <td class="no mid">${cell(no)}</td><td class="w fit">${cell(esc(R.w))}</td><td class="fit">${cell(showMeaning ? esc(R.m) : '')}</td></tr>`;
    }
    return h + `</table></div>`;
  }
  function dayPagesHTML(dayNum, built) {
    // 같은 Day 안에서는 가장 많은 세트 기준으로 줄 높이와 글자 크기를 통일
    const rowH = Math.min(...built.sets.map(b => rowHeightFor(b.memo)));
    const fontPt = Math.min(FONT_MAX_PT, rowH * FONT_RATIO * 2.835);
    const cw = colWidths(fontPt, built.sets.flatMap(b => b.memo[1].cols[0]));
    const total = built.sets.length;
    let html = '';
    const page = (sections, label, showMeaning, idx) => {
      const part = total > 1 ? ` <span class="part">(${idx + 1}/${total})</span>` : '';
      // 암기장은 외우라고 주는 것이라 빈 면 없이 계속 이어짐 (양면이면 앞뒤로 이어 찍힘)
      html += `<div class="vc-page">
        <div class="vc-ph"><div class="lab">${esc(label)}</div><div class="ttl">${esc(memo.db.name)}</div><div class="day">${esc(dayLabel(dayNum))}${part}</div></div>
        ${sections.map(s => sectionHTML(s, showMeaning, rowH, fontPt, cw)).join('')}
      </div>`;
    };
    // 세트별 암기장만 차례로 (단어가 쪼개지면 Day 1 (1/2), Day 1 (2/2) …)
    built.sets.forEach((b, idx) => page(b.memo, settings.memo, true, idx));
    return html;
  }
  // 칸을 넘치는 글자만 처리 (줄 높이는 고정, 표는 절대 밀리지 않음)
  // 1단계: 한 줄 유지하며 75%까지 축소 → 2단계: 같은 높이 안에서 두 줄로 나누고 필요한 만큼 축소
  // 칸 안 글자가 실제로 몇 줄로 그려졌는지 (칸 높이는 고정이라 scrollHeight로는 알 수 없음)
  function lineCount(el) {
    const r = document.createRange();
    r.selectNodeContents(el);
    const tops = new Set([...r.getClientRects()].filter(x => x.width > 0).map(x => Math.round(x.top)));
    return tops.size;
  }
  function fitCells(root) {
    const over = el => el.scrollWidth > el.clientWidth + 0.5 || el.scrollHeight > el.clientHeight + 0.5;
    root.querySelectorAll('td.fit > .c').forEach(c => {
      c.classList.remove('two');
      c.style.fontSize = '';
      if (!c.textContent || !over(c)) return;
      const base = parseFloat(getComputedStyle(c).fontSize);
      let scale = 1;
      while (over(c) && scale > 0.76) {
        scale -= 0.05;
        c.style.fontSize = (base * scale) + 'px';
      }
      if (!over(c)) return;
      c.classList.add('two');
      const lineH = parseFloat(getComputedStyle(c).lineHeight);
      scale = Math.min(0.75, (lineH / 1.12) / base);
      c.style.fontSize = (base * scale) + 'px';
      while (over(c) && scale > 0.4) {
        scale -= 0.03;
        c.style.fontSize = (base * scale) + 'px';
      }
      // 줄어든 글자가 실제로 한 줄에 들어가면 두 줄 모드를 풀어 칸 가운데에 (위쪽 절반에 붙지 않게)
      if (lineCount(c) <= 1) {
        c.classList.remove('two');
        if (over(c)) c.classList.add('two');      // 혹시 한 줄로 되돌려 넘치면 두 줄 모드 유지
      }
    });
    root.querySelectorAll('.vc-ph .ttl').forEach(t => {
      t.style.fontSize = '';
      const base = parseFloat(getComputedStyle(t).fontSize);
      let scale = 1;
      while (t.scrollWidth > t.clientWidth + 0.5 && scale > 0.4) {
        scale -= 0.05;
        t.style.fontSize = (base * scale) + 'px';
      }
    });
  }
  // 화면 밖 상자에서 글자 맞춤을 끝낸 HTML (전체 Day 인쇄처럼 미리보기에 없는 종이용)
  function fitHtml(html) {
    const box = document.createElement('div');
    box.setAttribute('aria-hidden', 'true');
    box.style.cssText = 'position:fixed;left:-10000px;top:0;width:210mm;visibility:hidden;pointer-events:none';
    box.innerHTML = html;
    document.body.appendChild(box);
    fitCells(box);
    const out = box.innerHTML;
    box.remove();
    return out;
  }

  /* =========================================================
     설정 / 저장소 (이 기기에만)
     ========================================================= */
  function loadSettings() {
    try {
      const s = JSON.parse(localStorage.getItem(LS_SET) || 'null');
      if (s) return Object.assign({}, DEFAULT_SETTINGS, s);
    } catch (e) {}
    return Object.assign({}, DEFAULT_SETTINGS);
  }
  function saveSettings() {
    try { localStorage.setItem(LS_SET, JSON.stringify(settings)); } catch (e) {}
  }
  function loadSlots() {
    try {
      const s = JSON.parse(localStorage.getItem(LS_SLOTS) || 'null');
      if (Array.isArray(s)) return s;
    } catch (e) {}
    return [];
  }
  function saveSlots() {
    try { localStorage.setItem(LS_SLOTS, JSON.stringify(slots)); } catch (e) {}
  }
  function loadBookOrder() {
    try {
      const s = JSON.parse(localStorage.getItem(LS_ORDER) || 'null');
      if (Array.isArray(s)) return s.map(String);
    } catch (e) {}
    return [];
  }
  function saveBookOrder() {
    try { localStorage.setItem(LS_ORDER, JSON.stringify(bookOrder)); } catch (e) {}
    Store.put('meta', { id: ORDER_ID, kind: 'vocaorder', names: bookOrder, updatedAt: new Date().toISOString() });   // 모든 기기에 같은 순서
  }

  // 단어장 저장소 (IndexedDB, 실패하면 이번 창에서만 유지)
  const store = {
    db: null,
    ok: false,
    open() {
      return new Promise(res => {
        try {
          const r = indexedDB.open(IDB_NAME, 1);
          r.onupgradeneeded = () => r.result.createObjectStore('books', { keyPath: 'name' });
          r.onsuccess = () => { this.db = r.result; this.ok = true; res(true); };
          r.onerror = () => res(false);
        } catch (e) { res(false); }
      });
    },
    tx(mode, fn) {
      return new Promise((res, rej) => {
        if (!this.ok) return res(null);
        const t = this.db.transaction('books', mode);
        const req = fn(t.objectStore('books'));
        t.oncomplete = () => res(req ? req.result : null);
        t.onerror = () => rej(t.error);
      });
    },
    all() { return this.tx('readonly', s => s.getAll()); },
    put(book) { return this.tx('readwrite', s => s.put(book)); },
    del(name) { return this.tx('readwrite', s => s.delete(name)); },
  };
  function bookFromParsed(name, fileName, sheetName, parsed) {
    const days = parsed.days.map(d => [d, parsed.map.get(d).map(it => ({ w: it.w, m: it.m }))]);
    const total = days.reduce((t, [, ws]) => t + ws.length, 0);
    return { name, fileName, sheetName, prefix: parsed.prefix, header: parsed.header, days, total, savedAt: new Date().toISOString() };
  }
  function bookMap(book) {
    if (!book._map) book._map = new Map(book.days);
    return book._map;
  }
  function bookRangeText(book) {
    const ds = book.days.map(x => x[0]);
    return ds.length ? `${book.prefix} ${ds[0]} ~ ${book.prefix} ${ds[ds.length - 1]}` : '';
  }
  // Day 하나당 단어 수: 모두 같으면 "20", 다르면 "18~22"
  function perDayText(counts) {
    if (!counts.length) return '';
    const lo = Math.min(...counts), hi = Math.max(...counts);
    return lo === hi ? `${lo}` : `${lo}~${hi}`;
  }
  function bookPerDay(book) { return perDayText(book.days.map(x => x[1].length)); }
  // 단어장 순서: 단어장 탭에서 끌어서 정한 순서. 순서에 없는 단어장(새로 등록 등)은 맨 뒤에 이름순
  function sortedBooks() {
    const pos = new Map(curOrder().map((n, i) => [n, i]));
    return [...books.values()].sort((a, b) => {
      const pa = pos.has(a.name) ? pos.get(a.name) : Infinity, pb = pos.has(b.name) ? pos.get(b.name) : Infinity;
      return pa !== pb ? pa - pb : a.name.localeCompare(b.name, 'ko');
    });
  }
  function loadBooks() {
    if (loadP) return loadP;
    loadP = (async () => {
      storeOk = await store.open();
      let list = [];
      if (storeOk) { try { list = (await store.all()) || []; } catch (e) { list = []; loadErr = true; } }
      books = new Map(list.map(b => [b.name, b]));
      loaded = true;
    })();
    return loadP;
  }

  /* =========================================================
     단어장 서버 동기화 (2026-12-29)
     · 서버 표 mg77_files 를 변형 문제와 같이 씀 (area 'rec', id = 'V|' + 단어장 이름, 내용 = json 을 gzip) — sync.js 는 'V|' 를 건너뜀
     · 서버가 원본, 기기는 사본. Store 가 서버 변경을 받을 때마다 Sync.onPull → Vocas.onPull 이 부름 (어느 화면이든)
         한쪽에만 있음 → 올리거나 받음 / 둘 다 있고 내용 다름 → 나중에 등록한 쪽
         이 기기에서 처음 맞출 때만: 내용이 다르면 이 기기 것을 '이름 (2)' 로 남기고 서버 것을 받음, 서버에서 지운 것도 이 기기 것을 남김
     · 지움 → 모든 기기에서 지움 (서버 휴지통 30일). 못 보낸 지움은 LS_DEL 에 두고 다음에 다시
     · 순서 → 동기화 저장(meta 'VOCA_ORDER')
     ========================================================= */
  const ORDER_ID = 'VOCA_ORDER';
  const vs = { srv: new Map(), since: null, listed: false, p: null, again: false, t: null, err: '', at: 0, gen: 0, meta: loadSyncMeta() };
  const hashes = new WeakMap();
  const rid = (name) => 'V|' + name;
  const tOf = (s) => { const t = Date.parse(s || ''); return isNaN(t) ? 0 : t; };

  // { done: 처음 맞추기를 끝냄, sent: { 이름: 서버와 같다고 확인한 내용 지문 } }
  function loadSyncMeta() {
    try {
      const o = JSON.parse(localStorage.getItem(LS_SYNC) || 'null');
      if (o && o.sent) return { done: !!o.done, sent: o.sent };
    } catch (e) {}
    return { done: false, sent: {} };
  }
  function saveSyncMeta() { try { localStorage.setItem(LS_SYNC, JSON.stringify(vs.meta)); } catch (e) {} }
  function loadDels() { try { return JSON.parse(localStorage.getItem(LS_DEL) || '{}') || {}; } catch (e) { return {}; } }
  function setDel(name, at) {
    const d = loadDels();
    if (at) d[name] = at; else delete d[name];
    try { if (Object.keys(d).length) localStorage.setItem(LS_DEL, JSON.stringify(d)); else localStorage.removeItem(LS_DEL); } catch (e) {}
  }
  // 내용 지문: 단어 내용만 비교 (등록일·파일 이름, 화면용 _map 은 뺌)
  function bookHash(b) {
    let h = hashes.get(b);
    if (!h) {
      const s = JSON.stringify([b.prefix, b.days]);
      h = Sync.fnv(s, 2166136261).toString(36) + '.' + Sync.fnv(s, 3141592653).toString(36) + '.' + s.length.toString(36);
      hashes.set(b, h);
    }
    return h;
  }
  // 등록·지움 시각: 기기끼리 시계가 조금 달라도 지금 알고 있는 것보다는 늘 나중
  function stampFor(name) {
    const row = vs.srv.get(rid(name)), b = books.get(name);
    return new Date(Math.max(Date.now(), row ? tOf(row.at) + 1 : 0, b ? tOf(b.savedAt) + 1 : 0)).toISOString();
  }
  function unsentNames() { return [...books.values()].filter(b => vs.meta.sent[b.name] !== bookHash(b)).map(b => b.name); }
  // 내용이 바뀌거나 지워진 단어장으로 만든 출제는 비움 (등록·삭제 때와 같음)
  function dropDocs(name) {
    if (memo.book === name) { if (!books.has(name)) memo.book = ''; clearMemo(); }
    if (testDoc && testDoc.book === name) resetTest();
    if (bookDoc && bookDoc.book === name) resetBook();
    if (stuDocs && stuDocs.some(d => d.test.book === name)) { stuDocs = null; cache.stu = ''; }
  }
  function syncSoon(ms) { clearTimeout(vs.t); vs.t = setTimeout(() => syncRun(), ms == null ? 200 : ms); }
  function syncRun() {
    if (vs.p) { vs.again = true; return vs.p; }
    if (!Auth.key()) return Promise.resolve();
    clearTimeout(vs.t);
    const gen = vs.gen;
    const p = (async () => {
      let changed = false;
      try {
        vs.err = '';
        for (let i = 0; i < 5; i++) {
          vs.again = false;
          if (await syncOnce(gen)) changed = true;
          if (!vs.again || gen !== vs.gen) break;
        }
        if (gen === vs.gen) vs.at = Date.now();
      } catch (e) {
        if (gen === vs.gen) {
          vs.err = (e && e.message) || '알 수 없는 오류';
          if (Auth.key() && vs.err !== '인증 오류') syncSoon(60000);     // 1분 뒤 다시
          changed = true;
        }
      }
      if (gen !== vs.gen) return;                                        // 그 사이 로그아웃함
      vs.p = null;
      paintSync();
      if (changed && App.page === 'vocas') {
        if (App.isEditingMain() || $('#main .dragging')) App._needRender = true;
        else App.render();
      }
    })();
    if (gen === vs.gen) vs.p = p;
    paintSync();
    return p;
  }
  // 한 번 맞추기 → 이 기기의 단어장이 바뀌었으면 true
  async function syncOnce(gen) {
    const gone = () => gen !== vs.gen;
    await loadBooks();
    if (gone()) return false;
    if (loadErr) throw new Error('이 PC의 단어장 저장소를 읽지 못했습니다');
    vs.meta = loadSyncMeta();
    syncOrder();
    // 1) 서버 목록 (처음엔 전부, 그 뒤로는 바뀐 것만 — 10초 겹쳐서)
    const ls = await Sync.call('mg77_files_list', { p_since: vs.since ? new Date(tOf(vs.since) - 10000).toISOString() : null });
    if (gone()) return false;
    if (!ls.ok) throw new Error('서버 목록을 받지 못했습니다');
    (ls.rows || []).forEach(r => { if (String(r.id).startsWith('V|')) vs.srv.set(r.id, r); });
    vs.since = ls.now || vs.since; vs.listed = true;
    let changed = false;
    const first = !vs.meta.done, sent = vs.meta.sent;
    // 2) 이 기기에서 지운 것 → 서버로
    const dels = loadDels();
    for (const name of Object.keys(dels)) {
      const L = books.get(name);
      if (L && tOf(L.savedAt) > tOf(dels[name])) { setDel(name, null); continue; }      // 지운 뒤 다시 등록함
      const row = vs.srv.get(rid(name));
      if (row && !row.x) {
        const res = await Sync.call('mg77_files_del', { p_ids: [rid(name)], p_at: dels[name] });
        if (gone()) return changed;
        if (!res.ok) throw new Error('서버에서 지우지 못했습니다');
        if (res.n) vs.srv.set(row.id, Object.assign({}, row, { x: true, at: dels[name], h: '' }));
      }
      if (loadDels()[name] === dels[name]) setDel(name, null);
    }
    // 3) 비교
    const down = [], up = [], rm = [], copies = [];
    const pend = loadDels();
    vs.srv.forEach(row => {
      const name = row.id.slice(2), L = books.get(name);
      if (pend[name]) return;
      if (row.x) {
        if (L) { if (first || !sent[name] || tOf(L.savedAt) > tOf(row.at)) up.push(name); else rm.push({ name, h: bookHash(L) }); }
        return;
      }
      if (!L) { down.push({ row, name, h: null }); return; }
      const h = bookHash(L);
      if (h === row.h) { sent[name] = h; return; }
      if (first) { copies.push(L); down.push({ row, name, h }); }
      else if (tOf(L.savedAt) > tOf(row.at)) up.push(name);
      else down.push({ row, name, h });
    });
    books.forEach((b, name) => { if (!vs.srv.has(rid(name)) && !pend[name]) up.push(name); });
    // 4) 처음 맞출 때 이름은 같은데 내용이 다른 것 → 이 기기 것을 '이름 (2)' 로 남김
    const kept = [];
    for (const L of copies) {
      const h = bookHash(L);
      for (let i = 2; ; i++) {
        const nm = `${L.name} (${i})`, b = books.get(nm), row = vs.srv.get(rid(nm));
        if ((b && bookHash(b) === h) || (!b && row && !row.x && row.h === h)) break;     // 같은 내용이 이미 있음
        if (b || (row && !row.x)) continue;
        const nb = cleanBook(L, nm);
        await store.put(nb);
        if (gone()) return changed;
        books.set(nm, nb); up.push(nm); kept.push(nm); changed = true;
        break;
      }
    }
    if (kept.length) {
      setStatus('lib', `이름은 같은데 내용이 다른 단어장이 있어, 이 PC에 있던 것을 “${kept.join('”, “')}”(으)로 남겼습니다. 필요 없으면 삭제하세요.`);
      toast(`내용이 다른 같은 이름 단어장 ${kept.length}개를 “(2)”로 남겼어요`);
    }
    // 5) 서버에서 지운 것 → 이 기기에서도
    for (const { name, h } of rm) {
      const cur = books.get(name);
      if (!cur || bookHash(cur) !== h) continue;
      await store.del(name);
      if (gone()) return changed;
      books.delete(name); delete sent[name]; dropDocs(name); changed = true;
    }
    // 6) 받기
    for (let i = 0; i < down.length; i += 20) {
      const part = down.slice(i, i + 20);
      const res = await Sync.call('mg77_files_get', { p_ids: part.map(d => d.row.id) });
      if (gone()) return changed;
      if (!res.ok) throw new Error('서버에서 받지 못했습니다');
      const got = new Map((res.rows || []).map(r => [r.id, r]));
      for (const d of part) {
        const g = got.get(d.row.id);
        if (!g) continue;                                                // 그 사이 지워짐 → 다음 목록에서
        let rec = null;
        try { rec = JSON.parse(new TextDecoder('utf-8').decode(await Sync.open(g))); } catch (e) { rec = null; }
        if (gone()) return changed;
        if (!rec || rec.name !== d.name || !Array.isArray(rec.days)) throw new Error(`“${d.name}” 단어장을 읽지 못했습니다`);
        const cur = books.get(d.name);
        if ((cur ? bookHash(cur) : null) !== d.h || loadDels()[d.name]) { vs.again = true; continue; }    // 그 사이 이 기기에서 바뀜
        const nb = cleanBook(rec, d.name);
        await store.put(nb);
        if (gone()) return changed;
        books.set(d.name, nb); sent[d.name] = bookHash(nb); dropDocs(d.name); changed = true;
        vs.srv.set(d.row.id, Object.assign({}, vs.srv.get(d.row.id) || d.row, { h: g.h, at: g.at, x: false }));
      }
      saveSyncMeta();
    }
    // 7) 올리기
    let nUp = 0;
    for (const name of up) {
      const b = books.get(name);
      if (!b) continue;
      const h = bookHash(b), json = new TextEncoder().encode(JSON.stringify(cleanBook(b, name)));
      let data = json, enc = 'raw';
      if (Sync.canZ()) { data = await Sync.pipe(json, new CompressionStream('gzip')); enc = 'gz'; }
      const res = await Sync.call('mg77_files_put', { p_id: rid(name), p_area: 'rec', p_mat: '', p_name: `단어장 — ${name}`, p_kind: '#voca',
        p_at: b.savedAt, p_h: h, p_n: json.length, p_enc: enc, p_b64: Sync.b64(data), p_force: false });
      if (gone()) return changed;
      if (!res.ok) {
        if (res.reason === 'newer') { vs.again = true; continue; }        // 서버 쪽이 더 나중 → 한 번 더 비교해서 받음
        throw new Error(`서버에 올리지 못했습니다 (${res.reason || '알 수 없음'})`);
      }
      vs.srv.set(rid(name), { id: rid(name), a: 'rec', at: b.savedAt, h, x: false });
      sent[name] = h; saveSyncMeta(); nUp++;
    }
    Object.keys(sent).forEach(n => { if (!books.has(n)) delete sent[n]; });
    if (!vs.again) vs.meta.done = true;
    saveSyncMeta();
    if (first && nUp) toast(`이 PC의 단어장 ${nUp}개를 서버에 올렸어요. 이제 다른 PC에서도 보여요.`);
    return changed;
  }
  function cleanBook(b, name) {
    return { name, fileName: b.fileName, sheetName: b.sheetName, prefix: b.prefix, header: b.header, days: b.days, total: b.total, savedAt: b.savedAt };
  }
  // 순서: 서버에 있으면 서버 것, 없으면 이 기기에서 정해 둔 순서를 올림
  function syncOrder() {
    if (Store.firstPullDone && bookOrder.length && !Store.get('meta', ORDER_ID)) saveBookOrder();
  }
  function curOrder() {
    const r = Store.get('meta', ORDER_ID);
    return r && Array.isArray(r.names) ? r.names : bookOrder;
  }
  function syncHtml() {
    let s;
    if (vs.err) s = `<button type="button" class="x7-sst bad x7-retry" data-act="lib-sync" title="누르면 다시 해요">⚠ 서버 동기화 실패 — ${esc(vs.err)} (다시)</button>`;
    else if (vs.p || !vs.at) s = '<span class="x7-sst soft">↻ 서버와 맞추는 중…</span>';
    else { const t = new Date(vs.at); s = `<span class="x7-sst ok" title="단어장은 서버에 저장되어 모든 PC에서 자동으로 같아져요">✓ 서버 동기화됨 ${pad(t.getHours())}:${pad(t.getMinutes())}</span>`; }
    return s + ' <button type="button" class="btn sm ghost" data-act="lib-trash" title="지우거나 바뀐 단어장·변형 문제 자료 · 30일 보관 · 되살리기">휴지통</button>';
  }
  function paintSync() { const el = $('#main [data-vc-sync]'); if (el) el.innerHTML = syncHtml(); }

  /* =========================================================
     엑셀 라이브러리 (등록할 때만 불러옴)
     ========================================================= */
  let xlsxP = null;
  function loadXlsx() {
    if (typeof XLSX !== 'undefined') return Promise.resolve();
    if (!xlsxP) xlsxP = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = XLSX_SRC;
      s.onload = () => (typeof XLSX !== 'undefined' ? res() : rej(new Error('no XLSX')));
      s.onerror = () => { xlsxP = null; s.remove(); rej(new Error('load fail')); };
      document.head.appendChild(s);
    });
    return xlsxP;
  }

  /* =========================================================
     단어장 등록 / 삭제
     ========================================================= */
  function rowsFromWorkbook(wb) {
    const name = wb.SheetNames.includes('DB') ? 'DB' : wb.SheetNames[0];
    const ws = wb.Sheets[name];
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '', blankrows: true });
    return { sheetName: name, rows: rows.map(r => [cellStr(r[0]), cellStr(r[1]), cellStr(r[2])]) };
  }
  function readAsBuffer(file) {
    return new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = e => res(e.target.result);
      fr.onerror = () => rej(fr.error);
      fr.readAsArrayBuffer(file);
    });
  }
  async function registerFiles(files) {
    if (!files.length) return;
    try { await loadXlsx(); }
    catch (e) { alertDlg('단어장 등록', '엑셀 해석 라이브러리(xlsx.js)를 불러오지 못했습니다.\n파일이 함께 올라가 있는지 확인하세요.'); return; }
    await loadBooks();
    const fails = [];
    let added = 0;
    for (const file of files) {
      const name = file.name.replace(/\.[^.]+$/, '');
      try {
        const wb = XLSX.read(new Uint8Array(await readAsBuffer(file)), { type: 'array' });
        const { sheetName, rows } = rowsFromWorkbook(wb);
        const parsed = parseRows(rows);
        if (parsed.errors.length) {
          fails.push({ file: file.name, errors: parsed.errors });
          continue;
        }
        if (books.has(name) && !await confirmDlg(`“${name}” 단어장이 이미 있습니다. 덮어쓸까요?\n(이 단어장을 쓰는 학생 목록은 그대로 연결됩니다)`, '덮어쓰기')) continue;
        const book = bookFromParsed(name, file.name, sheetName, parsed);
        book.savedAt = stampFor(name);
        await store.put(book);
        books.set(name, book);
        setDel(name, null);
        if (memo.book === name) clearMemo();        // 내용이 바뀐 단어장으로 만든 출제는 비움
        if (testDoc && testDoc.book === name) resetTest();
        if (bookDoc && bookDoc.book === name) resetBook();
        if (stuDocs && stuDocs.some(d => d.test.book === name)) { stuDocs = null; cache.stu = ''; }
        added++;
      } catch (err) {
        fails.push({ file: file.name, errors: ['엑셀 파일을 읽지 못했습니다: ' + err.message] });
      }
    }
    if (added) { syncSoon(); setStatus('lib', `단어장 ${added}개를 등록했습니다.`); toast(`단어장 ${added}개를 등록했습니다`); }
    rerender();
    if (fails.length) {
      const errs = fails.length === 1 ? fails[0].errors : fails.flatMap(f => f.errors.map(e => `[${f.file}] ${e}`));
      showErrorBox('단어장을 등록하지 못했습니다', fails.map(f => f.file).join(', '), '아래 내용을 엑셀에서 고친 뒤 다시 등록하세요.', errs);
    }
  }
  async function deleteBook(name) {
    if (!await confirmDlg(`“${name}” 단어장을 삭제할까요?\n모든 PC에서 지워지고, 휴지통에 30일 동안 보관됩니다.`, '삭제', true)) return;
    setDel(name, stampFor(name));
    try { await store.del(name); } catch (e) {}
    books.delete(name);
    syncSoon();
    if (curOrder().includes(name)) { bookOrder = curOrder().filter(n => n !== name); saveBookOrder(); }
    if (memo.book === name) { memo.book = ''; clearMemo(); }
    if (testDoc && testDoc.book === name) resetTest();
    if (bookDoc && bookDoc.book === name) resetBook();
    if (stuDocs && stuDocs.some(d => d.test.book === name)) { stuDocs = null; cache.stu = ''; }
    toast('단어장을 삭제했습니다');
    rerender();
  }
  function showErrorBox(title, sub, help, errors) {
    const shown = errors.slice(0, MAX_ERR_SHOW);
    const head = `${sub ? sub + ' · ' : ''}오류 ${errors.length}건`;
    Modal.open({
      title, size: 'lg', autofocus: false,
      body: `<div class="vc-err"><p class="vc-err-file">${esc(head)}</p><p class="vc-err-help">${esc(help)}</p>
        <ol class="vc-err-list">${shown.map(e => `<li>${esc(e)}</li>`).join('')}${errors.length > shown.length ? `<li>…외 ${errors.length - shown.length}건 (복사하면 전체가 복사됩니다)</li>` : ''}</ol></div>`,
      buttons: [
        { text: '오류 내용 복사', async onClick() {
          const text = head + '\n' + errors.join('\n');
          try { await navigator.clipboard.writeText(text); }
          catch (e) {
            const ta = document.createElement('textarea');
            ta.value = text; document.body.appendChild(ta); ta.select();
            document.execCommand('copy'); ta.remove();
          }
          toast('오류 내용을 복사했습니다');
          return false;
        } },
        { text: '닫기', cls: 'primary', primary: true },
      ],
    });
  }
  function setStatus(k, text, bad) {
    stat[k] = text ? { text, bad: !!bad } : null;
    const el = $('#main [data-vc-status]');
    if (el && tab === k) { el.textContent = text || ''; el.classList.toggle('bad', !!bad); }
  }

  /* =========================================================
     암기장
     ========================================================= */
  function selectMemoBook(name) {
    memo.book = name;
    const book = books.get(name);
    if (!book) { clearMemo(); return; }
    const map = bookMap(book);
    const days = book.days.map(x => x[0]);
    // 암기장 규칙: Day당 최소 20개 (하나라도 모자라면 단어장 전체 사용 불가)
    const errors = days.filter(d => map.get(d).length < MIN_WORDS)
      .map(d => `${book.prefix} ${d}: 단어가 ${map.get(d).length}개입니다. Day당 최소 ${MIN_WORDS}개가 필요합니다.`);
    if (errors.length) {
      memo.book = '';
      clearMemo();
      showErrorBox('이 단어장으로는 암기장을 만들 수 없습니다', book.fileName, '암기장은 Day당 최소 20개가 필요합니다. (단어 시험 출제에는 그대로 쓸 수 있습니다)', errors);
      setStatus('memo', 'Day당 단어 수가 모자라 이 단어장은 암기장에 쓸 수 없습니다.', true);
      return;
    }
    memo.db = { name: book.name, fileName: book.fileName, sheetName: book.sheetName, parsed: { header: book.header, prefix: book.prefix, map, days, errors: [] } };
    memo.day = days.length ? String(days[0]) : '';
    memo.cur = null; cache.memo = '';
    setStatus('memo', '단어장을 골랐습니다.');
  }
  function clearMemo() {
    memo.db = null; memo.day = ''; memo.cur = null; cache.memo = '';
  }
  function memoInfoHtml() {
    const db = memo.db;
    if (!db) return '';
    const p = db.parsed;
    const total = p.days.reduce((t, d) => t + p.map.get(d).length, 0);
    const hdr = p.header.map(h => h || '(빈칸)').join(' | ');
    return `<div class="vc-info">
      <div class="row"><span>파일</span><span>${esc(db.fileName)}${db.sheetName ? ' · ' + esc(db.sheetName) + ' 시트' : ''}</span></div>
      <div class="row"><span>읽은 1행(헤더)</span><span class="ok">${esc(hdr)}</span></div>
      <div class="row"><span>전체 범위</span><span>${esc(dayLabel(p.days[0]))} ~ ${esc(dayLabel(p.days[p.days.length - 1]))}</span></div>
      <div class="row"><span>Day 수 / 단어 수</span><span>${p.days.length}개 / ${total}개</span></div>
      <div class="row"><span>Day당 단어 수</span><span>${esc(perDayText(p.days.map(d => p.map.get(d).length)))}개</span></div></div>`;
  }
  // 출제: Day 하나 또는 범위(예: 1-3, 5, 8). memo.cur = { days, label, list: [{ day, built }] }
  function makeCurrent() {
    if (!memo.db) return;
    const map = memo.db.parsed.map;
    if (memo.mode === 'range') {
      const book = books.get(memo.db.name);
      const { days, errors } = book ? parseRange(memo.range, book) : { days: [], errors: ['단어장을 찾을 수 없습니다.'] };
      if (errors.length) {
        showErrorBox('암기장을 출제하지 못했습니다', memo.db.fileName, '범위를 확인하세요. (예: 1-3, 5, 8)', errors);
        setStatus('memo', '범위를 확인하세요.', true);
        return;
      }
      memo.cur = { days, label: rangeLabel(days, memo.db.parsed.prefix), list: days.map(d => ({ day: d, built: buildDayAll(map.get(d)) })) };
      cache.memo = '';
      const n = days.reduce((t, d) => t + map.get(d).length, 0);
      setStatus('memo', `${memo.cur.label} 출제 완료 (${days.length}개 Day, 단어 ${n}개)`);
      rerender();
      return;
    }
    const d = parseInt(memo.day, 10);
    const words = map.get(d);
    if (!words) { setStatus('memo', '선택한 Day를 찾을 수 없습니다.', true); return; }
    memo.cur = { days: [d], label: dayLabel(d), list: [{ day: d, built: buildDayAll(words) }] };
    cache.memo = '';
    const sets = memo.cur.list[0].built.sets.length;
    setStatus('memo', `${dayLabel(d)} 출제 완료 (${words.length}개${sets > 1 ? `, ${sets}세트` : ''})`);
    rerender();
  }
  function resetMemo() {
    memo.cur = null; cache.memo = '';
    setStatus('memo', '초기화했습니다.');
    rerender();
  }
  function printMemoAll() {
    const p = memo.db.parsed;
    const html = fitHtml(p.days.map(d => dayPagesHTML(d, buildDayAll(p.map.get(d)))).join(''));
    printPaper(html, `${memo.db.name}_전체`);
  }

  /* =========================================================
     단어 시험: 범위 해석과 문항 뽑기
     ========================================================= */
  // "3-7, 10", "3~7", "Day 3-7" 등 → Day 번호 목록
  function parseRange(text, book) {
    const errors = [];
    const map = bookMap(book);
    const t = String(text || '').replace(/[A-Za-z가-힣]/g, ' ').trim();
    if (!t) { return { days: [], errors: ['범위를 입력하세요. (예: 3-7, 10)'] }; }
    const set = new Set();
    for (const tok of t.split(/[,，]/)) {
      if (!tok.trim()) continue;
      const m = tok.match(/^\s*(\d+)\s*(?:[-~–]\s*(\d+))?\s*$/);
      if (!m) { errors.push(`범위 "${tok.trim()}"을(를) 이해할 수 없습니다. (예: 3-7, 10)`); continue; }
      let a = parseInt(m[1], 10), b = m[2] ? parseInt(m[2], 10) : a;
      if (b < a) [a, b] = [b, a];
      for (let d = a; d <= b; d++) {
        if (map.has(d)) set.add(d);
        else errors.push(`${book.prefix} ${d}은(는) 이 단어장에 없습니다. (${bookRangeText(book)})`);
      }
    }
    const days = [...set].sort((x, y) => x - y);
    if (!days.length && !errors.length) errors.push('범위를 입력하세요. (예: 3-7, 10)');
    return { days, errors };
  }
  // 범위 표시: 연속된 Day는 묶어서 "Day 3~7, 10"
  function rangeLabel(days, prefix) {
    const parts = [];
    for (let i = 0; i < days.length; i++) {
      let j = i;
      while (j + 1 < days.length && days[j + 1] === days[j] + 1) j++;
      parts.push(i === j ? `${days[i]}` : `${days[i]}~${days[j]}`);
      i = j;
    }
    return `${prefix} ${parts.join(', ')}`;
  }
  // Day별로 고르게 배분 (나머지는 무작위 Day에 1개씩, 단어가 모자란 Day는 전부 넣고 남은 수를 다시 나눔)
  function allocate(counts, n) {
    const alloc = new Map(counts.map(([d]) => [d, 0]));
    let active = counts.filter(([, c]) => c > 0).map(([d]) => d);
    const cap = new Map(counts);
    let rem = n;
    while (rem > 0 && active.length) {
      const k = active.length, q = Math.floor(rem / k), r = rem % k;
      const order = shuffle(active);
      const want = new Map(order.map((d, i) => [d, q + (i < r ? 1 : 0)]));
      const capped = active.filter(d => alloc.get(d) + want.get(d) >= cap.get(d));
      if (!capped.length) {
        for (const d of active) alloc.set(d, alloc.get(d) + want.get(d));
        rem = 0;
      } else {
        for (const d of capped) {
          rem -= cap.get(d) - alloc.get(d);
          alloc.set(d, cap.get(d));
        }
        active = active.filter(d => !capped.includes(d));
      }
    }
    return alloc;
  }
  // 시험 만들기 → { test } 또는 { errors }
  function makeTest(bookName, rangeText, countText, type) {
    const book = books.get(bookName);
    if (!book) return { errors: [bookName ? `“${bookName}” 단어장이 없습니다. 단어장 탭에서 등록하세요.` : '단어장을 고르세요.'] };
    const { days, errors } = parseRange(rangeText, book);
    const n = parseInt(countText, 10);
    if (!(n >= 1)) errors.push('문항 수를 1 이상으로 입력하세요.');
    if (errors.length) return { errors };
    const map = bookMap(book);
    const avail = days.reduce((t, d) => t + map.get(d).length, 0);
    if (n > avail) return { errors: [`문항 수(${n})가 범위 안 단어 수(${avail}개)보다 많습니다.`] };

    const alloc = allocate(days.map(d => [d, map.get(d).length]), n);
    let picked = [];
    for (const d of days) picked = picked.concat(shuffle(map.get(d)).slice(0, alloc.get(d)));
    picked = shuffle(picked);
    // 혼합: 정확히 반반 (홀수면 영→한 1개 더)
    const ekSet = new Set(type === 'mix' ? shuffle(picked.map((_, i) => i)).slice(0, Math.ceil(n / 2)) : []);
    const items = picked.map((it, i) => {
      const en = stripPron(it.w), kr = stripPron(it.m);
      const ek = type === 'ek' || (type === 'mix' && ekSet.has(i));
      return ek ? { q: en, a: kr } : { q: kr, a: en };
    });
    return { test: { book: book.name, prefix: book.prefix, days, range: rangeLabel(days, book.prefix), n, type, items, cw: testWidths(book, type) } };
  }
  function todayText() {
    const d = new Date();
    return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.`;
  }

  /* =========================================================
     단어 시험: 그리기 (50칸 고정 양식)
     ========================================================= */
  // t 에 더 넣을 수 있는 것 (제목+동반의어 시험이 씀 · 없으면 예전 그대로): label(왼쪽 위 제목), date('' = 빈칸), info{ lab, val, cols[8칸 %] }(첫 칸 이름·값·칸 너비), 문항 mk(단어 칸 앞 번호 표시), no(몇 번째 시험지인지 → 오른쪽 위 'N번')
  function testPageHTML(t, name, pageIdx, pages, isKey) {
    const w = t.cw[isKey ? 'key' : 'test'];
    // 번호가 세 자리 이상이면 번호 칸을 넓히고 그만큼 답 칸에서 뺌 (127이 잘리지 않게)
    const noW = w.no + Math.max(0, String(t.n).length - 2) * 2.5, aW = w.a - (noW - w.no);
    const cols = `<col style="width:${noW.toFixed(2)}mm"><col style="width:${w.q.toFixed(2)}mm"><col style="width:${aW.toFixed(2)}mm">`;
    const cell = s => `<div class="c">${s}</div>`;
    const base = pageIdx * TEST_PER_PAGE;
    const side = (k, mid) => {
      const i = base + k;
      const it = t.items[i];
      const nc = mid ? 'no mid' : 'no';
      if (!it) return `<td class="${nc}">${cell('')}</td><td class="q fit">${cell('')}</td><td class="a fit">${cell('')}</td>`;
      return `<td class="${nc}">${cell(i + 1)}</td><td class="q fit">${cell((it.mk ? `<span class="vc-mk">${esc(it.mk)}</span>` : '') + esc(it.q))}</td><td class="a fit">${cell(isKey ? esc(it.a) : '')}</td>`;
    };
    let rows = '';
    for (let r = 0; r < TEST_ROWS; r++) rows += `<tr class="d">${side(r)}${side(r + TEST_ROWS, true)}</tr>`;
    const part = pages > 1 ? `<span class="part">(${pageIdx + 1}/${pages})</span>` : '';
    const inf = t.info || { lab: '범위', val: t.range, cols: [8, 24, 8, 18, 8, 16, 8, 10] };
    return `<div class="vc-page${isKey ? ' vc-key' : ''}">
      <div class="vc-ph${t.label ? ' vc-ph2' : ''}"><div class="lab">${isKey ? '정답지' : esc(t.label || '단어 시험')}</div><div class="ttl">${esc(t.book)}</div><div class="day">${t.no ? `${t.no}번${part ? ' ' : ''}` : ''}${part}</div></div>
      <table class="vc-tinfo"><colgroup>${inf.cols.map(x => `<col style="width:${x}%">`).join('')}</colgroup>
        <tr><th>${esc(inf.lab)}</th><td>${esc(inf.val)}</td><th>이름</th><td>${esc(name || '')}</td><th>날짜</th><td>${esc(t.date == null ? todayText() : t.date)}</td><th>점수</th><td class="sc">/ ${t.n}</td></tr></table>
      <div class="vc-sec vc-tsec"><table style="--rh:${TEST_ROW_H.toFixed(3)}mm;--fs:${TEST_FONT_PT}pt">
        <colgroup>${cols}${cols}</colgroup>
        <tr class="ch"><th class="no">번호</th><th>${TEST_HEAD[t.type][0]}</th><th>${TEST_HEAD[t.type][1]}</th><th class="no mid">번호</th><th>${TEST_HEAD[t.type][0]}</th><th>${TEST_HEAD[t.type][1]}</th></tr>
        ${rows}
      </table></div>
    </div>`;
  }
  // 학생 한 명(또는 시험 하나)의 묶음: 시험지 → (정답지), 양면이면 각각 새 종이에서 시작
  function testDocHTML(t, name) {
    const pages = Math.ceil(t.n / TEST_PER_PAGE);
    const testPages = [], keyPages = [];
    for (let p = 0; p < pages; p++) {
      testPages.push(testPageHTML(t, name, p, pages, false));
      keyPages.push(testPageHTML(t, name, p, pages, true));
    }
    return padDuplex(testPages) + (settings.answer ? padDuplex(keyPages) : '');
  }
  // 단어 시험 탭: 1부면 예전 그대로, 여러 부면 시험지 1~N번 → 정답지 1~N번 (양면이면 부마다 새 종이에서 시작)
  function testSetsHTML(sets) {
    if (sets.length === 1) return testDocHTML(sets[0], '');
    const group = isKey => sets.map(t => {
      const pages = Math.ceil(t.n / TEST_PER_PAGE);
      return padDuplex(Array.from({ length: pages }, (_, p) => testPageHTML(t, '', p, pages, isKey)));
    }).join('');
    return group(false) + (settings.answer ? group(true) : '');
  }
  function testHints() {
    const book = books.get(tf.book);
    const r = { range: book ? `전체: ${bookRangeText(book)} (Day당 ${bookPerDay(book)}개)` : '', count: '' };
    if (!book) return r;
    const { days, errors } = parseRange(tf.range, book);
    if (errors.length || !days.length) return r;
    const map = bookMap(book);
    r.count = `범위 안 단어 ${days.reduce((t, d) => t + map.get(d).length, 0)}개`;
    return r;
  }
  // 문항 수 칸에 넣을 수: 직접 입력한 수(없으면 50). 범위 안 단어가 그보다 적으면 그 단어 수 (단어 시험·학생별 출제가 함께 씀)
  function fitN(bookName, rangeText, want) {
    let n = parseInt(want, 10);
    if (!(n >= 1)) n = TEST_N_DEFAULT;
    const book = books.get(bookName);
    if (book) {
      const { days, errors } = parseRange(rangeText, book);
      if (!errors.length && days.length) {
        const map = bookMap(book);
        n = Math.min(n, days.reduce((t, d) => t + map.get(d).length, 0));
      }
    }
    return n;
  }
  function fitCount(main) {
    tf.count = String(fitN(tf.book, tf.range, tf.want));
    const inp = $('[data-f="tCount"]', main);
    if (inp) inp.value = tf.count;
  }
  // 숫자 칸: 누르면 숫자 전체가 선택돼 바로 새 숫자로 바뀜 · 비운 채 나가면 onEmpty (기본값으로)
  function hookNum(inp, onEmpty) {
    if (!inp) return;
    const all = () => { setTimeout(() => { if (document.activeElement === inp) inp.select(); }, 0); };
    inp.addEventListener('focus', all);
    inp.addEventListener('click', all);
    inp.addEventListener('blur', () => { if (inp.value.trim() === '') onEmpty(inp); });
  }
  function hookTestNums(main) {
    hookNum($('[data-f="tCount"]', main), () => { tf.want = ''; fitCount(main); });
    hookNum($('[data-f="tCopies"]', main), inp => { tf.copies = '1'; inp.value = tf.copies; });
  }
  function updateTestHints(main) {
    const h = testHints();
    const a = $('[data-vc-hint="range"]', main), b = $('[data-vc-hint="count"]', main);
    if (a) a.textContent = h.range;
    if (b) b.textContent = h.count;
  }
  function runTest() {
    const r = makeTest(tf.book, tf.range, tf.count, tf.type);
    const copies = /^\d+$/.test(String(tf.copies).trim()) ? parseInt(tf.copies, 10) : 0;
    if (copies < 1 || copies > TEST_COPY_MAX) r.errors = (r.errors || []).concat(`부수는 1에서 ${TEST_COPY_MAX} 사이로 입력하세요.`);
    if (r.errors) {
      resetTest();
      showErrorBox('시험을 출제하지 못했습니다', tf.book, '출제 조건을 확인하세요.', r.errors);
      setStatus('test', '출제 조건을 확인하세요.', true);
      rerender();
      return;
    }
    // 부수만큼 따로 출제 (부마다 단어도 새로 뽑고 순서도 새로 섞음). 우연히 앞의 것과 똑같으면 다시 뽑음
    const sets = [r.test], sig = t => t.items.map(it => `${it.q}\t${it.a}`).join('\n'), seen = new Set([sig(r.test)]);
    while (sets.length < copies) {
      let t = makeTest(tf.book, tf.range, tf.count, tf.type).test;
      for (let k = 0; k < 50 && seen.has(sig(t)); k++) t = makeTest(tf.book, tf.range, tf.count, tf.type).test;
      seen.add(sig(t)); sets.push(t);
    }
    if (copies > 1) sets.forEach((t, i) => { t.no = i + 1; });
    testDoc = Object.assign({}, r.test, { sets }); cache.test = '';
    setStatus('test', `${testDoc.range} · ${testDoc.n}문항 · ${TYPE_NAMES[testDoc.type]}${copies > 1 ? ` · 서로 다른 ${copies}부` : ''} 출제 완료`);
    rerender();
  }
  function resetTest() { testDoc = null; cache.test = ''; }
  // 출제 조건(단어장·Day·범위·문항 수·유형·학생 정보)이 바뀌면 그 탭의 이전 출제를 버림
  // → 미리보기를 비우고 인쇄 버튼을 꺼서, 화면의 조건과 다른 예전 시험지가 인쇄되는 일이 없게 함
  function stale(k) {
    const had = { memo: !!memo.cur, test: !!testDoc, stu: !!stuDocs, book: !!bookDoc }[k];
    if (k === 'memo') memo.cur = null;
    else if (k === 'test') testDoc = null;
    else if (k === 'stu') stuDocs = null;
    else if (k === 'book') bookDoc = null;
    cache[k] = '';
    if (!had) return;
    setStatus(k, '조건이 바뀌었습니다. 출제를 다시 누르세요.');
    const main = $('#main');
    if (main && tab === k && App.page === 'vocas') {
      paint(main);
      $$(`[data-act="${k}-print"]`, main).forEach(b => { b.disabled = true; });
    }
  }
  // 학생 목록이 바뀔 때마다 (입력·체크·추가·복사·삭제·순서·가져오기): 저장 + 이전 출제 버림
  function slotsChanged() { saveSlots(); stale('stu'); }

  /* =========================================================
     학생별 출제
     ========================================================= */
  function newSlot(from) {
    return Object.assign({ on: true, name: '', book: '', range: '', n: 50, type: 'ek' }, from || {}, { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6) });
  }
  // 학생 한 명 = 2줄 카드 (1줄: 순서 핸들 · 체크 · 이름 · 단어장 / 2줄: 범위 · 문항 수 · 유형 · 복사 · 삭제)
  function slotsHtml() {
    const names = sortedBooks().map(b => b.name);
    if (!slots.length) return `<div class="vc-none">학생이 없습니다. 왼쪽 <b>학생 추가</b>를 누르세요.</div>`;
    const types = Object.entries(TYPE_NAMES);
    return slots.map((s, idx) => {
      const missing = s.book && !books.has(s.book) && loaded;
      const opts = (missing ? [`<option value="${esc(s.book)}" selected>${esc(s.book)} (삭제됨)</option>`] : [])
        .concat([`<option value="">단어장 선택</option>`], names.map(b => `<option value="${esc(b)}"${b === s.book ? ' selected' : ''}>${esc(b)}</option>`)).join('');
      const id = esc(s.id);
      return `<div class="vc-slot" data-id="${id}">
        <div class="vc-slot-hd" data-vc-handle title="끌어서 순서 바꾸기" aria-label="순서 바꾸기">⠿</div>
        <div class="vc-slot-r1">
          <input type="checkbox" data-k="on" ${s.on ? 'checked' : ''} aria-label="선택">
          <span class="vc-slot-no">${idx + 1}</span>
          <input type="text" class="nm" data-k="name" value="${esc(s.name)}" placeholder="학생 이름" autocomplete="off">
          <select class="bk${missing ? ' missing' : ''}" data-k="book" title="${missing ? '삭제된 단어장입니다. 다시 등록하거나 다른 단어장을 고르세요.' : ''}">${opts}</select>
        </div>
        <div class="vc-slot-r2">
          <label>범위<input type="text" class="rg" data-k="range" value="${esc(s.range)}" placeholder="예: 3-7" autocomplete="off"></label>
          <label>문항 수<input type="number" class="ct" data-k="n" min="1" value="${esc(s.n)}"></label>
          <label>유형<select class="tp" data-k="type">${types.map(([k, v]) => `<option value="${k}"${k === s.type ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
          <span class="vc-slot-ac"><button type="button" class="btn sm" data-slot="copy">복사</button><button type="button" class="btn sm danger" data-slot="del">삭제</button></span>
        </div>
      </div>`;
    }).join('');
  }
  // 끌어서 순서 바꾸기 (공용): 핸들(⠿)을 잡았을 때만 끌기 (입력칸 글자 선택은 그대로)
  // list 안의 itemSel 요소들을 옮기고, 놓으면 onDone(바뀐 순서의 요소 목록)
  function makeSortable(list, itemSel, onDone) {
    if (!list) return;
    let dragEl = null;
    list.addEventListener('mousedown', e => {
      const h = e.target.closest('[data-vc-handle]');
      const item = h && h.closest(itemSel);
      if (item) item.draggable = true;
    });
    list.addEventListener('mouseup', () => { $$(`${itemSel}[draggable="true"]`, list).forEach(el => { if (el !== dragEl) el.draggable = false; }); });
    list.addEventListener('dragstart', e => {
      const item = e.target.closest && e.target.closest(itemSel);
      if (!item || !item.draggable) return;
      dragEl = item;
      item.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      try { e.dataTransfer.setData('text/plain', ''); } catch (err) {}
    });
    list.addEventListener('dragover', e => {
      if (!dragEl) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      const over = e.target.closest(itemSel);
      if (!over || over === dragEl || over.parentNode !== dragEl.parentNode) return;
      const r = over.getBoundingClientRect();
      const after = e.clientY > r.top + r.height / 2;
      if (after) { if (over.nextElementSibling !== dragEl) over.after(dragEl); }
      else if (over.previousElementSibling !== dragEl) over.before(dragEl);
    });
    list.addEventListener('drop', e => { if (dragEl) e.preventDefault(); });
    list.addEventListener('dragend', () => {
      if (!dragEl) return;
      dragEl.classList.remove('dragging');
      dragEl.draggable = false;
      dragEl = null;
      onDone($$(itemSel, list));
    });
  }
  // 학생 한 명의 문항 수 맞추기 (s.want: 직접 입력한 수, '' = 기본값. 예전에 저장된 학생은 want 가 없어서 적혀 있던 수를 씀)
  const slotWant = s => s.want === undefined ? (+s.n === TEST_N_DEFAULT ? '' : s.n) : s.want;
  function fitSlot(s, inp) {
    s.want = slotWant(s);
    s.n = fitN(s.book, s.range, s.want);
    if (inp) inp.value = s.n;
  }
  function hookSlotNums(main) {
    let fixed = false;
    $$('[data-vc-slots] [data-id]', main).forEach(el => {
      const s = slots.find(x => x.id === el.dataset.id), inp = $('[data-k="n"]', el);
      if (!s) return;
      if (s.want === undefined && books.has(s.book)) { fitSlot(s, inp); fixed = true; }      // 예전에 저장된 학생: 처음 한 번 맞춤
      hookNum(inp, () => { s.want = ''; fitSlot(s, inp); slotsChanged(); });
    });
    if (fixed) saveSlots();
  }
  // 학생 목록 순서
  function hookSlotDrag(main) {
    const list = $('[data-vc-slots]', main);
    makeSortable(list, '.vc-slot', els => {
      const byId = new Map(slots.map(x => [x.id, x]));
      const next = els.map(el => byId.get(el.dataset.id)).filter(Boolean);
      if (next.length === slots.length && next.some((x, i) => x !== slots[i])) {
        slots = next;
        slotsChanged();
      }
      els.forEach((el, i) => { const n = $('.vc-slot-no', el); if (n) n.textContent = i + 1; });
    });
  }
  // 단어장 순서 (단어장 탭 표) → 모든 탭의 단어장 선택 순서도 이 순서
  function hookBookDrag(main) {
    const list = $('[data-vc-books]', main);
    makeSortable(list, 'tr[data-book]', els => {
      const next = els.map(el => el.dataset.book);
      if (next.join('\n') !== sortedBooks().map(b => b.name).join('\n')) {
        bookOrder = next.concat(curOrder().filter(n => !next.includes(n)));   // 아직 받지 못한 단어장의 자리도 남겨 둠
        saveBookOrder();
      }
      if (App._needRender) setTimeout(() => App.flushRender(), 0);      // 끄는 동안 미뤄 둔 다시 그리기
    });
  }
  function onSlotInput(e) {
    const tr = e.target.closest('[data-id]');
    if (!tr || !e.target.dataset.k) return false;
    const s = slots.find(x => x.id === tr.dataset.id);
    if (!s) return true;
    const k = e.target.dataset.k;
    s[k] = k === 'on' ? e.target.checked : e.target.value;
    if (k === 'book') e.target.classList.toggle('missing', !!s.book && !books.has(s.book));
    if (k === 'n') s.want = s.n;
    else if (k === 'book' || k === 'range') fitSlot(s, $('[data-k="n"]', tr));
    slotsChanged();
    return true;
  }
  async function onSlotClick(btn) {
    const tr = btn.closest('[data-id]');
    const i = slots.findIndex(x => x.id === tr.dataset.id);
    if (i < 0) return;
    if (btn.dataset.slot === 'del') {
      if (!await confirmDlg(`${slots[i].name || '이 학생'}을(를) 목록에서 삭제할까요?`, '삭제', true)) return;
      slots.splice(i, 1);
    } else {
      slots.splice(i + 1, 0, newSlot(Object.assign({}, slots[i], { name: '' })));
    }
    slotsChanged();
    rerender();
  }
  function addSlot() {
    const last = slots[slots.length - 1];
    slots.push(newSlot(last ? { n: slotWant(last) || TEST_N_DEFAULT, want: slotWant(last), type: last.type } : null));   // 단어장은 '단어장 선택'으로 시작
    slotsChanged();
    rerender();
    const inputs = $$('#main [data-vc-slots] input[data-k="name"]');
    if (inputs.length) inputs[inputs.length - 1].focus();
  }
  function toggleSlots() {
    const all = slots.length && slots.every(s => s.on);
    slots.forEach(s => { s.on = !all; });
    slotsChanged();
    rerender();
  }
  function runStudents() {
    const chosen = slots.filter(s => s.on);
    if (!chosen.length) { setStatus('stu', '체크한 학생이 없습니다.', true); return; }
    const docs = [], errors = [];
    chosen.forEach(s => {
      const who = s.name || `${slots.indexOf(s) + 1}번째 줄`;
      const r = makeTest(s.book, s.range, s.n, s.type);
      if (r.errors) r.errors.forEach(e => errors.push(`[${who}] ${e}`));
      else docs.push({ name: s.name, test: r.test });
    });
    if (errors.length) {
      stuDocs = null; cache.stu = '';
      showErrorBox('학생별 출제를 하지 못했습니다', `체크한 학생 ${chosen.length}명`, '아래 학생의 조건을 고친 뒤 다시 출제하세요. (오류가 있으면 아무도 출제하지 않습니다)', errors);
      setStatus('stu', '학생 조건을 확인하세요.', true);
      rerender();
      return;
    }
    stuDocs = docs; cache.stu = '';
    setStatus('stu', `${docs.length}명 출제 완료`);
    rerender();
  }
  function exportSlots() {
    const blob = new Blob([JSON.stringify({ app: 'vocaMaker', slots }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `학생목록_${todayStr()}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  async function importSlots(file) {
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const list = Array.isArray(data) ? data : data.slots;
      if (!Array.isArray(list)) throw new Error('학생 목록 파일이 아닙니다.');
      if (slots.length && !await confirmDlg('지금 학생 목록을 가져온 목록으로 바꿀까요?', '바꾸기')) return;
      slots = list.map(s => newSlot({ on: !!s.on, name: String(s.name || ''), book: String(s.book || ''), range: String(s.range || ''), n: s.n || 50, want: s.want, type: TYPE_NAMES[s.type] ? s.type : 'ek' }));
      slotsChanged();
      setStatus('stu', `학생 ${slots.length}명을 가져왔습니다.`);
      rerender();
    } catch (err) {
      showErrorBox('학생 목록을 가져오지 못했습니다', file.name, '내보내기로 만든 파일인지 확인하세요.', [err.message]);
    }
  }

  /* =========================================================
     시험지 책 만들기
     범위: 1-2, 1-3 … 1-7 → 2-8, 3-9 … (7과씩 밀기) → 끝에서 45-50 … 49-50
     (Day 번호가 아니라 단어장의 Day 순서 기준이므로 빠진 Day가 있어도 동작)
     ========================================================= */
  function bookWindows(ds) {
    const N = ds.length, wins = [];
    for (let e = 1; e < N; e++) wins.push(ds.slice(Math.max(0, e - (BOOK_WIN - 1)), e + 1));
    for (let s = Math.max(1, N - (BOOK_WIN - 1)); s <= N - 2; s++) wins.push(ds.slice(s, N));
    return wins;
  }
  // 같은 단어인지 비교하는 값 (괄호 안은 빼고 비교, 전체가 괄호면 그대로)
  const bookKey = it => (coreWord(it.w) || it.w).toLowerCase();
  // 뽑힐 비중: 안 나온 단어는 크게, 최근 회차에 나온 단어일수록 작게 (0은 아니라서 가끔은 다시 나옴)
  //   hist: { no 지금 회차, last: Map(단어 → 마지막으로 나온 회차), used: Set(나온 적 있는 단어장 칸) }
  function bookWeight(it, hist) {
    const last = hist.last.get(bookKey(it));
    if (last === undefined) return BOOK_W_NEW;
    const gap = hist.no - last;
    if (!hist.used.has(it) && gap > 3) return BOOK_W_NEW;      // 다른 Day의 같은 단어만 예전에 나왔고 이 칸은 아직 안 나옴
    return BOOK_W_GAP[Math.min(gap, BOOK_W_GAP.length - 1)];
  }
  // 비중에 따라 무작위로 k개
  function bookPick(list, k, hist) {
    return list.map(it => ({ it, r: -Math.log(1 - Math.random()) / bookWeight(it, hist) }))
      .sort((a, b) => a.r - b.r).slice(0, k).map(x => x.it);
  }
  // 범위 안 단어를 Day별로. 여러 Day에 같은 단어가 있으면 그중 한 Day에만 남김 (한 시험지에 두 번 나오지 않게)
  function bookPools(map, days, hist) {
    const home = new Map();
    for (const d of shuffle(days)) for (const it of map.get(d)) {
      const k = bookKey(it), cur = home.get(k);
      if (!cur || (hist.used.has(cur) && !hist.used.has(it))) home.set(k, it);
    }
    return new Map(days.map(d => [d, map.get(d).filter(it => home.get(bookKey(it)) === it)]));
  }
  // 회차 하나: 50문항(모자라면 범위 안 전체), 앞 회차(hist)에 나온 단어는 덜 나오게 랜덤
  function makeBookTest(book, days, type, hist) {
    const map = bookPools(bookMap(book), days, hist);
    const avail = days.reduce((t, d) => t + map.get(d).length, 0);
    const n = Math.min(TEST_PER_PAGE, avail);
    const alloc = allocate(days.map(d => [d, map.get(d).length]), n);
    let picked = [];
    for (const d of days) picked = picked.concat(bookPick(map.get(d), alloc.get(d), hist));
    for (const it of picked) { hist.last.set(bookKey(it), hist.no); hist.used.add(it); }
    picked = shuffle(picked);
    const ekSet = new Set(type === 'mix' ? shuffle(picked.map((_, i) => i)).slice(0, Math.ceil(n / 2)) : []);
    const items = picked.map((it, i) => {
      const en = stripPron(it.w), kr = stripPron(it.m);
      const ek = type === 'ek' || (type === 'mix' && ekSet.has(i));
      return ek ? { q: en, a: kr } : { q: kr, a: en };
    });
    return { book: book.name, prefix: book.prefix, days, range: rangeLabel(days, book.prefix), n, type, items, cw: testWidths(book, type) };
  }
  // 책 한 장 (단어 시험 양식과 같고, 이름·날짜 칸만 없음)
  function bookPageHTML(t, isKey) {
    const w = t.cw[isKey ? 'key' : 'test'];
    const cols = `<col style="width:${w.no.toFixed(2)}mm"><col style="width:${w.q.toFixed(2)}mm"><col style="width:${w.a.toFixed(2)}mm">`;
    const cell = s => `<div class="c">${s}</div>`;
    const side = (i, mid) => {
      const it = t.items[i];
      const nc = mid ? 'no mid' : 'no';
      if (!it) return `<td class="${nc}">${cell('')}</td><td class="q fit">${cell('')}</td><td class="a fit">${cell('')}</td>`;
      return `<td class="${nc}">${cell(i + 1)}</td><td class="q fit">${cell(esc(it.q))}</td><td class="a fit">${cell(isKey ? esc(it.a) : '')}</td>`;
    };
    let rows = '';
    for (let r = 0; r < TEST_ROWS; r++) rows += `<tr class="d">${side(r)}${side(r + TEST_ROWS, true)}</tr>`;
    return `<div class="vc-page${isKey ? ' vc-key' : ''}">
      <div class="vc-ph"><div class="lab">${isKey ? '답지' : '시험지'}</div><div class="ttl">${esc(t.book)}</div><div class="day"></div></div>
      <table class="vc-tinfo"><colgroup><col style="width:12%"><col style="width:58%"><col style="width:12%"><col style="width:18%"></colgroup>
        <tr><th>범위</th><td>${esc(t.range)}</td><th>점수</th><td class="sc">/ ${t.n}</td></tr></table>
      <div class="vc-sec vc-tsec"><table style="--rh:${TEST_ROW_H.toFixed(3)}mm;--fs:${TEST_FONT_PT}pt">
        <colgroup>${cols}${cols}</colgroup>
        <tr class="ch"><th class="no">번호</th><th>${TEST_HEAD[t.type][0]}</th><th>${TEST_HEAD[t.type][1]}</th><th class="no mid">번호</th><th>${TEST_HEAD[t.type][0]}</th><th>${TEST_HEAD[t.type][1]}</th></tr>
        ${rows}
      </table></div>
    </div>`;
  }
  function bookHintHtml() {
    const book = books.get(bf.book);
    if (!book) return '';
    const wins = bookWindows(book.days.map(x => x[0]));
    return `<b>${esc(bookRangeText(book))} (Day당 ${esc(bookPerDay(book))}개) · 총 ${wins.length}회차</b><br>` +
      wins.map((w, i) => `${i + 1}회: ${esc(w[0] === w[w.length - 1] ? `${w[0]}` : `${w[0]}-${w[w.length - 1]}`)}`).join(' · ');
  }
  function runBook() {
    const name = bf.book;
    const book = books.get(name);
    if (!book) {
      resetBook();
      showErrorBox('시험지 책을 만들지 못했습니다', name, '단어장 탭에서 단어장을 등록하세요.', [name ? `“${name}” 단어장이 없습니다.` : '단어장을 고르세요.']);
      setStatus('book', '단어장을 고르세요.', true);
      rerender();
      return;
    }
    const ds = book.days.map(x => x[0]);
    if (ds.length < 2) {
      resetBook();
      showErrorBox('시험지 책을 만들지 못했습니다', name, 'Day가 2개 이상인 단어장이 필요합니다.', [`이 단어장은 ${book.prefix}가 ${ds.length}개뿐입니다.`]);
      setStatus('book', 'Day가 2개 이상이어야 합니다.', true);
      rerender();
      return;
    }
    const type = bf.type;
    const hist = { no: 0, last: new Map(), used: new Set() };      // 이 책에서 어느 단어가 몇 회차에 나왔는지
    bookDoc = { book: book.name, type, tests: bookWindows(ds).map((days, i) => { hist.no = i + 1; return makeBookTest(book, days, type, hist); }) };
    cache.book = '';
    setStatus('book', `${bookDoc.tests.length}회차 · ${TYPE_NAMES[type]} 출제 완료 (시험지 ${bookDoc.tests.length}장 + 답지 ${bookDoc.tests.length}장)`);
    rerender();
  }
  function resetBook() { bookDoc = null; cache.book = ''; }
  function bookPreviewHtml() {
    const testPages = bookDoc.tests.map(t => bookPageHTML(t, false));
    const keyPages = bookDoc.tests.map(t => bookPageHTML(t, true));
    // 통합본 + 양면이면 답지가 시험지 뒷면에 오지 않게 빈 면 추가
    const testHtml = bf.mode === 'one' ? padDuplex(testPages) : testPages.join('');
    return `<div class="vc-grp" data-grp="test">${testHtml}</div><div class="vc-grp" data-grp="key">${keyPages.join('')}</div>`;
  }
  // what: 'test' | 'key' | 'one'
  function printBook(what) {
    if (!bookDoc || !cache.book) { setStatus('book', '출제가 되지 않아 인쇄할 수 없습니다.', true); return; }
    const suffix = { test: '시험지', key: '답지', one: '통합본' }[what];
    const t = document.createElement('template');
    t.innerHTML = cache.book;
    const grp = k => { const g = t.content.querySelector(`[data-grp="${k}"]`); return g ? g.innerHTML : ''; };
    const html = what === 'test' ? grp('test') : what === 'key' ? grp('key') : grp('test') + grp('key');
    printPaper(html, `${bookDoc.book}_${TYPE_NAMES[bookDoc.type].replace('→', '')}_${suffix}`);
  }

  /* =========================================================
     인쇄: 종이만 담은 숨은 iframe (출석부·단어 기록·표지+양식과 같은 방식)
     ========================================================= */
  function printPaper(bodyHtml, title) {
    if (!bodyHtml) return;
    const fr = document.createElement('iframe');
    fr.setAttribute('aria-hidden', 'true'); fr.tabIndex = -1;
    fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
    document.body.appendChild(fr);
    const doc = fr.contentDocument;
    doc.open();
    doc.write(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${esc(title)}</title>
      <style>${PAPER_CSS}
        @page { size: A4 portrait; margin: 0; }
        html, body { margin: 0; padding: 0; background: #fff; }
        .vc-screen-only { display: none !important; }
        .vc-page { break-after: page; page-break-after: always; }
        .vc-page:last-child { break-after: auto; page-break-after: auto; }
      </style></head><body>${bodyHtml}</body></html>`);
    doc.close();
    let done = false;
    const go = () => {
      if (done) return;
      done = true;
      const t0 = document.title;
      document.title = title;                 // 저장 파일 이름
      try { fr.contentWindow.focus(); fr.contentWindow.print(); } finally {
        document.title = t0;
        setTimeout(() => fr.remove(), 1000);
      }
    };
    if (doc.readyState === 'complete') setTimeout(go, 60);
    else fr.contentWindow.addEventListener('load', () => setTimeout(go, 60));
    setTimeout(go, 3000);
  }
  // 미리보기(글자 맞춤 끝난 HTML)에서 종이만 꺼내 한 줄로 (묶음 상자를 풀어 페이지 나눔이 정확하게)
  function flatPages(html) {
    const t = document.createElement('template');
    t.innerHTML = html;
    return [...t.content.querySelectorAll('.vc-page')].map(p => p.outerHTML).join('');
  }

  /* =========================================================
     화면
     ========================================================= */
  const TABS = [['test', '단어 시험'], ['stu', '학생별 출제'], ['memo', '암기장'], ['book', '시험지 책'], ['lib', '단어장']];
  const EMPTY = {
    memo: '단어장과 Day를 고르고 <b>출제</b>를 누르세요.',
    test: '단어장과 범위를 정하고 <b>출제</b>를 누르세요.',
    stu: '학생을 체크하고 <b>선택한 학생 출제</b>를 누르세요.',
    book: '단어장과 유형을 고르고 <b>출제</b>를 누르세요.',
  };
  // 탭마다 미리보기 HTML (출제가 없으면 '')
  const PREVIEW = {
    memo: () => memo.cur && memo.db ? memo.cur.list.map(x => dayPagesHTML(x.day, x.built)).join('') : '',
    test: () => testDoc ? testSetsHTML(testDoc.sets) : '',
    stu: () => stuDocs ? stuDocs.map(d => testDocHTML(d.test, d.name)).join('') : '',
    book: () => bookDoc ? bookPreviewHtml() : '',
  };

  function rerender() { if (App.page === 'vocas') App.render(); }
  const bookOpts = (sel, emptyText) => {
    const list = sortedBooks();
    if (!list.length) return `<option value="">${esc(loaded ? '등록된 단어장 없음' : '불러오는 중…')}</option>`;
    return (emptyText ? `<option value="">${esc(emptyText)}</option>` : '') +
      list.map(b => `<option value="${esc(b.name)}"${b.name === sel ? ' selected' : ''}>${esc(b.name)}</option>`).join('');
  };
  const radios = (name, cur) => `<div class="vc-radios">${Object.entries(TYPE_NAMES).map(([k, v]) =>
    `<label class="chk"><input type="radio" name="${name}" value="${k}"${k === cur ? ' checked' : ''}>${v}</label>`).join('')}</div>`;
  const optChk = (k, text) => `<label class="chk"><input type="checkbox" data-opt="${k}"${settings[k] ? ' checked' : ''}>${text}</label>`;
  const statusHtml = (k) => `<div class="vc-status${stat[k] && stat[k].bad ? ' bad' : ''}" data-vc-status role="status">${stat[k] ? esc(stat[k].text) : ''}</div>`;
  const dis = (on) => on ? '' : ' disabled';

  // 모든 탭의 기본값은 '단어장 선택'(빈 값) → 단어장을 직접 고르기 전에는 출제되지 않음
  function fixDefaults() {
    if (!books.has(tf.book)) tf.book = '';
    if (!books.has(bf.book)) bf.book = '';
    if (memo.book && !books.has(memo.book)) { memo.book = ''; clearMemo(); }
  }

  /* ---------- 탭별 왼쪽 설정 상자 ---------- */
  function libHtml() {
    const list = sortedBooks();
    const rows = list.length ? list.map(b => `<tr data-book="${esc(b.name)}">
        <td class="vc-hd-td"><span class="vc-hd" data-vc-handle title="끌어서 순서 바꾸기" aria-label="순서 바꾸기">⠿</span></td>
        <td><b>${esc(b.name)}</b></td><td>${esc(bookRangeText(b))}</td>
        <td>${esc(bookPerDay(b))}</td><td>${b.total}</td>
        <td>${esc(new Date(b.savedAt).toLocaleDateString('ko-KR'))}</td>
        <td class="num"><button type="button" class="btn sm danger" data-del="${esc(b.name)}">삭제</button></td></tr>`).join('')
      : `<tr><td colspan="7" class="vc-none">${loaded ? '등록된 단어장이 없습니다. 오른쪽 위 <b>단어장 등록</b>으로 엑셀 파일을 등록하세요.' : '불러오는 중…'}</td></tr>`;
    return `<div class="panel vc-lib">
        <div class="vc-lib-top">
          <div>
            <h2>단어장 관리<span class="sub">${list.length ? list.length + '개' : ''}</span></h2>
            <p class="vc-guide"><b>A: Day | B: 영어 | C: 뜻</b> (1행 헤더는 없어도 됩니다). DB 시트가 없으면 첫 번째 시트를 읽습니다.<br>
              단어장 이름은 파일 이름으로 정해지고, 같은 이름을 다시 등록하면 덮어씁니다.<br>
              등록한 단어장은 <b>서버에 저장</b>되어 모든 PC에서 똑같이 보입니다.</p>
            <div data-vc-sync style="margin-top:8px">${syncHtml()}</div>
          </div>
          <div class="vc-drop" data-vc-drop tabindex="0" role="button"><b>단어장 등록</b><small>엑셀 파일을 누르거나 끌어다 놓으세요</small></div>
        </div>
        <input type="file" data-vc-file accept=".xlsx,.xlsm,.xls" multiple hidden>
        <div class="tbl-wrap"><table class="tbl compact vc-lib-tbl">
          <thead><tr><th class="vc-hd-td"></th><th>단어장 이름</th><th>범위</th><th>Day당 단어 수</th><th>총 단어 수</th><th>등록일</th><th></th></tr></thead>
          <tbody data-vc-books>${rows}</tbody></table></div>
        ${storeOk ? '' : '<div class="vc-warn">브라우저 저장소를 쓸 수 없어, 등록한 단어장이 창을 닫으면 사라집니다.</div>'}
        ${statusHtml('lib')}
      </div>`;
  }
  function memoSide() {
    const db = memo.db, p = db && db.parsed;
    const dayOpts = p ? p.days.map(d => {
      const n = p.map.get(d).length;
      const sets = Math.ceil(n / SET_MAX);
      return `<option value="${d}"${String(d) === String(memo.day) ? ' selected' : ''}>${esc(dayLabel(d))} (${n}개${sets > 1 ? `, ${sets}세트` : ''})</option>`;
    }).join('') : '<option>단어장을 먼저 고르세요</option>';
    const has = !!(p && p.days.length);
    return `<div class="pr-sec"><h2>단어장</h2>
        <select data-f="memoBook" aria-label="단어장 선택">${bookOpts(memo.book, '단어장 선택')}</select>
        ${memoInfoHtml()}</div>
      <div class="pr-sec"><h2>출제</h2>
        <div class="vc-radios vc-mmode">
          <label class="chk"><input type="radio" name="vc-mmode" value="day"${memo.mode === 'day' ? ' checked' : ''}>Day 하나</label>
          <label class="chk"><input type="radio" name="vc-mmode" value="range"${memo.mode === 'range' ? ' checked' : ''}>범위</label>
        </div>
        ${memo.mode === 'range'
          ? `<input type="text" class="vc-mrange" data-f="memoRange" value="${esc(memo.range)}" placeholder="예: 1-3, 5, 8" autocomplete="off" aria-label="범위"${dis(has)}>
             <div class="vc-hint vc-mhint">${p && p.days.length ? esc(`전체: ${dayLabel(p.days[0])} ~ ${dayLabel(p.days[p.days.length - 1])}`) : ''}</div>`
          : `<select data-f="memoDay" aria-label="Day 선택"${dis(has)}>${dayOpts}</select>`}
        <div class="vc-btns three">
          <button type="button" class="btn primary" data-act="memo-make"${dis(has)}>출제</button>
          <button type="button" class="btn" data-act="memo-make"${dis(has && memo.cur)}>다시 섞기</button>
          <button type="button" class="btn" data-act="memo-reset">초기화</button>
        </div></div>
      <div class="pr-sec"><h2>인쇄</h2>
        <div class="vc-btns">
          <button type="button" class="btn primary wide" data-act="memo-print"${dis(has && memo.cur)}>현재 출제 인쇄 / PDF</button>
          <button type="button" class="btn wide" data-act="memo-print-all"${dis(has)}>전체 Day 한 번에 인쇄 / PDF</button>
        </div>
        <div class="pr-note">인쇄 창에서 <b>용지 A4</b>, <b>배율 100%(실제 크기)</b>, <b>여백 없음</b>으로 맞춰 주세요. 머리글 칸 회색이 안 나오면 <b>배경 그래픽</b>을 켜 주세요.</div></div>
      <div class="pr-sec"><h2>상단 문구</h2>
        <div class="vc-set">
          <label for="vc-set-memo">암기장 이름</label><input type="text" id="vc-set-memo" data-set="memo" value="${esc(settings.memo)}" autocomplete="off">
        </div></div>
      ${statusHtml('memo')}`;
  }
  function testSide() {
    const h = testHints();
    const hasBook = books.has(tf.book);
    return `<div class="pr-sec"><h2>출제 조건</h2>
        <div class="vc-set">
          <label for="vc-tbook">단어장</label><select id="vc-tbook" data-f="tBook">${bookOpts(tf.book, '단어장 선택')}</select>
          <label for="vc-trange">범위</label><input type="text" id="vc-trange" data-f="tRange" value="${esc(tf.range)}" placeholder="예: 3-7, 10" autocomplete="off">
          <span class="vc-hint" data-vc-hint="range">${esc(h.range)}</span>
          <label for="vc-tcount">문항 수</label><input type="number" id="vc-tcount" data-f="tCount" min="1" value="${esc(tf.count)}">
          <span class="vc-hint" data-vc-hint="count">${esc(h.count)}</span>
          <label for="vc-tcopies">부수</label><input type="number" id="vc-tcopies" data-f="tCopies" min="1" max="${TEST_COPY_MAX}" value="${esc(tf.copies)}">
          <span class="vc-hint">부마다 다른 시험지가 나옵니다. 인쇄 창의 매수는 1로 두세요.</span>
          <label>유형</label>${radios('vc-ttype', tf.type)}
        </div>
        <div class="vc-btns">
          <button type="button" class="btn primary" data-act="test-make"${dis(hasBook)}>출제</button>
          <button type="button" class="btn" data-act="test-make"${dis(testDoc)}>다시 섞기</button>
        </div></div>
      <div class="pr-sec"><h2>인쇄</h2>
        <div class="vc-checks">${optChk('answer', '정답지 함께 출력')}${optChk('duplex', '양면 프린터 사용')}</div>
        <div class="vc-btns"><button type="button" class="btn primary wide" data-act="test-print"${dis(testDoc)}>인쇄 / PDF</button></div></div>
      ${statusHtml('test')}`;
  }
  function stuSide() {
    return `<div class="pr-sec"><h2>학생 목록</h2>
        <p class="vc-guide">체크한 학생만 출제합니다. 학생마다 다른 문제가 무작위로 나옵니다.</p>
        <div class="vc-btns">
          <button type="button" class="btn" data-act="stu-add">학생 추가</button>
          <button type="button" class="btn" data-act="stu-toggle">전체 선택/해제</button>
        </div></div>
      <div class="pr-sec"><h2>출제와 인쇄</h2>
        <div class="vc-checks">${optChk('answer', '정답지 함께 출력')}${optChk('duplex', '양면 프린터 사용')}</div>
        <div class="vc-btns">
          <button type="button" class="btn primary" data-act="stu-make">선택한 학생 출제</button>
          <button type="button" class="btn primary" data-act="stu-print"${dis(stuDocs)}>인쇄 / PDF</button>
        </div></div>
      <div class="pr-sec"><h2>학생 목록 백업</h2>
        <div class="vc-btns">
          <button type="button" class="btn" data-act="stu-export">파일로 내보내기</button>
          <button type="button" class="btn" data-act="stu-import">파일에서 가져오기</button>
        </div>
        <input type="file" data-vc-import accept=".json" hidden>
        <p class="pr-hint">학생 목록은 이 기기에만 저장됩니다. 다른 PC로 옮길 때 내보내기 · 가져오기를 쓰세요. (예전 단어 출제 프로그램에서 내보낸 파일도 가져올 수 있어요)</p></div>
      ${statusHtml('stu')}`;
  }
  function bookSide() {
    const hasBook = books.has(bf.book);
    const one = bf.mode === 'one';
    return `<div class="pr-sec"><h2>출제 조건</h2>
        <p class="vc-guide">범위는 단어장 전체 Day로 자동으로 정해집니다. <b>1-2</b>부터 7과까지 누적한 뒤 7과씩 밀고, 끝에서 다시 줄어듭니다. 회차마다 <b>50문항</b>을 랜덤으로 출제하고, 범위 안 단어가 50개보다 적으면 있는 만큼 모두 출제합니다.</p>
        <div class="vc-set">
          <label for="vc-bbook">단어장</label><select id="vc-bbook" data-f="bBook">${bookOpts(bf.book, '단어장 선택')}</select>
          <label>유형</label>${radios('vc-btype', bf.type)}
        </div>
        <div class="vc-bklist">${bookHintHtml()}</div>
        <div class="vc-btns">
          <button type="button" class="btn primary" data-act="book-make"${dis(hasBook)}>출제</button>
          <button type="button" class="btn" data-act="book-make"${dis(bookDoc)}>다시 섞기</button>
        </div></div>
      <div class="pr-sec"><h2>저장</h2>
        <div class="vc-checks">
          <label class="chk"><input type="radio" name="vc-bmode" value="split"${one ? '' : ' checked'}>시험지 + 답지 (파일 2개)</label>
          <label class="chk"><input type="radio" name="vc-bmode" value="one"${one ? ' checked' : ''}>통합본 (시험지 전체 → 답지 전체, 파일 1개)</label>
          ${optChk('duplex', '양면 프린터 사용 (통합본에서 답지를 새 종이로)')}
        </div>
        ${one ? `<div class="vc-btns"><button type="button" class="btn primary wide" data-act="book-print" data-what="one"${dis(bookDoc)}>통합본 인쇄 / PDF</button></div>`
              : `<div class="vc-btns"><button type="button" class="btn primary" data-act="book-print" data-what="test"${dis(bookDoc)}>시험지 인쇄 / PDF</button>
                 <button type="button" class="btn primary" data-act="book-print" data-what="key"${dis(bookDoc)}>답지 인쇄 / PDF</button></div>`}
      </div>
      ${statusHtml('book')}`;
  }

  /* ---------- 미리보기 ---------- */
  function paint(main) {
    const stage = $('[data-vc-stage]', main);
    if (!stage) return;
    const k = tab;
    const html = cache[k] || PREVIEW[k]();
    // 학생별 출제: 출제 전(빈 상자)에는 학생 목록 높이만큼 줄여 다른 탭처럼 화면 안에 들어가게, 출제 후에는 원래 크기
    const slotsBox = k === 'stu' && !html ? $('.vc-slots', main) : null;
    stage.style.height = slotsBox ? `calc(100vh - 200px - ${slotsBox.offsetHeight + 14}px)` : '';
    stage.style.minHeight = slotsBox ? '200px' : '';
    stage.classList.toggle('vc-short', !!slotsBox);
    if (!html) { stage.innerHTML = `<div class="empty vc-empty">${EMPTY[k]}</div>`; return; }
    stage.innerHTML = `<div class="vc-scaler"><div class="vc-pages" data-vc-pages>${html}</div></div>`;
    const pages = $('[data-vc-pages]', stage);
    if (!cache[k]) { fitCells(pages); cache[k] = pages.innerHTML; }
    scale();
  }
  function scale() {
    const main = $('#main');
    const stage = main && $('[data-vc-stage]', main);
    const sc = stage && $('.vc-scaler', stage);
    const p = sc && sc.firstElementChild;
    if (!p) return;
    const cs = getComputedStyle(stage);
    const aw = stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const ah = stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const w = p.offsetWidth, h = p.offsetHeight;
    // 종이 한 장이 너비·높이 모두 미리보기 안에 다 들어가는 배율 (여러 장이면 아래로 스크롤)
    const pg = p.querySelector('.vc-page');
    const ph = pg ? pg.offsetHeight : 0;
    const s = Math.max(0.2, Math.min(1, aw / w, ph ? ah / ph : 1));
    sc.style.width = (w * s) + 'px';
    sc.style.height = (h * s) + 'px';
    p.style.transform = `scale(${s})`;
  }

  /* ---------- 끌어다 놓기 (단어장 탭) ---------- */
  function hookDrop() {
    if (dropHooked) return;
    dropHooked = true;
    const here = () => App.page === 'vocas';
    const zone = () => $('#main [data-vc-drop]');
    const isFile = e => !!(e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files'));
    ['dragenter', 'dragover'].forEach(t => document.addEventListener(t, e => {
      if (!here()) return;
      e.preventDefault();
      if (!isFile(e)) return;
      const z = zone(); if (z) z.classList.add('over');
    }));
    document.addEventListener('dragleave', e => {
      if (!here()) return;
      e.preventDefault();
      if (!e.relatedTarget) { const z = zone(); if (z) z.classList.remove('over'); }
    });
    document.addEventListener('drop', e => {
      if (!here()) return;
      e.preventDefault();
      const z = zone(); if (z) z.classList.remove('over');
      if (tab === 'lib' && e.dataTransfer && e.dataTransfer.files.length) registerFiles([...e.dataTransfer.files]);
      else if (e.dataTransfer && e.dataTransfer.files.length) toast('단어장 등록은 단어장 탭에서 할 수 있어요');
    });
  }

  /* ---------- 공통 인쇄 옵션 (정답지 · 양면) ---------- */
  function setOpt(k, on) {
    settings[k] = on;
    saveSettings();
    Object.keys(cache).forEach(c => { cache[c] = ''; });      // 빈 면·정답지가 바뀌므로 모든 미리보기 다시
    rerender();
  }

  return {
    // 다른 화면(변형 문제 › 제목+동반의어 › 단어 시험)이 같은 시험지 양식·칸 맞춤·인쇄 방식을 쓰도록 꺼내 둔 것 (로직은 그대로)
    kit: {
      ensureCss: () => ensureCss(),
      testWidths: (book, type) => testWidths(book, type),
      testPageHTML: (t, name, pageIdx, pages, isKey) => testPageHTML(t, name, pageIdx, pages, isKey),
      fitHtml: (html) => fitHtml(html),
      blankPage: () => blankPage(),
      printPaper: (html, title) => printPaper(html, title),
      stripPron: (s) => stripPron(s),
      TEST_PER_PAGE,
    },

    render(main) {
      ensureCss();
      hookDrop();
      if (!vs.at && !vs.p && !vs.err) syncSoon();      // 아직 서버와 맞춘 적이 없으면
      if (!loaded) loadBooks().then(() => { if (App.page === 'vocas' && !App.isEditingMain()) App.render(); });
      if (loaded) fixDefaults();
      const tabs = `<div class="tabs">${TABS.map(([k, v]) => `<button type="button" data-tab="${k}" class="${tab === k ? 'active' : ''}">${v}</button>`).join('')}</div>`;
      let body;
      if (tab === 'lib') body = libHtml();
      else {
        const side = { memo: memoSide, test: testSide, stu: stuSide, book: bookSide }[tab]();
        const slotsPanel = tab === 'stu' ? `<div class="panel vc-slots"><div class="vc-slot-list" data-vc-slots>${slotsHtml()}</div></div>` : '';
        body = `<div class="pr-wrap vc-wrap"><aside class="panel pr-side">${side}</aside>
          <section class="vc-right">${slotsPanel}<div class="vc-view"><div class="vc-stage" data-vc-stage></div></div></section></div>`;
      }
      main.innerHTML = `${stickWrap(`<div class="page-head"><h1>단어 출제</h1></div>${tabs}`)}${body}`;
      main.onclick = (e) => this.onClick(e, main);
      main.oninput = (e) => this.onInput(e, main);
      main.onchange = (e) => this.onChange(e, main);
      main.onkeydown = (e) => {
        if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-vc-drop]')) { e.preventDefault(); $('[data-vc-file]', main).click(); }
      };
      if (tab === 'test') hookTestNums(main);
      if (tab === 'stu') { hookSlotDrag(main); hookSlotNums(main); }
      if (tab === 'lib') hookBookDrag(main);
      paint(main);
      if (!ro && window.ResizeObserver) ro = new ResizeObserver(() => scale());
      const stage = $('[data-vc-stage]', main);
      if (ro) { ro.disconnect(); if (stage) ro.observe(stage); }
    },

    onLeave() { if (ro) ro.disconnect(); },

    // 서버 변경을 받을 때마다 (sync.js 의 onPull · 휴지통 되살리기가 부름)
    onPull() { if (Auth.key()) syncSoon(); },
    // 로그아웃 전에 (app.js): 못 올린 단어장·지움을 먼저 보내고, 그래도 남은 개수를 돌려줌
    async flushSync() {
      await loadBooks();
      if (loadErr) return 0;
      await syncRun();
      return unsentNames().length + Object.keys(loadDels()).length;
    },

    // 로그아웃: 이 기기의 단어장 · 출제 상태를 모두 지움 (localStorage 의 mg77_voca_* 는 app.js 가 접두사로 지움)
    // keepUnsent (인증 오류로 저절로 로그아웃될 때): 서버에 못 올린 단어장만 이 기기에 남겨 두고, 다음에 로그인하면 올림
    async wipe(keepUnsent) {
      let keep = [];
      if (keepUnsent) {
        await loadBooks();
        keep = store.ok ? unsentNames() : [];
        if (keep.length) for (const n of [...books.keys()]) if (!keep.includes(n)) { try { await store.del(n); } catch (e) {} }
      }
      clearTimeout(vs.t);
      vs.gen++;
      Object.assign(vs, { srv: new Map(), since: null, listed: false, p: null, again: false, err: '', at: 0, meta: { done: false, sent: {} } });
      loadErr = false;
      try { if (store.db) store.db.close(); } catch (e) {}
      store.db = null; store.ok = false;
      books = new Map(); loaded = false; loadP = null; storeOk = true;
      settings = Object.assign({}, DEFAULT_SETTINGS); slots = []; bookOrder = [];
      memo.book = ''; clearMemo(); memo.mode = 'day'; memo.range = '';
      Object.assign(tf, { book: '', range: '', count: '50', want: '', copies: '1', type: 'ek' });
      Object.assign(bf, { book: '', type: 'ek', mode: 'split' });
      testDoc = null; stuDocs = null; bookDoc = null;
      Object.keys(cache).forEach(c => { cache[c] = ''; });
      Object.keys(stat).forEach(k => { stat[k] = null; });
      tab = 'test';
      if (keep.length) return;
      await new Promise(res => {
        try {
          const rq = indexedDB.deleteDatabase(IDB_NAME);
          rq.onsuccess = rq.onerror = rq.onblocked = () => res();
        } catch (e) { res(); }
      });
    },

    /* ---------- 이벤트 ---------- */
    onClick(e, main) {
      const tb = e.target.closest('[data-tab]');
      if (tb) { if (tab !== tb.dataset.tab) { tab = tb.dataset.tab; App.render(true); } return; }
      if (e.target.closest('[data-vc-drop]')) { $('[data-vc-file]', main).click(); return; }
      const del = e.target.closest('[data-del]');
      if (del) { deleteBook(del.dataset.del); return; }
      const sb = e.target.closest('[data-slot]');
      if (sb) { onSlotClick(sb); return; }
      const b = e.target.closest('[data-act]');
      if (!b || b.disabled) return;
      const a = b.dataset.act;
      if (a === 'memo-make') makeCurrent();
      else if (a === 'memo-reset') resetMemo();
      else if (a === 'memo-print') { if (memo.cur && cache.memo) printPaper(flatPages(cache.memo), `${memo.db.name}_${memo.cur.label}`); }
      else if (a === 'memo-print-all') printMemoAll();
      else if (a === 'test-make') runTest();
      else if (a === 'test-print') { if (testDoc && cache.test) printPaper(flatPages(cache.test), `단어시험_${testDoc.book}_${testDoc.range}${testDoc.sets.length > 1 ? `_${testDoc.sets.length}부` : ''}`); }
      else if (a === 'stu-add') addSlot();
      else if (a === 'stu-toggle') toggleSlots();
      else if (a === 'stu-make') runStudents();
      else if (a === 'stu-print') { if (stuDocs && cache.stu) printPaper(flatPages(cache.stu), `학생별단어시험_${todayStr()}`); }
      else if (a === 'stu-export') exportSlots();
      else if (a === 'stu-import') $('[data-vc-import]', main).click();
      else if (a === 'book-make') runBook();
      else if (a === 'book-print') printBook(b.dataset.what);
      else if (a === 'lib-sync') syncRun();
      else if (a === 'lib-trash') Sync.trashDlg();
    },

    onInput(e, main) {
      const t = e.target;
      if (onSlotInput(e)) return;
      if (t.matches('[data-f="tRange"]')) { tf.range = t.value; fitCount(main); updateTestHints(main); stale('test'); }
      else if (t.matches('[data-f="memoRange"]')) { memo.range = t.value; stale('memo'); }
      else if (t.matches('[data-f="tCount"]')) { tf.count = tf.want = t.value; stale('test'); }
      else if (t.matches('[data-f="tCopies"]')) { tf.copies = t.value; stale('test'); }
      else if (t.matches('[data-set]')) {
        settings[t.dataset.set] = t.value;
        saveSettings();
        if (memo.cur) { cache.memo = ''; paint(main); }
      }
    },

    onChange(e, main) {
      const t = e.target;
      if (t.matches('[data-vc-file]')) { const fs = [...t.files]; t.value = ''; registerFiles(fs); return; }
      if (t.matches('[data-vc-import]')) { const f = t.files[0]; t.value = ''; importSlots(f); return; }
      if (onSlotInput(e)) return;
      if (t.matches('[data-opt]')) { setOpt(t.dataset.opt, t.checked); return; }
      if (t.matches('[data-f="memoBook"]')) { selectMemoBook(t.value); rerender(); }
      else if (t.matches('[data-f="memoDay"]')) { memo.day = t.value; stale('memo'); }
      else if (t.matches('[name="vc-mmode"]')) { if (t.checked) { memo.mode = t.value; stale('memo'); rerender(); } }
      else if (t.matches('[data-f="tBook"]')) { tf.book = t.value; fitCount(main); stale('test'); rerender(); }   // 출제 버튼 켜기/끄기와 안내 문구를 함께 갱신
      else if (t.matches('[name="vc-ttype"]')) { if (t.checked) { tf.type = t.value; stale('test'); } }
      else if (t.matches('[data-f="bBook"]')) { bf.book = t.value; resetBook(); setStatus('book', ''); rerender(); }
      else if (t.matches('[name="vc-btype"]')) { if (t.checked) { bf.type = t.value; stale('book'); } }
      else if (t.matches('[name="vc-bmode"]')) { if (t.checked) { bf.mode = t.value; cache.book = ''; rerender(); } }
    },
  };
})();
