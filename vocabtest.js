/* =========================================================
   vocabtest.js — 변형 문제 › 단어 시험 탭 (모의고사·교과서 지문별 단어 DB → 단어 시험지)
   · 올리는 파일: mg77-vocab-v1 (Claude로 만든 '모의고사 단어 DB' 파일, 회차 하나 = 지문 18개)
       { format, exam:{year,month,grade,title,id[,src:'text',book,unit]}, passages:[{ num, words:[{ id, w 영어, ko 지문 해석에 쓰인 뜻, kind word|phrase }] }], count }
     → 이 PC에만 저장 (변형문제 탭과 같은 IndexedDB 'mg77_bank', 기록 key = 교재id|#vocab, 로그아웃하면 Banks.wipe() 로 함께 지워짐)
       기록: { key, matId, kind:'#vocab', at, exam, passages:[파일 속 지문 그대로] } — 같은 교재에 다시 올리면 바뀜
   · 붙는 곳 = 고등 모의고사 회차 + 고등 교과서 과 (중등 모의고사·중등 교과서는 뺌)
       교과서 파일 = exam.src 'text' 표시가 있는 파일 (제목+동반의어 탭과 같은 규칙: 모의고사 파일 ↔ 교과서 과는 올리지 않음)
   · 단어 시험: 범위(위에서 고른 회차·과 하나의 지문 — 안 고르면 열지 않음, 2026-12-15) · 문항 수 · 순서대로/무작위 · 학교 칸
       영→한만 · 단어와 숙어를 구분하지 않고 모두 출제 (2026-12-06 사용자 확정)
       문항 뽑기·시험지 양식·범위·출력 칸·미리보기는 제목+동반의어 탭(Notes)의 단어 시험 것을 그대로 빌려 씀
       종이는 학생 › 단어 출제의 50칸 시험지·정답지 양식 그대로 (Vocas.kit)
   ========================================================= */
const VocabTest = {
  FORMAT: 'mg77-vocab-v1',
  KIND: '#vocab',
  WTYPES: [['ek', '영→한']],

  matId: '',
  openNum: '',
  _upMat: '',
  sel: new Set(),          // 시험 창에서 고른 지문 (교재id|번호)
  examId: '',
  pr: { date: '' },        // (빌려 쓴 bindCommon 이 찾는 칸 — 이 시험지에는 쓰지 않음)
  set: null,               // { duplex, answer } — 이 기기에 저장
  LS: 'mg77_vt_settings',
  wt: { types: new Set(['ek']), n: '', order: 'rand', cls: '', school: '' },
  seed: 1 + Math.floor(Math.random() * 2147483646),   // 2026-12-20: 앱을 켤 때마다 다른 시험지 (예전엔 1로 고정)
  availN: 0,
  _tok: 0,

  // 범위·출력 칸·미리보기·문항 뽑기·시험지는 제목+동반의어 탭(Notes)의 것을 그대로 빌려 씀 (this = VocabTest)
  selHtml: Notes.selHtml, rangeSecHtml: Notes.rangeSecHtml, bindCommon: Notes.bindCommon, thumbs: Notes.thumbs,
  outputSecHtml: Notes.outputSecHtml, prepSel: Notes.prepSel, picked: Notes.picked, gkMats: Notes.gkMats, pdm: Notes.pdm,
  loadSet: Notes.loadSet, saveSet: Notes.saveSet,
  wkey: Notes.wkey, pool: Notes.pool, chipCnt: Notes.chipCnt, makeItems: Notes.makeItems, rangeText: Notes.rangeText,
  testPages: Notes.testPages, pad: Notes.pad, testHtml: Notes.testHtml, clsSchool: Notes.clsSchool,
  testPrev: Notes.testPrev, testPrint: Notes.testPrint,
  // 학교 시험 범위: 범위에 모의고사나 교과서가 있는 고등 시험 (변형문제 탭 것)
  examList: Banks.examListBk, examLabel: Banks.examLabel, examSelHtml: Banks.examSelHtml,

  numKey(n) { return parseInt(n, 10) || 0; },

  /* ---------- 붙는 곳: 고등 모의고사 회차 + 고등 교과서 과 ---------- */
  mockMats() { return Inserts.mockMats().filter(m => isHigh(m.grade)); },
  groups() { return this.mockMats().concat(...Banks.textMats().map(m => m.units.map(u => Banks.textGrp(m, u)))); },
  grp(id) { const g = Banks.grp(id); return g && (g.isText || isHigh(g.grade)) ? g : null; },
  lab(m, n) { return Banks.numLabel(m, n); },

  /* ---------- 저장 (Banks 의 IndexedDB 를 같이 씀) ---------- */
  key(matId) { return matId + '|' + this.KIND; },
  rec(matId) { const r = Banks.files.get(this.key(matId)); return r && Array.isArray(r.passages) ? r : null; },
  passages(matId) { const r = this.rec(matId); return r ? r.passages.slice().sort((a, b) => this.numKey(a.num) - this.numKey(b.num)) : []; },
  dataMats() { return this.groups().map(m => ({ m, ps: this.passages(m.id) })).filter(x => x.ps.length); },
  count() { return this.groups().filter(m => this.rec(m.id)).length; },
  nWords(ps) { return ps.reduce((n, p) => n + p.words.length, 0); },

  /* =========================================================
     화면 (단어 시험 탭)
     ========================================================= */
  render(main) {
    if (!Banks.loaded) {
      main.innerHTML = stickWrap(Variants.headHtml() + Variants.tabsHtml()) + '<div class="panel"><div class="empty">불러오는 중…</div></div>';
      main.onclick = (e) => { Variants.commonClick(e, main); };
      main.onchange = null; main.oninput = null; main.onkeydown = null;
      Banks.load().then(() => { if (App.page === 'variants' && Variants.tab === 'vt') App.render(); });
      return;
    }
    const mats = this.mockMats(), texts = Banks.textMats();
    if (this.matId && !this.grp(this.matId)) this.matId = '';
    const m = this.matId ? this.grp(this.matId) : null;
    const opt = (x) => { const n = this.passages(x.id).length; return `<option value="${x.id}" ${m && m.id === x.id ? 'selected' : ''}>${esc(Banks.gName(x))}${n ? ` (${n}지문)` : ''}</option>`; };
    let h = stickOpen() + Variants.headHtml() + Variants.tabsHtml();
    h += `<div class="toolbar"><select data-vtmat style="min-width:280px"><option value="">교재를 고르세요</option>${mats.length ? `<optgroup label="${MAT_TYPE.mock}">${mats.map(opt).join('')}</optgroup>` : ''}${texts.map(t => `<optgroup label="${MAT_TYPE.text} · ${esc(t.name)}">${t.units.map(u => opt(Banks.textGrp(t, u))).join('')}</optgroup>`).join('')}</select>
      <span style="flex:1"></span>
      <button class="btn" data-vta="down" title="${m ? `이 ${Banks.gWord(m)}의 단어 DB 파일(json)을 내려받음` : '모든 회차·과의 단어 DB 파일을 zip 하나로 내려받음'}">${m ? `이 ${Banks.gWord(m)} 내려받기` : '모두 내려받기'}</button>
      <button class="btn wx-condbtn" data-vta="up">파일 올리기</button><button class="btn primary" data-vta="test">인쇄</button>
      <input type="file" data-vtfile accept=".json,application/json" hidden></div>${stickClose()}`;
    if (Banks.loadErr) h += '<div class="panel"><div class="empty">이 PC의 저장소를 열지 못했습니다. 브라우저를 다시 열어 보세요.</div></div>';
    h += m ? this.matHtml(m) : this.overviewHtml();
    main.innerHTML = h;
    main.onclick = (e) => this.onClick(e, main);
    main.onchange = (e) => {
      if (e.target.matches('[data-vtmat]')) { this.matId = e.target.value; this.openNum = ''; App.render(); return; }
      if (e.target.matches('[data-vtfile]')) { const f = (e.target.files || [])[0]; e.target.value = ''; if (f) this.upload(f); }
    };
    main.oninput = null;
    main.onkeydown = null;
  },

  // 교재를 고르기 전: 단어 DB가 있는 교재 목록
  overviewHtml() {
    if (!this.groups().length) return '<div class="panel"><div class="empty">등록된 고등 모의고사·교과서 교재가 없습니다.</div></div>';
    const list = this.dataMats();
    if (!list.length) return '<div class="panel"><div class="empty">올린 단어 DB 파일이 없습니다. 위에서 모의고사 회차나 교과서 과를 고른 뒤 “파일 올리기”로 Claude가 만든 파일(_단어DB.json)을 올리세요.</div></div>';
    return `<div class="tbl-wrap"><table class="tbl compact"><thead><tr><th>종류</th><th>이름</th><th class="num">지문</th><th class="num">단어</th><th>올린 날</th></tr></thead><tbody>${list.map(({ m, ps }) =>
      `<tr class="click" data-vtgo="${m.id}"><td class="nowrap"><span class="np-tag ${m.type}">${MAT_TYPE[m.type]}</span></td><td class="nowrap"><b>${esc(Banks.gName(m))}</b></td>
        <td class="num">${ps.length}</td><td class="num">${this.nWords(ps)}</td><td class="nowrap">${esc(String(this.rec(m.id).at || '').slice(0, 10))}</td></tr>`).join('')}</tbody></table></div>`;
  },

  matHtml(m) {
    const ps = this.passages(m.id);
    let h = `<div class="panel"><div class="wx-bar"><span class="np-tag ${m.type}">${MAT_TYPE[m.type]}</span><b class="wx-mname">${esc(Banks.gName(m))}</b>
      <span class="small soft">${ps.length}지문</span><span style="flex:1"></span>
      ${ps.length ? `<button type="button" class="btn sm ghost danger" data-vta="del">이 ${Banks.gWord(m)} 삭제</button>` : ''}</div>`;
    if (!ps.length) return h + `<div class="empty">이 ${m.isText ? '과' : '모의고사'}에 올린 단어 DB 파일이 없습니다. “파일 올리기”로 파일을 올리세요.</div></div>`;
    h += `<div class="bk-files"><span class="bk-file"><b>단어</b> ${this.nWords(ps)}개</span></div>`;
    if (!ps.some(p => String(p.num) === this.openNum)) this.openNum = '';
    h += `<div class="in-cards">${ps.map(p => `<button type="button" class="in-card${String(p.num) === this.openNum ? ' on' : ''}" data-vtopen="${esc(p.num)}"><b>${esc(this.lab(m, p.num))}</b><span>${p.words.length}</span></button>`).join('')}</div>`;
    if (!this.openNum) return h + '<p class="small muted in-tip">번호를 누르면 그 지문의 단어가 아래에 나와요. (번호 옆 숫자: 단어 수)</p></div>';
    const p = ps.find(x => String(x.num) === this.openNum);
    return h + `<div class="wx-grp"><div class="wx-gh"><b class="wx-gl">${esc(this.lab(m, p.num))}</b><span class="small soft">${p.words.length}개</span><span style="flex:1"></span>
        <button type="button" class="btn sm ghost" data-vtopen="${esc(p.num)}">접기</button></div>
      <div class="tbl-wrap" style="margin-top:10px"><table class="tbl compact"><thead><tr><th class="num">번호</th><th>영어</th><th>뜻</th></tr></thead><tbody>
        ${p.words.map((w, i) => `<tr><td class="num">${i + 1}</td><td class="nowrap"><b>${esc(w.w)}</b></td><td>${esc(w.ko)}</td></tr>`).join('')}</tbody></table></div></div></div>`;
  },

  onClick(e, main) {
    if (Variants.commonClick(e, main)) return;
    const go = e.target.closest('tr[data-vtgo]');
    if (go) { this.matId = go.dataset.vtgo; this.openNum = ''; App.render(true); return; }
    const op = e.target.closest('[data-vtopen]');
    if (op) { const n = op.dataset.vtopen; this.openNum = this.openNum === n ? '' : n; App.render(); return; }
    const b = e.target.closest('[data-vta]');
    if (!b || b.disabled) return;
    const a = b.dataset.vta;
    if (a === 'up') {
      const m = this.matId ? this.grp(this.matId) : null;
      if (!m) { toast('먼저 위에서 파일을 올릴 모의고사 회차나 교과서 과를 고르세요.'); $('[data-vtmat]', main).focus(); return; }
      this._upMat = m.id;
      $('[data-vtfile]', main).click(); return;
    }
    if (a === 'test') {   // 인쇄(단어 시험) = 위에서 고른 회차·과 하나만 (2026-12-15)
      if (!this.matId || !this.grp(this.matId)) { toast('먼저 위에서 인쇄할 모의고사 회차나 교과서 과를 고르세요.'); $('[data-vtmat]', main).focus(); return; }
      this.openTest(); return;
    }
    if (a === 'del') { this.del(this.matId); return; }
    if (a === 'down') { this.download(this.matId ? this.grp(this.matId) : null); return; }
  },

  async del(matId) {
    const m = this.grp(matId), r = this.rec(matId); if (!m || !r) return;
    if (!await confirmDlg(`“${Banks.gName(m)}”의 단어 DB ${r.passages.length}지문을 지울까요?\n(모든 기기에서 지워집니다. 휴지통에서 30일 동안 되살릴 수 있어요)`, '삭제', true)) return;
    try { await Banks.dbDel(this.key(matId)); }
    catch (e) { alertDlg('지우지 못했습니다', '이 PC의 저장소에서 지우지 못했습니다. 다시 해 보세요.'); return; }
    [...this.sel].forEach(k => { if (k.startsWith(matId + '|')) this.sel.delete(k); });
    this.openNum = '';
    toast(`이 ${Banks.gWord(m)}의 단어 DB를 지웠습니다`);
    App.render();
  },

  /* ---------- 내려받기 (올린 파일 그대로 → 다시 올릴 수 있음) ---------- */
  fileName(m) { return m.isText ? `${Banks.textBase(m)}_단어DB.json` : `${String(m.year).slice(-2)}년 ${m.month}월 ${gradeLabel(m.grade)}_단어DB.json`; },
  exportText(m) {
    const r = this.rec(m.id);
    const exam = m.isText
      ? Object.assign({}, r.exam || { year: new Date().getFullYear(), month: 1, grade: 10, title: `${m.mat.name}_${m.unit.name}`, src: 'text', book: m.mat.name, unit: m.unit.name })
      : Object.assign({}, r.exam || {}, { year: +m.year, month: +m.month, grade: +m.grade });
    return JSON.stringify({ format: this.FORMAT, exam, passages: r.passages, count: this.nWords(r.passages) });
  },
  download(m) {
    const list = m ? [m] : this.dataMats().map(d => d.m);
    if (!list.length || (m && !this.rec(m.id))) { toast('내려받을 파일이 없습니다.'); return; }
    let blob, name;
    if (m) { blob = new Blob([this.exportText(m)], { type: 'application/json' }); name = this.fileName(m); }
    else { blob = Banks.zip(list.map(x => ({ name: this.fileName(x), text: this.exportText(x) }))); name = `단어DB_모든 회차_${todayStr()}.zip`; }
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
    const L = (n) => ex.src === 'text' ? `본문${n}` : `${n}번`;
    for (const p of d.passages) {
      const num = String((p && p.num) || '');
      if (!/^\d{1,2}(-\d{1,2})?$/.test(num) || nums.has(num)) return `지문 번호가 없거나 겹칩니다: ${num}`;
      nums.add(num);
      if (!Array.isArray(p.words) || !p.words.length) return `${L(num)}: 단어가 없습니다`;
      for (const w of p.words) if (!w || typeof w.w !== 'string' || !w.w.trim() || typeof w.ko !== 'string' || !w.ko.trim()) return `${L(num)} 단어 ${(w && w.w) || ''}: 영어·뜻이 올바르지 않습니다`;
    }
    return '';
  },
  async upload(f) {
    let m = this.grp(this._upMat || this.matId);
    if (!m) { toast('먼저 위에서 파일을 올릴 모의고사 회차나 교과서 과를 고르세요.'); return; }
    let d = null;
    try { d = JSON.parse(await f.text()); } catch (e) { d = null; }
    if (!d) { alertDlg('올릴 수 없는 파일', `${f.name}: 파일을 읽지 못했습니다 (JSON 파일이 아닙니다)`); return; }
    if (d.format !== this.FORMAT) { alertDlg('올릴 수 없는 파일', `${f.name}: 단어 DB 파일이 아닙니다 (형식: ${d.format || '없음'})${d.format === Notes.FORMAT ? '\n제목+동반의어 파일은 제목+동반의어 탭에서 올리세요.' : ''}`); return; }
    const er = this.check(d);
    if (er) { alertDlg('올릴 수 없는 파일', `${f.name}: ${er}`); return; }
    // 교과서 파일 ↔ 모의고사 회차, 모의고사 파일 ↔ 교과서 과는 올리지 않음 (제목+동반의어 탭과 같음)
    const isTextFile = !!(d.exam && d.exam.src === 'text');
    if (!m.isText && isTextFile) { alertDlg('올릴 수 없는 파일', `${f.name}: 교과서 파일입니다 (${d.exam.title || d.exam.unit || ''}) — 위에서 교과서 과를 고르고 올리세요`); return; }
    if (m.isText && !isTextFile) { alertDlg('올릴 수 없는 파일', `${f.name}: 모의고사 파일입니다 (교과서 표시가 없음) — 위에서 모의고사 회차를 고르고 올리세요`); return; }
    let moved = '';
    if (m.isText && d.exam.unit && !Banks.sameUnit(d.exam.unit, m.unit.name)) {
      const u = (m.mat.units || []).find(x => Banks.sameUnit(d.exam.unit, x.name));
      if (u) { moved = `\n(파일이 “${String(d.exam.unit).trim()}” 파일이라서 고른 “${m.unit.name}” 대신 “${u.name}”에 올립니다)`; m = Banks.textGrp(m.mat, u); }
    }
    const old = this.rec(m.id);
    const warnTxt = m.isText ? Banks.misText(m, d)
      : (+m.year !== +d.exam.year || +m.month !== +d.exam.month || +m.grade !== +d.exam.grade) ? '파일과 고른 교재의 연도·월·학년이 다릅니다. 회차를 다시 확인하세요.' : '';
    const warn = !!warnTxt;
    const msg = `올릴 곳: “${Banks.gName(m)}”${moved}\n\n · ${d.passages.length}지문 · 단어 ${this.nWords(d.passages)}개`
      + (old ? `\n · 있던 ${old.passages.length}지문을 바꿈` : '')
      + '\n\n서버에 저장되어 다른 기기에도 자동으로 같아집니다.'
      + (warn ? `\n\n※ ${warnTxt}` : '');
    if (!await confirmDlg(msg, '올리기', warn || !!old)) return;
    const passages = d.passages.map(p => ({ num: String(p.num).trim(), words: p.words.map(w => ({ id: w.id || '', w: w.w.trim(), ko: w.ko.trim(), kind: w.kind || '' })) }));
    try { await Banks.dbPut({ key: this.key(m.id), matId: m.id, kind: this.KIND, at: new Date().toISOString(), exam: d.exam, passages }); }
    catch (e) { alertDlg('저장하지 못했습니다', '이 PC의 저장 공간에 넣지 못했습니다. 브라우저 저장 공간을 확인해 주세요.'); return; }
    [...this.sel].forEach(k => { if (k.startsWith(m.id + '|')) this.sel.delete(k); });
    this.openNum = '';
    this.matId = m.id;
    toast(`${Banks.gName(m)} · ${passages.length}지문을 올렸습니다`);
    App.render();
  },

  /* =========================================================
     단어 시험 창 (제목+동반의어 탭 단어 시험과 같은 틀 · 영→한만)
     ========================================================= */
  // 지문 하나에서 나올 수 있는 문항 → { ek:[{ w, q, a }] } (지문 안에서 같은 철자는 하나 · 단어·숙어 구분 없이)
  cands(p) {
    const seen = new Set();
    const ek = p.words.filter(x => { const k = this.wkey(x.w); if (!k || seen.has(k)) return false; seen.add(k); return true; }).map(x => ({ w: x.w, q: x.w, a: x.ko }));
    return { ek };
  },
  // 시험 만들기 → { tests:[{ t, name }] } 또는 { err }  (Notes.buildTests 와 같은 방식 · 유형은 영→한 하나)
  buildTests(names) {
    const dm = this.dataMats(), list = this.picked(dm);
    if (!list.length) return { err: '왼쪽 범위에서 출제할 지문을 고르세요.' };
    const { per, avail } = this.pool(list);
    if (!avail) return { err: '고른 범위에 단어가 없어요.' };
    const n = String(this.wt.n).trim() === '' ? avail : parseInt(this.wt.n, 10);   // 비워 두면 전체
    if (!(n >= 1)) return { err: '문항 수를 1 이상으로 입력하세요.' };
    if (n > avail) return { err: `문항 수(${n})가 출제할 수 있는 단어 수(${avail}개)보다 많아요.` };
    const V = Vocas.kit;
    const ms = [...new Set(list.map(x => x.m.id))];
    const kinds = new Set(list.map(x => !!x.m.isText));
    const title = ms.length === 1 ? Banks.gName(list[0].m) : kinds.size > 1 ? '모의고사·교과서 단어' : kinds.has(true) ? '교과서 단어' : '모의고사 단어';
    // 칸 너비: 고른 범위의 모든 문항으로 정함 → 시험지가 달라도 양식이 같음
    const all = [].concat(...per.map(({ c }) => c.ek));
    const book = { name: 'vocab|' + list.map(x => x.gk).join(','), savedAt: list.map(x => (this.rec(x.m.id) || {}).at).join(','),
      days: [[1, all.map(x => ({ w: x.q, m: x.a }))]] };
    const cw = V.testWidths(book, 'ek');
    const range = this.rangeText(list, dm);
    const info = { lab: '학교', val: this.wt.school, cols: [8, 20, 8, 18, 8, 14, 8, 16] };
    const tests = names.map((name, i) => ({ name, t: { book: title, range, n, type: 'ek', label: '단어 시험', date: '', info, items: this.makeItems(per, n, this.seed + i * 7919, this.wt.order === 'seq'), cw } }));
    return { tests, avail };
  },
  openTest() {
    const K = Prints.kit;
    const dm = this.pdm();
    if (!dm.length) { toast(`이 ${Banks.gWord(this.grp(this.matId))}에 올린 단어 DB가 없습니다. 먼저 파일을 올리세요.`); return; }
    if (typeof Vocas === 'undefined' || !Vocas.kit) { toast('단어 출제 양식을 불러오지 못했습니다.'); return; }
    this.loadSet(); this.prepSel(dm);
    this.wt.n = '';   // 열 때마다 문항 수는 '전체'부터
    K.ensureAssets(); Vocas.kit.ensureCss();
    const dxHint = () => this.set.duplex ? '시험지·정답지가 홀수 쪽이면 빈 면을 넣어 늘 새 종이에서 시작해요.' : '단면 프린터용: 빈 면 없이 차례대로 인쇄해요.';
    const cnt = (m, p) => this.chipCnt(p);
    const body = `<div class="pr-wrap wx-pw">
      <aside class="panel pr-side wx-pside">
        ${this.rangeSecHtml(dm, cnt)}
        <div class="pr-sec"><h2>문항 수</h2>
          <div class="pr-inline"><input type="number" data-ntn min="1" step="1" value="${esc(String(this.wt.n))}" style="width:80px" aria-label="문항 수"><span class="small soft" data-ntavail></span></div>
          <div class="pr-inline nt-ord" style="margin-top:8px">
            <label class="chk"><input type="checkbox" data-ntord="seq" ${this.wt.order === 'seq' ? 'checked' : ''}>순서대로</label>
            <label class="chk"><input type="checkbox" data-ntord="rand" ${this.wt.order === 'seq' ? '' : 'checked'}>무작위</label>
            <button type="button" class="btn sm" data-nta="w-shuffle" ${this.wt.order === 'seq' ? 'disabled' : ''}>다시 섞기</button></div>
          <p class="pr-hint">영어를 보고 뜻을 쓰는 시험이에요 (단어·숙어 모두). 시험지 한 장 안에서 같은 철자는 한 번만 나와요.</p>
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
      title: '단어 시험', size: 'xl wx-pmodal', body, autofocus: false,
      onMount: (b, md) => {
        const upd = debounce(() => this.testPrev(b, md), 200);
        let common = null;
        const refresh = () => {
          const box = $('[data-ntsel]', b), top = box.scrollTop;
          box.innerHTML = this.selHtml(this.pdm(), cnt); box.scrollTop = top;
          common.syncIndet(); upd();
        };
        common = this.bindCommon(b, md, {
          refresh, upd, dxHint, print: () => { if (this.testPrint(b)) { this.seed = (this.seed * 7919 + 104729) % 2147483647 || 1; upd(); } },   // 2026-12-20: 인쇄하면 다음은 새로 섞음
          click: (e) => {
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
            if (e.target.matches('[data-ntord]')) {           // 순서대로 · 무작위: 늘 하나만
              this.wt.order = e.target.dataset.ntord;
              $$('[data-ntord]', b).forEach(x => { x.checked = x.dataset.ntord === this.wt.order; });
              const sf = $('[data-nta="w-shuffle"]', b); if (sf) sf.disabled = this.wt.order === 'seq';
              upd(); return true;
            }
            if (e.target.matches('[data-ntcls]')) {           // 반 → 그 반 학생들의 학교·학년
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
};
