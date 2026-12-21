/* =========================================================
   notes.js — 변형 문제 › 제목+동반의어 탭 (모의고사 지문별 학습 노트 + 단어 시험)
   · 올리는 파일: mg77-note-v1 (Claude로 만든 '제목+동반의어' 파일, 회차 하나 = 지문 18개)
       지문마다 영어 원문·해석·본문(밑줄 번호·주제문 표시) · 주제 3 · 제목 3 · 요지(주장) 0~2 · 밑줄 어구(뜻·동의어·반의어) · 주제·제목 단어(뜻·동의어)
     → 이 PC에만 저장 (변형문제 탭과 같은 IndexedDB 'mg77_bank', 기록 key = 교재id|#note, 로그아웃하면 Banks.wipe() 로 함께 지워짐)
       기록: { key, matId, kind:'#note', at, exam, passages:[파일 속 지문 그대로] } — 같은 교재에 다시 올리면 바뀜
     위에서 고른 모의고사 교재에 붙는다 (파일 속 연도·월·학년은 확인 창에서 다르면 알려 주기만 함)
   · 내려받기: 이 회차 = 올린 파일 그대로(json) / 모두 = 회차마다 json 을 zip 하나로 → 그대로 다시 올릴 수 있음
   · 인쇄 (학습 노트): 범위(회차별 지문) → 지문마다 새 쪽에서 시작
       첫 쪽 = 지문(밑줄 ①② · 주제문 굵게) → 해석 → 주제·제목·요지 (늘 한 쪽에. 넉넉한 간격부터 맞춰 보고 넘치면 간격 → 글자 순으로 줄임)
       둘째 쪽부터 = 주제·제목 단어 표(뜻·동의어) → 밑줄 어구 표(뜻·동의어·반의어)
       종이·머리글(학원명·날짜·이름)·인쇄 방식은 변형문제 탭 인쇄 창과 같음 (Prints.kit). 이름 칸은 늘 빈 줄
   · 단어 시험: 범위(회차별 지문) · 유형(영→한 · 동의어 쓰기 · 반의어 쓰기, 여러 개 고르면 고르게 나눠 섞음)
       · 단어(밑줄 어구 · 주제·제목 단어 · 동의어 · 반의어 — 영→한 문항 풀, 동의어·반의어 쓰기는 밑줄 어구·주제·제목 단어에서만)
       · 문항 수 → 시험지 한 장 안에서 같은 철자는 한 번만, 지문별로 고르게
       종이는 학생 › 단어 출제의 50칸 시험지·정답지 양식 그대로 (Vocas.kit)
       시험지 + 정답지 1부만 만들고 부수는 인쇄창에서 정함 (모두 같은 시험지)
   · 교과서 (2026-12-05 추가, 변형문제 탭 banks.js 와 같은 규칙 — Banks.grp · groups · gName · gShort · numLabel · sameUnit 을 그대로 씀)
       붙는 곳 = 교과서 과 (교재id.단위id 가상 기록) → 기록 key = 교재id.단위id|#note, 지문 = 본문1~ (파일 num '1'~)
       파일 exam 의 교과서 표시 { src:'text', book, unit } (textbook-note 스킬 note_tb.py 가 붙임)
         → 교과서 파일은 모의고사 회차에, 표시 없는 파일(모의고사 파일)은 교과서 과에 올리지 못함
         → 고른 과와 unit 이 다르면 같은 교과서의 맞는 과로 바꿔 올림 (없으면 경고)
       주제·제목·요지·단어가 없는 본문이 있음 (출제 기준대로 비움) → 빈 칸은 화면·인쇄에서 숨김
       인쇄·단어 시험 = 위에서 고른 회차·과 하나의 지문만 (안 고르면 열지 않음 · 학교 시험 범위 칸 없앰, 2026-12-15)
   ========================================================= */
const Notes = {
  FORMAT: 'mg77-note-v1',
  KIND: '#note',
  CIR: '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳',
  KIND_NAME: { basic: '기본', synonym: '동의어', structure: '구조' },
  WTYPES: [['ek', '영→한'], ['syn', '동의어 쓰기'], ['ant', '반의어 쓰기']],
  WSRC: [['wd', '주제·제목 단어'], ['ul', '밑줄 어구'], ['syn', '동의어'], ['ant', '반의어']],   // 인쇄 순서(주제·제목 단어 → 밑줄 어구)와 같게

  matId: '',              // 지금 보고 있는 교재
  openNum: '',            // 화면에서 펼쳐 본 지문 번호 (하나만)
  _upMat: '',
  // 인쇄 창 · 단어 시험 창이 같이 씀 (앱을 켜 둔 동안 기억)
  sel: new Set(),         // 고른 지문 (교재id|번호)
  examId: '',
  pr: { date: '' },      // 학생 이름 칸은 종이에 빈 줄로 나옴 (학생이 직접 씀)
  set: null,              // { duplex, answer } — 이 기기에 저장
  LS: 'mg77_nt_settings',
  // 단어 시험 조건
  wt: { types: new Set(['ek']), src: new Set(['ul', 'wd']), n: '', order: 'rand', cls: '', school: '' },   // n '' = 출제할 수 있는 단어 전체 · order: rand(무작위) | seq(문항 번호 순서대로 — 암기장용) · school: 시험지 '학교' 칸 (cls: 고른 반)
  seed: 1 + Math.floor(Math.random() * 2147483646),   // 2026-12-20: 앱을 켤 때마다 다른 시험지 (예전엔 1로 고정)
  availN: 0,              // 지금 범위·유형에서 출제할 수 있는 단어 수 (문항 수 칸을 비워 두면 이만큼)
  _tok: 0,
  _cache: null,           // 학습 노트 쪽 나누기 { key, pages:[[본문]] }

  // 학교 시험 범위는 변형문제 탭(Banks)의 것을 그대로 빌려 씀 (this = Notes) — 범위에 모의고사나 교과서가 있는 시험
  examList: Banks.examListBk, examLabel: Banks.examLabel, examSelHtml: Banks.examSelHtml,

  numKey(n) { return parseInt(n, 10) || 0; },
  cir(n) { return this.CIR[n - 1] || `(${n})`; },

  /* ---------- 저장 (Banks 의 IndexedDB 를 같이 씀) ---------- */
  key(matId) { return matId + '|' + this.KIND; },
  rec(matId) { const r = Banks.files.get(this.key(matId)); return r && Array.isArray(r.passages) ? r : null; },
  passages(matId) { const r = this.rec(matId); return r ? r.passages.slice().sort((a, b) => this.numKey(a.num) - this.numKey(b.num)) : []; },
  mockMats() { return Inserts.mockMats(); },
  // 붙는 곳: 모의고사 회차 + 교과서 과 (변형문제 탭과 같음)
  groups() { return Banks.groups(); },
  // 노트가 있는 교재 → [{ m, ps:[지문] }]
  dataMats() { return this.groups().map(m => ({ m, ps: this.passages(m.id) })).filter(x => x.ps.length); },
  // 인쇄 창 · 단어 시험 창에 보이는 교재 = 위에서 고른 회차·과 하나 (2026-12-15 · 수업용 자료 · 단어 시험 탭도 빌려 씀)
  pdm() { return this.dataMats().filter(d => d.m.id === this.matId); },
  // 탭 옆 숫자: 노트가 올라간 모의고사 회차 + 교과서 과 수
  count() { return this.groups().filter(m => this.rec(m.id)).length; },
  lab(m, n) { return Banks.numLabel(m, n); },
  stat(ps) {
    let u = 0, w = 0, s = 0, a = 0;
    ps.forEach(p => { u += p.underlines.length; w += p.words.length; s += p.underlines.reduce((n, x) => n + x.syn.length, 0) + p.words.reduce((n, x) => n + x.syn.length, 0); a += p.underlines.reduce((n, x) => n + x.ant.length, 0); });
    return { u, w, s, a };
  },

  /* =========================================================
     화면 (제목+동반의어 탭)
     ========================================================= */
  render(main) {
    if (!Banks.loaded) {
      main.innerHTML = stickWrap(Variants.headHtml() + Variants.tabsHtml()) + '<div class="panel"><div class="empty">불러오는 중…</div></div>';
      main.onclick = (e) => { Variants.commonClick(e, main); };
      main.onchange = null; main.oninput = null; main.onkeydown = null;
      Banks.load().then(() => { if (App.page === 'variants' && Variants.tab === 'nt') App.render(); });
      return;
    }
    const mats = this.mockMats(), texts = Banks.textMats();
    if (this.matId && !Banks.grp(this.matId)) this.matId = '';
    const m = this.matId ? Banks.grp(this.matId) : null;
    const opt = (x) => { const n = this.passages(x.id).length; return `<option value="${x.id}" ${m && m.id === x.id ? 'selected' : ''}>${esc(Banks.gName(x))}${n ? ` (${n}지문)` : ''}</option>`; };
    let h = stickOpen() + Variants.headHtml() + Variants.tabsHtml();
    h += `<div class="toolbar"><select data-ntmat style="min-width:280px"><option value="">교재를 고르세요</option>${mats.length ? `<optgroup label="${MAT_TYPE.mock}">${mats.map(opt).join('')}</optgroup>` : ''}${texts.map(t => `<optgroup label="${MAT_TYPE.text} · ${esc(t.name)}">${t.units.map(u => opt(Banks.textGrp(t, u))).join('')}</optgroup>`).join('')}</select>
      <span style="flex:1"></span>
      <button class="btn" data-nta="down" title="${m ? `이 ${Banks.gWord(m)}의 제목+동반의어 파일(json)을 내려받음` : '모든 회차·과의 제목+동반의어 파일을 zip 하나로 내려받음'}">${m ? `이 ${Banks.gWord(m)} 내려받기` : '모두 내려받기'}</button>
      <button class="btn wx-condbtn" data-nta="up">파일 올리기</button><button class="btn nt-testbtn" data-nta="test">단어 시험</button><button class="btn primary" data-nta="print">인쇄</button>
      <input type="file" data-ntfile accept=".json,application/json" hidden></div>${stickClose()}`;
    if (Banks.loadErr) h += '<div class="panel"><div class="empty">이 PC의 저장소를 열지 못했습니다. 브라우저를 다시 열어 보세요.</div></div>';
    h += m ? this.matHtml(m) : this.overviewHtml(this.groups());
    main.innerHTML = h;
    main.onclick = (e) => this.onClick(e, main);
    main.onchange = (e) => {
      if (e.target.matches('[data-ntmat]')) { this.matId = e.target.value; this.openNum = ''; App.render(); return; }
      if (e.target.matches('[data-ntfile]')) { const f = (e.target.files || [])[0]; e.target.value = ''; if (f) this.upload(f); }
    };
    main.oninput = null;
    main.onkeydown = null;
  },

  // 교재를 고르기 전: 노트가 있는 교재 목록
  overviewHtml(mats) {
    if (!mats.length) return '<div class="panel"><div class="empty">등록된 모의고사·교과서 교재가 없습니다.</div></div>';
    const list = this.dataMats();
    if (!list.length) return '<div class="panel"><div class="empty">올린 제목+동반의어 파일이 없습니다. 위에서 모의고사 회차나 교과서 과를 고른 뒤 “파일 올리기”로 Claude가 만든 파일(.json)을 올리세요.</div></div>';
    const row = ({ m, ps }, cls) => {
      const s = this.stat(ps);
      return `<tr class="click ${cls}" data-ntgo="${m.id}"><td class="nowrap"><span class="np-tag ${m.type}">${MAT_TYPE[m.type]}</span></td><td class="nowrap"><b>${esc(Banks.gName(m))}</b></td>
        <td class="num">${ps.length}</td><td class="num">${s.u}</td><td class="num">${s.w}</td><td class="num">${s.s}</td><td class="num">${s.a}</td><td class="nowrap">${esc(String(this.rec(m.id).at || '').slice(0, 10))}</td></tr>`;
    };
    const sum = (xs, fmt) => fmt(xs.reduce((n, x) => n + x.ps.length, 0)) + '지문';
    return `${Banks.ovBar()}<div class="tbl-wrap"><table class="tbl compact ov-tbl"><thead><tr><th>종류</th><th>이름</th><th class="num">지문</th><th class="num">밑줄 어구</th><th class="num">단어</th><th class="num">동의어</th><th class="num">반의어</th><th>올린 날</th></tr></thead><tbody>${Banks.ovBody('nt', list, 8, row, sum)}</tbody></table></div>`;
  },

  matHtml(m) {
    const ps = this.passages(m.id);
    let h = `<div class="panel"><div class="wx-bar"><span class="np-tag ${m.type}">${MAT_TYPE[m.type]}</span><b class="wx-mname">${esc(Banks.gName(m))}</b>
      <span class="small soft">${ps.length}지문</span><span style="flex:1"></span>
      ${ps.length ? `<button type="button" class="btn sm ghost danger" data-nta="del">이 ${Banks.gWord(m)} 삭제</button>` : ''}</div>`;
    if (!ps.length) return h + `<div class="empty">이 ${m.isText ? '과' : '모의고사'}에 올린 제목+동반의어 파일이 없습니다. “파일 올리기”로 파일을 올리세요.</div></div>`;
    const s = this.stat(ps);
    h += `<div class="bk-files"><span class="bk-file"><b>밑줄 어구</b> ${s.u}개</span><span class="bk-file"><b>주제·제목 단어</b> ${s.w}개</span><span class="bk-file"><b>동의어</b> ${s.s}개</span><span class="bk-file"><b>반의어</b> ${s.a}개</span></div>`;
    if (!ps.some(p => String(p.num) === this.openNum)) this.openNum = '';
    h += `<div class="in-cards">${ps.map(p => `<button type="button" class="in-card${String(p.num) === this.openNum ? ' on' : ''}" data-ntopen="${esc(p.num)}"><b>${esc(this.lab(m, p.num))}</b><span>${p.underlines.length}·${p.words.length}</span></button>`).join('')}</div>`;
    if (!this.openNum) return h + '<p class="small muted in-tip">번호를 누르면 그 지문의 내용이 아래에 나와요. (번호 옆 숫자: 밑줄 어구·단어 수)</p></div>';
    const p = ps.find(x => String(x.num) === this.openNum);
    return h + this.screenPassage(m, p) + '</div>';
  },
  // 화면: 지문 하나 펼쳐 보기 (빈 주제·제목·요지·단어 칸은 숨김)
  screenPassage(m, p) {
    const syn = (l) => l.length ? l.map(x => `<span class="nt-sy"><b>${esc(x.w)}</b> <span class="soft">${esc(x.ko)}</span></span>`).join('') : '<span class="soft">—</span>';
    const exprs = (label, list) => list.length ? `<div class="nt-xg"><div class="nt-xl">${label}</div><div>${list.map(x => `<div class="nt-x"><span class="nt-k">${esc(this.KIND_NAME[x.kind] || x.kind)}</span><span><b>${esc(x.en)}</b><br><span class="small soft">${esc(x.ko)}</span></span></div>`).join('')}</div></div>` : '';
    return `<div class="wx-grp nt-grp"><div class="wx-gh"><b class="wx-gl">${esc(this.lab(m, p.num))}</b><span class="small soft">${esc(p.gist_type || '')}</span><span style="flex:1"></span>
        <button type="button" class="btn sm ghost" data-ntopen="${esc(p.num)}">접기</button></div>
      <div class="nt-en">${this.bodyHtml(p, 'nt-sb')}</div>
      <div class="nt-ko small">${esc(p.ko)}</div>
      ${exprs('주제', p.topics)}${exprs('제목', p.titles)}${exprs(p.gist_type || '요지', p.gists)}
      <div class="tbl-wrap" style="margin-top:10px"><table class="tbl compact nt-tbl"><thead><tr><th class="num">번호</th><th>밑줄 어구</th><th>뜻</th><th>동의어</th><th>반의어</th></tr></thead><tbody>
        ${p.underlines.map(u => `<tr><td class="num">${this.cir(u.n)}</td><td class="nowrap"><b>${esc(u.head || u.t)}</b></td><td>${esc(u.ko)}</td><td>${syn(u.syn)}</td><td>${syn(u.ant)}</td></tr>`).join('')}</tbody></table></div>
      ${p.words.length ? `<div class="tbl-wrap" style="margin-top:10px"><table class="tbl compact nt-tbl"><thead><tr><th>주제·제목 단어</th><th>뜻</th><th>동의어</th></tr></thead><tbody>
        ${p.words.map(w => `<tr><td class="nowrap"><b>${esc(w.w)}</b></td><td>${esc(w.ko)}</td><td>${syn(w.syn)}</td></tr>`).join('')}</tbody></table></div>` : ''}</div>`;
  },
  // 본문 → 문단 HTML (밑줄 앞에 ①② · 주제문은 topicCls 로 굵게) — 화면·종이 같이 씀
  bodyHtml(p, topicCls) {
    const paras = [[]];
    (p.body || []).forEach((s, i) => {
      if (s.np && i && paras[paras.length - 1].length) paras.push([]);
      const t = (s.parts || []).map(x => x.u !== undefined ? `<span class="nt-mk">${this.cir(x.n)}</span><u>${esc(x.u)}</u>` : esc(x.t || '')).join('');
      paras[paras.length - 1].push(s.topic ? `<span class="${topicCls}">${t}</span>` : t);
    });
    return paras.map(ss => `<p>${ss.join(' ')}</p>`).join('');
  },

  onClick(e, main) {
    if (Variants.commonClick(e, main)) return;
    if (Banks.ovClick('nt', e)) return;   // 목록 접기·펼치기
    const go = e.target.closest('tr[data-ntgo]');
    if (go) { this.matId = go.dataset.ntgo; this.openNum = ''; App.render(true); return; }
    const op = e.target.closest('[data-ntopen]');
    if (op) { const n = op.dataset.ntopen; this.openNum = this.openNum === n ? '' : n; App.render(); return; }
    const b = e.target.closest('[data-nta]');
    if (!b || b.disabled) return;
    const a = b.dataset.nta;
    if (a === 'up') {
      const m = this.matId ? Banks.grp(this.matId) : null;
      if (!m) { toast('먼저 위에서 파일을 올릴 모의고사 회차나 교과서 과를 고르세요.'); $('[data-ntmat]', main).focus(); return; }
      this._upMat = m.id;
      $('[data-ntfile]', main).click(); return;
    }
    if (a === 'print' || a === 'test') {   // 인쇄 · 단어 시험 = 위에서 고른 회차·과 하나만 (2026-12-15)
      if (!this.matId || !Banks.grp(this.matId)) { toast(`먼저 위에서 ${a === 'print' ? '인쇄할' : '단어 시험을 낼'} 모의고사 회차나 교과서 과를 고르세요.`); $('[data-ntmat]', main).focus(); return; }
      if (a === 'print') this.openPrint(); else this.openTest();
      return;
    }
    if (a === 'del') { this.del(this.matId); return; }
    if (a === 'down') { this.download(this.matId ? Banks.grp(this.matId) : null); return; }
  },

  async del(matId) {
    const m = Banks.grp(matId), r = this.rec(matId); if (!m || !r) return;
    if (!await confirmDlg(`“${Banks.gName(m)}”의 제목+동반의어 ${r.passages.length}지문을 지울까요?\n(모든 기기에서 지워집니다. 휴지통에서 30일 동안 되살릴 수 있어요)`, '삭제', true)) return;
    try { await Banks.dbDel(this.key(matId)); }
    catch (e) { alertDlg('지우지 못했습니다', '이 PC의 저장소에서 지우지 못했습니다. 다시 해 보세요.'); return; }
    [...this.sel].forEach(k => { if (k.startsWith(matId + '|')) this.sel.delete(k); });
    this._cache = null; this.openNum = '';
    toast(`이 ${Banks.gWord(m)}의 제목+동반의어를 지웠습니다`);
    App.render();
  },

  /* ---------- 내려받기 ---------- */
  fileName(m) { return m.isText ? `${Banks.textBase(m)}_제목동반의어.json` : `${String(m.year).slice(-2)}년 ${m.month}월 ${gradeLabel(m.grade)}_제목동반의어.json`; },
  // 교과서: 올릴 때 받은 exam 을 그대로 되돌려 줌 (없으면 교과서 표시를 새로 만듦 — 변형문제 탭과 같음)
  exportText(m) {
    const r = this.rec(m.id);
    const exam = m.isText
      ? Object.assign({}, r.exam || { year: new Date().getFullYear(), month: 1, grade: 10, title: `${m.mat.name}_${m.unit.name}`, src: 'text', book: m.mat.name, unit: m.unit.name })
      : Object.assign({}, r.exam || {}, { year: +m.year, month: +m.month, grade: +m.grade });
    return JSON.stringify({ format: this.FORMAT, exam, passages: r.passages });
  },
  download(m) {
    const list = m ? [m] : this.dataMats().map(d => d.m);
    if (!list.length || (m && !this.rec(m.id))) { toast('내려받을 파일이 없습니다.'); return; }
    let blob, name;
    if (m) { blob = new Blob([this.exportText(m)], { type: 'application/json' }); name = this.fileName(m); }
    else { blob = Banks.zip(list.map(x => ({ name: this.fileName(x), text: this.exportText(x) }))); name = `제목동반의어_모든 회차_${todayStr()}.zip`; }   // 교과서 과도 같은 zip 에 (파일 이름에 교재·과)
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast(m ? '파일을 내려받았습니다' : `${list.length}개 회차·과를 zip으로 내려받았습니다`);
  },

  /* ---------- 파일 올리기 ---------- */
  // 파일 검사 → 오류 문장 (문제없으면 '')
  check(d) {
    const ex = d.exam || {};
    const y = +ex.year, mo = +ex.month, g = +ex.grade;
    if (!Number.isInteger(y) || y < 2000 || y > 2100) return '파일의 연도가 올바르지 않습니다';
    if (!Number.isInteger(mo) || mo < 1 || mo > 12) return '파일의 월이 올바르지 않습니다';
    if (!Number.isInteger(g) || g < 1 || g > 12) return '파일의 학년이 올바르지 않습니다';
    if (!Array.isArray(d.passages) || !d.passages.length) return '파일에 지문이 없습니다';
    const nums = new Set();
    const L = (n) => ex.src === 'text' ? `본문${n}` : `${n}번`;   // 오류 문장의 지문 이름 (교과서 = 본문1)
    const arr = (v) => Array.isArray(v);
    const pairs = (l) => arr(l) && l.every(x => x && typeof x.w === 'string' && x.w.trim() && typeof x.ko === 'string');
    for (const p of d.passages) {
      const num = String((p && p.num) || '');
      if (!/^\d{1,2}(-\d{1,2})?$/.test(num) || nums.has(num)) return `지문 번호가 없거나 겹칩니다: ${num}`;
      nums.add(num);
      if (!arr(p.body) || !p.body.length || !p.body.every(s => s && arr(s.parts))) return `${L(num)}: 본문이 없습니다`;
      if (!arr(p.underlines) || !arr(p.words) || !arr(p.topics) || !arr(p.titles) || !arr(p.gists)) return `${L(num)}: 칸이 빠졌습니다 (밑줄 어구·단어·주제·제목·요지)`;
      const ns = [].concat(...p.body.map(s => s.parts.filter(x => x.u !== undefined).map(x => x.n)));
      if (ns.join(',') !== p.underlines.map(u => u.n).join(',')) return `${L(num)}: 본문 밑줄 번호와 밑줄 어구 목록이 맞지 않습니다`;
      for (const u of p.underlines) if (typeof u.t !== 'string' || typeof u.ko !== 'string' || !pairs(u.syn) || !pairs(u.ant)) return `${L(num)} 밑줄 ${u.n}: 뜻·동의어·반의어가 올바르지 않습니다`;
      for (const w of p.words) if (typeof w.w !== 'string' || !w.w.trim() || typeof w.ko !== 'string' || !pairs(w.syn)) return `${L(num)} 단어 ${w.w || ''}: 뜻·동의어가 올바르지 않습니다`;
      for (const x of [].concat(p.topics, p.titles, p.gists)) if (!x || typeof x.en !== 'string' || typeof x.ko !== 'string') return `${L(num)}: 주제·제목·요지 문장이 올바르지 않습니다`;
    }
    return '';
  },
  async upload(f) {
    let m = Banks.grp(this._upMat || this.matId);
    if (!m) { toast('먼저 위에서 파일을 올릴 모의고사 회차나 교과서 과를 고르세요.'); return; }
    let d = null;
    try { d = JSON.parse(await f.text()); } catch (e) { d = null; }
    if (!d) { alertDlg('올릴 수 없는 파일', `${f.name}: 파일을 읽지 못했습니다 (JSON 파일이 아닙니다)`); return; }
    if (d.format !== this.FORMAT) { alertDlg('올릴 수 없는 파일', `${f.name}: 제목+동반의어 파일이 아닙니다 (형식: ${d.format || '없음'})${d.format === Banks.FORMAT || d.format === Inserts.FORMAT || d.format === Orders.FORMAT ? '\n변형문제·삽입·순서 파일은 변형문제 탭에서 올리세요.' : ''}`); return; }
    const er = this.check(d);
    if (er) { alertDlg('올릴 수 없는 파일', `${f.name}: ${er}`); return; }
    // 교과서 파일 ↔ 모의고사 회차, 모의고사 파일 ↔ 교과서 과는 올리지 않음
    const isTextFile = !!(d.exam && d.exam.src === 'text');
    if (!m.isText && isTextFile) { alertDlg('올릴 수 없는 파일', `${f.name}: 교과서 파일입니다 (${d.exam.title || d.exam.unit || ''}) — 위에서 교과서 과를 고르고 올리세요`); return; }
    if (m.isText && !isTextFile) { alertDlg('올릴 수 없는 파일', `${f.name}: 모의고사 파일입니다 (교과서 표시가 없음) — 위에서 모의고사 회차를 고르고 올리세요`); return; }
    // 교과서: 파일의 과가 고른 과와 다르면 같은 교과서의 그 과로 바꿔 올림 (변형문제 탭과 같음)
    let moved = '';
    if (m.isText && d.exam.unit && !Banks.sameUnit(d.exam.unit, m.unit.name)) {
      const u = (m.mat.units || []).find(x => Banks.sameUnit(d.exam.unit, x.name));
      if (u) { moved = `\n(파일이 “${String(d.exam.unit).trim()}” 파일이라서 고른 “${m.unit.name}” 대신 “${u.name}”에 올립니다)`; m = Banks.textGrp(m.mat, u); }
    }
    const old = this.rec(m.id);
    const warnTxt = m.isText ? Banks.misText(m, d)
      : (+m.year !== +d.exam.year || +m.month !== +d.exam.month || +m.grade !== +d.exam.grade) ? '파일과 고른 교재의 연도·월·학년이 다릅니다. 회차를 다시 확인하세요.' : '';
    const warn = !!warnTxt;
    const s = this.stat(d.passages);
    const msg = `올릴 곳: “${Banks.gName(m)}”${moved}\n\n · ${d.passages.length}지문 · 밑줄 어구 ${s.u}개 · 단어 ${s.w}개 · 동의어 ${s.s}개 · 반의어 ${s.a}개`
      + (old ? `\n · 있던 ${old.passages.length}지문을 바꿈` : '')
      + '\n\n서버에 저장되어 다른 기기에도 자동으로 같아집니다.'
      + (warn ? `\n\n※ ${warnTxt}` : '');
    if (!await confirmDlg(msg, '올리기', warn || !!old)) return;
    const passages = d.passages.map(p => Object.assign({}, p, { num: String(p.num).trim() }));
    try { await Banks.dbPut({ key: this.key(m.id), matId: m.id, kind: this.KIND, at: new Date().toISOString(), exam: d.exam, passages }); }
    catch (e) { alertDlg('저장하지 못했습니다', '이 PC의 저장 공간에 넣지 못했습니다. 브라우저 저장 공간을 확인해 주세요.'); return; }
    [...this.sel].forEach(k => { if (k.startsWith(m.id + '|')) this.sel.delete(k); });
    this._cache = null; this.openNum = '';
    this.matId = m.id;
    toast(`${Banks.gName(m)} · ${passages.length}지문을 올렸습니다`);
    App.render();
  },

  /* =========================================================
     인쇄 창 · 단어 시험 창 공통 (범위 · 학생 · 설정)
     ========================================================= */
  loadSet() {
    if (this.set) return;
    this.set = { duplex: true, answer: true };
    let s = null;
    try { s = JSON.parse(localStorage.getItem(this.LS) || 'null'); } catch (e) { s = null; }
    if (s && typeof s.duplex === 'boolean') this.set.duplex = s.duplex;
    if (s && typeof s.answer === 'boolean') this.set.answer = s.answer;
  },
  saveSet() { try { localStorage.setItem(this.LS, JSON.stringify(this.set)); } catch (e) { /* 저장 못 해도 이번에는 그대로 씀 */ } },
  // Banks.examGks 에 넘길 모양 { m, its:[{ gk, num }] }
  gkMats(dm) { return dm.map(({ m, ps }) => ({ m, its: ps.map(p => ({ gk: m.id + '|' + p.num, num: p.num })) })); },
  // 고른 지문 → [{ m, p, gk }] (회차 순서 · 번호 순서)
  picked(dm) {
    const out = [];
    dm.forEach(({ m, ps }) => ps.forEach(p => { const gk = m.id + '|' + p.num; if (this.sel.has(gk)) out.push({ m, p, gk }); }));
    return out;
  },
  // 열 때: 없어진 지문은 선택에서 빼고, 아무것도 안 골랐으면 보고 있던 교재 전체
  prepSel(dm) {
    const live = new Set(); dm.forEach(({ m, ps }) => ps.forEach(p => live.add(m.id + '|' + p.num)));
    [...this.sel].forEach(k => { if (!live.has(k)) this.sel.delete(k); });
    if (!this.sel.size && this.matId) dm.filter(d => d.m.id === this.matId).forEach(({ m, ps }) => ps.forEach(p => this.sel.add(m.id + '|' + p.num)));
  },
  // 범위: 모의고사별 체크 + 지문 칩 (칩 숫자 = cntFn)
  selHtml(dm, cntFn) {
    return dm.map(({ m, ps }) => {
      const on = ps.filter(p => this.sel.has(m.id + '|' + p.num)).length;
      return `<div class="wx-psm"><label class="chk wx-psmh"><input type="checkbox" data-ntsm="${m.id}" ${on === ps.length ? 'checked' : ''}${on && on < ps.length ? ' data-indet' : ''}>
        <span class="np-tag ${m.type}">${MAT_TYPE[m.type]}</span><b>${esc(Banks.gName(m))}</b></label>
        <div class="np-chips">${ps.map(p => `<button type="button" class="np-c sm ${this.sel.has(m.id + '|' + p.num) ? 'on' : ''}" data-ntsg="${esc(m.id + '|' + p.num)}">${esc(this.lab(m, p.num))}${cntFn ? `<small class="wx-cnt">${cntFn(m, p)}</small>` : ''}</button>`).join('')}</div></div>`;
    }).join('');
  },
  rangeSecHtml(dm, cntFn) {
    return `<div class="pr-sec"><h2>범위</h2>
      <div class="wx-psbtn"><button type="button" class="btn sm" data-nta="p-all">전체 선택</button><button type="button" class="btn sm" data-nta="p-none">선택 해제</button></div>
      <div class="wx-pslist" data-ntsel>${this.selHtml(dm, cntFn)}</div></div>`;
  },
  // 범위·글자·출력 칸의 공통 이벤트. cb = { refresh(), upd(), print(), click(e) → true(처리함), change(e) → true, input(e) → true }
  bindCommon(b, md, cb) {
    const K = Prints.kit;
    const syncIndet = () => $$('[data-indet]', b).forEach(x => { x.indeterminate = true; });
    syncIndet();
    b.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-ntsg]');
      if (chip) { const k = chip.dataset.ntsg; if (this.sel.has(k)) this.sel.delete(k); else this.sel.add(k); cb.refresh(); return; }
      if (cb.click && cb.click(e)) return;
      const bt = e.target.closest('[data-nta],[data-bka]'); if (!bt) return;
      const a = bt.dataset.nta || bt.dataset.bka;
      if (a === 'p-all') { this.pdm().forEach(({ m, ps }) => ps.forEach(p => this.sel.add(m.id + '|' + p.num))); cb.refresh(); }
      else if (a === 'p-none') { this.sel.clear(); cb.refresh(); }
      else if (a === 'bp-date-clear') { this.pr.date = ''; const d = $('[data-bp-date]', b); if (d) d.value = ''; cb.upd(); }
      else if (a === 'p-print') cb.print();
    });
    b.addEventListener('input', (e) => {
      const t = e.target;
      if (cb.input && cb.input(e)) return;
      if (t.matches('[data-bp-ac]')) { K.setAcademy(t.value); cb.upd(); }
      else if (t.matches('[data-bp-date]')) { this.pr.date = isYmd(t.value) ? t.value : ''; cb.upd(); }
    });
    b.addEventListener('change', (e) => {
      const t = e.target;
      if (cb.change && cb.change(e)) return;
      if (t.matches('[data-ntsm]')) {
        const d = this.pdm().find(y => y.m.id === t.dataset.ntsm);
        if (d) d.ps.forEach(p => { const k = d.m.id + '|' + p.num; if (t.checked) this.sel.add(k); else this.sel.delete(k); });
        cb.refresh();
      } else if (t.matches('[data-bp-duplex]')) {
        this.set.duplex = t.checked; this.saveSet();
        const h = $('[data-bp-dxhint]', b); if (h && cb.dxHint) h.textContent = cb.dxHint();
        cb.upd();
      }
    });
    return { syncIndet };
  },
  // 미리보기 썸네일 (누르면 크게) — 변형문제 인쇄 창과 같은 모양
  thumbs(pv, pages) {
    const K = Prints.kit, s = 0.36;
    pv.innerHTML = `<div class="wx-pv-h">미리보기 · 한 부 · 누르면 크게 보기</div><div class="wx-pv-grid">${pages.map((p, i) => `<figure class="wx-th in-th" data-ntbig="${i}">
        <div class="wx-thb" style="width:${(K.PAGE_W * s).toFixed(1)}px;height:${(K.PAGE_H * s).toFixed(1)}px"><div style="transform:scale(${s});transform-origin:0 0;width:${K.PAGE_W}px;height:${K.PAGE_H}px">${p.html}</div></div>
        <figcaption>${esc(p.cap)}</figcaption></figure>`).join('')}</div>`;
    pv.onclick = (e) => {
      const f = e.target.closest('[data-ntbig]'); if (!f) return;
      const p = pages[+f.dataset.ntbig]; if (!p) return;
      const z = Math.min(1, (window.innerWidth * 0.9) / K.PAGE_W);
      Modal.open({ title: p.cap, size: 'xl', autofocus: false,
        body: `<div style="overflow:auto;max-height:calc(100vh - 160px)"><div class="wx-thb" style="width:${(K.PAGE_W * z).toFixed(1)}px;height:${(K.PAGE_H * z).toFixed(1)}px;margin:0 auto"><div style="transform:scale(${z});transform-origin:0 0;width:${K.PAGE_W}px;height:${K.PAGE_H}px">${p.html}</div></div></div>`,
        buttons: [{ text: '닫기', cls: 'primary', primary: true }] });
    };
  },
  outputSecHtml(hint, extra) {
    return `<div class="pr-sec"><h2>출력</h2>${extra || ''}
      <label class="chk pr-chk"><input type="checkbox" data-bp-duplex ${this.set.duplex ? 'checked' : ''}>양면 프린터 사용</label>
      <p class="pr-hint" data-bp-dxhint>${hint}</p>
      <div class="pr-print" style="margin-top:10px">
        <button type="button" class="btn primary" data-nta="p-print">인쇄 / PDF</button>
      </div>
      <div class="pr-note"><b>부수</b>는 인쇄창에서 정하세요. 인쇄창에서 배율은 <b>기본값(100%)</b>으로 두세요. 양면 프린터를 사용할 땐 인쇄창의 <b>양면 인쇄</b>도 켜져 있어야 해요.</div></div>`;
  },

  /* =========================================================
     인쇄 창 (학습 노트)
     ========================================================= */
  openPrint() {
    const K = Prints.kit;
    const dm = this.pdm();
    if (!dm.length) { toast(`이 ${Banks.gWord(Banks.grp(this.matId))}에 올린 제목+동반의어가 없습니다. 먼저 파일을 올리세요.`); return; }
    this.loadSet(); this.prepSel(dm);
    K.ensureAssets(); this.ensureCss();
    const dxHint = () => this.set.duplex ? '한 부가 홀수 쪽이면 끝에 빈 면을 넣어 다음 부가 늘 새 종이에서 시작해요.' : '단면 프린터용: 빈 면 없이 차례대로 인쇄해요.';
    const body = `<div class="pr-wrap wx-pw">
      <aside class="panel pr-side wx-pside">
        ${this.rangeSecHtml(dm)}
        <div class="pr-sec"><h2>내용</h2><p class="pr-hint">지문마다 새 쪽에서 시작해요. 첫 쪽에 지문(밑줄 번호 · 주제문 굵게) · 해석 · 주제·제목·요지, 둘째 쪽부터 주제·제목 단어 표 → 밑줄 어구 표가 나와요.</p></div>
        <div class="pr-sec"><h2>글자</h2>
          <label class="pr-fld"><span>학원명</span><input type="text" data-bp-ac value="${esc(K.academy())}" placeholder="학원명을 입력하세요" maxlength="40" autocomplete="off"></label>
          <p class="pr-hint">표지+양식의 학원명과 같은 값이에요.</p>
          <label class="pr-fld"><span>날짜 (선택)</span>
            <div class="pr-inline"><input type="date" data-bp-date value="${esc(this.pr.date)}" aria-label="날짜"><button type="button" class="btn sm" data-nta="bp-date-clear">지우기</button></div></label>
          <p class="pr-hint">비워 두면 날짜 칸이 빈 줄로 나와요. 이름 칸은 늘 빈 줄로 나와요.</p></div>
        ${this.outputSecHtml(dxHint())}
      </aside>
      <section class="wx-pview"><p class="pr-hint bk-psum" data-ntsum></p><div data-ntpv></div></section>
    </div>`;
    Modal.open({
      title: '제목+동반의어 인쇄', size: 'xl wx-pmodal', body, autofocus: false,
      onMount: (b, md) => {
        const upd = debounce(() => this.prevBuild(b, md), 200);
        let common = null;
        const refresh = () => {
          const box = $('[data-ntsel]', b), top = box.scrollTop;
          box.innerHTML = this.selHtml(this.pdm()); box.scrollTop = top;
          common.syncIndet(); upd();
        };
        common = this.bindCommon(b, md, { refresh, upd, dxHint, print: () => this.doPrint(b) });
        this.prevBuild(b, md);
      },
      onClose: () => { this._tok++; },
      buttons: [{ text: '닫기' }],
    });
  },

  headHtml(nm) {
    const K = Prints.kit, dt = K.dateText(this.pr.date), n = String(nm || '').trim();
    return `<div class="pn-head"><div class="pn-academy">${esc(K.academy())}</div><div class="pn-fields">
        <span class="pn-field">날짜<span class="pn-blank${dt ? ' pn-val' : ''}" style="width:30mm">${esc(dt)}</span></span>
        <span class="pn-field">이름<span class="pn-blank${n ? ' pn-val' : ''}" style="width:38mm">${esc(n)}</span></span>
      </div></div>`;
  },
  // 지문 하나 → { front: 첫 쪽 덩어리(지문·해석·주제·제목·요지), back: 둘째 쪽부터 흘려 넣을 덩어리(주제·제목 단어 표 → 밑줄 어구 표) }
  // 덩어리 = { html, cont, tbl } (cont = 표가 다음 쪽으로 넘어가면 그 쪽 맨 위에 다시 넣을 표 머리)
  blocks(m, p) {
    const out = [], back = [];
    const sy = (l) => l.length ? l.map(x => `<span class="nt-sy"><b>${esc(x.w)}</b> ${esc(x.ko)}</span>`).join('') : '<span class="nt-none">—</span>';
    out.push({ html: `<div class="nt-blk"><div class="nt-ph"><span class="pn-tag">${esc(Banks.gShort(m))} · ${esc(this.lab(m, p.num))}</span>${p.gist_type ? `<span class="nt-gt">${esc(p.gist_type)}</span>` : ''}</div>
      <div class="nt-en">${this.bodyHtml(p, 'nt-tp')}</div></div>` });
    out.push({ html: `<div class="nt-blk nt-ko"><span class="nt-lab">해석</span>${esc(p.ko).replace(/\n+/g, '<br>')}</div>` });
    const xg = (label, list) => {
      if (!list.length) return;
      out.push({ html: `<div class="nt-blk nt-xg"><div class="nt-xl">${esc(label)}</div><div class="nt-xs">${list.map((x, i) => `<div class="nt-x"><span class="nt-no">${i + 1}</span><div><div class="nt-xe">${esc(x.en)}</div><div class="nt-xk">${esc(x.ko)}</div></div></div>`).join('')}</div></div>` });
    };
    xg('주제', p.topics); xg('제목', p.titles); xg(p.gist_type || '요지', p.gists);
    if (p.words.length) {
      const head = `<div class="nt-tr nt-w nt-th"><span>주제·제목 단어</span><span>뜻</span><span>동의어</span></div>`;
      p.words.forEach((w, i) => {
        const row = `<div class="nt-tr nt-w"><span><b>${esc(w.w)}</b></span><span>${esc(w.ko)}</span><span>${sy(w.syn)}</span></div>`;
        back.push({ html: i ? row : `<div class="nt-sh">주제·제목 단어</div>${head}${row}`, cont: head, tbl: true });
      });
    }
    if (p.underlines.length) {
      const head = `<div class="nt-tr nt-u nt-th"><span>번호</span><span>밑줄 어구</span><span>뜻</span><span>동의어</span><span>반의어</span></div>`;
      p.underlines.forEach((u, i) => {
        const row = `<div class="nt-tr nt-u"><span class="nt-c">${this.cir(u.n)}</span><span><b>${esc(u.head || u.t)}</b></span><span>${esc(u.ko)}</span><span>${sy(u.syn)}</span><span>${sy(u.ant)}</span></div>`;
        back.push({ html: i ? row : `<div class="nt-sh">밑줄 어구</div>${head}${row}`, cont: head, tbl: true });
      });
    }
    return { front: out, back };
  },
  // 첫 쪽 간격·글자 단계: 넉넉한 간격부터 시작해 한 쪽에 다 들어가는 첫 단계를 씀 (간격을 먼저 줄이고, 그래도 넘치면 글자를 조금씩 줄임)
  FRONT_FIT: [[7, 1], [6, 1], [5, 1], [4.2, 1], [3.4, 1], [2.6, 1], [2.2, 0.97], [2, 0.94], [1.8, 0.91], [1.6, 0.88], [1.4, 0.85], [1.2, 0.82]],
  // 첫 쪽: 정리(지문·해석·주제·제목·요지)를 늘 한 쪽에 → [본문]. 가장 작은 단계로도 넘치면 흘려 넣기(내용이 잘리지 않게)
  frontPage(host, blocks) {
    const html = blocks.map(b => `<div class="nt-wrap">${b.html}</div>`).join('');
    let st = '';
    for (const [g, f] of this.FRONT_FIT) {
      st = `--g:${g}mm;--f:${f}`;
      host.innerHTML = `<div class="pn-sheet nt-sheet">${this.headHtml('')}<div class="nt-body nt-front" style="${st}">${html}</div></div>`;
      const box = host.querySelector('.nt-body'), l = box.lastElementChild;
      if (!l || l.getBoundingClientRect().bottom <= box.getBoundingClientRect().bottom - 1) return [{ html, st }];
    }
    return this.flow(host, blocks, st).map(h => ({ html: h, st }));
  },
  // 한 단 흘려 넣기: 덩어리를 차례대로 채우다 넘치면 새 쪽 (표 줄이면 새 쪽 맨 위에 표 머리를 다시 넣음) → 쪽마다 본문 HTML
  flow(host, blocks, st) {
    const pages = [];
    let box = null;
    const newPage = () => { host.innerHTML = `<div class="pn-sheet nt-sheet">${this.headHtml('')}<div class="nt-body${st ? ' nt-front' : ''}"${st ? ` style="${st}"` : ''}></div></div>`; box = host.querySelector('.nt-body'); };
    const fits = () => { const l = box.lastElementChild; return !l || l.getBoundingClientRect().bottom <= box.getBoundingClientRect().bottom - 1; };
    newPage();
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i], empty = !box.children.length;
      const n0 = box.children.length;
      box.insertAdjacentHTML('beforeend', `<div class="nt-wrap${b.tbl ? ' nt-rw' : ''}">${b.html}</div>`);
      if (empty || fits()) continue;
      while (box.children.length > n0) box.lastElementChild.remove();
      pages.push(box.innerHTML);
      newPage();
      box.insertAdjacentHTML('beforeend', `<div class="nt-wrap${b.tbl ? ' nt-rw' : ''}">${b.cont && !/nt-sh/.test(b.html) ? b.cont : ''}${b.html}</div>`);
    }
    pages.push(box.innerHTML);
    return pages;
  },
  // 쪽 나누기 (화면 밖에 실제 크기로 그려서 잰다) → [[지문마다 쪽 본문]]
  async paginate(list) {
    const key = list.map(x => x.gk).join('|') + '#' + (list.map(x => (this.rec(x.m.id) || {}).at).join(','));
    if (this._cache && this._cache.key === key) return this._cache.pages;
    await Inserts.fontsReady();
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-20000px;top:0;visibility:hidden;pointer-events:none;z-index:-1';
    document.body.appendChild(host);
    try {
      // 지문마다: 첫 쪽 = 정리 · 둘째 쪽부터 = 단어 표 → 밑줄 어구 표 (쪽 = { html, st })
      const pages = list.map(({ m, p }) => { const bl = this.blocks(m, p); return this.frontPage(host, bl.front).concat(bl.back.length ? this.flow(host, bl.back).map(h => ({ html: h, st: '' })) : []); });
      this._cache = { key, pages };
      return pages;
    } finally { host.remove(); }
  },
  // 한 부 → [{ html, cap, blank }]
  copyPages(list, pages, nm) {
    const out = [];
    pages.forEach((ps, i) => ps.forEach((b, j) => out.push({ html: `<div class="pn-sheet nt-sheet">${this.headHtml(nm)}<div class="nt-body${b.st ? ' nt-front' : ''}"${b.st ? ` style="${b.st}"` : ''}>${b.html}</div></div>`, cap: `${this.lab(list[i].m, list[i].p.num)}${ps.length > 1 ? ` ${j + 1}/${ps.length}` : ''}` })));
    if (this.set.duplex && out.length % 2) out.push({ html: '<div class="pn-sheet"></div>', cap: '빈 면 (양면 인쇄용)', blank: true });
    return out;
  },
  async prevBuild(b, md) {
    const tok = ++this._tok;
    const pv = $('[data-ntpv]', b), sm = $('[data-ntsum]', b);
    const list = this.picked(this.dataMats());
    if (!list.length) { pv.innerHTML = '<div class="wx-pv-empty">왼쪽 범위에서 인쇄할 지문을 고르세요.</div>'; sm.textContent = ''; return; }
    if (!pv.children.length || $('.wx-pv-empty', pv)) pv.innerHTML = '<div class="wx-pv-empty">미리보기를 만드는 중…</div>';
    const pages = await this.paginate(list);
    if (tok !== this._tok || md.closed) return;
    const all = this.copyPages(list, pages, '').filter(p => !p.blank);
    sm.textContent = `고른 지문 ${list.length}개 → ${all.length}쪽`;
    this.thumbs(pv, all);
  },
  async doPrint(b) {
    const list = this.picked(this.dataMats());
    if (!list.length) { toast('인쇄할 지문을 고르세요.'); return; }
    // 1부만 만들고 (이름 칸은 빈 줄), 부수는 인쇄창에서 정한다 — 프로그램에서 부수만큼 늘리면 인쇄물이 너무 커짐
    const pages = await this.paginate(list);
    const html = this.copyPages(list, pages, '').map(p => p.html).join('');
    Prints.kit.printPaper(html, `제목동반의어_${todayStr()}`, this.PAPER_CSS);
  },

  /* =========================================================
     단어 시험 창 (학생 › 단어 출제의 50칸 시험지 양식)
     ========================================================= */
  wkey(w) { return String(w || '').trim().toLowerCase().replace(/\s+/g, ' '); },
  // 지문 하나에서 나올 수 있는 문항 → { ek:[], syn:[], ant:[] } (각각 { w, q, a }, 지문 안에서 같은 철자는 하나)
  cands(p) {
    const S = this.wt.src, out = { ek: [], syn: [], ant: [] };
    const heads = [];
    if (S.has('wd')) p.words.forEach(x => heads.push({ w: x.w, m: x.ko, syn: x.syn, ant: [] }));   // 주제·제목 단어 → 밑줄 어구 (인쇄 순서와 같게)
    if (S.has('ul')) p.underlines.forEach(u => heads.push({ w: u.head || u.t, m: u.ko, syn: u.syn, ant: u.ant }));
    const ek = heads.map(h => ({ w: h.w, m: h.m }));
    if (S.has('syn')) [].concat(p.words, p.underlines).forEach(x => x.syn.forEach(s => ek.push({ w: s.w, m: s.ko })));
    if (S.has('ant')) p.underlines.forEach(x => x.ant.forEach(s => ek.push({ w: s.w, m: s.ko })));
    const uniq = (l) => { const seen = new Set(); return l.filter(x => { const k = this.wkey(x.w); if (!k || seen.has(k)) return false; seen.add(k); return true; }); };
    out.ek = uniq(ek).map(x => ({ w: x.w, q: x.w, a: x.m }));
    out.syn = uniq(heads.filter(h => h.syn.length)).map(h => ({ w: h.w, q: `[동] ${h.w} (${h.m})`, a: h.syn.map(s => s.w).join(', ') }));
    out.ant = uniq(heads.filter(h => h.ant.length)).map(h => ({ w: h.w, q: `[반] ${h.w} (${h.m})`, a: h.ant.map(s => s.w).join(', ') }));
    return out;
  },
  // 고른 범위·유형의 모든 문항 → { per:[{ gk, num, c }], avail(서로 다른 철자 수) }
  //   문항마다 순서 정보(pi 지문 순서 · ti 유형 순서 · i 지문 안 순서)를 붙여 둠 → '순서대로' 출제에 씀
  pool(list) {
    const TI = { ek: 0, syn: 1, ant: 2 };
    const per = list.map((x, pi) => { const c = this.cands(x.p); Object.keys(c).forEach(t => { c[t] = c[t].map((y, i) => Object.assign({}, y, { pi, ti: TI[t], i })); }); return { gk: x.gk, num: x.p.num, isText: !!x.m.isText, c }; });
    const ks = new Set();
    per.forEach(({ c }) => this.WTYPES.forEach(([t]) => { if (this.wt.types.has(t)) c[t].forEach(x => ks.add(this.wkey(x.w))); }));
    return { per, avail: ks.size };
  },
  // 한 지문 칩의 숫자 = 그 지문에서 나올 수 있는 문항 수 (지금 고른 유형·단어)
  chipCnt(p) { const c = this.cands(p), ks = new Set(); this.WTYPES.forEach(([t]) => { if (this.wt.types.has(t)) c[t].forEach(x => ks.add(this.wkey(x.w))); }); return ks.size; },
  // 문항 뽑기 (씨앗이 같으면 늘 같은 결과): 유형마다 고르게 → 유형 안에서는 지문마다 고르게 → 시험지 안에서 같은 철자는 한 번만 → 전체 섞기
  //   ordered = 순서대로 (암기장용): 지문 번호 순서 → 지문 안에서는 유형·파일 순서. 모두 내면 앞 지문부터 차례로 (같은 철자는 처음 나온 곳에만),
  //             일부만 내면 위와 같은 방식으로 고르게 뽑은 뒤 순서대로 늘어놓음. 지문마다 첫 문항에 지문 번호 표시(mk)
  makeItems(per, n, seed, ordered) {
    const rnd = Inserts.rng(seed);
    const sh = (a) => a.map(x => ({ x, r: rnd() })).sort((p, q) => p.r - q.r).map(y => y.x);
    const types = this.WTYPES.map(([t]) => t).filter(t => this.wt.types.has(t));
    const mark = (arr) => { let last = -1; return arr.map(x => { const o = { q: x.q, a: x.a }; if (x.pi !== last) { o.mk = per[x.pi] ? (per[x.pi].isText ? `본문${per[x.pi].num}` : String(per[x.pi].num)) : ''; last = x.pi; } return o; }); };
    const byOrder = (a, b) => a.pi - b.pi || a.ti - b.ti || a.i - b.i;
    if (ordered) {
      const all = [].concat(...per.map(({ c }) => [].concat(...types.map(t => c[t])))).sort(byOrder);
      const ks = new Set(); all.forEach(x => ks.add(this.wkey(x.w)));
      if (n >= ks.size) {
        const used = new Set();
        return mark(all.filter(x => { const k = this.wkey(x.w); if (used.has(k)) return false; used.add(k); return true; }));
      }
    }
    // 유형마다 줄 세우기: 지문 순서를 섞고, 지문마다 섞은 뒤 돌아가며 하나씩
    const queue = {};
    types.forEach(t => {
      const lists = sh(per.map(({ c }) => sh(c[t])).filter(l => l.length));
      const q = [];
      for (let i = 0; lists.some(l => i < l.length); i++) lists.forEach(l => { if (i < l.length) q.push(l[i]); });
      queue[t] = q;
    });
    const used = new Set(), got = types.map(() => []);
    const take = (ti) => { const q = queue[types[ti]]; while (q.length) { const x = q.shift(); const k = this.wkey(x.w); if (!used.has(k)) { used.add(k); got[ti].push(x); return true; } } return false; };
    // 남은 수를 아직 줄이 남은 유형에 고르게 (나머지는 섞은 순서대로 하나씩 더)
    let rem = n, live = types.map((_, i) => i);
    while (rem > 0 && live.length) {
      const order = sh(live), q = Math.floor(rem / order.length), r = rem % order.length;
      const want = new Map(order.map((ti, i) => [ti, q + (i < r ? 1 : 0)]));
      let gotN = 0;
      order.forEach(ti => { for (let k = 0; k < want.get(ti); k++) { if (take(ti)) gotN++; else break; } });
      rem -= gotN;
      live = live.filter(ti => queue[types[ti]].length);
      if (!gotN) break;
    }
    if (ordered) return mark([].concat(...got).sort(byOrder));
    return sh([].concat(...got)).map(x => ({ q: x.q, a: x.a }));
  },
  // 범위 표시: 회차 하나면 "26년10월 모의 20~24, 29번", 교과서 과 하나면 "능률(오) 고2 1과 본문1~3, 5", 여럿이면 "2개 회차 · 25지문" (교과서만 '과', 섞이면 '회차·과')
  rangeText(list, dm) {
    const ms = [...new Set(list.map(x => x.m.id))];
    if (ms.length > 1) { const kinds = new Set(list.map(x => !!x.m.isText)); return `${ms.length}개 ${kinds.size > 1 ? '회차·과' : kinds.has(true) ? '과' : '회차'} · ${list.length}지문`; }
    const d = dm.find(x => x.m.id === ms[0]);
    if (list.length === d.ps.length) return `${Banks.gShort(d.m)} 전체`;
    const idx = list.map(x => d.ps.indexOf(x.p)).sort((a, b) => a - b);
    const parts = [];
    for (let i = 0; i < idx.length; i++) {
      let j = i;
      while (j + 1 < idx.length && idx[j + 1] === idx[j] + 1) j++;
      parts.push(i === j ? d.ps[idx[i]].num : `${d.ps[idx[i]].num}~${d.ps[idx[j]].num}`);
      i = j;
    }
    return d.m.isText ? `${Banks.gShort(d.m)} 본문${parts.join(', ')}` : `${NP.shortName(d.m)} ${parts.join(', ')}번`;
  },
  // 시험 만들기 → { tests:[{ t, name }] } 또는 { err }
  buildTests(names) {
    const dm = this.dataMats(), list = this.picked(dm);
    if (!list.length) return { err: '왼쪽 범위에서 출제할 지문을 고르세요.' };
    if (!this.wt.types.size) return { err: '왼쪽에서 유형을 고르세요.' };
    if (this.wt.types.has('ek') && !this.wt.src.size) return { err: '영→한에 쓸 단어를 고르세요.' };
    const { per, avail } = this.pool(list);
    if (!avail) return { err: '고른 조건에 맞는 단어가 없어요.' };
    const n = String(this.wt.n).trim() === '' ? avail : parseInt(this.wt.n, 10);   // 비워 두면 전체
    if (!(n >= 1)) return { err: '문항 수를 1 이상으로 입력하세요.' };
    if (n > avail) return { err: `문항 수(${n})가 출제할 수 있는 단어 수(${avail}개)보다 많아요.` };
    const V = Vocas.kit;
    const ms = [...new Set(list.map(x => x.m.id))];
    const kinds = new Set(list.map(x => !!x.m.isText));   // 여럿이면 종류에 맞춰: 모의고사 단어 / 교과서 단어 / 모의고사·교과서 단어
    const title = ms.length === 1 ? Banks.gName(list[0].m) : kinds.size > 1 ? '모의고사·교과서 단어' : kinds.has(true) ? '교과서 단어' : '모의고사 단어';
    const type = this.wt.types.size === 1 && this.wt.types.has('ek') ? 'ek' : 'mix';
    // 칸 너비: 고른 범위·유형의 모든 문항으로 정함 → 학생이 달라도 양식이 같음
    const all = [].concat(...per.map(({ c }) => [].concat(...this.WTYPES.filter(([t]) => this.wt.types.has(t)).map(([t]) => c[t]))));
    const book = { name: 'note|' + list.map(x => x.gk).join(',') + '|' + [...this.wt.types].join('') + [...this.wt.src].join(''), savedAt: list.map(x => (this.rec(x.m.id) || {}).at).join(','),
      days: [[1, all.map(x => ({ w: x.q, m: x.a }))]] };
    const cw = V.testWidths(book, 'ek');
    const range = this.rangeText(list, dm);
    // 동반의어 시험지: 제목 '동반의어 시험' · 첫 칸은 '학교'(반을 고르면 학교·학년, 아니면 직접 입력) · 날짜는 빈칸 · 점수 칸 넓게
    const info = { lab: '학교', val: this.wt.school, cols: [8, 20, 8, 18, 8, 14, 8, 16] };
    const tests = names.map((name, i) => ({ name, t: { book: title, range, n, type, label: '동반의어 시험', date: '', info, items: this.makeItems(per, n, this.seed + i * 7919, this.wt.order === 'seq'), cw } }));
    return { tests, avail };
  },
  // 한 학생(또는 한 시험) → 시험지 쪽들 · 정답지 쪽들
  testPages(t, name) {
    const V = Vocas.kit, pages = Math.ceil(t.n / V.TEST_PER_PAGE), qs = [], ak = [];
    for (let p = 0; p < pages; p++) { qs.push(V.testPageHTML(t, name, p, pages, false)); ak.push(V.testPageHTML(t, name, p, pages, true)); }
    return { qs, ak };
  },
  pad(arr) { if (this.set.duplex && arr.length % 2) arr.push(Vocas.kit.blankPage()); return arr; },
  // 인쇄 순서: 시험지 + 정답지 1부 → 인쇄창에서 8부를 고르면 (시험지+정답지) × 8 로 나옴
  testHtml(tests) {
    const out = [];
    tests.forEach(({ t, name }) => { const p = this.testPages(t, name); out.push(...this.pad(p.qs)); if (this.set.answer) out.push(...this.pad(p.ak)); });
    return out.join('');
  },
  wtypesHtml(dm) {
    const list = this.picked(dm);
    return this.WTYPES.map(([t, nm]) => {
      const ks = new Set(); list.forEach(x => this.cands(x.p)[t].forEach(y => ks.add(this.wkey(y.w))));
      return `<button type="button" class="np-c sm ${this.wt.types.has(t) ? 'on' : ''}" data-ntwt="${t}">${nm}<small class="wx-cnt">${ks.size}</small></button>`;
    }).join('');
  },
  wsrcHtml() {
    return this.WSRC.map(([s, nm]) => `<button type="button" class="np-c sm ${this.wt.src.has(s) ? 'on' : ''}" data-ntws="${s}">${nm}</button>`).join('');
  },
  openTest() {
    const K = Prints.kit;
    const dm = this.pdm();
    if (!dm.length) { toast(`이 ${Banks.gWord(Banks.grp(this.matId))}에 올린 제목+동반의어가 없습니다. 먼저 파일을 올리세요.`); return; }
    if (typeof Vocas === 'undefined' || !Vocas.kit) { toast('단어 출제 양식을 불러오지 못했습니다.'); return; }
    this.loadSet(); this.prepSel(dm);
    this.wt.n = '';   // 열 때마다 문항 수는 '전체'부터
    K.ensureAssets(); Vocas.kit.ensureCss(); this.ensureCss();
    const dxHint = () => this.set.duplex ? '시험지·정답지가 홀수 쪽이면 빈 면을 넣어 늘 새 종이에서 시작해요.' : '단면 프린터용: 빈 면 없이 차례대로 인쇄해요.';
    const cnt = (m, p) => this.chipCnt(p);
    const body = `<div class="pr-wrap wx-pw">
      <aside class="panel pr-side wx-pside">
        ${this.rangeSecHtml(dm, cnt)}
        <div class="pr-sec"><h2>유형</h2>
          <div class="np-chips" data-ntwts>${this.wtypesHtml(dm)}</div>
          <p class="pr-hint">여러 개 고르면 유형마다 고르게 나눠 섞어요. 동의어·반의어 쓰기는 문제 칸에 단어와 뜻이 나오고, 정답지에 동의어(반의어)가 모두 나와요.</p></div>
        <div class="pr-sec"><h2>단어</h2>
          <div class="np-chips" data-ntwss>${this.wsrcHtml()}</div>
          <p class="pr-hint">영→한에 낼 단어예요. 동의어·반의어 쓰기는 주제·제목 단어·밑줄 어구 중 고른 것에서 나와요. 시험지 한 장 안에서 같은 철자는 한 번만 나와요.</p></div>
        <div class="pr-sec"><h2>문항 수</h2>
          <div class="pr-inline"><input type="number" data-ntn min="1" step="1" value="${esc(String(this.wt.n))}" style="width:80px" aria-label="문항 수"><span class="small soft" data-ntavail></span></div>
          <div class="pr-inline nt-ord" style="margin-top:8px">
            <label class="chk"><input type="checkbox" data-ntord="seq" ${this.wt.order === 'seq' ? 'checked' : ''}>순서대로</label>
            <label class="chk"><input type="checkbox" data-ntord="rand" ${this.wt.order === 'seq' ? '' : 'checked'}>무작위</label>
            <button type="button" class="btn sm" data-nta="w-shuffle" ${this.wt.order === 'seq' ? 'disabled' : ''}>다시 섞기</button></div>
          <p class="pr-hint">순서대로: 지문 번호 순서로 나오고, 지문마다 첫 단어 칸에 지문 번호가 붙어요 (암기장용). 무작위: 섞어서 나와요 (시험용).</p>
          <p class="pr-hint">비워 두면 출제할 수 있는 단어 전체를 내요. 칸을 누르고 바로 숫자를 치면 바뀌어요. 지문마다 고르게 뽑아요. 인쇄하는 시험지는 모두 같아요.</p></div>
        <div class="pr-sec"><h2>학교</h2>
          <select data-ntcls style="width:100%;margin-bottom:6px"><option value="">반 선택 안 함 (직접 입력)</option>${Classes.sorted(Store.all('classes').filter(c => c.active !== false)).map(c => `<option value="${c.id}" ${this.wt.cls === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
          <input type="text" data-ntsch value="${esc(this.wt.school)}" maxlength="30" placeholder="직접 입력 (예: 금천고2)" style="width:100%" autocomplete="off">
          <p class="pr-hint">반을 고르면 그 반 학생들의 학교·학년이 들어가요. 고친 글이 그대로 시험지 '학교' 칸에 나와요.</p></div>
        ${this.outputSecHtml(dxHint(), `<label class="chk pr-chk"><input type="checkbox" data-ntans ${this.set.answer ? 'checked' : ''}>정답지 함께 출력</label>`)}
      </aside>
      <section class="wx-pview"><p class="pr-hint bk-psum" data-ntsum></p><div data-ntpv></div></section>
    </div>`;
    Modal.open({
      title: '제목+동반의어 단어 시험', size: 'xl wx-pmodal', body, autofocus: false,
      onMount: (b, md) => {
        const upd = debounce(() => this.testPrev(b, md), 200);
        let common = null;
        const refresh = () => {
          const d = this.pdm();
          const box = $('[data-ntsel]', b), top = box.scrollTop;
          box.innerHTML = this.selHtml(d, cnt); box.scrollTop = top;
          $('[data-ntwts]', b).innerHTML = this.wtypesHtml(d);
          $('[data-ntwss]', b).innerHTML = this.wsrcHtml();
          common.syncIndet(); upd();
        };
        common = this.bindCommon(b, md, {
          refresh, upd, dxHint, print: () => { if (this.testPrint(b)) { this.seed = (this.seed * 7919 + 104729) % 2147483647 || 1; upd(); } },   // 2026-12-20: 인쇄하면 다음은 새로 섞음
          click: (e) => {
            const t = e.target.closest('[data-ntwt]');
            if (t) { const k = t.dataset.ntwt; if (this.wt.types.has(k)) this.wt.types.delete(k); else this.wt.types.add(k); refresh(); return true; }
            const s = e.target.closest('[data-ntws]');
            if (s) { const k = s.dataset.ntws; if (this.wt.src.has(k)) this.wt.src.delete(k); else this.wt.src.add(k); refresh(); return true; }
            const a = e.target.closest('[data-nta="w-shuffle"]');
            if (a) { this.seed = (this.seed * 7919 + 104729) % 2147483647 || 1; upd(); return true; }
            return false;
          },
          input: (e) => {
            if (e.target.matches('[data-ntn]')) { this.wt.n = e.target.value; upd(); return true; }
            if (e.target.matches('[data-ntsch]')) { this.wt.school = e.target.value.trim(); upd(); return true; }
            return false;
          },
          change: (e) => {
            if (e.target.matches('[data-ntans]')) { this.set.answer = e.target.checked; this.saveSet(); upd(); return true; }
            if (e.target.matches('[data-ntord]')) {           // 순서대로 · 무작위: 늘 하나만 (체크한 쪽을 다시 눌러도 풀리지 않음)
              this.wt.order = e.target.dataset.ntord;
              $$('[data-ntord]', b).forEach(x => { x.checked = x.dataset.ntord === this.wt.order; });
              const sf = $('[data-nta="w-shuffle"]', b); if (sf) sf.disabled = this.wt.order === 'seq';
              upd(); return true;
            }
            if (e.target.matches('[data-ntcls]')) {           // 반 → 그 반 학생들의 학교·학년 (많은 순, 셋 이상이면 '외')
              this.wt.cls = e.target.value;
              if (this.wt.cls) { this.wt.school = this.clsSchool(this.wt.cls); const i = $('[data-ntsch]', b); if (i) i.value = this.wt.school; }
              upd(); return true;
            }
            return false;
          },
        });
        // 문항 수 칸: 누르면 숫자 전체가 선택돼 바로 새 숫자로 바뀜 · 비운 채 나가면 다시 전체 수
        const ni = $('[data-ntn]', b);
        ni.addEventListener('focus', () => { setTimeout(() => { try { ni.select(); } catch (_) { /* 선택 못 해도 그대로 */ } }, 0); });
        ni.addEventListener('blur', () => { if (ni.value.trim() === '') { this.wt.n = ''; ni.value = this.availN || ''; } });
        this.testPrev(b, md);
      },
      onClose: () => { this._tok++; },
      buttons: [{ text: '닫기' }],
    });
  },
  // 반 → 시험지 '학교' 칸 글 (그 반 학생들의 학교+학년, 많은 순 · 둘까지, 더 있으면 '외')
  clsSchool(cid) {
    const cnt = new Map();
    Classes.rosterAt(cid, todayStr()).forEach(s => { const k = schoolGradeLabel(s.school, s.grade); if (k) cnt.set(k, (cnt.get(k) || 0) + 1); });
    const ks = [...cnt.keys()].sort((a, b) => cnt.get(b) - cnt.get(a) || ko(a, b));
    return ks.slice(0, 2).join(', ') + (ks.length > 2 ? ' 외' : '');
  },
  testPrev(b, md) {
    const tok = ++this._tok;
    const pv = $('[data-ntpv]', b), sm = $('[data-ntsum]', b), av = $('[data-ntavail]', b);
    const r = this.buildTests(['']);
    const list = this.picked(this.dataMats());
    const has = list.length && this.wt.types.size;
    this.availN = has ? this.pool(list).avail : 0;
    if (av) av.textContent = has ? `출제할 수 있는 단어 ${this.availN}개` : '';
    const ni = $('[data-ntn]', b);   // 비워 둔 상태(전체)면 칸에 전체 수를 보여 줌 (입력 중일 때는 건드리지 않음)
    if (ni && this.wt.n === '' && document.activeElement !== ni) ni.value = this.availN || '';
    if (r.err) { pv.innerHTML = `<div class="wx-pv-empty">${esc(r.err)}</div>`; sm.textContent = ''; return; }
    const { t, name } = r.tests[0];
    const p = this.testPages(t, name);
    const V = Vocas.kit;
    const html = V.fitHtml(p.qs.join('') + (this.set.answer ? p.ak.join('') : ''));
    if (tok !== this._tok || md.closed) return;
    const tpl = document.createElement('template'); tpl.innerHTML = html;
    const els = [...tpl.content.querySelectorAll('.vc-page')];
    const pages = els.map((el, i) => ({ html: el.outerHTML, cap: i < p.qs.length ? `시험지 ${i + 1}/${p.qs.length}` : `정답지 ${i - p.qs.length + 1}/${p.ak.length}` }));
    sm.textContent = `${t.range} · ${t.n}문항`;
    this.thumbs(pv, pages);
  },
  testPrint(b) {
    // 시험지 + 정답지 1부만 만들고 (이름 칸은 빈 줄), 부수는 인쇄창에서 정한다
    const r = this.buildTests(['']);
    if (r.err) { toast(r.err); return; }
    const tests = r.tests;
    const V = Vocas.kit;
    V.printPaper(V.fitHtml(this.testHtml(tests)), `단어시험_${tests[0].t.book}_${todayStr()}`);
    return true;
  },

  /* ---------- 종이 CSS (표지+양식의 .pn-sheet 위에 더함 · 테마와 상관없이 고정) ---------- */
  PAPER_CSS: `
.pn-sheet .nt-body{flex:1;min-height:0;overflow:hidden;font-family:"Noto Serif KR",serif;color:#1f272d;--f:1;--g:2.4mm}
.pn-sheet .nt-wrap{padding-bottom:2.4mm}
.pn-sheet .nt-front .nt-wrap{padding-bottom:var(--g)}
.pn-sheet .nt-wrap.nt-rw{padding-bottom:0}
.pn-sheet .nt-ph{display:flex;align-items:center;gap:3mm;margin-bottom:2mm}
.pn-sheet .nt-gt{font-size:8.5pt;font-weight:700;color:var(--pn-ink-soft)}
.pn-sheet .nt-en p{font-size:calc(10pt * var(--f));line-height:1.72;text-align:justify;text-indent:3mm;margin:0;overflow-wrap:anywhere}
.pn-sheet .nt-en p + p{margin-top:1mm}
.pn-sheet .nt-en u{text-decoration:underline;text-underline-offset:0.6mm}
.pn-sheet .nt-mk{font-weight:700;font-size:calc(8.6pt * var(--f));margin-right:0.4mm;text-indent:0}
.pn-sheet .nt-tp{font-weight:700}
.pn-sheet .nt-ko{font-family:"Gowun Dodum",sans-serif;font-size:calc(8.6pt * var(--f));line-height:1.6;color:#3d4950;border:0.25mm solid var(--pn-frame);border-radius:2mm;padding:1.8mm 2.6mm;text-align:justify}
.pn-sheet .nt-lab{font-family:"Gowun Batang",serif;font-weight:700;font-size:8pt;background:var(--pn-tag-bg);color:var(--pn-tag-ink);border-radius:10mm;padding:0.2mm 2mm;margin-right:2mm}
.pn-sheet .nt-xg{display:flex;gap:2.4mm;border-top:0.25mm solid var(--pn-line);padding-top:calc(1mm + var(--g) * 0.4)}
.pn-sheet .nt-xl{flex:none;width:11mm;font-family:"Gowun Batang",serif;font-weight:700;font-size:9.5pt;color:var(--pn-tag-ink)}
.pn-sheet .nt-xs{flex:1;min-width:0}
.pn-sheet .nt-x{display:flex;gap:2mm;margin-bottom:calc(0.4mm + var(--g) * 0.3)}
.pn-sheet .nt-x:last-child{margin-bottom:0}
.pn-sheet .nt-k{flex:none;width:11mm;font-size:7pt;font-weight:700;color:var(--pn-ink-soft);padding-top:0.6mm}
.pn-sheet .nt-no{flex:none;display:inline-flex;align-items:center;justify-content:center;width:4.4mm;height:4.4mm;margin-top:0.25mm;border-radius:1.1mm;background:var(--pn-tag-bg);color:var(--pn-tag-ink);font-family:"Gowun Dodum",sans-serif;font-size:7.6pt;font-weight:700;line-height:1}
.pn-sheet .nt-xe{font-size:calc(9.6pt * var(--f));font-weight:700;line-height:1.35}
.pn-sheet .nt-xk{font-family:"Gowun Dodum",sans-serif;font-size:calc(8pt * var(--f));color:#56636b;line-height:1.35}
.pn-sheet .nt-sh{font-family:"Gowun Batang",serif;font-weight:700;font-size:9.5pt;color:var(--pn-tag-ink);margin:5mm 0 1mm}
.pn-sheet .nt-tr{display:grid;gap:2mm;align-items:start;padding:0.9mm 0;border-bottom:0.2mm solid var(--pn-line);font-size:8.4pt;line-height:1.4}
.pn-sheet .nt-tr > span{min-width:0;overflow-wrap:anywhere}
.pn-sheet .nt-u{grid-template-columns:6mm 34mm 28mm 1fr 38mm}
.pn-sheet .nt-w{grid-template-columns:34mm 34mm 1fr}
.pn-sheet .nt-th{font-family:"Gowun Dodum",sans-serif;font-weight:700;font-size:7.4pt;color:var(--pn-ink-soft);border-bottom:0.3mm solid #8a969d;padding:0.4mm 0}
.pn-sheet .nt-c{font-weight:700;text-align:center}
.pn-sheet .nt-tr b{font-size:9pt}
.pn-sheet .nt-sy{display:inline-block;margin-right:2.6mm;font-family:"Gowun Dodum",sans-serif;font-size:7.8pt;color:#3d4950}
.pn-sheet .nt-sy b{font-family:"Noto Serif KR",serif;font-size:8.4pt;color:#1f272d}
.pn-sheet .nt-none{color:var(--pn-ink-soft)}
.pn-sheet .nt-body > .nt-wrap:first-child .nt-sh{margin-top:0}
.pn-sheet .nt-u > span:nth-child(3), .pn-sheet .nt-w > span:nth-child(2){font-family:"Gowun Dodum",sans-serif}
`,
  ensureCss() {
    if (document.getElementById('nt-paper-css')) return;
    const st = document.createElement('style');
    st.id = 'nt-paper-css';
    st.textContent = this.PAPER_CSS;
    document.head.appendChild(st);
  },
};

/* 제목+동반의어 탭 화면 스타일 (테마 변수만 사용 · 나머지는 변형문제 탭의 bk-·in- 과 서술형 탭의 wx- 스타일을 같이 씀) */
(function () {
  const st = document.createElement('style');
  st.textContent = `
.btn.nt-testbtn { background: #E6EEF8; border-color: #A9C1E0; color: #2A4F7A; }
.btn.nt-testbtn:hover { background: #D7E4F4; border-color: #7FA1CC; }
.nt-grp .nt-en { margin-top: 8px; font-size: 15px; line-height: 1.75; }
.nt-grp .nt-en p { margin: 0 0 4px; }
.nt-grp .nt-mk { font-weight: 700; font-size: 12px; color: var(--accent-ink); margin-right: 1px; }
.nt-grp .nt-sb { font-weight: 700; background: var(--accent-soft); border-radius: 3px; }
.nt-grp .nt-ko { margin-top: 6px; color: var(--ink-mute); line-height: 1.6; }
.nt-grp .nt-xg { display: flex; gap: 10px; margin-top: 10px; padding-top: 8px; border-top: 1px dashed var(--line); }
.nt-grp .nt-xl { flex: none; width: 44px; font-weight: 700; color: var(--accent-ink); }
.nt-grp .nt-x { display: flex; gap: 8px; margin-bottom: 4px; }
.nt-grp .nt-k { flex: none; width: 46px; font-size: 12px; color: var(--ink-mute); padding-top: 2px; }
.nt-grp .nt-tbl td { vertical-align: top; }
.nt-grp .nt-sy { display: inline-block; margin-right: 10px; white-space: nowrap; }
`;
  document.head.appendChild(st);
})();
