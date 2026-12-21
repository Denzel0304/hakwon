/* =========================================================
   engdef.js — 변형 문제 › 중등 영영풀이 탭 (2026-12-13 · 중등 문법문제 오른쪽)
   · 올리는 파일: mg77-engdef-v1 (과마다 1개 · Claude 스킬 middle-engdef-db 가 만든 것 · 한 번에 여러 개)
       { format, set:{ id, grade, book, lesson }, words:[{ id, w, k, d, s?, a?, t?, ex? }], conflicts?:[[w, w], …] }
         w 단어 · k 우리말 뜻 · d 영영풀이(품사 표시 포함 그대로) · s 예문(빈칸 = ___) · a 빈칸 정답(예문 형태 그대로, 빈칸 수만큼)
         t 예문 해석 · ex 3단계 오답 선지로 쓰면 정답이 될 수도 있는 단어 · conflicts 뜻이 겹쳐 한 문항에 같이 내면 안 되는 짝
       → 이 PC 저장소 (변형문제 탭과 같은 IndexedDB 'mg77_bank', key '#engdef|세트id', kind '#engdef') · 서버 자동 동기화 (sync.js)
   · 화면에서 고치기 (2026-12-13): 과마다 [수정] → 단어·우리말 뜻·영영풀이 고치기 · 단어 추가·삭제 · 과 번호 (예문은 파일로만)
       [＋ 새 과] 직접 만들기 (있는 교과서 또는 새 교과서) · 교과서 줄의 [이름 바꾸기]·[교과서 삭제] = 그 교과서의 모든 과
       파일을 올릴 때 같은 id 또는 같은 학년·교과서·과가 있으면 그것을 바꿈
   · 출제 (인쇄 창): 범위(과 여러 개) · 단계(1~5, 기본 아무것도 안 고름) · 단계별 문항 수(10~50 · 전체) · 5단계 보기(10개씩)·해석 힌트
       1 단어→뜻 (4지) · 2 영영풀이→단어 (5지) · 3 예문 빈칸 고르기 (5지, 예문 형태 그대로) · 4 영영풀이 판별 (틀린 것 / 바른 것의 개수)
       5 쓰기 (영영풀이 보고 영어+뜻 · 예문 빈칸 쓰기)
     종이 = 변형문제 탭과 같은 2단 · 머리글(학원명·날짜·이름·점수) · 문제지 + 정답지 · 같은 조건 → 늘 같은 결과, '다시 뽑기'로 바꿈
   ========================================================= */
const EngDef = {
  FMT: 'mg77-engdef-v1',
  KIND: '#engdef',
  CIR: ['①', '②', '③', '④', '⑤'],
  ABC: ['ⓐ', 'ⓑ', 'ⓒ', 'ⓓ', 'ⓔ'],
  STEPS: [[1, '1단계', '뜻 고르기'], [2, '2단계', '영영풀이 → 단어'], [3, '3단계', '예문 빈칸 고르기'], [4, '4단계', '영영풀이 판별'], [5, '5단계', '쓰기']],

  // 화면
  sid: '',                // 보고 있는 과 (세트 id)
  editing: false,         // 단어 표 수정 중
  draft: null,            // 수정 중인 내용 { lesson, words:[{ id?, w, k, d, _o(원래 단어) }] }
  // 인쇄 창 — 앱을 켜 둔 동안 기억
  picks: new Set(),       // 고른 과
  steps: new Set(),       // 고른 단계 (처음엔 비어 있음)
  cnt: 'all',             // 'all' 또는 직접 넣은 수 (단계마다)
  wbank: false,           // 5단계 보기 제공
  hint: false,            // 5단계 예문 해석 힌트
  withKey: true,          // 정답지 함께 인쇄
  seed: 1 + Math.floor(Math.random() * 2147483646),   // 2026-12-20: 앱을 켤 때마다 다른 시험지 (예전엔 1로 고정)
  pr: { date: '' },
  set: null,              // { duplex } — 이 기기에 저장
  LS: 'mg77_ed_settings',
  _tok: 0,
  _cache: null,
  _total: 0,

  /* =========================================================
     자료
     ========================================================= */
  key(id) { return this.KIND + '|' + id; },
  // 과 목록 → [{ id, db, at }]  (학년 · 교과서 · 과 순서)
  list() {
    return [...Banks.files.values()].filter(f => f.kind === this.KIND && f.db).map(f => ({ id: f.sid, db: f.db, at: f.at }))
      .sort((a, b) => ko(a.db.set.grade, b.db.set.grade) || ko(a.db.set.book, b.db.set.book) || this.lnum(a.db.set.lesson) - this.lnum(b.db.set.lesson) || ko(String(a.db.set.lesson), String(b.db.set.lesson)));
  },
  lnum(l) { const n = parseFloat(l); return isNaN(n) ? 9999 : n; },
  count() { return Banks.loaded ? this.list().length : 0; },
  get(id) { return this.list().find(x => x.id === id) || null; },
  lessonName(s) { return /^\d+(\.\d+)?$/.test(String(s.lesson)) ? `Lesson ${s.lesson}` : String(s.lesson); },
  label(x) { const s = x.db.set; return `${s.grade} ${s.book} · ${this.lessonName(s)}`; },
  bookOf(x) { const s = x.db.set; return `${s.grade} ${s.book}`; },
  nSent(db) { return db.words.filter(w => w.s).length; },
  // 고른 과들의 단어 (세트 정보를 붙여서)
  wordsOf(ids) {
    const out = [];
    this.list().filter(x => ids.includes(x.id)).forEach(x => x.db.words.forEach(w => out.push(Object.assign({ sid: x.id }, w))));
    return out;
  },
  conflictSet() {
    const s = new Set();
    this.list().forEach(x => (x.db.conflicts || []).forEach(p => { if (Array.isArray(p) && p.length === 2) { s.add(p[0] + '\u0001' + p[1]); s.add(p[1] + '\u0001' + p[0]); } }));
    return s;
  },

  /* =========================================================
     화면
     ========================================================= */
  render(main) {
    if (!Banks.loaded) {
      main.innerHTML = stickWrap(Variants.headHtml() + Variants.tabsHtml()) + '<div class="panel"><div class="empty">불러오는 중…</div></div>';
      main.onclick = (e) => { Variants.commonClick(e, main); };
      main.onchange = null; main.oninput = null; main.onkeydown = null;
      Banks.load().then(() => { if (App.page === 'variants' && Variants.tab === 'ed') App.render(); });
      return;
    }
    const all = this.list();
    if (this.sid && !all.some(x => x.id === this.sid)) { this.sid = ''; this.editing = false; this.draft = null; }
    const cur = this.sid ? all.find(x => x.id === this.sid) : null;
    const books = [...new Set(all.map(x => this.bookOf(x)))];
    let h = stickOpen() + Variants.headHtml() + Variants.tabsHtml();
    h += `<div class="toolbar"><select data-edsel style="min-width:260px"><option value="">과를 고르세요</option>${books.map(b => `<optgroup label="${esc(b)}">${all.filter(x => this.bookOf(x) === b).map(x => `<option value="${esc(x.id)}" ${cur && cur.id === x.id ? 'selected' : ''}>${esc(this.label(x))}</option>`).join('')}</optgroup>`).join('')}</select>
      <button class="btn ghost" data-eda="new" title="교과서·과를 직접 만들어 단어를 넣어요">＋ 새 과</button>
      <span style="flex:1"></span>
      <button class="btn" data-eda="down" title="${cur ? '이 과의 단어 DB(json)를 내려받음' : '모든 과의 단어 DB(json)를 zip 하나로 내려받음'}">${cur ? '이 과 내려받기' : '모두 내려받기'}</button>
      <button class="btn wx-condbtn" data-eda="up" title="단어 DB(json)를 한 번에 여러 개 올릴 수 있어요">파일 올리기</button>
      <button class="btn primary" data-eda="print">인쇄</button>
      <input type="file" data-edfile accept=".json,application/json" multiple hidden></div>${stickClose()}`;
    if (Banks.loadErr) h += '<div class="panel"><div class="empty">이 PC의 문제 은행 저장소를 열지 못했습니다. 브라우저를 다시 열어 보세요.</div></div>';
    h += cur ? this.oneHtml(cur) : this.listHtml(all);
    main.innerHTML = h;
    main.onclick = (e) => this.onClick(e, main);
    main.onchange = (e) => {
      if (e.target.matches('[data-edsel]')) { this.go(e.target.value); return; }
      if (e.target.matches('[data-edfile]')) { const fs = [...(e.target.files || [])]; e.target.value = ''; if (fs.length) this.upload(fs); }
    };
    main.oninput = (e) => { if (this.editing) this.edInput(e); };
    main.onkeydown = null;
  },
  // 다른 과로 (고치던 것이 있으면 물어봄)
  go(id) {
    if (this.editing && this.dirty() && !confirm('고친 내용을 저장하지 않고 나갈까요?')) { App.render(); return; }
    this.sid = id; this.editing = false; this.draft = null; App.render(true);
  },

  listHtml(all) {
    if (!all.length) return `<div class="panel"><div class="empty">올린 영영풀이 단어 DB가 없습니다.<br>“파일 올리기”로 Claude가 만든 <b>단어 DB</b>(…_영영풀이.json, 과마다 1개)를 올리거나, “＋ 새 과”로 직접 만드세요.</div></div>`;
    const books = [...new Set(all.map(x => this.bookOf(x)))];
    return `<div class="tbl-wrap"><table class="tbl compact ed-lt"><thead><tr><th>과</th><th class="num">단어</th><th class="num">예문</th><th>날짜</th></tr></thead><tbody>${books.map(bk => {
      const xs = all.filter(x => this.bookOf(x) === bk), s0 = xs[0].db.set;
      return `<tr class="ed-grp"><td colspan="4"><div class="ed-grph"><span class="gm-grade">${esc(s0.grade)}</span><b>${esc(s0.book)}</b><span class="small soft">${xs.length}개 과</span><span style="flex:1"></span>
          <button type="button" class="btn sm ghost" data-edbk="rename" data-bk="${esc(bk)}">이름 바꾸기</button>
          <button type="button" class="btn sm ghost danger" data-edbk="del" data-bk="${esc(bk)}">교과서 삭제</button></div></td></tr>` +
        xs.map(x => `<tr class="click" data-edgo="${esc(x.id)}"><td class="ed-lsn"><b>${esc(this.lessonName(x.db.set))}</b></td>
          <td class="num">${x.db.words.length}</td><td class="num">${this.nSent(x.db)}</td><td class="nowrap small soft">${esc(fmtDate(String(x.at || '').slice(0, 10), false))}</td></tr>`).join('');
    }).join('')}</tbody></table></div>
    <p class="small muted in-tip">과를 누르면 단어를 보고 고칠 수 있어요. 단어 DB는 서버에 저장되어 다른 기기에도 자동으로 같아져요 (지운 것은 맨 위 휴지통에서 30일 동안 되살릴 수 있어요).</p>`;
  },

  sentHtml(w) { return w.s ? esc(w.s).split('___').map((p, i, arr) => p + (i < arr.length - 1 ? `<u class="ed-ans">${esc((w.a || [])[i] || '')}</u>` : '')).join('') + (w.t ? `<div class="small soft">${esc(w.t)}</div>` : '') : '<span class="small soft">—</span>'; },
  oneHtml(x) {
    const s = x.db.set;
    if (this.editing && this.draft) return this.editHtml(x);
    return `<div class="panel"><div class="wx-bar"><span class="gm-grade">${esc(s.grade)}</span><b class="wx-mname">${esc(s.book)} · ${esc(this.lessonName(s))}</b>
        <span class="small soft">단어 ${x.db.words.length} · 예문 ${this.nSent(x.db)}</span>
        <span style="flex:1"></span><button type="button" class="btn sm ghost danger" data-eda="del">이 과 삭제</button><button type="button" class="btn sm primary" data-eda="edit">수정</button></div>
      ${x.db.words.length ? `<div class="tbl-wrap" style="margin-top:10px"><table class="tbl compact ed-wt"><thead><tr><th class="num">#</th><th>단어</th><th>우리말 뜻</th><th>영영풀이</th><th>예문 (빈칸 정답)</th></tr></thead><tbody>
      ${x.db.words.map((w, i) => `<tr><td class="num">${i + 1}</td><td class="nowrap"><b class="ed-en">${esc(w.w)}</b></td><td>${esc(w.k)}</td><td class="ed-en">${esc(w.d)}</td>
        <td class="ed-en">${this.sentHtml(w)}</td></tr>`).join('')}</tbody></table></div>`
      : '<div class="empty">아직 단어가 없어요. “수정”을 눌러 단어를 넣으세요.</div>'}</div>`;
  },

  /* ---------- 수정 (draft 를 고치고 저장) — 단어·뜻·영영풀이·과 번호. 예문은 파일로만 ---------- */
  startEdit() {
    const x = this.get(this.sid); if (!x) return;
    this.draft = { lesson: String(x.db.set.lesson), words: x.db.words.map(w => ({ id: w.id, w: w.w, k: w.k, d: w.d, _o: w.w })) };
    this.editing = true; App.render();
  },
  dirty() {
    const x = this.get(this.sid); if (!x || !this.draft) return false;
    const now = JSON.stringify([String(this.draft.lesson).trim(), this.draft.words.map(w => [w.id || '', w.w, w.k, w.d])]);
    const was = JSON.stringify([String(x.db.set.lesson), x.db.words.map(w => [w.id || '', w.w, w.k, w.d])]);
    return now !== was;
  },
  editHtml(x) {
    const s = x.db.set, d = this.draft, byId = new Map(x.db.words.map(w => [w.id, w]));
    return `<div class="panel"><div class="wx-bar"><span class="gm-grade">${esc(s.grade)}</span><b class="wx-mname">${esc(s.book)} ·</b>
        <label class="ed-lsnin">과 <input type="text" data-edf="lesson" value="${esc(d.lesson)}" aria-label="과 번호" autocomplete="off"></label>
        <span class="small soft">단어 ${d.words.length}</span><span style="flex:1"></span>
        <button type="button" class="btn sm" data-eda="cancel">취소</button><button type="button" class="btn sm primary" data-eda="save">저장</button></div>
      <p class="small muted" style="margin:8px 0 0">단어 · 우리말 뜻 · 영영풀이를 고치고, 줄을 더하거나(＋) 지울(✕) 수 있어요. 예문은 여기서 고칠 수 없어요 (단어 DB 파일로만). 다 고치면 <b>저장</b>을 누르세요.</p>
      <div class="tbl-wrap" style="margin-top:8px"><table class="tbl compact ed-wt ed-ed"><thead><tr><th class="num">#</th><th>단어</th><th>우리말 뜻</th><th>영영풀이</th><th>예문</th><th></th></tr></thead><tbody>
      ${d.words.map((w, i) => { const o = w.id ? byId.get(w.id) : null; return `<tr><td class="num">${i + 1}</td>
        <td><input type="text" class="ed-en" data-edf="${i}.w" value="${esc(w.w)}" placeholder="단어" autocomplete="off"></td>
        <td><input type="text" data-edf="${i}.k" value="${esc(w.k)}" placeholder="우리말 뜻" autocomplete="off"></td>
        <td><textarea rows="2" class="ed-en" data-edf="${i}.d" placeholder="영영풀이">${esc(w.d)}</textarea></td>
        <td class="ed-en ed-sro">${o ? this.sentHtml(o) : '<span class="small soft">—</span>'}</td>
        <td><button type="button" class="btn sm ghost danger gm-x" data-eddel="${i}" title="이 단어 지우기${o && o.s ? ' (예문도 함께 지워져요)' : ''}">✕</button></td></tr>`; }).join('')}</tbody></table></div>
      <div style="margin-top:8px"><button type="button" class="btn sm ghost" data-eda="addw">＋ 단어 추가</button></div></div>`;
  },
  edInput(e) {
    const t = e.target.closest('[data-edf]'); if (!t || !this.draft) return;
    const f = t.dataset.edf;
    if (f === 'lesson') { this.draft.lesson = t.value; return; }
    const [i, k] = f.split('.'); const w = this.draft.words[+i]; if (w) w[k] = t.value;
  },
  edRerender(focusLast) {
    const sc = $('#main').scrollTop; App.render(); $('#main').scrollTop = sc;
    if (focusLast) { const ins = $$('#main [data-edf$=".w"]'); const l = ins[ins.length - 1]; if (l) { l.focus(); l.scrollIntoView({ block: 'nearest' }); } }
  },
  async saveEdit() {
    const x = this.get(this.sid), rec = Banks.files.get(this.key(this.sid)); if (!x || !rec || !this.draft) return;
    const tr = (v) => String(v == null ? '' : v).trim();
    let lesson = tr(this.draft.lesson);
    if (!lesson) { toast('과 번호를 넣으세요.'); return; }
    if (/^\d+(\.\d+)?$/.test(lesson)) lesson = Number(lesson);
    const s = x.db.set;
    if (this.list().some(y => y.id !== x.id && y.db.set.grade === s.grade && y.db.set.book === s.book && String(y.db.set.lesson) === String(lesson))) { toast(`${s.grade} ${s.book}에 ${this.lessonName({ lesson })}가 이미 있어요.`); return; }
    const rows = this.draft.words.map(w => ({ id: w.id, w: tr(w.w), k: tr(w.k), d: tr(w.d), _o: w._o })).filter(w => w.w || w.k || w.d);
    const bad = rows.findIndex(w => !w.w || !w.k || !w.d);
    if (bad >= 0) { toast(`${bad + 1}번째 단어에 빈 칸이 있어요 (단어·뜻·영영풀이 모두 필요).`); return; }
    const seen = new Set();
    for (const w of rows) { if (seen.has(w.w)) { toast(`“${w.w}”가 두 번 있어요.`); return; } seen.add(w.w); }
    // 단어 이름을 바꿨으면 이 과의 ex · conflicts 도 같이 바꿈
    const ren = new Map(rows.filter(w => w.id && w._o && w._o !== w.w).map(w => [w._o, w.w]));
    const rn = (v) => ren.has(v) ? ren.get(v) : v;
    const old = new Map(x.db.words.map(w => [w.id, w]));
    const pre = 'L' + String(typeof lesson === 'number' ? lesson : s.lesson).padStart(2, '0') + '-';
    let seq = x.db.words.reduce((m, w) => Math.max(m, parseInt(String(w.id || '').split('-').pop(), 10) || 0), 0);
    const words = rows.map(w => {
      const o = w.id ? old.get(w.id) : null;
      const n = Object.assign({}, o || {}, { id: w.id || (pre + String(++seq).padStart(2, '0')), w: w.w, k: w.k, d: w.d });
      if (n.ex) n.ex = n.ex.map(rn);
      return n;
    });
    const db = Object.assign({}, x.db, { set: Object.assign({}, s, { lesson }), words });
    if (Array.isArray(x.db.conflicts)) db.conflicts = x.db.conflicts.map(p => p.map(rn));
    try { await Banks.dbPut(Object.assign({}, rec, { db, at: new Date().toISOString() })); }
    catch (e) { alertDlg('저장하지 못했습니다', '이 PC의 저장소에 넣지 못했습니다. 다시 해 보세요.'); return; }
    this.editing = false; this.draft = null; this._cache = null;
    toast('저장했습니다'); App.render();
  },

  onClick(e, main) {
    if (Variants.commonClick(e, main)) return;
    const go = e.target.closest('tr[data-edgo]');
    if (go) { this.go(go.dataset.edgo); return; }
    const bk = e.target.closest('[data-edbk]');
    if (bk) { if (bk.dataset.edbk === 'rename') this.renameBook(bk.dataset.bk); else this.delBook(bk.dataset.bk); return; }
    const dl = e.target.closest('[data-eddel]');
    if (dl && this.editing) { this.draft.words.splice(+dl.dataset.eddel, 1); this.edRerender(); return; }
    const b = e.target.closest('[data-eda]');
    if (!b || b.disabled) return;
    const a = b.dataset.eda;
    if (a === 'up') { $('[data-edfile]', main).click(); return; }
    if (a === 'down') { this.download(this.sid); return; }
    if (a === 'print') { this.openPrint(); return; }
    if (a === 'del') { this.del(this.sid); return; }
    if (a === 'new') { this.newLesson(); return; }
    if (a === 'edit') { this.startEdit(); return; }
    if (a === 'cancel') { if (this.dirty() && !confirm('고친 내용을 버릴까요?')) return; this.editing = false; this.draft = null; App.render(); return; }
    if (a === 'save') { this.saveEdit(); return; }
    if (a === 'addw') { this.draft.words.push({ w: '', k: '', d: '' }); this.edRerender(true); return; }
  },

  /* ---------- 새 과 · 교과서 이름 바꾸기 · 교과서 삭제 ---------- */
  books() {
    const m = new Map();
    this.list().forEach(x => { const k = this.bookOf(x); if (!m.has(k)) m.set(k, { key: k, grade: x.db.set.grade, book: x.db.set.book, xs: [] }); m.get(k).xs.push(x); });
    return [...m.values()];
  },
  sameLesson(grade, book, lesson, exceptId) { return this.list().find(y => y.id !== exceptId && y.db.set.grade === grade && y.db.set.book === book && String(y.db.set.lesson) === String(lesson)) || null; },
  newLesson() {
    if (this.editing && this.dirty() && !confirm('고친 내용을 저장하지 않고 나갈까요?')) return;
    const B = this.books(), cur = this.get(this.sid);
    const sel = cur ? this.bookOf(cur) : (B[0] ? B[0].key : '__new');
    const body = `<div class="ed-nl">
      <label class="pr-fld"><span>교과서</span><select data-nlb>${B.map(b => `<option value="${esc(b.key)}" ${b.key === sel ? 'selected' : ''}>${esc(b.key)}</option>`).join('')}<option value="__new" ${sel === '__new' ? 'selected' : ''}>＋ 새 교과서…</option></select></label>
      <div data-nlnew ${sel === '__new' ? '' : 'hidden'}>
        <label class="pr-fld"><span>학년</span><input type="text" data-nlg maxlength="10" autocomplete="off"></label>
        <label class="pr-fld"><span>교과서 (출판사·저자)</span><input type="text" data-nlbk maxlength="40" autocomplete="off"></label></div>
      <label class="pr-fld"><span>과 번호</span><input type="text" data-nll maxlength="10" autocomplete="off"></label>
      <p class="small muted" style="margin:6px 0 0">만든 뒤 “수정”으로 단어를 넣어요. 예문은 단어 DB 파일로만 넣을 수 있어요.</p></div>`;
    Modal.open({
      title: '새 과 만들기', size: 'sm', body,
      onMount: (b) => { $('[data-nlb]', b).addEventListener('change', (e) => { $('[data-nlnew]', b).hidden = e.target.value !== '__new'; }); },
      buttons: [{ text: '취소' }, { text: '만들기', cls: 'primary', primary: true, onClick: async (m) => {
        const b = m.body, v = $('[data-nlb]', b).value, tr = (q) => $(q, b).value.trim();
        let grade, book;
        if (v === '__new') { grade = tr('[data-nlg]'); book = tr('[data-nlbk]'); if (!grade || !book) { toast('학년과 교과서 이름을 넣으세요.'); return false; } }
        else { const bb = B.find(x => x.key === v); grade = bb.grade; book = bb.book; }
        let lesson = tr('[data-nll]');
        if (!lesson) { toast('과 번호를 넣으세요.'); return false; }
        if (/^\d+(\.\d+)?$/.test(lesson)) lesson = Number(lesson);
        if (this.sameLesson(grade, book, lesson)) { toast(`${grade} ${book}에 ${this.lessonName({ lesson })}가 이미 있어요.`); return false; }
        const id = 'man-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        const db = { format: this.FMT, set: { id, grade, book, lesson }, words: [], conflicts: [] };
        try { await Banks.dbPut({ key: this.key(id), matId: '', kind: this.KIND, sid: id, at: new Date().toISOString(), db }); }
        catch (e) { alertDlg('만들지 못했습니다', '이 PC의 저장소에 넣지 못했습니다. 다시 해 보세요.'); return false; }
        this.sid = id; this._cache = null;
        this.draft = { lesson: String(lesson), words: [{ w: '', k: '', d: '' }] }; this.editing = true;
        App.render(true);
        setTimeout(() => { const i = $('#main [data-edf="0.w"]'); if (i) i.focus(); }, 30);
        return true;
      } }],
    });
  },
  renameBook(key) {
    const bk = this.books().find(b => b.key === key); if (!bk) return;
    const body = `<label class="pr-fld"><span>학년</span><input type="text" data-rbg maxlength="10" value="${esc(bk.grade)}" autocomplete="off"></label>
      <label class="pr-fld"><span>교과서 (출판사·저자)</span><input type="text" data-rbb maxlength="40" value="${esc(bk.book)}" autocomplete="off"></label>
      <p class="small muted" style="margin:6px 0 0">이 교과서의 ${bk.xs.length}개 과가 함께 바뀌어요.</p>`;
    Modal.open({
      title: '교과서 이름 바꾸기', size: 'sm', body,
      buttons: [{ text: '취소' }, { text: '바꾸기', cls: 'primary', primary: true, onClick: async (m) => {
        const grade = $('[data-rbg]', m.body).value.trim(), book = $('[data-rbb]', m.body).value.trim();
        if (!grade || !book) { toast('학년과 교과서 이름을 넣으세요.'); return false; }
        if (grade === bk.grade && book === bk.book) return true;
        const ids = new Set(bk.xs.map(x => x.id));
        const clash = bk.xs.find(x => { const y = this.sameLesson(grade, book, x.db.set.lesson, x.id); return y && !ids.has(y.id); });
        if (clash) { toast(`${grade} ${book}에 ${this.lessonName(clash.db.set)}가 이미 있어서 바꿀 수 없어요.`); return false; }
        try {
          for (const x of bk.xs) {
            const rec = Banks.files.get(this.key(x.id));
            await Banks.dbPut(Object.assign({}, rec, { db: Object.assign({}, rec.db, { set: Object.assign({}, rec.db.set, { grade, book }) }), at: new Date().toISOString() }));
          }
        } catch (e) { alertDlg('바꾸지 못했습니다', '이 PC의 저장소에 넣지 못했습니다. 다시 해 보세요.'); return false; }
        this._cache = null; toast('교과서 이름을 바꿨습니다'); App.render();
        return true;
      } }],
    });
  },
  async delBook(key) {
    const bk = this.books().find(b => b.key === key); if (!bk) return;
    if (!await confirmDlg(`“${key}” 교과서의 ${bk.xs.length}개 과(단어 ${bk.xs.reduce((n, x) => n + x.db.words.length, 0)}개)를 모두 지울까요?\n(모든 기기에서 지워지고, 서버 휴지통에 30일 동안 남아요)`, '삭제', true)) return;
    try { for (const x of bk.xs) { await Banks.dbDel(this.key(x.id)); this.picks.delete(x.id); } }
    catch (e) { alertDlg('지우지 못했습니다', '이 PC의 저장소에서 지우지 못했습니다. 다시 해 보세요.'); App.render(); return; }
    if (bk.xs.some(x => x.id === this.sid)) { this.sid = ''; this.editing = false; this.draft = null; }
    this._cache = null; toast('교과서를 지웠습니다'); App.render();
  },

  /* ---------- 올리기 · 지우기 · 내려받기 ---------- */
  check(d) {
    if (!d || d.format !== this.FMT) return '영영풀이 단어 DB 형식이 아닙니다';
    const s = d.set || {};
    if (!s.id || !s.grade || !s.book || s.lesson == null || s.lesson === '') return 'set(id·grade·book·lesson)이 없습니다';
    if (!Array.isArray(d.words)) return '단어가 없습니다';
    const seen = new Set();
    for (const w of d.words) {
      if (!w || !w.w || !w.k || !w.d) return `단어 ${w && w.w ? w.w : '?'}에 빠진 칸(w·k·d)이 있습니다`;
      if (seen.has(w.w)) return `단어 ${w.w}가 두 번 있습니다`;
      seen.add(w.w);
      if (w.s) {
        const nb = w.s.split('___').length - 1;
        if (!nb) return `${w.w}: 예문에 빈칸(___)이 없습니다`;
        if (!Array.isArray(w.a) || w.a.length !== nb || w.a.some(v => !String(v || '').trim())) return `${w.w}: 빈칸 수와 정답(a) 수가 다릅니다`;
      }
    }
    if (d.conflicts && !Array.isArray(d.conflicts)) return 'conflicts 형식이 틀렸습니다';
    return '';
  },
  async upload(files) {
    if (this.editing && this.dirty() && !confirm('고친 내용을 저장하지 않고 파일을 올릴까요?')) return;
    const ok = [], bad = [];
    for (const f of files) {
      let d; try { d = JSON.parse(await f.text()); } catch (e) { bad.push(`${f.name}: json을 읽지 못했어요`); continue; }
      const er = this.check(d);
      if (er) bad.push(`${f.name}: ${er}${d && d.format && d.format !== this.FMT ? ` (${this.FMT}만 올릴 수 있어요)` : ''}`); else ok.push(d);
    }
    if (!ok.length) { alertDlg('올리지 못했습니다', bad.join('\n')); return; }
    // 같은 id, 또는 같은 학년·교과서·과(직접 만든 과 등)가 있으면 그것을 바꿈
    const old = (d) => this.get(d.set.id) || this.sameLesson(d.set.grade, d.set.book, d.set.lesson, d.set.id);
    const lines = ok.map(d => `• ${d.set.grade} ${d.set.book} · ${this.lessonName(d.set)}: 단어 ${d.words.length} · 예문 ${this.nSent(d)}${old(d) ? ' (있던 것을 바꿈)' : ''}`);
    if (!await confirmDlg(`다음 파일을 올릴까요?\n${lines.join('\n')}${bad.length ? `\n\n올리지 못하는 파일:\n${bad.join('\n')}` : ''}\n\n단어 DB는 서버에 저장되어 다른 기기에도 자동으로 같아져요.`, '올리기')) return;
    let n = 0;
    for (const d of ok) {
      try {
        const o = old(d);
        await Banks.dbPut({ key: this.key(d.set.id), matId: '', kind: this.KIND, sid: d.set.id, at: new Date().toISOString(), db: d });
        if (o && o.id !== d.set.id) { await Banks.dbDel(this.key(o.id)); if (this.sid === o.id) this.sid = d.set.id; if (this.picks.delete(o.id)) this.picks.add(d.set.id); }
        if (this.sid === d.set.id) { this.editing = false; this.draft = null; }
        n++;
      } catch (e) { bad.push(`${d.set.id}: 저장하지 못했어요`); }
    }
    this._cache = null;
    toast(`${n}개 파일을 올렸습니다`);
    if (bad.length && n < ok.length) alertDlg('일부를 저장하지 못했습니다', bad.join('\n'));
    App.render();
  },
  async del(id) {
    const x = this.get(id); if (!x) return;
    if (!await confirmDlg(`“${this.label(x)}” 단어 DB를 지울까요?\n(모든 기기에서 지워지고, 서버 휴지통에 30일 동안 남아요. 받은 json 파일로 다시 올릴 수도 있어요)`, '삭제', true)) return;
    try { await Banks.dbDel(this.key(id)); } catch (e) { alertDlg('지우지 못했습니다', '이 PC의 저장소에서 지우지 못했습니다. 다시 해 보세요.'); return; }
    this.picks.delete(id); this.sid = ''; this.editing = false; this.draft = null; this._cache = null;
    toast('단어 DB를 지웠습니다'); App.render();
  },
  fname(x) { const s = x.db.set; return `${s.grade}_${s.book}_${this.lessonName(s)}_영영풀이`.replace(/[\\/:*?"<>|]+/g, ' ').trim(); },
  download(id) {
    const list = this.list().filter(x => !id || x.id === id);
    if (!list.length) { toast('내려받을 파일이 없습니다.'); return; }
    const a = document.createElement('a');
    if (id) {
      a.href = URL.createObjectURL(new Blob([JSON.stringify(list[0].db, null, 1)], { type: 'application/json' }));
      a.download = this.fname(list[0]) + '.json';
    } else {
      a.href = URL.createObjectURL(Banks.zip(list.map(x => ({ name: this.fname(x) + '.json', text: JSON.stringify(x.db, null, 1) }))));
      a.download = `중등영영풀이_모든 과_${todayStr()}.zip`;
    }
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast(id ? '내려받았습니다' : `${list.length}개 파일을 zip으로 내려받았습니다`);
  },

  /* =========================================================
     출제 — 문제 뽑기 (같은 조건 + 같은 씨앗 → 늘 같은 결과)
     ========================================================= */
  loadSet() {
    if (this.set) return;
    this.set = { duplex: true };
    try { const s = JSON.parse(localStorage.getItem(this.LS) || 'null'); if (s && typeof s.duplex === 'boolean') this.set.duplex = s.duplex; } catch (e) { /* 기본값 */ }
  },
  saveSet() { try { localStorage.setItem(this.LS, JSON.stringify(this.set)); } catch (e) { /* 이번에만 */ } },
  hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; },

  // → { secs:[{ step, title, kind:'mc'|'mc4'|'wa'|'wb', items }], total }
  build() {
    const ids = this.list().filter(x => this.picks.has(x.id)).map(x => x.id);
    const steps = [1, 2, 3, 4, 5].filter(s => this.steps.has(s));
    if (!ids.length || !steps.length) return { secs: [], total: 0 };
    const rnd = Inserts.rng(this.seed * 1000003 + this.hashStr(ids.join('|') + '#' + steps.join(',') + '#' + this.cnt));
    const shuf = (arr) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const pool = this.wordsOf(ids);
    const all = this.wordsOf(this.list().map(x => x.id));
    const CF = this.conflictSet();
    const conflict = (a, b) => CF.has(a + '\u0001' + b);
    const okWith = (x, chosen) => chosen.every(c => c.w !== x.w && !conflict(c.w, x.w));
    const N = this.cnt === 'all' ? 'all' : +this.cnt;
    const take = (p) => { const s = shuf(p); return N === 'all' ? s : s.slice(0, Math.min(N, s.length)); };
    // 정답 target과 겹치지 않는 오답 n개 (선지끼리도 서로 겹치지 않게 · 고른 과에서 모자라면 올린 모든 과에서)
    const distract = (target, src, n, exList, fallback) => {
      const out = [];
      const tryFrom = (list) => { for (const x of shuf(list)) { if (out.length >= n) break; if (exList && exList.includes(x.w)) continue; if ((x.ex || []).includes(target.w)) continue; if (okWith(x, [target, ...out])) out.push(x); } };
      tryFrom(src); if (out.length < n && fallback) tryFrom(fallback);
      return out;
    };
    const pos = (d) => { const m = String(d).match(/^(adj\.|a\.|v\.|n\.|ad\.|adv\.|prep\.|conj\.)/); return m ? ({ 'adj.': 'a.', 'adv.': 'ad.' }[m[1]] || m[1]) : '-'; };
    const lowFirst = s => s.charAt(0).toLowerCase() + s.slice(1);
    const capFirst = s => s.charAt(0).toUpperCase() + s.slice(1);
    const secs = [];

    if (steps.includes(1)) secs.push({ step: 1, title: '1단계. 단어의 우리말 뜻으로 알맞은 것을 고르시오.', kind: 'mc', items: take(pool).map(x => {
      const ds = distract(x, pool, 3, null, all); if (ds.length < 3) return null;
      const opts = shuf([x, ...ds]);
      return { stem: `<b class="ed-w">${esc(x.w)}</b>`, opts: opts.map(o => esc(o.k)), ans: opts.indexOf(x), key: `${esc(x.w)} — ${esc(x.k)}` };
    }).filter(Boolean) });

    if (steps.includes(2)) secs.push({ step: 2, title: '2단계. 영영풀이에 해당하는 단어로 알맞은 것을 고르시오.', kind: 'mc', items: take(pool).map(x => {
      const ds = distract(x, pool, 4, null, all); if (ds.length < 4) return null;
      const opts = shuf([x, ...ds]);
      return { stem: esc(x.d), opts: opts.map(o => esc(o.w)), ans: opts.indexOf(x), key: `${esc(x.w)} (${esc(x.k)})` };
    }).filter(Boolean) });

    if (steps.includes(3)) {
      const sentOf = (p) => p.filter(x => x.s && (x.a || []).length === 1);
      const sp = sentOf(pool), sa = sentOf(all);
      const form = x => x.s.startsWith('___') ? lowFirst(x.a[0]) : x.a[0];
      const items = take(sp).map(x => {
        const start = x.s.startsWith('___');
        const ds = distract(x, sp, 4, x.ex || [], sa); if (ds.length < 4) return null;
        const opts = shuf([x, ...ds]);
        return { stem: esc(x.s).split('___').join('<span class="ed-blank"></span>'),
                 opts: opts.map(o => { const f = o === x ? x.a[0] : form(o); return esc(start ? capFirst(f) : f); }),
                 ans: opts.indexOf(x), key: `${esc(x.a[0])}<div class="ed-akt">${esc(x.t || '')}</div>` };
      }).filter(Boolean);
      if (items.length) secs.push({ step: 3, title: '3단계. 빈칸에 들어갈 말로 가장 알맞은 것을 고르시오.', kind: 'mc', items });
    }

    if (steps.includes(4)) {
      const src = pool.length >= 5 ? pool : all;
      const cnt = Math.min(N === 'all' ? Infinity : N, Math.ceil(src.length / 5) * 2);
      const items = [];
      let bag = [];
      for (let q = 0; q < cnt && src.length >= 5; q++) {
        const five = [];
        let guard = 0;
        while (five.length < 5 && guard++ < 500) { if (!bag.length) bag = shuf(src); const x = bag.pop(); if (okWith(x, five)) five.push(x); }
        if (five.length < 5) break;
        const typeA = q % 2 === 0;
        const nWrong = typeA ? 1 : Math.floor(rnd() * 5);          // B형: 틀린 것 0~4개 → 바른 것 1~5개
        const wrongIdx = shuf([0, 1, 2, 3, 4]).slice(0, nWrong);
        const used = five.slice();
        const pairs = five.map((x, i) => {
          if (!wrongIdx.includes(i)) return { x, d: x.d, wrong: null };
          const cand = shuf(all).filter(y => okWith(y, used));
          const y = cand.find(z => pos(z.d) === pos(x.d)) || cand[0];
          if (!y) return { x, d: x.d, wrong: null };
          used.push(y);
          return { x, d: y.d, wrong: y };
        });
        const mk = (i) => typeA ? this.CIR[i] : this.ABC[i];
        const lines = pairs.map((p, i) => `${mk(i)} <b class="ed-w">${esc(p.x.w)}</b> : ${esc(p.d)}`);
        const notes = pairs.map((p, i) => p.wrong ? `${mk(i)} ${esc(p.x.w)} ✗ (그 풀이는 <b>${esc(p.wrong.w)}</b>)` : null).filter(Boolean);
        const realWrong = pairs.filter(p => p.wrong).length;
        if (typeA) {
          const a = pairs.findIndex(p => p.wrong); if (a < 0) continue;
          items.push({ stem: '단어와 영영풀이의 연결이 <u>바르지 않은</u> 것은?', lines, ans: a, key: `${notes.join(', ')} → 바른 풀이: ${esc(five[a].d)}` });
        } else {
          const right = 5 - realWrong;
          items.push({ stem: '다음 중 단어와 영영풀이의 연결이 <u>바른</u> 것은 모두 몇 개인가?', lines, box: true, opts: ['1개', '2개', '3개', '4개', '5개'], ans: right - 1,
                       key: `${right}개${notes.length ? ' — 틀린 것: ' + notes.join(', ') : ' (모두 바름)'}` });
        }
      }
      if (items.length) secs.push({ step: 4, title: '4단계. 단어와 영영풀이를 판별하시오.', kind: 'mc4', items });
    }

    if (steps.includes(5)) {
      const a = take(pool);
      if (a.length) secs.push({ step: 5, title: '5단계-A. 영영풀이를 읽고, 해당하는 영어 단어와 우리말 뜻을 쓰시오.', kind: 'wa', items: a, bankWords: this.wbank ? this.bankGroups(a.map(x => x.w), shuf) : null });
      const b = take(pool.filter(x => x.s));
      if (b.length) secs.push({ step: 5, title: '5단계-B. 빈칸에 알맞은 영어 단어를 문장에 맞는 형태로 쓰시오.', kind: 'wb', items: b, bankWords: this.wbank ? this.bankGroups(b.map(x => x.w), shuf) : null });
    }
    const total = secs.reduce((n, s) => n + s.items.length, 0);
    return { secs, total };
  },
  // 보기 묶음: 10문항 단위 (남는 문항은 마지막 묶음에 합침: 62 → 10,10,10,10,10,12) → { 시작 번호(0부터): 단어들(섞음) }
  bankGroups(words, shuf) {
    const len = words.length, starts = [];
    for (let i = 0; i + 10 <= len || (i === 0 && len > 0); i += 10) starts.push(i);
    const g = {};
    starts.forEach((s, k) => { g[s] = shuf(words.slice(s, k + 1 < starts.length ? starts[k + 1] : len)); });
    return g;
  },

  /* =========================================================
     종이
     ========================================================= */
  headHtml(score) {
    const K = Prints.kit, dt = K.dateText(this.pr.date);
    return `<div class="pn-head"><div class="pn-academy">${esc(K.academy())}</div><div class="pn-fields">
        <span class="pn-field">날짜<span class="pn-blank${dt ? ' pn-val' : ''}" style="width:26mm">${esc(dt)}</span></span>
        <span class="pn-field">이름<span class="pn-blank" style="width:28mm"></span></span>
        ${score !== false ? `<span class="pn-field">점수<span class="pn-blank" style="width:16mm"></span><span class="ed-tot">/ ${this._total}</span></span>` : ''}</div></div>`;
  },
  rangeTag() {
    const L = this.list().filter(x => this.picks.has(x.id));
    const books = [...new Set(L.map(x => this.bookOf(x)))];
    return books.map(b => `${b} ${L.filter(x => this.bookOf(x) === b).map(x => this.lessonName(x.db.set).replace(/^Lesson /, '')).join('·')}과`).join(' / ');
  },
  // 문제지·정답지 블록 (단계 제목·보기 박스는 다음 문항과 한 덩어리 → 단 끝에 혼자 남지 않게 · 블록마다 <div> 하나로 감쌈)
  blocks(B) {
    const qb = [], kb = [], grid = [];
    let n = 1;
    B.secs.forEach(sec => {
      const first = n, last = n + sec.items.length - 1;
      let pre = `<div class="ed-sec">${esc(sec.title)} <span class="ed-rng">(${first}~${last})</span></div>`;
      let kpre = `<div class="ed-sec">${esc(sec.title.split('.')[0])}</div>`;
      const kpush = (h) => { kb.push(`<div>${kpre}${h}</div>`); kpre = ''; };
      sec.items.forEach((it, i) => {
        if (sec.bankWords && sec.bankWords[i]) pre += `<div class="ed-bank"><b>&lt;보기&gt;</b> ${sec.bankWords[i].map(w => `<span>${esc(w)}</span>`).join('')}</div>`;
        let q = `<div class="ed-q"><div class="ed-qh"><span class="ed-no">${n}.</span><span class="ed-st">`;
        if (sec.kind === 'mc' || sec.kind === 'mc4') {
          q += `${it.stem}</span></div>`;
          if (it.lines) q += `<div class="ed-lines${it.box ? ' ed-lbox' : ''}">${it.lines.map(l => `<div>${l}</div>`).join('')}</div>`;
          if (it.opts) q += `<div class="ed-opts${it.box ? ' g2' : ''}">${it.opts.map((o, k) => `<span>${this.CIR[k]} ${o}</span>`).join('')}</div>`;
          kpush(`<div class="ed-ak"><b>${n}.</b> <span class="ed-aka">${this.CIR[it.ans]}</span> ${it.key}</div>`);
          grid.push([n, this.CIR[it.ans]]);
        } else if (sec.kind === 'wa') {
          q += `${esc(it.d)}</span></div><div class="ed-wr">영어 <span class="ed-ln"></span> 뜻 <span class="ed-ln k"></span></div>`;
          kpush(`<div class="ed-ak"><b>${n}.</b> <span class="ed-akw">${esc(it.w)}</span> — ${esc(it.k)}</div>`);
        } else {
          q += `${esc(it.s).split('___').join('<span class="ed-blank"></span>')}</span></div>${this.hint && it.t ? `<div class="ed-tr">(${esc(it.t)})</div>` : ''}`;
          kpush(`<div class="ed-ak"><b>${n}.</b> <span class="ed-akw">${(it.a || []).map(esc).join(' / ')}</span><div class="ed-akt">${esc(it.s).split('___').map((p, j, arr) => p + (j < arr.length - 1 ? `<u>${esc(it.a[j])}</u>` : '')).join('')}${it.t ? `<br>${esc(it.t)}` : ''}</div></div>`);
        }
        q += '</div>';
        qb.push(`<div>${pre}${q}</div>`); pre = '';   // 한 덩어리 = 한 요소 (넘칠 때 통째로 다음 칸으로)
        n++;
      });
    });
    // 객관식 빠른 정답표 (10문항씩) → 정답지 맨 앞
    const gb = [];
    for (let i = 0; i < grid.length; i += 10) {
      const row = grid.slice(i, i + 10); while (row.length < 10) row.push(['', '']);
      gb.push(`<div>${i ? '' : '<div class="ed-sec">객관식 빠른 정답표</div>'}<table class="ed-grid"><tr class="nm">${row.map(r => `<td>${r[0]}</td>`).join('')}</tr><tr class="an">${row.map(r => `<td>${r[1]}</td>`).join('')}</tr></table></div>`);
    }
    return { qb, kb: gb.concat(kb) };
  },
  async sections(B) {
    const key = JSON.stringify([B.secs.map(s => s.items.map(it => it.key || it.w || '').join('~')), this.hint, this.wbank, this.withKey, this.pr.date, Prints.kit.academy(), this.seed]);
    if (this._cache && this._cache.key === key) return this._cache.secs;
    await Inserts.fontsReady();
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-20000px;top:0;visibility:hidden;pointer-events:none;z-index:-1';
    document.body.appendChild(host);
    const secs = [];
    try {
      const { qb, kb } = this.blocks(B);
      const tag = `${this.rangeTag()} 영영풀이 · ${B.total}문항`;
      const dir = (t) => `<div class="in-dir"><span class="pn-tag">${esc(t)}</span></div>`;
      secs.push({ pages: Banks.flow.call(this, host, qb, 'in-qs', dir(tag)), cls: 'in-qs', cap: '문제', score: true });
      if (this.withKey) secs.push({ pages: Banks.flow.call(this, host, kb, 'in-aks', dir(tag.replace(/ · (\d+문항)$/, ' 정답 · $1'))), cls: 'in-aks', cap: '정답', score: false });
    } finally { host.remove(); }
    this._cache = { key, secs };
    return secs;
  },
  secPages(secs) {
    const blank = { html: '<div class="pn-sheet"></div>', cap: '빈 면 (양면 인쇄용)', blank: true };
    const out = [];
    secs.forEach(s => {
      s.pages.forEach((b, i) => out.push({ html: `<div class="pn-sheet ${s.cls}">${this.headHtml(s.score)}${b}</div>`, cap: `${s.cap} ${i + 1}/${s.pages.length}` }));
      if (this.set.duplex && s.pages.length % 2) out.push(blank);
    });
    return out;
  },

  /* ---------- 인쇄 창 ---------- */
  openPrint() {
    const L = this.list();
    if (!L.length) { toast('출제할 단어 DB가 없습니다. 먼저 파일을 올리세요.'); return; }
    const K = Prints.kit;
    this.loadSet(); K.ensureAssets(); Inserts.ensureCss(); this.ensureCss();
    [...this.picks].forEach(id => { if (!L.some(x => x.id === id)) this.picks.delete(id); });
    if (!this.picks.size && this.sid) this.picks.add(this.sid);
    const body = `<div class="pr-wrap wx-pw">
      <aside class="panel pr-side wx-pside">
        <div class="pr-sec"><h2>범위 (과)</h2>
          <div class="ed-allb"><button type="button" class="btn sm" data-edp="sets-all">전체 선택</button><button type="button" class="btn sm ghost" data-edp="sets-none">전체 해제</button></div>
          <div data-edsets>${this.setsHtml(L)}</div>
          <p class="pr-hint">여러 과를 고르면 단어를 모두 섞어서 내요.</p></div>
        <div class="pr-sec"><h2>단계</h2>
          <div class="ed-allb"><button type="button" class="btn sm" data-edp="steps-all">전체 선택</button><button type="button" class="btn sm ghost" data-edp="steps-none">전체 해제</button></div>
          <div data-edsteps>${this.stepsHtml()}</div>
          <p class="pr-hint">1단계가 가장 쉽고 5단계(쓰기)가 가장 어려워요. 고른 단계가 차례대로 이어서 나와요. 3단계와 5단계-B는 예문이 있는 단어만 나와요.</p></div>
        <div class="pr-sec"><h2>문항 수 (단계마다)</h2>
          <div class="ed-cntrow"><label class="ed-chip${this.cnt === 'all' ? ' on' : ''}"><input type="radio" name="ed-cnt" value="all" ${this.cnt === 'all' ? 'checked' : ''}>전체</label>
            <span class="ed-cntn"><input type="number" data-edcntn min="1" step="1" value="${this.cnt === 'all' ? '' : esc(this.cnt)}" aria-label="문항 수 직접 입력">문항</span></div>
          <div class="ed-max" data-edmax></div>
          <p class="pr-hint">직접 넣은 수만큼 단계마다 내요. 그 단계에 낼 단어가 모자라면 있는 만큼만 나와요. 4단계 최대는 단어 5개마다 2문항이에요.</p></div>
        <div class="pr-sec"><h2>5단계 쓰기</h2>
          <label class="chk pr-chk"><input type="checkbox" data-edwbank ${this.wbank ? 'checked' : ''}>보기 제공 (10문항마다 단어 10개)</label>
          <label class="chk pr-chk"><input type="checkbox" data-edhint ${this.hint ? 'checked' : ''}>예문 해석 힌트 (5단계-B)</label>
          <p class="pr-hint">보기를 주면 한 단계 쉬워져요. 남는 문항은 마지막 보기 묶음에 합쳐요.</p></div>
        <div class="pr-sec"><h2>글자</h2>
          <label class="pr-fld"><span>학원명</span><input type="text" data-ed-ac value="${esc(K.academy())}" placeholder="학원명을 입력하세요" maxlength="40" autocomplete="off"></label>
          <label class="pr-fld"><span>날짜 (선택)</span><div class="pr-inline"><input type="date" data-ed-date value="${esc(this.pr.date)}" aria-label="날짜"><button type="button" class="btn sm" data-edp="date-clear">지우기</button></div></label>
          <p class="pr-hint">비워 두면 날짜 칸이 빈 줄로 나와요. 이름·점수 칸은 늘 빈 줄로 나와요.</p></div>
        <div class="pr-sec ed-out"><h2>출력</h2>
          <label class="chk pr-chk"><input type="checkbox" data-edkey ${this.withKey ? 'checked' : ''}>정답지 함께 인쇄</label>
          <label class="chk pr-chk"><input type="checkbox" data-ed-duplex ${this.set.duplex ? 'checked' : ''}>양면 프린터 사용</label>
          <p class="pr-hint">양면을 켜면 문제지가 홀수 쪽일 때 빈 면을 넣어 정답지가 늘 새 종이에서 시작해요.</p>
          <div class="ed-prbtns"><button type="button" class="btn" data-edp="reseed" title="같은 조건으로 단어·문항·선지 순서를 다시 섞어요">🔀 새로 섞기</button><button type="button" class="btn primary" data-edp="print">인쇄 / PDF</button></div>
          <p class="pr-hint">새로 섞기 = 범위·단계·문항 수는 그대로 두고, 고르는 단어와 문항·선지 순서를 다시 섞어 새 시험지를 만들어요 (반마다 다른 시험지가 필요할 때).</p>
          <div class="pr-note"><b>부수</b>는 인쇄창에서 정하세요. 인쇄창에서 배율은 <b>기본값(100%)</b>으로 두세요.</div></div>
      </aside>
      <section class="wx-pview"><p class="pr-hint bk-psum" data-edsum></p><div data-edpv></div></section>
    </div>`;
    Modal.open({
      title: '중등 영영풀이 출제', size: 'xl wx-pmodal', body, autofocus: false,
      onMount: (b, md) => {
        const upd = debounce(() => this.prevBuild(b, md), 200);
        const re = () => { $('[data-edsets]', b).innerHTML = this.setsHtml(L); $('[data-edsteps]', b).innerHTML = this.stepsHtml(); upd(); };
        b.addEventListener('click', (e) => {
          const bt = e.target.closest('[data-edp]'); if (!bt) return;
          const a = bt.dataset.edp;
          if (a === 'reseed') { this.seed = (this.seed * 7919 + 104729) % 2147483647 || 1; upd(); }
          else if (a === 'date-clear') { this.pr.date = ''; $('[data-ed-date]', b).value = ''; upd(); }
          else if (a === 'sets-all') { L.forEach(x => this.picks.add(x.id)); re(); }
          else if (a === 'sets-none') { this.picks.clear(); re(); }
          else if (a === 'steps-all') { this.STEPS.forEach(s => this.steps.add(s[0])); re(); }
          else if (a === 'steps-none') { this.steps.clear(); re(); }
          else if (a === 'print') this.doPrint().then(ok => { if (ok) { this.seed = (this.seed * 7919 + 104729) % 2147483647 || 1; upd(); } });   // 2026-12-20: 인쇄하면 다음은 새로 섞음
        });
        b.addEventListener('input', (e) => {
          const t = e.target;
          if (t.matches('[data-ed-ac]')) { K.setAcademy(t.value); upd(); }
          else if (t.matches('[data-ed-date]')) { this.pr.date = isYmd(t.value) ? t.value : ''; upd(); }
          else if (t.matches('[data-edcntn]')) {        // 문항 수 직접 입력 → 바로 그 수 (최대를 넘으면 최대로)
            const mx = this.maxInfo().max, v = parseInt(t.value, 10);
            if (v > 0) { const n = mx ? Math.min(v, mx) : v; if (n !== v) t.value = n; this.cnt = String(n); }
            else this.cnt = 'all';
            this.cntUi(b); upd();
          }
        });
        b.addEventListener('change', (e) => {
          const t = e.target;
          if (t.matches('[data-edset]')) { if (t.checked) this.picks.add(t.dataset.edset); else this.picks.delete(t.dataset.edset); upd(); }
          else if (t.matches('[data-edbook]')) { L.filter(x => this.bookOf(x) === t.dataset.edbook).forEach(x => t.checked ? this.picks.add(x.id) : this.picks.delete(x.id)); re(); }
          else if (t.matches('[data-edstep]')) { const s = +t.dataset.edstep; if (t.checked) this.steps.add(s); else this.steps.delete(s); upd(); }
          else if (t.matches('[name="ed-cnt"]')) { this.cnt = 'all'; $('[data-edcntn]', b).value = ''; this.cntUi(b); upd(); }
          else if (t.matches('[data-edwbank]')) { this.wbank = t.checked; upd(); }
          else if (t.matches('[data-edhint]')) { this.hint = t.checked; upd(); }
          else if (t.matches('[data-edkey]')) { this.withKey = t.checked; upd(); }
          else if (t.matches('[data-ed-duplex]')) { this.set.duplex = t.checked; this.saveSet(); upd(); }
        });
        this.prevBuild(b, md);
      },
      onClose: () => { this._tok++; },
      buttons: [{ text: '닫기' }],
    });
  },
  setsHtml(L) {
    const books = [...new Set(L.map(x => this.bookOf(x)))];
    return books.map(bk => {
      const xs = L.filter(x => this.bookOf(x) === bk), on = xs.filter(x => this.picks.has(x.id)).length;
      return `<div class="ed-book"><label class="chk ed-bookh"><input type="checkbox" data-edbook="${esc(bk)}" ${on === xs.length ? 'checked' : ''}><b>${esc(bk)}</b></label>
        <div class="ed-chips">${xs.map(x => `<label class="ed-chip${this.picks.has(x.id) ? ' on' : ''}" title="단어 ${x.db.words.length}"><input type="checkbox" data-edset="${esc(x.id)}" ${this.picks.has(x.id) ? 'checked' : ''}>${esc(this.lessonName(x.db.set).replace(/^Lesson /, 'L'))}<small>${x.db.words.length}</small></label>`).join('')}</div></div>`;
    }).join('');
  },
  stepsHtml() {
    return `<div class="ed-steps">${this.STEPS.map(([v, nm, ds]) => `<label class="ed-chip ed-step${this.steps.has(v) ? ' on' : ''}"><input type="checkbox" data-edstep="${v}" ${this.steps.has(v) ? 'checked' : ''}><b>${nm}</b> ${ds}</label>`).join('')}</div>`;
  },
  // 고른 과·단계로 단계마다 낼 수 있는 최대 문항 수 → { max, parts:[[단계 이름, 수]] }
  maxInfo() {
    const pool = this.wordsOf(this.list().filter(x => this.picks.has(x.id)).map(x => x.id));
    const n = pool.length;
    if (!n) return { max: 0, parts: [] };
    const sent = pool.filter(x => x.s).length, sent1 = pool.filter(x => x.s && (x.a || []).length === 1).length;
    const cap = { 1: [['1단계', n]], 2: [['2단계', n]], 3: [['3단계', sent1]], 4: [['4단계', Math.ceil((n >= 5 ? n : 5) / 5) * 2]], 5: [['5단계-A', n], ['5단계-B', sent]] };
    const st = this.steps.size ? [1, 2, 3, 4, 5].filter(s => this.steps.has(s)) : [1];
    const parts = [].concat(...st.map(s => cap[s])).filter(p => p[1] > 0);
    return { max: Math.max(0, ...parts.map(p => p[1])), parts: this.steps.size ? parts : [] };
  },
  // 문항 수 칸: 전체 칩 켜짐 · 최대 표시 · 넘는 수는 최대로
  cntUi(b) {
    const inp = $('[data-edcntn]', b), mx = $('[data-edmax]', b), chip = $('[name="ed-cnt"]', b);
    if (!inp) return;
    const { max, parts } = this.maxInfo();
    if (max) inp.max = max; else inp.removeAttribute('max');
    if (this.cnt !== 'all' && max && +this.cnt > max) { this.cnt = String(max); inp.value = max; }
    chip.checked = this.cnt === 'all'; chip.closest('.ed-chip').classList.toggle('on', chip.checked);
    mx.innerHTML = max ? `최대 <b>${max}</b>문항까지 넣을 수 있어요${parts.length > 1 ? ` <span class="soft">(${parts.map(p => `${esc(p[0])} ${p[1]}`).join(' · ')})</span>` : ''}` : '<span class="soft">과를 고르면 최대 문항 수가 나와요.</span>';
  },
  async prevBuild(b, md) {
    const tok = ++this._tok;
    $$('[data-edset],[data-edstep]', b).forEach(i => { const c = i.closest('.ed-chip'); if (c) c.classList.toggle('on', i.checked); });
    const pv = $('[data-edpv]', b), sm = $('[data-edsum]', b);
    this.cntUi(b);
    if (!this.picks.size) { pv.innerHTML = '<div class="wx-pv-empty">왼쪽 범위에서 과를 고르세요.</div>'; sm.textContent = ''; return; }
    if (!this.steps.size) { pv.innerHTML = '<div class="wx-pv-empty">왼쪽에서 단계를 하나 이상 고르세요.</div>'; sm.textContent = ''; return; }
    const B = this.build();
    if (!B.total) { pv.innerHTML = '<div class="wx-pv-empty">고른 조건으로 낼 문항이 없어요. (3단계는 예문이 있는 단어가 5개 이상 있어야 해요)</div>'; sm.textContent = ''; return; }
    this._total = B.total;
    if (!pv.children.length || $('.wx-pv-empty', pv)) pv.innerHTML = '<div class="wx-pv-empty">미리보기를 만드는 중…</div>';
    const secs = await this.sections(B);
    if (tok !== this._tok || md.closed) return;
    Grammar.showPages(pv, this.secPages(secs).filter(p => !p.blank));
    sm.textContent = `${B.total}문항 (` + B.secs.map(s => `${s.title.split('.')[0]} ${s.items.length}`).join(' · ') + ')' + secs.map(s => ` · ${s.cap} ${s.pages.length}쪽`).join('');
  },
  async doPrint() {
    if (!this.picks.size) { toast('범위(과)를 하나 이상 고르세요.'); return; }
    if (!this.steps.size) { toast('단계를 하나 이상 고르세요.'); return; }
    const B = this.build();
    if (!B.total) { toast('고른 조건으로 낼 문항이 없습니다.'); return; }
    this._total = B.total;
    const secs = await this.sections(B);
    Prints.kit.printPaper(this.secPages(secs).map(p => p.html).join(''), `중등영영풀이_${todayStr()}`, Inserts.PAPER_CSS + this.PAPER_CSS);
    return true;
  },

  /* ---------- 종이 CSS (삽입 종이 CSS 위에 더함 · 같은 글꼴) ---------- */
  PAPER_CSS: `
.pn-sheet .ed-tot{font-size:9.5pt;color:var(--pn-ink-soft);margin-left:-0.5mm}
.pn-sheet .ed-sec{font-family:"Gowun Dodum",sans-serif;font-size:8.8pt;font-weight:700;color:#1f272d;background:#eef2f1;border-left:1mm solid var(--pn-tag-ink);padding:1mm 2mm;margin:0 0 2.6mm;line-height:1.4}
.pn-sheet .ed-rng{font-weight:400;color:var(--pn-ink-soft)}
.pn-sheet .ed-q{padding-bottom:3.4mm;font-family:"Noto Serif KR",serif;font-size:8.8pt;line-height:1.5;color:#1f272d}
.pn-sheet .ed-qh{display:flex;gap:1.6mm;align-items:baseline}
.pn-sheet .ed-no{flex:none;font-weight:700;font-size:9.4pt}
.pn-sheet .ed-st{flex:1;min-width:0;overflow-wrap:anywhere}
.pn-sheet .ed-st u{text-underline-offset:0.6mm;font-weight:700}
.pn-sheet .ed-w{font-weight:700}
.pn-sheet .ed-opts{display:flex;flex-wrap:wrap;gap:0.3mm 4.4mm;padding-left:5mm;margin-top:0.6mm}
.pn-sheet .ed-opts.g2{display:grid;grid-template-columns:1fr 1fr}
.pn-sheet .ed-lines{padding-left:5mm;margin-top:0.6mm;font-size:8.5pt;line-height:1.45}
.pn-sheet .ed-lines > div{padding-left:4mm;text-indent:-4mm;overflow-wrap:anywhere}
.pn-sheet .ed-lbox{border:0.3mm solid #39434a;padding:1.2mm 2.2mm;margin:1mm 0 1.2mm 5mm}
.pn-sheet .ed-blank{display:inline-block;min-width:20mm;border-bottom:0.25mm solid #1f272d;height:1em;vertical-align:-0.15em}
.pn-sheet .ed-wr{display:flex;align-items:flex-end;gap:1.6mm;padding-left:5mm;margin-top:1.4mm;font-family:"Gowun Dodum",sans-serif;font-size:8pt;color:var(--pn-ink-soft)}
.pn-sheet .ed-ln{flex:1;border-bottom:0.25mm solid var(--pn-line);height:4.6mm}
.pn-sheet .ed-ln.k{flex:1.2}
.pn-sheet .ed-tr{padding-left:5mm;font-family:"Gowun Dodum",sans-serif;font-size:7.8pt;color:var(--pn-ink-soft)}
.pn-sheet .ed-bank{border:0.3mm solid #39434a;border-radius:1mm;padding:1.2mm 2.2mm;margin:0 0 2.6mm;font-family:"Noto Serif KR",serif;font-size:8.4pt;line-height:1.55;color:#1f272d}
.pn-sheet .ed-bank span{display:inline-block;margin-right:3.4mm}
.pn-sheet .ed-grid{width:100%;table-layout:fixed;border-collapse:collapse;margin:0 0 2mm;font-family:"Noto Serif KR",serif;font-size:8pt;text-align:center;color:#1f272d}
.pn-sheet .ed-grid td{border:0.25mm solid var(--pn-line);padding:0.4mm 0}
.pn-sheet .ed-grid .nm td{background:#f2f4f5;font-weight:700}
.pn-sheet .ed-grid .an td{font-weight:700;font-size:9pt}
.pn-sheet .ed-ak{font-family:"Noto Serif KR",serif;font-size:8pt;line-height:1.45;color:#1f272d;padding-bottom:1.4mm;overflow-wrap:anywhere}
.pn-sheet .ed-aka{font-weight:700;font-size:9.4pt}
.pn-sheet .ed-akw{font-weight:700}
.pn-sheet .ed-akt{font-size:7.4pt;color:var(--pn-ink-soft);padding-left:4mm}
`,
  ensureCss() {
    if (document.getElementById('ed-paper-css')) return;
    const st = document.createElement('style');
    st.id = 'ed-paper-css';
    st.textContent = this.PAPER_CSS;
    document.head.appendChild(st);
  },
};

/* 중등 영영풀이 탭 화면 스타일 (테마 변수만 사용 · 나머지는 중등 문법문제·변형문제 탭의 gm-·wx-·pr- 스타일을 같이 씀) */
(function () {
  const st = document.createElement('style');
  st.textContent = `
.ed-wt td { vertical-align: top; }
.ed-lt .ed-grp td { background: var(--surface-2, var(--bg)); padding-top: 8px; padding-bottom: 8px; }
.ed-grph { display: flex; align-items: center; gap: 8px; }
.ed-lt .ed-lsn { padding-left: 28px; }
.ed-ed input[type=text], .ed-ed textarea { width: 100%; font-size: 13px; }
.ed-ed textarea { resize: vertical; min-height: 36px; }
.ed-ed td:nth-child(2) { width: 16%; } .ed-ed td:nth-child(3) { width: 18%; } .ed-ed td:nth-child(4) { width: 34%; }
.ed-sro { color: var(--muted); font-size: 12.5px; }
.ed-lsnin { display: inline-flex; align-items: center; gap: 4px; font-weight: 700; }
.ed-lsnin input { width: 60px; text-align: center; }
.ed-nl .pr-fld { margin-bottom: 8px; }
.ed-en { font-family: Georgia, 'Times New Roman', serif; }
.ed-ans { font-weight: 700; color: var(--accent, #1f4e79); text-underline-offset: 3px; }
.ed-allb { display: flex; gap: 6px; margin-bottom: 8px; }
.ed-book { padding: 4px 0 8px; }
.ed-book + .ed-book { border-top: 1px solid var(--line); padding-top: 8px; }
.ed-bookh { margin-bottom: 6px; }
.ed-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.ed-chip { display: inline-flex; align-items: center; gap: 4px; padding: 4px 10px; border: 1px solid var(--line-strong, var(--line)); border-radius: 999px; cursor: pointer; user-select: none; font-size: 13px; background: var(--surface); }
.ed-chip input { display: none; }
.ed-chip small { color: var(--muted); font-size: 11px; }
.ed-chip.on { background: var(--accent-soft, #E8EEF8); border-color: var(--accent, #1f4e79); color: var(--accent, #1f4e79); font-weight: 700; }
.ed-chip.on small { color: inherit; }
.ed-steps { display: flex; flex-direction: column; gap: 5px; }
.ed-step { border-radius: 8px; justify-content: flex-start; font-weight: 400; }
.ed-step.on { font-weight: 400; }
.ed-cntrow { display: flex; align-items: center; gap: 8px; }
.ed-cntn { display: inline-flex; align-items: center; gap: 5px; font-size: 14px; color: var(--ink-soft); }
.ed-cntn input { width: 76px; text-align: center; }
.ed-max { margin-top: 6px; font-size: 13px; }
.ed-out .pr-chk { display: flex; margin: 0 0 6px; }
.ed-prbtns { display: flex; gap: 8px; margin-top: 10px; }
.ed-prbtns .btn { flex: 1; padding: 9px 12px; }
`;
  document.head.appendChild(st);
})();
