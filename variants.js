/* =========================================================
   variants.js — 변형 문제 (변형문제 · 제목+동반의어 · 수업용 자료 · 단어 시험 · 서술형 · 중등 문법문제 · 중등 영영풀이)
   예전 시험+교재 페이지의 서술형·삽입·순서 탭을 따로 뗀 페이지.
   서술형 탭은 essays.js(Essays), 변형문제 탭은 banks.js(Banks), 제목+동반의어 탭은 notes.js(Notes), 수업용 자료 탭은 lesson4.js(Lesson4), 단어 시험 탭은 vocabtest.js(VocabTest)가 그린다.
   중등 문법문제 탭은 grammar.js(Grammar)가 그린다 (2026-12-06).
   중등 영영풀이 탭은 engdef.js(EngDef)가 그린다 (2026-12-13 · 맨 오른쪽).
   제목 오른쪽 전체 내려받기 · 전체 올리기 · 동기화 상태는 sync.js(Sync)가 그린다 (2026-12-07).
   삽입·순서는 변형문제 탭 안의 유형이 됨 (2026-11-28) — 저장·올리기·종이 모양은 inserts.js · orders.js 것을 그대로 씀
   ========================================================= */
const Variants = {
  tab: 'mx',            // 'mx' 변형문제 (banks.js, 처음 보이는 탭) / 'nt' 제목+동반의어 (notes.js) / 'l4' 수업용 자료 (lesson4.js) / 'vt' 단어 시험 (vocabtest.js) / 'wr' 서술형 (essays.js) / 'gm' 중등 문법문제 (grammar.js) / 'ed' 중등 영영풀이 (engdef.js)

  /* ---------- 탭 줄 고정: 스크롤해도 제목줄 바로 아래에 탭 줄이 남게 (시험+교재와 같은 방식) ---------- */
  stickTabs(main) {
    if (App.page !== 'variants' || !main) return;
    const h = $(':scope > .page-head', main);
    if (h) main.style.setProperty('--x7tabs', Math.max(0, h.offsetHeight - 26) + 'px');
    if (!this._stickOn) { this._stickOn = true; window.addEventListener('resize', debounce(() => this.stickTabs($('#main')), 100)); }
  },

  /* ---------- 제작 문구 안내 (2026-12-11, 2026-12-20 쉼표 모양으로 통일 · 바꿔 쓸 곳은 'XXX'): 탭마다 Claude('모고 변형문제' 프로젝트)에게 줄 파일 · 할 말 · 복사 ---------- */
  GUIDE: [
    { k: 'mx', label: '변형문제', items: [
      { t: '모의고사 변형문제 (문항 은행, 13단계)', f: '원문 zip (예: 26년 10월 고2_1단계_원문(탑재X).zip) — 없으면 문제지·해설지 PDF 2개',
        say: ["'2026년 10월 고2' 모의고사, 변형문제 만들어줘"],
        r: '한 번에 한 단계씩 해요. 다음 단계는 새 창에서 "\'2026년 10월 고2\' 모의고사, 변형문제 이어서 해줘"로. 결과 파일은 이 탭 파일 올리기로 올려요.' },
      { t: '모의고사 삽입·순서 문제', f: '원문 zip — 없으면 문제지·해설지 PDF 2개',
        say: ["'2026년 10월 고2' 모의고사, 삽입·순서 문제 만들어줘"],
        r: '삽입·순서 업로드 파일 2개가 나와요. 이 탭 파일 올리기로 올려요.' },
      { t: '교과서 변형문제 (8단계, 삽입·순서 포함)', f: '원문 zip (예: 영어2_능률 오_1과_1단계_원문(탑재X).zip) — 없으면 HWP 2개 (교과서 원문 + EXAM4YOU 내용정리 플러스)',
        say: ["교과서 '영어2 능률오 1과', 변형문제 만들어줘"],
        r: '문항 은행과 삽입·순서 파일이 나와요. 이 탭 파일 올리기로 올려요.' },
    ] },
    { k: 'nt', label: '제목+동반의어', items: [
      { t: '모의고사 제목+동반의어', f: '원문 zip — 없으면 문제지·해설지 PDF 2개',
        say: ["'2026년 10월 고2' 모의고사, 제목, 동반의어 만들어줘"], r: '이 탭 파일 올리기로 올려요.' },
      { t: '교과서 제목+동반의어', f: '원문 zip — 없으면 HWP 2개 (교과서 원문 + EXAM4YOU 내용정리 플러스)',
        say: ["교과서 '영어2 능률오 1과', 제목, 동반의어 만들어줘"], r: '이 탭 파일 올리기로 올려요.' },
    ] },
    { k: 'l4', label: '수업용 자료', items: [
      { t: '모의고사 수업용 자료 4종 (수업용 자료 · 한줄 해석 · 배열 서술형 · 백지노트)', f: '원문 zip — 없으면 문제지·해설지 PDF 2개',
        say: ["'2026년 10월 고2' 모의고사, 수업용 자료 4종 만들어줘"],
        r: '이 탭 파일 올리기로 올려요. 같은 회차의 제목+동반의어도 올려 두어야 4쪽이 다 그려져요.' },
    ] },
    { k: 'vt', label: '단어 시험', items: [
      { t: '모의고사 단어 DB', f: '원문 zip — 없으면 문제지·해설지 PDF 2개',
        say: ["'2026년 10월 고2' 모의고사, 단어 추출해줘"], r: '이 탭 파일 올리기로 올려요.' },
      { t: '교과서 단어 DB', f: '원문 zip — 없으면 HWP 2개 (교과서 원문 + EXAM4YOU 내용정리 플러스)',
        say: ["교과서 '영어2 능률오 1과', 단어 추출해줘"], r: '이 탭 파일 올리기로 올려요.' },
    ] },
    { k: 'wr', label: '서술형', items: [
      { t: '서술형 조건 파일', f: '이 탭 "추출하기"로 받은 파일',
        say: ['서술형에서 추출한 파일이야. 조건 파일 만들어줘.'], r: '이 탭 "조건 파일 올리기"로 올려요.' },
    ] },
    { k: 'gm', label: '중등 문법문제', items: [
      { t: '중등 문법 문제 은행 (6단계)', f: '파일 없음 — 학년 + 문법 이름만',
        say: ["'중2' '접속사 if', 문제 은행 만들어줘"],
        r: '1단계 계획을 확정하면 끝까지 이어서 해요. 문장 은행 · 개념정리 json 2개를 이 탭 파일 올리기로 함께 올려요.' },
    ] },
    { k: 'ed', label: '중등 영영풀이', items: [
      { t: '중등 영영풀이 단어 DB (과마다 1개)', f: '단어 자료 사진·PDF·HWP 등 (영영풀이 표 · 어휘 학습지) — 여러 과를 한꺼번에 줘도 돼요',
        say: ["'중2 YBM(김은형) 8과', 중등 영영풀이 단어 DB 만들어줘"],
        r: '과마다 json 1개가 나와요 (…_영영풀이.json). 이 탭 파일 올리기로 올려요. 여러 과를 한 번에 올려도 돼요.' },
    ] },
  ],
  copyText(txt) {
    const ok = () => toast('복사했습니다'), fall = () => {
      try { const ta = document.createElement('textarea'); ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
        document.execCommand('copy'); ta.remove(); ok(); } catch (e) { toast('복사하지 못했습니다'); }
    };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(txt).then(ok, fall); else fall();
  },
  guide() {
    let cur = 'mx';                     // 늘 변형문제 칩부터 (2026-12-13)
    const tabs = () => `<div class="xg-tabs">${this.GUIDE.map(g => `<button type="button" class="xg-tab${g.k === cur ? ' on' : ''}" data-xgtab="${g.k}">${esc(g.label)}</button>`).join('')}</div>`;
    const list = () => this.GUIDE.find(g => g.k === cur).items.map((it, i) => `<div class="xg-item">
        <div class="xg-t">${esc(it.t)}</div>
        <div class="xg-f"><span class="xg-lb">함께 줄 파일</span>${esc(it.f)}</div>
        ${it.say.map((s, j) => `<div class="xg-say"><span class="xg-lb">${it.say.length > 1 ? (j ? '이어 하기' : '처음') : '할 말'}</span><code>${esc(s)}</code>
          <button type="button" class="btn sm" data-xgcopy="${i}:${j}">복사</button></div>`).join('')}
        ${it.r ? `<div class="xg-r">${esc(it.r)}</div>` : ''}</div>`).join('');
    Modal.open({
      title: '제작 문구 안내', size: 'lg', autofocus: false,
      body: `<p class="small soft" style="margin:0 0 10px">Claude의 '모고 변형문제' 프로젝트 안 대화에서 말해요. 따옴표(' ') 안만 바꿔 쓰세요. 복사하면 따옴표는 빠져요.</p>
        <div data-xgtabs>${tabs()}</div><div data-xglist>${list()}</div>`,
      onMount: (b) => {
        b.addEventListener('click', (e) => {
          const tb = e.target.closest('[data-xgtab]');
          if (tb) { cur = tb.dataset.xgtab; $('[data-xgtabs]', b).innerHTML = tabs(); $('[data-xglist]', b).innerHTML = list(); return; }
          const cp = e.target.closest('[data-xgcopy]');
          if (cp) { const [i, j] = cp.dataset.xgcopy.split(':').map(Number); this.copyText(this.GUIDE.find(g => g.k === cur).items[i].say[j].replace(/'/g, '')); }   // 따옴표는 바꿔 쓸 곳 표시 — 복사할 땐 뺌 (2026-12-20)
        });
      },
      buttons: [{ text: '닫기', cls: 'primary', primary: true }],
    });
  },

  /* ---------- 공통 머리 · 탭 ---------- */
  headHtml() {
    return `<div class="page-head"><h1>변형 문제</h1>${Sync.headHtml()}</div>`;
  },
  tabsHtml() {
    const t = (k, label, n, x) => `<button data-xtab="${k}" class="${this.tab === k ? 'active' : ''}">${label}<span class="cnt">${n}</span>${x || ''}</button>`;
    // 서술형: 영작 조건이 필요한 문장이 있으면 '조건 −N' (2026-12-05)
    const cs = Essays.condStats(), left = cs.total - cs.ok;
    return `<div class="tabs">${t('mx', '변형문제', Banks.count())}${t('nt', '제목+동반의어', Notes.count())}${t('l4', '수업용 자료', Lesson4.count())}${t('vt', '단어 시험', VocabTest.count())}${t('wr', '서술형', Essays.count(), left ? `<span class="cnt x7-cneed" title="서술형 조건이 필요한 문장">조건 −${left}</span>` : '')}${t('gm', '중등 문법문제', Grammar.count())}${t('ed', '중등 영영풀이', EngDef.count())}</div>`;
  },
  tabClick(e) {
    const t = e.target.closest('[data-xtab]'); if (!t) return false;
    if (this.tab !== t.dataset.xtab) this.tab = t.dataset.xtab;
    App.render(); return true;
  },
  // 각 탭 화면의 클릭 처리에서 먼저 부른다. 처리했으면 true
  commonClick(e, main) {
    if (this.tabClick(e)) return true;
    if (Sync.click(e)) return true;
    return false;
  },

  render(main) {
    queueMicrotask(() => this.stickTabs(main));   // 어느 탭을 그려도 다 그린 뒤 탭 줄 고정 위치를 맞춘다
    if (this.tab === 'wr') { Essays.render(main); return; }
    if (this.tab === 'nt') { Notes.render(main); return; }
    if (this.tab === 'l4') { Lesson4.render(main); return; }
    if (this.tab === 'vt') { VocabTest.render(main); return; }
    if (this.tab === 'gm') { Grammar.render(main); return; }
    if (this.tab === 'ed') { EngDef.render(main); return; }
    this.tab = 'mx';
    Banks.render(main);
  },
};

/* 변형 문제 화면 전용 스타일 */
(function () {
  const st = document.createElement('style');
  st.textContent = `
/* 변형 문제: 탭 줄을 제목줄 아래에 고정 (--x7tabs = Variants.stickTabs가 넣는 제목줄 높이) */
#main[data-page="variants"] .x7-cneed { background: var(--warn-soft); color: #A9650B; }
#main[data-page="variants"] > .tabs { position: sticky; top: var(--x7tabs, 54px); z-index: 19; background: var(--bg); margin-top: -10px; padding-top: 10px; }
`;
  document.head.appendChild(st);
})();
