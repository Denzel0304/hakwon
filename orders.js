/* =========================================================
   orders.js — 글의 순서 문제 (변형문제 탭이 같이 쓰는 부분)
   · 문제는 Claude로 미리 만든 파일(형식 mg77-order-v1, .json)을 "파일 올리기"로 탑재한다
       위에서 고른 모의고사 교재에 붙는다 (파일 속 연도·월은 확인 창에 보여 주기만 함)
   · 저장: 이 PC에만 (2026-11-28 바꿈 — 변형문제 탭 은행과 같은 IndexedDB 'mg77_bank', Banks.saveLocal / localRecs, 로그아웃하면 지워짐)
       교재 하나에 기록 하나 { key: 교재id|#order, recs:[{ id, num, q:{ intro, A, B, C, answer }, updatedAt }] } (지문당 1문항)
       예전 meta 테이블(동기화)의 kind:'ordq' 기록은 Banks.migrate() 가 한 번 이 PC로 옮기고 지운다
       id 'OR_'+교재id+'_'+번호, { kind:'ordq', matId, num:'20' | '41-42', q:{ intro, A, B, C, answer:1~5 }, updatedAt }
   · 선택지는 고정: ① (A)-(C)-(B) ② (B)-(A)-(C) ③ (B)-(C)-(A) ④ (C)-(A)-(B) ⑤ (C)-(B)-(A)
   · 2026-12 정리: 예전 '순서' 탭 화면·인쇄 창은 변형문제 탭으로 합쳐져 지움.
       지금 이 파일은 변형문제(banks.js)가 같이 쓰는 것만 남김 — 파일 형식 검사(check), 선택지(OPTS), 기록 읽기(recs·rid),
       선택 지우기(clearSel), 종이 CSS(PAPER_CSS·ensureCss), 아래 화면 스타일(od-)
   ========================================================= */
const Orders = {
  FORMAT: 'mg77-order-v1',
  OPTS: ['ACB', 'BAC', 'BCA', 'CAB', 'CBA'],
  matId: '',
  sel: new Set(),         // 인쇄 창에서 고른 지문 (교재id|번호)

  /* ---------- 저장 ---------- */
  rid(matId, num) { return 'OR_' + matId + '_' + num; },
  numKey(n) { return parseInt(n, 10) || 0; },
  recs(matId) { return Banks.localRecs(matId, 'order').filter(r => r.q).sort((a, b) => this.numKey(a.num) - this.numKey(b.num)); },
  clearSel(matId) {
    [...this.sel].forEach(k => { if (k.startsWith(matId + '|')) this.sel.delete(k); });
  },

  /* ---------- 파일 올리기 ---------- */
  check(d) {
    if (!d || d.format !== this.FORMAT) return `순서 문제 파일이 아닙니다 (형식: ${this.FORMAT})`;
    const ex = d.exam || {};
    const y = +ex.year, mo = +ex.month, g = +ex.grade;
    if (!Number.isInteger(y) || y < 2000 || y > 2100) return '파일의 연도가 올바르지 않습니다';
    if (!Number.isInteger(mo) || mo < 1 || mo > 12) return '파일의 월이 올바르지 않습니다';
    if (!Number.isInteger(g) || g < 1 || g > 12) return '파일의 학년이 올바르지 않습니다';
    if (!Array.isArray(d.passages) || !d.passages.length) return '파일에 지문이 없습니다';
    const nums = new Set();
    for (const p of d.passages) {
      const num = String((p && p.num) || '').trim();
      if (!/^\d{1,2}(-\d{1,2})?$/.test(num)) return `지문 번호가 올바르지 않습니다: ${num || '(비어 있음)'}`;
      if (nums.has(num)) return `지문 번호가 겹칩니다: ${num}`;
      nums.add(num);
      const q = p.q;
      if (!q || typeof q !== 'object') return `${num}번 지문에 문제가 없습니다`;
      for (const k of ['intro', 'A', 'B', 'C']) if (typeof q[k] !== 'string' || !q[k].trim()) return `${num}번: ${k === 'intro' ? '주어진 글' : '(' + k + ')'}이 없습니다`;
      if (!Number.isInteger(q.answer) || q.answer < 1 || q.answer > 5) return `${num}번: 정답이 1~5가 아닙니다`;
    }
    return '';
  },

  /* ---------- 종이 CSS (표지+양식의 .pn-sheet 위에 더함 · 삽입 탭과 같은 글꼴·크기) ---------- */
  PAPER_CSS: `
.pn-sheet .od-dir{flex-shrink:0;display:flex;align-items:center;gap:3mm;margin:0 0 4mm;font-size:10pt;font-weight:700;color:var(--pn-ink)}
.pn-sheet .od-body{flex:1;min-height:0;display:flex}
.pn-sheet .od-col{flex:1 1 0;min-width:0;min-height:0;overflow:hidden;padding-right:4mm}
.pn-sheet .od-col + .od-col{padding:0 0 0 4mm;border-left:0.3mm solid var(--pn-line)}
.pn-sheet .od-q{padding-bottom:5mm}
.pn-sheet .od-qh{display:flex;align-items:center;gap:2mm;margin-bottom:1.4mm}
.pn-sheet .od-no{font-family:"Noto Serif KR",serif;font-size:11pt;font-weight:700;color:#1f272d}
.pn-sheet .od-src{font-family:"Gowun Batang",serif;font-size:7.5pt;font-weight:700;background:var(--pn-tag-bg);color:var(--pn-tag-ink);padding:0.3mm 2.2mm;border-radius:10mm;line-height:1.4}
.pn-sheet .od-given{border:0.3mm solid #39434a;padding:1.5mm 2.4mm;margin:0 0 1.8mm;font-family:"Noto Serif KR",serif;font-size:8.8pt;line-height:1.48;color:#1f272d;text-align:justify;overflow-wrap:anywhere}
.pn-sheet .od-tx{font-family:"Noto Serif KR",serif;font-size:8.8pt;line-height:1.5;color:#1f272d;text-align:justify;margin:0;overflow-wrap:anywhere}
.pn-sheet .od-tx + .od-tx{margin-top:1.2mm}
.pn-sheet .od-opts{display:grid;grid-template-columns:repeat(3,auto);justify-content:space-between;gap:0.6mm 3mm;margin-top:1.8mm;font-family:"Noto Serif KR",serif;font-size:8.6pt;color:#1f272d;white-space:nowrap}
.pn-sheet .od-akb{flex:1;min-height:0;display:flex;gap:5mm}
.pn-sheet .od-akc{flex:1 1 0;min-width:0}
.pn-sheet .od-akr{display:flex;align-items:center;gap:2mm;height:7mm;border-bottom:0.2mm solid var(--pn-line);font-size:10pt;color:#1f272d}
.pn-sheet .od-akn{flex:none;width:8mm;text-align:right;font-weight:700}
.pn-sheet .od-aka{flex:none;width:7mm;text-align:center;font-weight:700;font-size:12pt}
.pn-sheet .od-aks{flex:1;min-width:0;font-size:7.5pt;color:var(--pn-ink-soft);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
`,
  ensureCss() {
    if (document.getElementById('od-paper-css')) return;
    const st = document.createElement('style');
    st.id = 'od-paper-css';
    st.textContent = this.PAPER_CSS;
    document.head.appendChild(st);
  },
};

/* 순서 탭 화면 스타일 (테마 변수만 사용 · 나머지는 서술형 탭의 wx- 스타일을 같이 씀) */
(function () {
  const st = document.createElement('style');
  st.textContent = `
.od-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: 6px; margin-top: 10px; }
.od-card { display: flex; align-items: baseline; justify-content: center; gap: 5px; padding: 6px 8px; border: 1px solid var(--line-strong); border-radius: 8px; background: var(--surface); cursor: pointer; font-size: 13.5px; white-space: nowrap; }
.od-card span { font-size: 12px; color: var(--ink-mute); }
.od-card:hover { border-color: var(--accent); }
.od-card.on { background: var(--accent-soft); border-color: var(--accent); color: var(--accent-ink); }
.od-card.on span { color: var(--accent-ink); }
.od-tip { margin: 8px 2px 0; }
.od-ans { display: inline-block; margin-left: 8px; font-size: 12.5px; font-weight: 700; color: var(--accent-ink); background: var(--accent-soft); border-radius: 10px; padding: 0 8px; }
.od-scr { padding: 8px 4px 4px; line-height: 1.6; }
.od-sgiven { border: 1px solid var(--line-strong); border-radius: 6px; padding: 6px 10px; margin-bottom: 8px; }
.od-sp { margin: 0 0 6px; }
.od-th { cursor: zoom-in; }
`;
  document.head.appendChild(st);
})();
