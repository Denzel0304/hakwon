/* =========================================================
   inserts.js — 문장 삽입 문제 (변형문제 탭이 같이 쓰는 부분)
   · 문제는 Claude로 미리 만든 파일(형식 mg77-insert-v1, .json)을 "파일 올리기"로 탑재한다
       위에서 고른 모의고사 교재에 붙는다 (파일 속 연도·월은 확인 창에 보여 주기만 함 — 시행 월이 달라도 선생님이 고른 회차에 붙음)
       교재 연결은 이름·목록용일 뿐 다른 기능과 연동 없음
   · 저장: 이 PC에만 (2026-11-28 바꿈 — 변형문제 탭 은행과 같은 IndexedDB 'mg77_bank', Banks.saveLocal / localRecs, 로그아웃하면 지워짐)
       교재 하나에 기록 하나 { key: 교재id|#insert, recs:[{ id, num:'20' | '41-42', qs:[{ id:'20-1', given, body:[{ t, np? } | { m:'①' }], answer:1~5 }], updatedAt }] }
       예전 meta 테이블(동기화)의 kind:'inq' 기록은 Banks.migrate() 가 한 번 이 PC로 옮기고 지운다
   · 2026-12 정리: 예전 '삽입' 탭 화면·인쇄 창은 변형문제 탭으로 합쳐져 지움.
       지금 이 파일은 변형문제(banks.js)가 같이 쓰는 것만 남김 — 파일 형식 검사(check), 기록 읽기(recs·rid·nQs·mockMats),
       선택 지우기(clearSel), 문제 본문(bodyHtml), 글꼴 기다리기(fontsReady), 난수(rng), 종이 CSS(PAPER_CSS·ensureCss), 아래 화면 스타일(in-)
   ========================================================= */
const Inserts = {
  FORMAT: 'mg77-insert-v1',
  matId: '',              // 지금 보고 있는 교재
  sel: new Set(),         // 인쇄 창에서 고른 지문 (교재id|번호) — 앱을 켜 둔 동안 기억

  /* ---------- 저장 ---------- */
  rid(matId, num) { return 'IN_' + matId + '_' + num; },
  numKey(n) { return parseInt(n, 10) || 0; },
  recs(matId) { return Banks.localRecs(matId, 'insert').filter(r => Array.isArray(r.qs)).sort((a, b) => this.numKey(a.num) - this.numKey(b.num)); },
  nQs(recs) { return recs.reduce((n, r) => n + r.qs.length, 0); },
  mockMats() { return NP.sortMats(NP.examMats().filter(m => m.type === 'mock')); },
  clearSel(matId) {
    [...this.sel].forEach(k => { if (k.startsWith(matId + '|')) this.sel.delete(k); });
  },

  /* ---------- 파일 올리기 ---------- */
  // 파일 검사 → 오류 문장 (문제없으면 '')
  check(d) {
    if (!d || d.format !== this.FORMAT) return `삽입 문제 파일이 아닙니다 (형식: ${this.FORMAT})`;
    const ex = d.exam || {};
    const y = +ex.year, mo = +ex.month, g = +ex.grade;
    if (!Number.isInteger(y) || y < 2000 || y > 2100) return '파일의 연도가 올바르지 않습니다';
    if (!Number.isInteger(mo) || mo < 1 || mo > 12) return '파일의 월이 올바르지 않습니다';
    if (!Number.isInteger(g) || g < 1 || g > 12) return '파일의 학년이 올바르지 않습니다';
    if (!Array.isArray(d.passages) || !d.passages.length) return '파일에 지문이 없습니다';
    const nums = new Set(), ids = new Set();
    for (const p of d.passages) {
      const num = String((p && p.num) || '').trim();
      if (!/^\d{1,2}(-\d{1,2})?$/.test(num)) return `지문 번호가 올바르지 않습니다: ${num || '(비어 있음)'}`;
      if (nums.has(num)) return `지문 번호가 겹칩니다: ${num}`;
      nums.add(num);
      if (!Array.isArray(p.qs) || !p.qs.length) return `${num}번 지문에 문항이 없습니다`;
      for (const q of p.qs) {
        const id = String((q && q.id) || '');
        if (!id || ids.has(id)) return `${num}번 지문의 문항 번호가 없거나 겹칩니다: ${id}`;
        ids.add(id);
        if (typeof q.given !== 'string' || !q.given.trim()) return `${id}: 주어진 문장이 없습니다`;
        if (!Number.isInteger(q.answer) || q.answer < 1 || q.answer > 5) return `${id}: 정답이 1~5가 아닙니다`;
        if (!Array.isArray(q.body)) return `${id}: 본문이 없습니다`;
        const mk = q.body.filter(it => it && it.m).map(it => it.m).join('');
        if (mk !== '①②③④⑤') return `${id}: 위치 표시(①~⑤)가 올바르지 않습니다`;
        if (q.body.some(it => !it || (!it.m && typeof it.t !== 'string'))) return `${id}: 본문 문장 형식이 올바르지 않습니다`;
      }
    }
    return '';
  },

  /* ---------- 종이 ---------- */
  // 문제 본문: 문단 나누기 + ( ① ) 표시. 새 문단 첫 문장 앞의 표시는 새 문단 맨 앞에 둔다
  bodyHtml(q) {
    const ps = [[]], b = q.body;
    b.forEach((it, i) => {
      if (it.m) {
        const nx = b[i + 1];
        if (nx && !nx.m && nx.np && ps[ps.length - 1].length) ps.push([]);
        ps[ps.length - 1].push(`<span class="in-mk">(&nbsp;${it.m}&nbsp;)</span>`);
      } else {
        const prev = b[i - 1];
        if (it.np && !(prev && prev.m) && ps[ps.length - 1].length) ps.push([]);
        ps[ps.length - 1].push(esc(it.t));
      }
    });
    return ps.map(p => `<p class="in-tx">${p.join(' ')}</p>`).join('');
  },
  // 글꼴이 다 온 뒤에 재야 쪽 나누기가 인쇄와 같아진다
  async fontsReady() {
    const ln = document.getElementById('pr-paper-font');
    if (ln && !ln.sheet) await new Promise(r => { ln.addEventListener('load', r, { once: true }); ln.addEventListener('error', r, { once: true }); setTimeout(r, 4000); });
    if (!document.fonts || !document.fonts.load) return;
    const fs = ['16px "Gowun Dodum"', '700 16px "Gowun Batang"', '400 16px "Noto Serif KR"', '700 16px "Noto Serif KR"'];
    await Promise.race([Promise.all(fs.map(f => document.fonts.load(f).catch(() => null))), new Promise(r => setTimeout(r, 4000))]);
  },
  // 정해진 씨앗으로 늘 같은 순서가 나오는 난수
  rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  },

  /* ---------- 종이 CSS (표지+양식의 .pn-sheet 위에 더함 · 테마와 상관없이 고정) ---------- */
  PAPER_CSS: `
.pn-sheet .in-dir{flex-shrink:0;display:flex;align-items:center;gap:3mm;margin:0 0 4mm;font-size:10pt;font-weight:700;color:var(--pn-ink)}
.pn-sheet .in-body{flex:1;min-height:0;display:flex}
.pn-sheet .in-col{flex:1 1 0;min-width:0;min-height:0;overflow:hidden;padding-right:4mm}
.pn-sheet .in-col + .in-col{padding:0 0 0 4mm;border-left:0.3mm solid var(--pn-line)}
.pn-sheet .in-q{padding-bottom:5mm}
.pn-sheet .in-qh{display:flex;align-items:center;gap:2mm;margin-bottom:1.4mm}
.pn-sheet .in-no{font-family:"Noto Serif KR",serif;font-size:11pt;font-weight:700;color:#1f272d}
.pn-sheet .in-src{font-family:"Gowun Batang",serif;font-size:7.5pt;font-weight:700;background:var(--pn-tag-bg);color:var(--pn-tag-ink);padding:0.3mm 2.2mm;border-radius:10mm;line-height:1.4}
.pn-sheet .in-given{border:0.3mm solid #39434a;padding:1.5mm 2.4mm;margin:0 0 1.8mm;font-family:"Noto Serif KR",serif;font-size:8.8pt;line-height:1.48;color:#1f272d;text-align:justify;overflow-wrap:anywhere}
.pn-sheet .in-tx{font-family:"Noto Serif KR",serif;font-size:8.8pt;line-height:1.5;color:#1f272d;text-align:justify;text-indent:3mm;margin:0;overflow-wrap:anywhere}
.pn-sheet .in-tx + .in-tx{margin-top:0.8mm}
.pn-sheet .in-mk{white-space:nowrap;font-weight:700}
.pn-sheet .in-akb{flex:1;min-height:0;display:flex;gap:5mm}
.pn-sheet .in-akc{flex:1 1 0;min-width:0}
.pn-sheet .in-akr{display:flex;align-items:center;gap:2mm;height:7mm;border-bottom:0.2mm solid var(--pn-line);font-size:10pt;color:#1f272d}
.pn-sheet .in-akn{flex:none;width:8mm;text-align:right;font-weight:700}
.pn-sheet .in-aka{flex:none;width:7mm;text-align:center;font-weight:700;font-size:12pt}
.pn-sheet .in-aks{flex:1;min-width:0;font-size:7.5pt;color:var(--pn-ink-soft);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
`,
  ensureCss() {
    if (document.getElementById('in-paper-css')) return;
    const st = document.createElement('style');
    st.id = 'in-paper-css';
    st.textContent = this.PAPER_CSS;
    document.head.appendChild(st);
  },
};

/* 삽입 탭·인쇄 창 화면 스타일 (테마 변수만 사용 · 나머지는 서술형 탭의 wx- 스타일을 같이 씀) */
(function () {
  const st = document.createElement('style');
  st.textContent = `
.in-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: 6px; margin-top: 10px; }
.in-card { display: flex; align-items: baseline; justify-content: center; gap: 5px; padding: 6px 8px; border: 1px solid var(--line-strong); border-radius: 8px; background: var(--surface); cursor: pointer; font-size: 13.5px; white-space: nowrap; }
.in-card span { font-size: 12px; color: var(--ink-mute); }
.in-card:hover { border-color: var(--accent); }
.in-card.on { background: var(--accent-soft); border-color: var(--accent); color: var(--accent-ink); }
.in-card.on span { color: var(--accent-ink); }
.in-tip { margin: 8px 2px 0; }
.in-st { cursor: default; }
.in-st:hover { background: none; }
.in-ans { display: inline-block; margin-left: 6px; font-size: 12.5px; font-weight: 700; color: var(--accent-ink); background: var(--accent-soft); border-radius: 10px; padding: 0 8px; }
.in-body { margin-top: 4px; }
.in-smk { color: var(--accent-ink); }
.in-grp .wx-sn { width: auto; min-width: 22px; }
.in-th { cursor: zoom-in; }
`;
  document.head.appendChild(st);
})();
