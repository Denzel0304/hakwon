/* =========================================================
   variants.js — 변형 문제 (변형문제 · 제목+동반의어 · 수업용 자료 · 단어 시험 · 서술형 · 중등 문법문제)
   예전 시험+교재 페이지의 서술형·삽입·순서 탭을 따로 뗀 페이지.
   서술형 탭은 essays.js(Essays), 변형문제 탭은 banks.js(Banks), 제목+동반의어 탭은 notes.js(Notes), 수업용 자료 탭은 lesson4.js(Lesson4), 단어 시험 탭은 vocabtest.js(VocabTest)가 그린다.
   중등 문법문제 탭은 grammar.js(Grammar)가 그린다 (2026-12-06 · 맨 오른쪽).
   제목 오른쪽 전체 내려받기 · 전체 올리기 · 동기화 상태는 sync.js(Sync)가 그린다 (2026-12-07).
   삽입·순서는 변형문제 탭 안의 유형이 됨 (2026-11-28) — 저장·올리기·종이 모양은 inserts.js · orders.js 것을 그대로 씀
   ========================================================= */
const Variants = {
  tab: 'mx',            // 'mx' 변형문제 (banks.js, 처음 보이는 탭) / 'nt' 제목+동반의어 (notes.js) / 'l4' 수업용 자료 (lesson4.js) / 'vt' 단어 시험 (vocabtest.js) / 'wr' 서술형 (essays.js) / 'gm' 중등 문법문제 (grammar.js)

  /* ---------- 탭 줄 고정: 스크롤해도 제목줄 바로 아래에 탭 줄이 남게 (시험+교재와 같은 방식) ---------- */
  stickTabs(main) {
    if (App.page !== 'variants' || !main) return;
    const h = $(':scope > .page-head', main);
    if (h) main.style.setProperty('--x7tabs', Math.max(0, h.offsetHeight - 26) + 'px');
    if (!this._stickOn) { this._stickOn = true; window.addEventListener('resize', debounce(() => this.stickTabs($('#main')), 100)); }
  },

  /* ---------- 공통 머리 · 탭 ---------- */
  headHtml() {
    return `<div class="page-head"><h1>변형 문제</h1>${Sync.headHtml()}</div>`;
  },
  tabsHtml() {
    const t = (k, label, n, x) => `<button data-xtab="${k}" class="${this.tab === k ? 'active' : ''}">${label}<span class="cnt">${n}</span>${x || ''}</button>`;
    // 서술형: 영작 조건이 필요한 문장이 있으면 '조건 −N' (2026-12-05)
    const cs = Essays.condStats(), left = cs.total - cs.ok;
    return `<div class="tabs">${t('mx', '변형문제', Banks.count())}${t('nt', '제목+동반의어', Notes.count())}${t('l4', '수업용 자료', Lesson4.count())}${t('vt', '단어 시험', VocabTest.count())}${t('wr', '서술형', Essays.count(), left ? `<span class="cnt x7-cneed" title="서술형 조건이 필요한 문장">조건 −${left}</span>` : '')}${t('gm', '중등 문법문제', Grammar.count())}</div>`;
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
