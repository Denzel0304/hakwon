/* =========================================================
   lesson4.js — 변형 문제 › 수업용 자료 탭 (모의고사 '수업용 자료 4종')
   · 올리는 파일: mg77-jikdok-v1 (Claude로 만든 '수업용 자료 4종' 파일, 회차 하나 = 지문 18개)
       지문마다 문장 { en 원문, ko 문장별 해설지 해석, np 새 단락, chunks [[영어 덩어리, 직독직해 해석]] }
     → 이 PC에만 저장 (변형문제 탭과 같은 IndexedDB 'mg77_bank', 기록 key = 교재id|#lesson4, 로그아웃하면 Banks.wipe() 로 함께 지워짐)
       기록: { key, matId, kind:'#lesson4', at, exam, passages:[파일 속 지문 그대로] } — 같은 회차에 다시 올리면 바뀜
     붙는 곳 = 고등 모의고사 회차만 (교과서·중등 아님)
   · 주제·제목·요지 · 주제문 · 주요 어휘(밑줄) 는 같은 회차의 제목+동반의어 탭(notes.js) 기록에서 읽음 — 없으면 지문만
   · 종이 (지문마다 4쪽, 기준 = 프로젝트 문서 '모의고사 수업용 자료 4종/설계.md' 5·6절)
       수업용 자료 · 한줄 해석 · 스크램블 · 백지노트
       같은 종류의 쪽은 회차 안에서 배율 하나 (회차 전체 지문 중 가장 긴 지문에 맞춤 → 몇 지문만 골라도 같은 크기)
       두 단락 지문(41-42)의 수업용 자료만 따로 더 줄여 한 쪽. 머리글(번호·쪽 이름·회차)은 줄이지 않음
       남는 높이: 수업용 자료 = 줄 사이를 고르게 · 한줄 해석·스크램블 = 쓰는 줄 · 백지노트 = 영어 행간(최대 2.6)
   · 인쇄 창: 범위(회차별 지문 칩 · 학교 시험 범위) · 종류(4종 중 고르기) · 양면 — 틀은 제목+동반의어 인쇄 창 것을 그대로 빌려 씀
   ========================================================= */
const Lesson4 = {
  FORMAT: 'mg77-jikdok-v1',
  KIND: '#lesson4',
  CIR: '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳',
  KINDS: [['lesson', '수업용 자료'], ['line', '한줄 해석'], ['scr', '스크램블'], ['blank', '백지노트']],
  TT_NUM: { basic: '1', synonym: '2', structure: '3' },   // 주제·제목 종류 = 네모 숫자 (학원 프로그램 다른 곳과 같게)

  matId: '',
  openNum: '',
  _upMat: '',
  sel: new Set(),          // 인쇄 창에서 고른 지문 (교재id|번호)
  examId: '',
  pr: { date: '' },        // (빌려 쓴 bindCommon 이 찾는 칸 — 이 종이에는 날짜 없음)
  set: null,               // { duplex, kinds:[...] } — 이 기기에 저장
  LS: 'mg77_l4_settings',
  _tok: 0,
  _fit: new Map(),         // 회차별 쪽 결과 { key, pages: Map(번호 → { lesson, line, scr, blank }) }

  // 인쇄 창의 범위·출력 칸·미리보기는 제목+동반의어 탭(Notes)의 것을 그대로 빌려 씀 (this = Lesson4)
  selHtml: Notes.selHtml, rangeSecHtml: Notes.rangeSecHtml, bindCommon: Notes.bindCommon, thumbs: Notes.thumbs,
  outputSecHtml: Notes.outputSecHtml, prepSel: Notes.prepSel, picked: Notes.picked, gkMats: Notes.gkMats,
  // 학교 시험 범위: 범위에 모의고사가 있는 고등 시험 (변형문제 탭 것)
  examList: Banks.examList, examLabel: Banks.examLabel, examSelHtml: Banks.examSelHtml,

  numKey(n) { return parseInt(n, 10) || 0; },
  cir(n) { return this.CIR[n - 1] || `(${n})`; },
  lab(m, n) { return `${n}번`; },

  /* ---------- 붙는 곳: 고등 모의고사 회차 ---------- */
  mats() { return Inserts.mockMats().filter(m => isHigh(m.grade)); },
  grp(id) { const m = NP.mat(String(id || '')); return m && m.type === 'mock' && isHigh(m.grade) ? m : null; },

  /* ---------- 저장 (Banks 의 IndexedDB 를 같이 씀) ---------- */
  key(matId) { return matId + '|' + this.KIND; },
  rec(matId) { const r = Banks.files.get(this.key(matId)); return r && Array.isArray(r.passages) ? r : null; },
  passages(matId) { const r = this.rec(matId); return r ? r.passages.slice().sort((a, b) => this.numKey(a.num) - this.numKey(b.num)) : []; },
  dataMats() { return this.mats().map(m => ({ m, ps: this.passages(m.id) })).filter(x => x.ps.length); },
  count() { return this.mats().filter(m => this.rec(m.id)).length; },
  // 같은 회차의 제목+동반의어 (지문 하나)
  noteOf(m, num) { const r = Notes.rec(m.id); return r ? (r.passages.find(p => String(p.num) === String(num)) || null) : null; },
  stat(ps) { let s = 0, c = 0; ps.forEach(p => p.sentences.forEach(x => { s++; c += x.chunks.length; })); return { s, c }; },

  /* =========================================================
     화면 (수업용 자료 탭)
     ========================================================= */
  render(main) {
    if (!Banks.loaded) {
      main.innerHTML = Variants.headHtml() + Variants.tabsHtml() + '<div class="panel"><div class="empty">불러오는 중…</div></div>';
      main.onclick = (e) => { Variants.commonClick(e, main); };
      main.onchange = null; main.oninput = null; main.onkeydown = null;
      Banks.load().then(() => { if (App.page === 'variants' && Variants.tab === 'l4') App.render(); });
      return;
    }
    const mats = this.mats();
    if (this.matId && !this.grp(this.matId)) this.matId = '';
    const m = this.matId ? this.grp(this.matId) : null;
    const opt = (x) => { const n = this.passages(x.id).length; return `<option value="${x.id}" ${m && m.id === x.id ? 'selected' : ''}>${esc(NP.matName(x))}${n ? ` (${n}지문)` : ''}</option>`; };
    let h = Variants.headHtml() + Variants.tabsHtml();
    h += `<div class="toolbar"><select data-l4mat style="min-width:280px"><option value="">모의고사 회차를 고르세요</option>${mats.length ? `<optgroup label="${MAT_TYPE.mock}">${mats.map(opt).join('')}</optgroup>` : ''}</select>
      <span style="flex:1"></span>
      <button class="btn" data-l4a="down" title="${m ? '이 회차의 수업용 자료 파일(json)을 내려받음' : '모든 회차의 수업용 자료 파일을 zip 하나로 내려받음'}">${m ? '이 회차 내려받기' : '모두 내려받기'}</button>
      <button class="btn wx-condbtn" data-l4a="up">파일 올리기</button><button class="btn primary" data-l4a="print">인쇄</button>
      <input type="file" data-l4file accept=".json,application/json" hidden></div>`;
    if (Banks.loadErr) h += '<div class="panel"><div class="empty">이 PC의 저장소를 열지 못했습니다. 브라우저를 다시 열어 보세요.</div></div>';
    h += m ? this.matHtml(m) : this.overviewHtml(mats);
    main.innerHTML = h;
    main.onclick = (e) => this.onClick(e, main);
    main.onchange = (e) => {
      if (e.target.matches('[data-l4mat]')) { this.matId = e.target.value; this.openNum = ''; App.render(); return; }
      if (e.target.matches('[data-l4file]')) { const f = (e.target.files || [])[0]; e.target.value = ''; if (f) this.upload(f); }
    };
    main.oninput = null;
    main.onkeydown = null;
    if (m && this.openNum) this.screenPrev(main, m, this.openNum);
  },

  overviewHtml(mats) {
    if (!mats.length) return '<div class="panel"><div class="empty">등록된 고등 모의고사 교재가 없습니다.</div></div>';
    const list = this.dataMats();
    if (!list.length) return '<div class="panel"><div class="empty">올린 수업용 자료 파일이 없습니다. 위에서 모의고사 회차를 고른 뒤 “파일 올리기”로 Claude가 만든 파일(…_수업용 자료 4종.json)을 올리세요.</div></div>';
    return `<div class="tbl-wrap"><table class="tbl compact"><thead><tr><th>종류</th><th>이름</th><th class="num">지문</th><th class="num">문장</th><th class="num">덩어리</th><th>제목+동반의어</th><th>올린 날</th></tr></thead><tbody>${list.map(({ m, ps }) => {
      const s = this.stat(ps);
      return `<tr class="click" data-l4go="${m.id}"><td class="nowrap"><span class="np-tag ${m.type}">${MAT_TYPE[m.type]}</span></td><td class="nowrap"><b>${esc(NP.matName(m))}</b></td>
        <td class="num">${ps.length}</td><td class="num">${s.s}</td><td class="num">${s.c}</td><td class="nowrap">${Notes.rec(m.id) ? '있음' : '<span class="soft">없음 (지문만 인쇄)</span>'}</td><td class="nowrap">${esc(String(this.rec(m.id).at || '').slice(0, 10))}</td></tr>`;
    }).join('')}</tbody></table></div>`;
  },

  matHtml(m) {
    const ps = this.passages(m.id);
    let h = `<div class="panel"><div class="wx-bar"><span class="np-tag ${m.type}">${MAT_TYPE[m.type]}</span><b class="wx-mname">${esc(NP.matName(m))}</b>
      <span class="small soft">${ps.length}지문</span><span style="flex:1"></span>
      ${ps.length ? '<button type="button" class="btn sm ghost danger" data-l4a="del">이 회차 삭제</button>' : ''}</div>`;
    if (!ps.length) return h + '<div class="empty">이 모의고사에 올린 수업용 자료 파일이 없습니다. “파일 올리기”로 파일을 올리세요.</div></div>';
    const s = this.stat(ps), hasNote = !!Notes.rec(m.id);
    h += `<div class="bk-files"><span class="bk-file"><b>문장</b> ${s.s}개</span><span class="bk-file"><b>덩어리</b> ${s.c}개</span>
      <span class="bk-file"><b>제목+동반의어</b> ${hasNote ? '있음' : '없음'}</span></div>`;
    if (!hasNote) h += '<p class="small muted in-tip">이 회차의 제목+동반의어가 없어 주제·제목·주요 어휘·주제문 표시 없이 지문만 나와요. 제목+동반의어 탭에 같은 회차 파일을 올리면 함께 나옵니다.</p>';
    if (!ps.some(p => String(p.num) === this.openNum)) this.openNum = '';
    h += `<div class="in-cards">${ps.map(p => `<button type="button" class="in-card${String(p.num) === this.openNum ? ' on' : ''}" data-l4open="${esc(p.num)}"><b>${esc(p.num)}번</b><span>${p.sentences.length}문장</span></button>`).join('')}</div>`;
    if (!this.openNum) return h + '<p class="small muted in-tip">번호를 누르면 그 지문의 4쪽(수업용 자료 · 한줄 해석 · 스크램블 · 백지노트)이 아래에 나와요.</p></div>';
    return h + `<div class="wx-grp"><div class="wx-gh"><b class="wx-gl">${esc(this.openNum)}번</b><span style="flex:1"></span>
      <button type="button" class="btn sm ghost" data-l4open="${esc(this.openNum)}">접기</button></div><div data-l4spv><div class="wx-pv-empty">미리보기를 만드는 중…</div></div></div></div>`;
  },
  // 화면: 지문 하나의 4쪽 썸네일 (누르면 크게)
  async screenPrev(main, m, num) {
    const tok = ++this._tok;
    Prints.kit.ensureAssets(); this.ensureCss();
    const r = await this.roundPages(m);
    const pv = $('[data-l4spv]', main);
    if (tok !== this._tok || !pv || this.openNum !== num) return;
    const pg = r.get(String(num)); if (!pg) { pv.innerHTML = ''; return; }
    this.thumbs(pv, this.KINDS.map(([k, nm]) => ({ html: pg[k], cap: nm })));
  },

  onClick(e, main) {
    if (Variants.commonClick(e, main)) return;
    const go = e.target.closest('tr[data-l4go]');
    if (go) { this.matId = go.dataset.l4go; this.openNum = ''; App.render(true); return; }
    const op = e.target.closest('[data-l4open]');
    if (op) { const n = op.dataset.l4open; this.openNum = this.openNum === n ? '' : n; App.render(); return; }
    const b = e.target.closest('[data-l4a]');
    if (!b || b.disabled) return;
    const a = b.dataset.l4a;
    if (a === 'up') {
      const m = this.matId ? this.grp(this.matId) : null;
      if (!m) { toast('먼저 위에서 파일을 올릴 모의고사 회차를 고르세요.'); $('[data-l4mat]', main).focus(); return; }
      this._upMat = m.id;
      $('[data-l4file]', main).click(); return;
    }
    if (a === 'print') { this.openPrint(); return; }
    if (a === 'del') { this.del(this.matId); return; }
    if (a === 'down') { this.download(this.matId ? this.grp(this.matId) : null); return; }
  },

  async del(matId) {
    const m = this.grp(matId), r = this.rec(matId); if (!m || !r) return;
    if (!await confirmDlg(`“${NP.matName(m)}”의 수업용 자료 ${r.passages.length}지문을 지울까요?\n(이 PC에서 지워집니다. 미리 “이 회차 내려받기”로 받아 두면 다시 올릴 수 있어요)`, '삭제', true)) return;
    try { await Banks.dbDel(this.key(matId)); }
    catch (e) { alertDlg('지우지 못했습니다', '이 PC의 저장소에서 지우지 못했습니다. 다시 해 보세요.'); return; }
    [...this.sel].forEach(k => { if (k.startsWith(matId + '|')) this.sel.delete(k); });
    this._fit.delete(matId); this.openNum = '';
    toast('이 회차의 수업용 자료를 지웠습니다');
    App.render();
  },

  /* ---------- 내려받기 (올린 파일 그대로 → 다시 올릴 수 있음) ---------- */
  fileName(m) { return `${String(m.year).slice(-2)}년 ${m.month}월 ${gradeLabel(m.grade)}_수업용 자료 4종.json`; },
  exportText(m) {
    const r = this.rec(m.id);
    return JSON.stringify({ format: this.FORMAT, exam: Object.assign({}, r.exam || {}, { year: +m.year, month: +m.month, grade: +m.grade }), passages: r.passages });
  },
  download(m) {
    const list = m ? [m] : this.dataMats().map(d => d.m);
    if (!list.length || (m && !this.rec(m.id))) { toast('내려받을 파일이 없습니다.'); return; }
    let blob, name;
    if (m) { blob = new Blob([this.exportText(m)], { type: 'application/json' }); name = this.fileName(m); }
    else { blob = Banks.zip(list.map(x => ({ name: this.fileName(x), text: this.exportText(x) }))); name = `수업용 자료 4종_모든 회차_${todayStr()}.zip`; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast(m ? '파일을 내려받았습니다' : `${list.length}개 회차를 zip으로 내려받았습니다`);
  },

  /* ---------- 파일 올리기 ---------- */
  check(d) {
    const ex = d.exam || {};
    const y = +ex.year, mo = +ex.month, g = +ex.grade;
    if (!Number.isInteger(y) || y < 2000 || y > 2100) return '파일의 연도가 올바르지 않습니다';
    if (!Number.isInteger(mo) || mo < 1 || mo > 12) return '파일의 월이 올바르지 않습니다';
    if (!Number.isInteger(g) || g < 1 || g > 12) return '파일의 학년이 올바르지 않습니다';
    if (!Array.isArray(d.passages) || !d.passages.length) return '파일에 지문이 없습니다';
    const nums = new Set(), str = (v) => typeof v === 'string';
    for (const p of d.passages) {
      const num = String((p && p.num) || '');
      if (!/^\d{1,2}(-\d{1,2})?$/.test(num) || nums.has(num)) return `지문 번호가 없거나 겹칩니다: ${num}`;
      nums.add(num);
      if (!Array.isArray(p.sentences) || !p.sentences.length) return `${num}번: 문장이 없습니다`;
      for (const [i, s] of p.sentences.entries()) {
        if (!s || !str(s.en) || !s.en.trim() || !str(s.ko)) return `${num}번 ${i + 1}문장: 원문·해석이 올바르지 않습니다`;
        if (!Array.isArray(s.chunks) || !s.chunks.length || !s.chunks.every(c => Array.isArray(c) && c.length === 2 && str(c[0]) && c[0].trim() && str(c[1]))) return `${num}번 ${i + 1}문장: 덩어리가 올바르지 않습니다`;
      }
    }
    return '';
  },
  async upload(f) {
    const m = this.grp(this._upMat || this.matId);
    if (!m) { toast('먼저 위에서 파일을 올릴 모의고사 회차를 고르세요.'); return; }
    let d = null;
    try { d = JSON.parse(await f.text()); } catch (e) { d = null; }
    if (!d) { alertDlg('올릴 수 없는 파일', `${f.name}: 파일을 읽지 못했습니다 (JSON 파일이 아닙니다)`); return; }
    if (d.format !== this.FORMAT) {
      const other = d.format === Notes.FORMAT ? '\n제목+동반의어 파일은 제목+동반의어 탭에서 올리세요.' : (d.format === Banks.FORMAT || d.format === Inserts.FORMAT || d.format === Orders.FORMAT) ? '\n변형문제·삽입·순서 파일은 변형문제 탭에서 올리세요.' : '';
      alertDlg('올릴 수 없는 파일', `${f.name}: 수업용 자료 파일이 아닙니다 (형식: ${d.format || '없음'})${other}`); return;
    }
    const er = this.check(d);
    if (er) { alertDlg('올릴 수 없는 파일', `${f.name}: ${er}`); return; }
    const old = this.rec(m.id);
    const warnTxt = (+m.year !== +d.exam.year || +m.month !== +d.exam.month || +m.grade !== +d.exam.grade) ? '파일과 고른 교재의 연도·월·학년이 다릅니다. 회차를 다시 확인하세요.' : '';
    const s = this.stat(d.passages);
    const msg = `올릴 곳: “${NP.matName(m)}”\n\n · ${d.passages.length}지문 · 문장 ${s.s}개 · 덩어리 ${s.c}개`
      + (old ? `\n · 있던 ${old.passages.length}지문을 바꿈` : '')
      + (Notes.rec(m.id) ? '' : '\n · 이 회차의 제목+동반의어가 없어 지문만 나옵니다 (제목+동반의어 탭에 올리면 함께 나옴)')
      + '\n\n이 PC에만 저장됩니다 (로그아웃하면 지워짐).'
      + (warnTxt ? `\n\n※ ${warnTxt}` : '');
    if (!await confirmDlg(msg, '올리기', !!warnTxt || !!old)) return;
    const passages = d.passages.map(p => Object.assign({}, p, { num: String(p.num).trim() }));
    try { await Banks.dbPut({ key: this.key(m.id), matId: m.id, kind: this.KIND, at: new Date().toISOString(), exam: d.exam, passages }); }
    catch (e) { alertDlg('저장하지 못했습니다', '이 PC의 저장 공간에 넣지 못했습니다. 브라우저 저장 공간을 확인해 주세요.'); return; }
    [...this.sel].forEach(k => { if (k.startsWith(m.id + '|')) this.sel.delete(k); });
    this._fit.delete(m.id); this.openNum = '';
    this.matId = m.id;
    toast(`${NP.matName(m)} · ${passages.length}지문을 올렸습니다`);
    App.render();
  },

  /* =========================================================
     종이 (4종) — HTML
     ========================================================= */
  head(m, num, label) {
    const r = this.rec(m.id), t = (r && r.exam && r.exam.title) || NP.matName(m);   // 파일 속 시험 이름 (없으면 교재 이름)
    return `<div class="l4-head"><div class="l4-num">${esc(num)}<small>번</small><span class="l4-label">${label}</span></div><div class="l4-exam">${esc(t)}</div></div>`;
  },
  box(cls, cap, legend, inner, inCls) {
    return `<div class="l4-box ${cls}"><div class="l4-cap"><span>${cap}</span>${legend ? `<span class="l4-legend">${legend}</span>` : ''}</div><div class="l4-in${inCls ? ' ' + inCls : ''}">${inner}</div></div>`;
  },
  topics(note) { return new Set(note ? note.topic_sents || [] : []); },
  // 밑줄 어구 → 그 문장의 덩어리 위치 { '문장|덩어리': [[글자, 번호]] }
  marks(p, note) {
    const out = {};
    if (!note) return out;
    (note.body || []).forEach(b => (b.parts || []).forEach(x => {
      if (x.u === undefined || !p.sentences[b.s]) return;
      const re = new RegExp('(?<![A-Za-z])' + x.u.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![A-Za-z])');
      const j = p.sentences[b.s].chunks.findIndex(c => re.test(c[0]));
      if (j >= 0) (out[b.s + '|' + j] = out[b.s + '|' + j] || []).push([x.u, x.n]);
    }));
    return out;
  },
  enMarked(en, ul) {
    let h = esc(en);
    (ul || []).forEach(([w, n]) => {
      const e = esc(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      h = h.replace(new RegExp('(?<![A-Za-z])' + e + '(?![A-Za-z])'), `<span class="l4-u">${esc(w)}<sup>${this.cir(n)}</sup></span>`);
    });
    return h;
  },
  ttHtml(note) {
    const items = (l) => l.map(x => `<div class="l4-it"><span class="l4-k">${this.TT_NUM[x.kind] || ''}</span><span class="l4-ten">${esc(x.en)}</span><span class="l4-tko">${esc(x.ko)}</span></div>`).join('');
    const gists = (note.gists || []).filter(g => g.kind === 'basic').slice(0, 1);
    const gt = note.gist_type || '요지';
    const rows = [['주제', note.topics || []], ['제목', note.titles || []]].concat(gists.length ? [[gt, gists]] : []).filter(r => r[1].length);
    if (!rows.length) return '';
    return this.box('l4-tt', `주제 · 제목${gists.length ? ' · ' + esc(gt) : ''}`, '', rows.map(([l, xs]) => `<div class="l4-row"><div class="l4-lab">${esc(l)}</div><div class="l4-items">${items(xs)}</div></div>`).join(''));
  },
  vocHtml(note) {
    const us = note.underlines || [];
    if (!us.length) return '';
    const w = (l) => l && l.length ? l.map(x => `<span class="l4-s">${esc(x.w)} <i>${esc(x.ko)}</i></span>`).join(', ') : '<span class="l4-none">—</span>';
    return this.box('l4-vocbox', '주요 어휘', '', `<table class="l4-voc"><tr><th></th><th>어구</th><th>뜻</th><th>동의어</th><th>반의어</th></tr>${us.map(u => `<tr><td class="l4-vn">${this.cir(u.n)}</td><td class="l4-vw">${esc(u.head || u.t)}</td><td class="l4-vm">${esc(u.ko)}</td><td>${w(u.syn)}</td><td>${w(u.ant)}</td></tr>`).join('')}</table>`);
  },
  // 1. 수업용 자료
  pgLesson(m, p, note) {
    const tp = this.topics(note), mk = this.marks(p, note);
    const sents = p.sentences.map((s, i) => `<div class="l4-sent${tp.has(i) ? ' l4-topic' : ''}"><div class="l4-no">${i + 1}</div><div class="l4-chunks">${s.chunks.map((c, j) =>
      `<span class="l4-ck${j ? '' : ' l4-first'}"><span class="l4-en">${this.enMarked(c[0], mk[i + '|' + j])}</span><span class="l4-ko">${esc(c[1])}</span></span>`).join('')}</div></div>`).join('');
    return (note ? this.ttHtml(note) : '') + this.box('l4-passage', '지문 · 직독직해', note ? '형광 = 주제문 · 빨간 밑줄 = 주요 어휘' : '', sents) + (note ? this.vocHtml(note) : '');
  },
  wrMin(s) { return s.en.split(/\s+/).length <= 12 ? 26 : 51; },   // 쓰는 칸 최소: 12단어 이하 1줄, 길면 2줄
  grow(s) { return Math.max(1, s.en.split(/\s+/).length / 10).toFixed(2); },
  // 2. 한줄 해석
  pgLine(m, p, note) {
    const tp = this.topics(note);
    const rows = p.sentences.map((s, i) => `<div class="l4-ln${tp.has(i) ? ' l4-tp' : ''}" style="flex-grow:${this.grow(s)}"><div class="l4-le"><span class="l4-sn">${i + 1}</span>${s.chunks.map(c => esc(c[0])).join('<span class="l4-sl"> / </span>')}</div><div class="l4-wr" style="min-height:${this.wrMin(s)}px"></div></div>`).join('');
    return this.box('l4-passage', '문장마다 끊어 읽으며 해석을 써 보세요', '', rows, 'l4-lines');
  },
  // 3. 스크램블: 끝 문장부호 빼기 · 첫 단어 소문자(고유명사 제외) · 늘 같은 순서(회차·지문·문장으로 씨앗) · 원래 순서와 다르게
  hash(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return h >>> 0; },
  scramble(m, p, i, proper) {
    const cks = p.sentences[i].chunks.map(c => c[0]);
    const last = cks[cks.length - 1].replace(/[.?!]+([’”"']?)$/, '$1');
    if (last.trim()) cks[cks.length - 1] = last;
    const sp = cks[0].indexOf(' '), w = sp < 0 ? cks[0] : cks[0].slice(0, sp);
    if (w !== 'I' && w !== w.toUpperCase() && !proper.has(w.replace(/[^A-Za-z]/g, ''))) cks[0] = w.charAt(0).toLowerCase() + cks[0].slice(1);
    if (cks.length < 2) return cks;
    const rnd = Inserts.rng(this.hash(`${m.id}:${p.num}:${i}`));
    let ord = cks.map((_, k) => k);
    for (let t = 0; t < 50; t++) {
      for (let k = ord.length - 1; k > 0; k--) { const j = Math.floor(rnd() * (k + 1)); [ord[k], ord[j]] = [ord[j], ord[k]]; }
      if (ord.some((x, k) => x !== k)) break;
    }
    return ord.map(k => cks[k]);
  },
  pgScr(m, p, note) {
    const tp = this.topics(note), proper = new Set();
    p.sentences.forEach(s => s.en.split(/\s+/).slice(1).forEach(w => { const x = w.replace(/[^A-Za-z]/g, ''); if (/^[A-Z]/.test(x)) proper.add(x); }));
    const rows = p.sentences.map((s, i) => `<div class="l4-ln${tp.has(i) ? ' l4-tp' : ''}" style="flex-grow:${this.grow(s)}"><div class="l4-kq"><span class="l4-sn">${i + 1}</span>${esc(s.ko)}</div>
      <div class="l4-tray">${this.scramble(m, p, i, proper).map(c => `<span class="l4-pc">${esc(c)}</span>`).join('')}</div><div class="l4-wr" style="min-height:${this.wrMin(s)}px"></div></div>`).join('');
    return this.box('l4-passage', '우리말 뜻에 맞게 덩어리를 바르게 배열하여 문장을 쓰세요', '', rows, 'l4-lines');
  },
  // 4. 백지노트
  pgBlank(m, p, note) {
    const tp = this.topics(note), paras = [[]];
    p.sentences.forEach((s, i) => {
      if (s.np && i && paras[paras.length - 1].length) paras.push([]);
      paras[paras.length - 1].push(`<span${tp.has(i) ? ' class="l4-tp"' : ''}><span class="l4-sn">${i + 1}</span><span class="l4-tx">${esc(s.en)}</span></span>`);
    });
    const eng = paras.map(ss => `<p class="l4-eng">${ss.join(' ')}</p>`).join('');
    const kor = p.sentences.map((s, i) => `<div class="l4-kr${tp.has(i) ? ' l4-tp' : ''}"><span class="l4-sn">${i + 1}</span><span><span class="l4-tx">${esc(s.ko)}</span></span></div>`).join('');
    return this.box('l4-passage', '지문', tp.size ? '형광 = 주제문' : '', eng) + this.box('l4-korbox', '해석', '', kor);
  },
  // 한 쪽 = 종이(머리글은 그대로) + 내용 칸(배율 z 로 줄임: 폭을 1/z 로 넓혀 배치하고 scale(z))
  sheet(m, num, label, kcls, inner) {
    return `<div class="l4-sheet">${this.head(m, num, label)}<div class="l4-bx"><div class="l4-sc ${kcls}">${inner}</div></div></div>`;
  },

  /* =========================================================
     쪽 맞추기 — 회차 전체로 한 번 (같은 종류 = 배율 하나), 결과는 회차별로 기억
     ========================================================= */
  async roundPages(m) {
    const r = this.rec(m.id), nr = Notes.rec(m.id);
    const key = `${r ? r.at : ''}#${nr ? nr.at : ''}`;
    const c = this._fit.get(m.id);
    if (c && c.key === key) return c.pages;
    await Inserts.fontsReady();
    if (document.fonts && document.fonts.load) await Promise.race([Promise.all(['400 16px "IBM Plex Sans KR"', '700 16px "IBM Plex Sans KR"'].map(f => document.fonts.load(f).catch(() => null))), new Promise(x => setTimeout(x, 4000))]);
    this.ensureCss();
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-30000px;top:0;visibility:hidden;pointer-events:none;z-index:-1';
    document.body.appendChild(host);
    try {
      const ps = this.passages(m.id), items = [];   // { num, k, el }
      ps.forEach(p => {
        const note = this.noteOf(m, p.num), long = p.sentences.some((s, i) => i && s.np);
        [['lesson', 'l4-p1', '수업용 자료', this.pgLesson(m, p, note)], ['line', 'l4-pl', '한줄 해석', this.pgLine(m, p, note)],
         ['scr', 'l4-pl l4-ps', '스크램블', this.pgScr(m, p, note)], ['blank', 'l4-p2', '백지노트', this.pgBlank(m, p, note)]].forEach(([k, cls, nm, inner]) => {
          host.insertAdjacentHTML('beforeend', this.sheet(m, p.num, nm, cls, inner));
          items.push({ num: String(p.num), k, grp: k === 'lesson' && long ? 'lesson_long' : k, el: host.lastElementChild });
        });
      });
      const bx0 = items.length ? $('.l4-bx', items[0].el) : null;
      const W = bx0 ? bx0.clientWidth : 703, H = bx0 ? bx0.clientHeight : 990;
      ['lesson', 'lesson_long', 'line', 'scr', 'blank'].forEach(g => this.fitGroup(items.filter(x => x.grp === g).map(x => $('.l4-sc', x.el)), g, W, H));
      const pages = new Map();
      items.forEach(x => { if (!pages.has(x.num)) pages.set(x.num, {}); pages.get(x.num)[x.k] = x.el.outerHTML; });
      this._fit.set(m.id, { key, pages });
      return pages;
    } finally { host.remove(); }
  },
  // 같은 종류의 쪽들 → 배율 하나 (가장 긴 쪽이 들어가게) → 남는 높이 채우기
  fitGroup(scs, g, W, H) {
    if (!scs.length) return;
    const setZ = (z) => scs.forEach(sc => { sc.style.width = (W / z) + 'px'; sc.style.transform = `scale(${z})`; });
    const floor = g === 'lesson' ? 0.88 : 0.6;   // 수업용 자료는 88%까지 (넘치면 그대로), 나머지·두 단락 지문은 더 줄임
    let z = 1;
    for (let t = 0; t < 12; t++) {
      setZ(z);
      const worst = Math.max(...scs.map(sc => sc.offsetHeight)) * z / H;
      if (worst <= 0.985) break;
      const nz = Math.round(z * 0.98 / worst * 1000) / 1000;
      if (nz < floor) { z = floor; setZ(z); break; }
      z = nz;
    }
    scs.forEach(sc => {
      const lim = H * 0.985 / z;
      if (g === 'lesson' || g === 'lesson_long') {   // 줄 사이(문장 안 줄바꿈 = 문장 사이)를 고르게, 영어-해석 사이는 그 30%
        const set = (v) => { sc.style.setProperty('--rg', v + 'px'); sc.style.setProperty('--kg', (1 + (v - 3) * 0.3).toFixed(2) + 'px'); };
        let lo = 3, hi = 40;
        for (let i = 0; i < 12; i++) { const mid = (lo + hi) / 2; set(mid); if (sc.offsetHeight <= lim) lo = mid; else hi = mid; }
        set(lo);
      } else if (g === 'blank' && z === 1) {          // 영어 지문 행간을 넓혀 필기 공간
        let lo = 1.95, hi = 2.6;
        for (let i = 0; i < 8; i++) { const mid = (lo + hi) / 2; sc.style.setProperty('--lh', mid); if (sc.offsetHeight <= H * 0.98) lo = mid; else hi = mid; }
        sc.style.setProperty('--lh', lo);
      }
      sc.classList.add('l4-fill'); sc.style.height = (H * 0.99 / z) + 'px';
    });
  },

  /* =========================================================
     인쇄 창
     ========================================================= */
  loadSet() {
    if (this.set) return;
    this.set = { duplex: true, kinds: this.KINDS.map(k => k[0]) };
    let s = null;
    try { s = JSON.parse(localStorage.getItem(this.LS) || 'null'); } catch (e) { s = null; }
    if (s && typeof s.duplex === 'boolean') this.set.duplex = s.duplex;
    if (s && Array.isArray(s.kinds)) { const ks = this.KINDS.map(k => k[0]).filter(k => s.kinds.includes(k)); if (ks.length) this.set.kinds = ks; }
  },
  saveSet() { try { localStorage.setItem(this.LS, JSON.stringify(this.set)); } catch (e) { /* 저장 못 해도 이번에는 그대로 씀 */ } },
  kindsHtml() { return this.KINDS.map(([k, nm]) => `<button type="button" class="np-c sm ${this.set.kinds.includes(k) ? 'on' : ''}" data-l4k="${k}">${nm}</button>`).join(''); },
  openPrint() {
    const dm = this.dataMats();
    if (!dm.length) { toast('인쇄할 수업용 자료가 없습니다. 먼저 파일을 올리세요.'); return; }
    this.loadSet(); this.prepSel(dm);
    Prints.kit.ensureAssets(); this.ensureCss();
    const dxHint = () => this.set.duplex ? '지문마다 쪽 수가 홀수면 빈 면을 넣어 모든 지문이 늘 같은 면에서 시작해요.' : '단면 프린터용: 빈 면 없이 차례대로 인쇄해요.';
    const body = `<div class="pr-wrap wx-pw">
      <aside class="panel pr-side wx-pside">
        ${this.rangeSecHtml(dm)}
        <div class="pr-sec"><h2>종류</h2><div class="np-chips" data-l4ks>${this.kindsHtml()}</div>
          <p class="pr-hint">지문마다 고른 종류가 이 순서로 나와요: 수업용 자료 → 한줄 해석 → 스크램블 → 백지노트. 글자 크기는 회차마다 정해져서 몇 지문만 골라도 같아요.</p></div>
        ${this.outputSecHtml(dxHint())}
      </aside>
      <section class="wx-pview"><p class="pr-hint bk-psum" data-ntsum></p><div data-ntpv></div></section>
    </div>`;
    Modal.open({
      title: '수업용 자료 인쇄', size: 'xl wx-pmodal', body, autofocus: false,
      onMount: (b, md) => {
        const upd = debounce(() => this.prevBuild(b, md), 200);
        let common = null;
        const refresh = () => {
          const box = $('[data-ntsel]', b), top = box.scrollTop;
          box.innerHTML = this.selHtml(this.dataMats()); box.scrollTop = top;
          $('[data-l4ks]', b).innerHTML = this.kindsHtml();
          common.syncIndet(); upd();
        };
        common = this.bindCommon(b, md, {
          refresh, upd, dxHint, print: () => this.doPrint(),
          click: (e) => {
            const k = e.target.closest('[data-l4k]'); if (!k) return false;
            const ks = new Set(this.set.kinds);
            if (ks.has(k.dataset.l4k)) { if (ks.size === 1) { toast('한 가지는 골라야 해요.'); return true; } ks.delete(k.dataset.l4k); } else ks.add(k.dataset.l4k);
            this.set.kinds = this.KINDS.map(x => x[0]).filter(x => ks.has(x)); this.saveSet(); refresh(); return true;
          },
          change: (e) => {   // 학교 시험 범위 (빌려 쓴 처리의 안내 문장만 이 탭에 맞게)
            if (!e.target.matches('[data-bkexam]')) return false;
            this.examId = e.target.value;
            const ex = e.target.value ? Store.get('exams', e.target.value) : null;
            if (ex) { this.sel = Banks.examGks(ex, this.gkMats(this.dataMats())); if (!this.sel.size) toast('이 시험 범위에 올린 수업용 자료가 없어요.'); }
            refresh(); return true;
          },
        });
        this.prevBuild(b, md);
      },
      onClose: () => { this._tok++; },
      buttons: [{ text: '닫기' }],
    });
  },
  // 고른 지문·종류 → 쪽들 [{ html, cap, blank }]
  async pagesOf(list) {
    const out = [], blank = '<div class="l4-sheet"></div>';
    for (const { m, p } of list) {
      const pg = (await this.roundPages(m)).get(String(p.num)); if (!pg) continue;
      const ks = this.set.kinds;
      ks.forEach(k => out.push({ html: pg[k], cap: `${p.num}번 · ${this.KINDS.find(x => x[0] === k)[1]}` }));
      if (this.set.duplex && ks.length % 2) out.push({ html: blank, cap: '빈 면 (양면 인쇄용)', blank: true });
    }
    return out;
  },
  async prevBuild(b, md) {
    const tok = ++this._tok;
    const pv = $('[data-ntpv]', b), sm = $('[data-ntsum]', b);
    const list = this.picked(this.dataMats());
    if (!list.length) { pv.innerHTML = '<div class="wx-pv-empty">왼쪽 범위에서 인쇄할 지문을 고르세요.</div>'; sm.textContent = ''; return; }
    if (!pv.children.length || $('.wx-pv-empty', pv)) pv.innerHTML = '<div class="wx-pv-empty">미리보기를 만드는 중…</div>';
    const pages = (await this.pagesOf(list)).filter(p => !p.blank);
    if (tok !== this._tok || md.closed) return;
    sm.textContent = `고른 지문 ${list.length}개 → ${pages.length}쪽`;
    this.thumbs(pv, pages);
  },
  async doPrint() {
    const list = this.picked(this.dataMats());
    if (!list.length) { toast('인쇄할 지문을 고르세요.'); return; }
    const pages = await this.pagesOf(list);
    Prints.kit.printPaper(pages.map(p => p.html).join(''), `수업용 자료_${todayStr()}`, this.PAPER_CSS);
  },

  /* ---------- 종이 CSS (테마와 상관없이 고정 · 기준 = 확정 시안) ---------- */
  PAPER_CSS: `
.l4-sheet{width:210mm;height:297mm;padding:11mm 12mm 10mm;box-sizing:border-box;background:#fff;overflow:hidden;display:flex;flex-direction:column;
  font-family:"IBM Plex Sans KR","Malgun Gothic",sans-serif;color:#1d2430;font-size:16px;line-height:normal;letter-spacing:normal;text-align:left;white-space:normal;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.l4-sheet *{box-sizing:border-box}
.l4-head{flex:none;display:flex;align-items:flex-end;justify-content:space-between;border-bottom:2.5px solid #1f3b63;padding-bottom:4px;margin-bottom:8px}
.l4-num{font-size:22pt;font-weight:700;color:#1f3b63;line-height:1}
.l4-num small{font-size:10pt;font-weight:600;color:#6b7a90;margin-left:6px}
.l4-label{display:inline-block;margin-left:10px;padding:2px 8px;border-radius:3px;background:#e8eef7;color:#1f3b63;font-size:8.5pt;font-weight:700;vertical-align:4px}
.l4-exam{font-size:8.5pt;color:#6b7a90}
.l4-bx{flex:1;min-height:0;overflow:hidden}
.l4-sc{transform-origin:0 0}
.l4-box{border:1px solid #c9d4e4;border-radius:7px;margin-bottom:7px;overflow:hidden}
.l4-cap{background:#1f3b63;color:#fff;font-size:8pt;font-weight:700;padding:2px 10px;letter-spacing:.5px;display:flex;justify-content:space-between}
.l4-legend{font-weight:400;opacity:.9}
.l4-in{padding:6px 10px}
.l4-tt{background:#f4f7fb}
.l4-row{display:flex;gap:8px;padding:2px 0;border-bottom:1px dotted #d3dbe7}
.l4-row:last-child{border-bottom:none}
.l4-lab{flex:0 0 34px;font-size:8.5pt;font-weight:700;color:#1f3b63;padding-top:1px}
.l4-items{flex:1 1 auto}
.l4-it{display:grid;grid-template-columns:14px 1fr 215px;column-gap:6px;align-items:baseline;margin:1px 0;line-height:1.3}
.l4-k{display:inline-block;width:13px;height:13px;text-align:center;font-size:7pt;font-weight:700;color:#1f3b63;border:1.2px solid #1f3b63;border-radius:2px;line-height:11px}
.l4-ten{font-family:"Noto Serif KR",serif;font-size:9pt}
.l4-tko{font-size:7.5pt;color:#6b7a90}
.l4-sent{display:flex;align-items:flex-start;gap:6px;margin-bottom:var(--rg,3px);break-inside:avoid}
.l4-sent:last-child{margin-bottom:0}
.l4-no{flex:0 0 auto;width:17px;height:17px;margin-top:1px;border-radius:4px;background:#1f3b63;color:#fff;font-size:8.5pt;font-weight:700;line-height:17px;text-align:center}
.l4-topic .l4-no{background:#c98a12}
.l4-chunks{display:flex;flex-wrap:wrap;flex:1 1 auto;row-gap:var(--rg,3px)}
.l4-chunks::after{content:"";flex-grow:1000}
.l4-ck{display:inline-flex;flex-direction:column;flex-grow:1;position:relative;padding-left:10px}
.l4-ck.l4-first{padding-left:0}
.l4-ck:not(.l4-first)::before{content:"/";position:absolute;left:3px;top:0;font-family:"Noto Serif KR",serif;font-size:10.5pt;line-height:1.35;color:#b8b8b8}
.l4-en{font-family:"Noto Serif KR","Times New Roman",serif;font-size:10.5pt;line-height:1.35;white-space:nowrap;align-self:flex-start}
.l4-ko{font-size:7.5pt;line-height:1.25;white-space:nowrap;color:#2a5aa0;margin-top:var(--kg,1px)}
.l4-topic .l4-en{background:linear-gradient(transparent 58%,#ffe98a 58%)}
.l4-u{text-decoration:underline;text-decoration-color:#d0533f;text-decoration-thickness:1.3px;text-underline-offset:2px}
.l4-u sup{font-family:"IBM Plex Sans KR",sans-serif;font-size:6.5pt;color:#d0533f;font-weight:700;margin-left:1px}
.l4-voc{width:100%;border-collapse:collapse;font-size:8pt}
.l4-voc th{background:#eef2f8;color:#1f3b63;font-weight:700;padding:2px 6px;border-bottom:1px solid #c9d4e4;text-align:left}
.l4-voc td{padding:1px 6px;line-height:1.35;border-bottom:1px solid #e6ebf2;vertical-align:top}
.l4-voc tr:last-child td{border-bottom:none}
.l4-vn{color:#d0533f;font-weight:700;width:18px}
.l4-vw{font-family:"Noto Serif KR",serif;font-size:9pt;font-weight:700;white-space:nowrap}
.l4-vm{white-space:nowrap}
.l4-s{white-space:nowrap}
.l4-s i{font-style:normal;color:#7a8698;font-size:7pt}
.l4-none{color:#b0b8c4}
.l4-sn{display:inline-block;width:15px;height:15px;border-radius:3px;background:#1f3b63;color:#fff;font-family:"IBM Plex Sans KR",sans-serif;font-size:7.5pt;font-weight:700;line-height:15px;text-align:center;vertical-align:2px;margin:0 5px 0 0}
.l4-tp .l4-sn{background:#c98a12}
.l4-lines{display:flex;flex-direction:column}
.l4-ln{display:flex;flex-direction:column;flex-basis:0;padding:4px 0 2px}
.l4-le{font-family:"Noto Serif KR","Times New Roman",serif;font-size:11pt;line-height:1.55}
.l4-sl{color:#a9b3c2}
.l4-wr{flex:1 1 auto;margin:3px 0 0 20px;background:repeating-linear-gradient(to bottom,transparent 0,transparent 24px,#c7d0dc 24px,#c7d0dc 25px)}
.l4-ps .l4-ln{padding:3px 0 1px}
.l4-kq{font-size:9pt;line-height:1.4}
.l4-tray{margin:3px 0 0 20px;display:flex;flex-wrap:wrap;gap:3px 4px}
.l4-pc{font-family:"Noto Serif KR","Times New Roman",serif;font-size:9.5pt;line-height:1.3;padding:0 5px;border:1px solid #b9c6d8;border-radius:3px;background:#f6f8fb;white-space:nowrap}
.l4-eng{font-family:"Noto Serif KR","Times New Roman",serif;font-size:11.5pt;line-height:var(--lh,1.95);text-align:justify;margin:0}
.l4-eng + .l4-eng{margin-top:.6em}
.l4-p2 .l4-tp .l4-tx{background:linear-gradient(transparent 60%,#ffe98a 60%)}
.l4-kr{display:grid;grid-template-columns:20px 1fr;align-items:baseline;font-size:9pt;line-height:1.55;padding:2.5px 0;border-bottom:1px dotted #dfe5ee}
.l4-kr:last-child{border-bottom:none}
.l4-kr .l4-sn{vertical-align:0}
/* 쪽 채우기 */
.l4-sc.l4-fill{display:flex;flex-direction:column}
.l4-fill .l4-passage{flex:1 1 auto;display:flex;flex-direction:column;margin-bottom:7px}
.l4-fill .l4-passage > .l4-in{flex:1 1 auto;display:flex;flex-direction:column;justify-content:flex-start}
.l4-fill .l4-vocbox,.l4-fill .l4-korbox{margin-bottom:0}
.l4-fill.l4-pl .l4-passage{margin-bottom:0}
`,
  ensureCss() {
    if (document.getElementById('l4-paper-css')) return;
    const st = document.createElement('style');
    st.id = 'l4-paper-css';
    st.textContent = this.PAPER_CSS;
    document.head.appendChild(st);
  },
};
