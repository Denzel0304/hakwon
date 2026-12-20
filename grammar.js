/* =========================================================
   grammar.js — 변형 문제 › 중등 문법문제 탭 (중학 문법 문장 은행 + 개념정리)
   · 올리는 파일 (한 번에 여러 개, 형식을 보고 알아서 구분) — Claude 스킬 middle-grammar-bank 가 만든 것
       mg77-grammar-bank-v1 : 문법 하나 × 학년 하나의 문장 은행 (상황 → 문장 3개 → 형태(옳은 1 + 틀린 1~3))
                              → 이 PC에만 저장 (변형문제 탭과 같은 IndexedDB 'mg77_bank', key '#grammar|문법id|학년', kind '#grammar')
                                로그아웃하면 Banks.wipe() 로 함께 지워짐. 다른 탭의 목록에는 나오지 않음 (kind 가 '#'로 시작, matId 없음)
       mg77-grammar-note-v1 : 학생용 개념정리 → 이 PC에만 저장 (2026-12-07 바꿈 — 같은 IndexedDB 'mg77_bank', key '#gnote|문법id|학년', kind '#gnote')
                              { key, matId:'', kind, gk, note(지금 내용), orig(올린 그대로), edited(고친 적 있음), updatedAt, at }
                              → 화면에서 글자 수정 + 줄 추가·삭제 → 저장하면 note 가 바뀜 (at 도 바뀜 → 전체 올리기 때 더 새 것으로 봄)
                              다른 PC와는 서버로 자동 동기화 (sync.js, 2026-12-07)
   · 내려받기 (2026-12-07): 문법 하나 = 문장 은행 + 개념정리 json / 모두 = zip 하나 → 그대로 다시 올릴 수 있음
   · 문법 하나 = 은행 + 개념정리 (gk = 문법id|학년 으로 짝을 맞춤). 둘 중 하나만 있어도 목록에 나옴
   · 출제 (인쇄 창): 문법마다 문항 수 · 발문(반반 섞기 기본 / 옳은 것만 / 틀린 것만) · 난이도(고르게 / 기초 / 심화)
       · 반(고르면 인쇄할 때 그 반에 출제 기록을 자동으로 남김 — meta kind 'ghist') · 개념정리 앞에 붙이기
     한 문항 = 보기 a~e (서로 다른 상황 5개에서 한 문장씩) + 선택지 ① 1개 ~ ⑤ 5개 (정답 0개는 없음)
       정답 개수는 ①~⑤가 고르게, 한 세트 안에서 상황은 한 번만, 함정 종류(구분)는 고르게
       반 기록이 있으면: 그 반에 낸 적 없는 문장 → 같은 문장의 다른 형태 → 낸 적 있는 형태 순서로 고름
       (2026-12-20) 상황을 고를 때도 반 기록을 봄: 그 반에 안 낸 문장이 남은 상황부터 → 그다음 구분 고르게
       (2026-12-20) 반 기록: 문법마다 '약 N/5세트'(25문항 = 1세트, 5세트가 임계점 — 넘으면 표시가 바뀜) · 문법별로 지우기 · 마지막 기록 되돌리기
                    미리보기에서 그 반에 처음 내는 보기가 80%보다 적으면 경고 (출력은 막지 않음)
       같은 조건 → 늘 같은 결과, '다시 뽑기'로 바꿈
     종이 = 변형문제 탭과 같은 2단 · 머리글(학원명·날짜·이름) · 양면 빈 면 규칙
       한 부 = (개념정리) + 문제지 + 해설지(정답 + 보기마다 O/X·해석·해설) — 묶음마다 새 종이에서 시작
   ========================================================= */
const Grammar = {
  FMT_BANK: 'mg77-grammar-bank-v1',
  FMT_NOTE: 'mg77-grammar-note-v1',
  KIND: '#grammar',
  LAB: '①②③④⑤',
  ABC: 'abcde',
  LEV: [['even', '고르게'], ['basic', '기초 (하·중 위주)'], ['adv', '심화 (중·상 위주)']],
  LEVW: { even: { 하: 1, 중: 1, 상: 1 }, basic: { 하: 3, 중: 2, 상: 0.25 }, adv: { 하: 0.25, 중: 2, 상: 3 } },
  STEMS: [['mix', '반반 섞기'], ['ok', '옳은 것의 개수만'], ['ng', '틀린 것의 개수만']],
  BOX_KINDS: ['팁', '주의', '비교'],
  SET_Q: 25,             // 반 기록에서 '세트'로 셀 때 1세트 = 25문항 (2026-12-20)
  SET_LIMIT: 5,          // 한 반 × 문법 하나의 임계점: 5세트 (상황 180개 은행 기준, 넘으면 본 문장이 많이 섞임)
  FRESH_WARN: 0.8,       // 미리보기 경고: 그 반에 처음 내는 보기가 80% 미만

  // 화면
  gk: '',                 // 보고 있는 문법 (문법id|학년)
  openTrap: '',           // 펼친 구분
  editing: false,         // 개념정리 수정 중
  draft: null,            // 수정 중인 개념정리 (저장 전)
  // 인쇄 창 — 앱을 켜 둔 동안 기억
  picks: {},              // { gk: 문항 수 }
  stem: 'mix',
  lev: 'even',
  cls: '',                // 출제 기록을 남길 반
  withNote: false,        // 개념정리를 문제지 앞에 붙이기
  seed: 1,
  pr: { date: '' },
  set: null,              // { duplex } — 이 기기에 저장
  LS: 'mg77_gm_settings',
  _tok: 0,
  _cache: null,

  /* =========================================================
     자료
     ========================================================= */
  gkOf(g) { return `${g.id}|${g.grade}`; },
  bankKey(gk) { return this.KIND + '|' + gk; },
  noteKey(gk) { return '#gnote|' + gk; },
  bank(gk) { const r = Banks.files.get(this.bankKey(gk)); return r && r.bank ? r.bank : null; },
  noteRec(gk) { const r = Banks.files.get(this.noteKey(gk)); return r && r.note ? r : null; },
  note(gk) { const r = this.noteRec(gk); return r ? r.note : null; },
  // 문법 목록: 은행이나 개념정리가 있는 것 → [{ gk, name, grade, bank, rec }]
  list() {
    const m = new Map();
    [...Banks.files.values()].filter(f => f.kind === this.KIND && f.bank).forEach(f => {
      const g = f.bank.grammar; m.set(f.gk, { gk: f.gk, name: g.name, grade: g.grade, bank: f.bank, rec: null, at: f.at });
    });
    [...Banks.files.values()].filter(r => r.kind === '#gnote' && r.note && r.gk).forEach(r => {
      const x = m.get(r.gk) || { gk: r.gk, name: r.note.grammar.name, grade: r.note.grammar.grade, bank: null };
      x.rec = r; m.set(r.gk, x);
    });
    return [...m.values()].sort((a, b) => ko(a.grade, b.grade) || ko(a.name, b.name));
  },
  count() { return Banks.loaded ? this.list().length : 0; },
  label(x) { return `${x.grade} · ${x.name}`; },
  sents(bank) { return [].concat(...bank.situations.map(s => s.sentences)); },
  forms(bank) { return [].concat(...this.sents(bank).map(se => se.forms)); },
  stat(bank) {
    const fs = this.forms(bank), lv = { 하: 0, 중: 0, 상: 0 };
    fs.forEach(f => { lv[f.level] = (lv[f.level] || 0) + 1; });
    return { sits: bank.situations.length, sents: this.sents(bank).length, forms: fs.length, ok: fs.filter(f => f.ok).length, lv };
  },
  maxQ(bank) { return Math.floor(bank.situations.length / 5); },     // 한 세트 안에서 상황은 한 번만 → 상황 5개 = 1문항

  /* =========================================================
     화면
     ========================================================= */
  render(main) {
    if (!Banks.loaded) {
      main.innerHTML = Variants.headHtml() + Variants.tabsHtml() + '<div class="panel"><div class="empty">불러오는 중…</div></div>';
      main.onclick = (e) => { Variants.commonClick(e, main); };
      main.onchange = null; main.oninput = null; main.onkeydown = null;
      Banks.load().then(() => { if (App.page === 'variants' && Variants.tab === 'gm') App.render(); });
      return;
    }
    this.ensureCss();                 // 개념정리 화면도 종이와 같은 gn- 스타일을 씀
    const all = this.list();
    if (this.gk && !all.some(x => x.gk === this.gk)) { this.gk = ''; this.editing = false; this.draft = null; }
    const cur = this.gk ? all.find(x => x.gk === this.gk) : null;
    let h = Variants.headHtml() + Variants.tabsHtml();
    h += `<div class="toolbar"><select data-gmsel style="min-width:260px"><option value="">문법을 고르세요</option>${all.map(x => `<option value="${esc(x.gk)}" ${cur && cur.gk === x.gk ? 'selected' : ''}>${esc(this.label(x))}</option>`).join('')}</select>
      <span style="flex:1"></span>
      <button class="btn" data-gma="down" title="${cur ? '이 문법의 문장 은행·개념정리(json)를 zip 하나로 내려받음' : '모든 문법의 문장 은행·개념정리(json)를 zip 하나로 내려받음'}">${cur ? '이 문법 내려받기' : '모두 내려받기'}</button>
      <button class="btn wx-condbtn" data-gma="up" title="문장 은행(json)·개념정리(json)를 한 번에 여러 개 올릴 수 있어요">파일 올리기</button>
      <button class="btn primary" data-gma="print">인쇄</button>
      <input type="file" data-gmfile accept=".json,application/json" multiple hidden></div>`;
    if (Banks.loadErr) h += '<div class="panel"><div class="empty">이 PC의 문제 은행 저장소를 열지 못했습니다. 브라우저를 다시 열어 보세요.</div></div>';
    h += cur ? this.oneHtml(cur) : this.listHtml(all);
    main.innerHTML = h;
    main.onclick = (e) => this.onClick(e, main);
    main.onchange = (e) => {
      if (e.target.matches('[data-gmsel]')) { this.go(e.target.value); return; }
      if (e.target.matches('[data-gmfile]')) { const fs = [...(e.target.files || [])]; e.target.value = ''; if (fs.length) this.upload(fs); return; }
      if (this.editing) this.edChange(e);
    };
    main.oninput = (e) => { if (this.editing) this.edInput(e); };
    main.onkeydown = null;
  },
  go(gk) {
    if (this.editing && this.dirty() && !confirm('고친 개념정리를 저장하지 않고 나갈까요?')) { App.render(); return; }
    this.gk = gk; this.openTrap = ''; this.editing = false; this.draft = null; App.render(true);
  },

  listHtml(all) {
    if (!all.length) return `<div class="panel"><div class="empty">올린 중등 문법 문제가 없습니다.<br>“파일 올리기”로 Claude가 만든 <b>문장 은행</b>(…_문장은행.json)과 <b>개념정리</b>(…_개념정리.json)를 올리세요. 한 번에 여러 개를 골라도 돼요.</div></div>`;
    return `<div class="tbl-wrap"><table class="tbl compact"><thead><tr><th>학년</th><th>문법</th><th class="num">상황</th><th class="num">문장</th><th class="num">보기(형태)</th><th class="num">최대 문항</th><th>개념정리</th></tr></thead><tbody>${all.map(x => {
      const s = x.bank ? this.stat(x.bank) : null;
      const nt = x.rec ? (x.rec.edited ? '<span class="gm-pill ed">있음 · 고침</span>' : '<span class="gm-pill">있음</span>') : '<span class="small soft">없음</span>';
      return `<tr class="click" data-gmgo="${esc(x.gk)}"><td class="nowrap">${esc(x.grade)}</td><td class="nowrap"><b>${esc(x.name)}</b></td>
        ${s ? `<td class="num">${s.sits}</td><td class="num">${s.sents}</td><td class="num">${s.forms}</td><td class="num">${this.maxQ(x.bank)}</td>` : '<td colspan="4" class="small warn-t">이 PC에 문장 은행이 없어요 — 파일을 다시 올리세요</td>'}
        <td class="nowrap">${nt}</td></tr>`;
    }).join('')}</tbody></table></div>
    <p class="small muted in-tip">문장 은행·개념정리는 서버에 저장되어 다른 기기에도 자동으로 같아져요 (지운 것은 맨 위 휴지통에서 30일 동안 되살릴 수 있어요).</p>`;
  },

  oneHtml(x) {
    let h = `<div class="panel"><div class="wx-bar"><span class="gm-grade">${esc(x.grade)}</span><b class="wx-mname">${esc(x.name)}</b>`;
    if (x.bank) { const s = this.stat(x.bank); h += `<span class="small soft">상황 ${s.sits} · 문장 ${s.sents} · 보기 ${s.forms} (옳은 ${s.ok} / 틀린 ${s.forms - s.ok}) · 최대 ${this.maxQ(x.bank)}문항</span>`; }
    h += `<span style="flex:1"></span>${x.bank ? '<button type="button" class="btn sm ghost danger" data-gma="delbank">문장 은행 삭제</button>' : ''}</div>`;
    if (!x.bank) h += '<div class="empty">이 PC에 이 문법의 문장 은행이 없어요. “파일 올리기”로 …_문장은행.json 을 다시 올리세요. (개념정리는 그대로 있어요)</div>';
    else h += this.bankHtml(x.bank);
    h += '</div>' + this.notePanelHtml(x);
    return h;
  },
  // 구분(함정 종류)별 표 + 펼치면 문장·보기
  bankHtml(bank) {
    const by = new Map();
    bank.situations.forEach(s => { if (!by.has(s.trap)) by.set(s.trap, []); by.get(s.trap).push(s); });
    const traps = Object.keys(bank.traps || {}).filter(t => by.has(t)).concat([...by.keys()].filter(t => !(bank.traps || {})[t]));
    if (!traps.includes(this.openTrap)) this.openTrap = '';
    let h = `<div class="tbl-wrap" style="margin-top:10px"><table class="tbl compact"><thead><tr><th>구분</th><th>내용</th><th class="num">상황</th><th class="num">문장</th><th class="num">보기</th><th class="num">하</th><th class="num">중</th><th class="num">상</th><th></th></tr></thead><tbody>${traps.map(t => {
      const ss = by.get(t), se = [].concat(...ss.map(s => s.sentences)), fs = [].concat(...se.map(x => x.forms));
      const lv = (l) => fs.filter(f => f.level === l).length;
      return `<tr><td class="nowrap"><b>${esc(t)}</b></td><td class="small">${esc((bank.traps || {})[t] || '')}</td><td class="num">${ss.length}</td><td class="num">${se.length}</td><td class="num">${fs.length}</td>
        <td class="num">${lv('하')}</td><td class="num">${lv('중')}</td><td class="num">${lv('상')}</td>
        <td class="nowrap"><button type="button" class="btn sm ${this.openTrap === t ? '' : 'ghost'}" data-gmtrap="${esc(t)}">${this.openTrap === t ? '접기' : '보기'}</button></td></tr>`;
    }).join('')}</tbody></table></div>`;
    if (!this.openTrap) return h + '<p class="small muted in-tip">“보기”를 누르면 그 구분의 문장과 보기(옳은·틀린 형태)가 아래에 나와요.</p>';
    const ss = by.get(this.openTrap);
    h += `<div class="wx-grp in-grp"><div class="wx-gh"><b class="wx-gl">${esc(this.openTrap)}</b><span class="small soft">${esc((bank.traps || {})[this.openTrap] || '')}</span></div>`;
    h += ss.map(s => `<div class="gm-sit"><div class="gm-sith">${esc(s.id.split(':').pop())} · ${esc(s.label || '')}</div>${s.sentences.map(se => `<div class="gm-se">
        <div class="small soft">${esc(se.ko)}</div>
        ${se.forms.map(f => `<div class="gm-f"><span class="gm-ox ${f.ok ? 'o' : 'x'}">${f.ok ? 'O' : 'X'}</span><span class="gm-lv">${esc(f.level)}</span><span class="gm-en">${esc(f.text)}</span><span class="small soft gm-ex">${esc(f.explain)}</span></div>`).join('')}
      </div>`).join('')}</div>`).join('');
    return h + '</div>';
  },

  onClick(e, main) {
    if (Variants.commonClick(e, main)) return;
    const go = e.target.closest('tr[data-gmgo]');
    if (go) { this.go(go.dataset.gmgo); return; }
    const tr = e.target.closest('[data-gmtrap]');
    if (tr) { const t = tr.dataset.gmtrap; this.openTrap = this.openTrap === t ? '' : t; App.render(); return; }
    if (this.editing && this.edClick(e)) return;
    const b = e.target.closest('[data-gma]');
    if (!b || b.disabled) return;
    const a = b.dataset.gma;
    if (a === 'up') { $('[data-gmfile]', main).click(); return; }
    if (a === 'down') { this.download(this.gk); return; }
    if (a === 'print') { this.openPrint(); return; }
    if (a === 'delbank') { this.delBank(this.gk); return; }
    if (a === 'nt-edit') { this.draft = JSON.parse(JSON.stringify(this.note(this.gk))); (this.draft.sections || []).forEach(x => { if (typeof x.text === 'string') x.text = [x.text]; }); this.editing = true; App.render(); return; }
    if (a === 'nt-cancel') { if (this.dirty() && !confirm('고친 내용을 버릴까요?')) return; this.editing = false; this.draft = null; App.render(); return; }
    if (a === 'nt-save') { this.saveNote(); return; }
    if (a === 'nt-orig') { this.restoreNote(); return; }
    if (a === 'nt-print') { this.openNotePrint(this.gk); return; }
    if (a === 'nt-down') { this.downNote(this.gk); return; }
    if (a === 'nt-del') { this.delNote(this.gk); return; }
  },

  /* ---------- 올리기 ---------- */
  async readJson(f) { return JSON.parse(await f.text()); },
  checkBank(d) {
    if (!d || d.format !== this.FMT_BANK) return '문장 은행 형식이 아닙니다';
    const g = d.grammar || {};
    if (!g.id || !g.name || !g.grade) return 'grammar(id·name·grade)가 없습니다';
    if (!Array.isArray(d.situations) || !d.situations.length) return '상황이 없습니다';
    for (const s of d.situations) {
      if (!s.id || !Array.isArray(s.sentences) || !s.sentences.length) return `상황 ${s.id || '?'}의 문장이 없습니다`;
      for (const se of s.sentences) {
        if (!Array.isArray(se.forms) || !se.forms.some(f => f.ok) || !se.forms.some(f => !f.ok)) return `문장 ${se.id || '?'}에 옳은·틀린 보기가 모두 있어야 합니다`;
        if (se.forms.some(f => !f.id || !f.text || !f.explain || !['하', '중', '상'].includes(f.level))) return `문장 ${se.id || '?'}의 보기에 빠진 칸이 있습니다`;
      }
    }
    return '';
  },
  checkNote(d) {
    if (!d || d.format !== this.FMT_NOTE) return '개념정리 형식이 아닙니다';
    const g = d.grammar || {};
    if (!g.id || !g.name || !g.grade) return 'grammar(id·name·grade)가 없습니다';
    if (!d.title || !Array.isArray(d.sections)) return 'title·sections가 없습니다';
    return '';
  },
  async upload(files) {
    const ok = [], bad = [];
    for (const f of files) {
      let d; try { d = await this.readJson(f); } catch (e) { bad.push(`${f.name}: json을 읽지 못했어요`); continue; }
      if (d && d.format === this.FMT_BANK) { const er = this.checkBank(d); if (er) bad.push(`${f.name}: ${er}`); else ok.push({ f, d, t: 'bank' }); }
      else if (d && d.format === this.FMT_NOTE) { const er = this.checkNote(d); if (er) bad.push(`${f.name}: ${er}`); else ok.push({ f, d, t: 'note' }); }
      else bad.push(`${f.name}: 중등 문법 파일이 아니에요 (mg77-grammar-bank-v1 · mg77-grammar-note-v1만 올릴 수 있어요)`);
    }
    if (!ok.length) { alertDlg('올리지 못했습니다', bad.join('\n')); return; }
    const lines = ok.map(({ d, t }) => {
      const gk = this.gkOf(d.grammar), nm = `${d.grammar.grade} · ${d.grammar.name}`;
      if (t === 'bank') { const s = this.stat(d); return `• 문장 은행 — ${nm}: 상황 ${s.sits} · 문장 ${s.sents} · 보기 ${s.forms}${this.bank(gk) ? ' (있던 것을 바꿈)' : ''}`; }
      const r = this.noteRec(gk);
      return `• 개념정리 — ${nm}: 섹션 ${d.sections.length}개${r ? (r.edited ? ' (⚠ 고친 개념정리를 새 파일로 바꿈)' : ' (있던 것을 바꿈)') : ''}`;
    });
    if (!await confirmDlg(`다음 파일을 올릴까요?\n${lines.join('\n')}${bad.length ? `\n\n올리지 못하는 파일:\n${bad.join('\n')}` : ''}\n\n문장 은행·개념정리는 서버에 저장되어 다른 기기에도 자동으로 같아져요.`, '올리기')) return;
    let n = 0;
    for (const { d, t } of ok) {
      const gk = this.gkOf(d.grammar);
      try {
        if (t === 'bank') await Banks.dbPut({ key: this.bankKey(gk), matId: '', kind: this.KIND, gk, at: new Date().toISOString(), bank: d });
        else { const at = new Date().toISOString(); await Banks.dbPut({ key: this.noteKey(gk), matId: '', kind: '#gnote', gk, note: d, orig: d, edited: false, updatedAt: at, at }); }
        n++;
        if (!this.gk) this.gk = gk;
      } catch (e) { bad.push(`${gk}: 저장하지 못했어요`); }
    }
    this._cache = null;
    toast(`${n}개 파일을 올렸습니다`);
    if (bad.length && n < ok.length) alertDlg('일부를 저장하지 못했습니다', bad.join('\n'));
    App.render();
  },
  async delBank(gk) {
    const x = this.list().find(y => y.gk === gk); if (!x || !x.bank) return;
    if (!await confirmDlg(`“${this.label(x)}”의 문장 은행을 이 PC에서 지울까요?\n(개념정리와 반별 출제 기록은 그대로 남아요. 받은 json 파일로 다시 올릴 수 있어요)`, '삭제', true)) return;
    try { await Banks.dbDel(this.bankKey(gk)); } catch (e) { alertDlg('지우지 못했습니다', '이 PC의 저장소에서 지우지 못했습니다. 다시 해 보세요.'); return; }
    delete this.picks[gk]; this._cache = null;
    toast('문장 은행을 지웠습니다'); App.render();
  },

  /* =========================================================
     개념정리 — 보기 · 수정 · 저장
     ========================================================= */
  md(t) { return esc(String(t == null ? '' : t)).split('**').map((p, i) => i % 2 ? `<b>${p}</b>` : p).join(''); },
  paras(s) { return s.text == null ? [] : (Array.isArray(s.text) ? s.text : [s.text]); },
  notePanelHtml(x) {
    const r = x.rec;
    let h = `<div class="panel gm-ntp"><div class="wx-bar"><b>개념정리</b>`;
    if (!r) return h + '</div><div class="empty">개념정리가 없어요. “파일 올리기”로 …_개념정리.json 을 올리세요.</div></div>';
    h += `<span class="small soft">${r.edited ? `고친 내용 · ${esc(fmtDate((r.updatedAt || '').slice(0, 10), false))}` : '올린 그대로'}</span><span style="flex:1"></span>`;
    if (this.editing) {
      h += `<button type="button" class="btn sm" data-gma="nt-cancel">취소</button><button type="button" class="btn sm primary" data-gma="nt-save">저장</button></div>`;
      return h + this.editHtml() + '</div>';
    }
    h += `${r.edited && r.orig ? '<button type="button" class="btn sm ghost" data-gma="nt-orig" title="고친 내용을 버리고 처음 올린 파일 내용으로">원본으로 되돌리기</button>' : ''}
      <button type="button" class="btn sm ghost" data-gma="nt-down" title="지금 내용을 json으로 내려받기 (다시 올릴 수 있어요)">내려받기</button>
      <button type="button" class="btn sm ghost danger" data-gma="nt-del">삭제</button>
      <button type="button" class="btn sm" data-gma="nt-print">인쇄</button>
      <button type="button" class="btn sm primary" data-gma="nt-edit">수정</button></div>`;
    return h + `<div class="gn-view">${this.noteBodyHtml(r.note)}</div></div>`;
  },
  // 화면·종이가 같이 쓰는 개념정리 본문 (블록 단위 → 종이에서는 블록마다 쪽 나눔)
  noteBlocks(n) {
    const B = [];
    B.push(`<div class="gn-top"><div class="gn-grade">${esc(n.grammar.grade)} 문법 개념정리</div><h1 class="gn-h1">${this.md(n.title)}</h1>${n.summary ? `<p class="gn-sum">${this.md(n.summary)}</p>` : ''}</div>`);
    (n.sections || []).forEach((s, i) => {
      const head = `<h2 class="gn-h2"><span class="gn-no">${i + 1}</span>${this.md(s.title)}</h2>`;
      const parts = [];
      const ps = this.paras(s).filter(p => String(p).trim());
      if (ps.length) parts.push(ps.map(p => `<p class="gn-p">${this.md(p)}</p>`).join(''));
      if (s.table && (s.table.head || []).length) parts.push(`<table class="gn-t"><tr>${s.table.head.map(c => `<th>${this.md(c)}</th>`).join('')}</tr>${(s.table.rows || []).map(r => `<tr>${r.map(c => `<td>${this.md(c)}</td>`).join('')}</tr>`).join('')}</table>`);
      const ex = (s.examples || []).filter(e => String(e.en || '').trim());
      for (let k = 0; k < ex.length; k += 4) {
        parts.push(`<ul class="gn-ex">${ex.slice(k, k + 4).map(e => `<li><span class="gn-mk ${e.ok ? 'o' : 'x'}">${e.ok ? 'O' : 'X'}</span><div><div class="gn-en">${this.md(e.en)}</div>${e.ko ? `<div class="gn-ko">${this.md(e.ko)}</div>` : ''}${e.note ? `<div class="gn-nt">${this.md(e.note)}</div>` : ''}</div></li>`).join('')}</ul>`);
      }
      if (s.box && (s.box.items || []).some(t => String(t).trim())) parts.push(`<div class="gn-box ${s.box.kind === '주의' ? 'warn' : 'tip'}"><b class="gn-bk">${esc(s.box.kind || '팁')}</b><ul>${s.box.items.filter(t => String(t).trim()).map(t => `<li>${this.md(t)}</li>`).join('')}</ul></div>`);
      if (!parts.length) parts.push('');
      B.push(`<div class="gn-sec">${head}${parts[0]}</div>`);           // 제목은 첫 덩어리와 붙여서 (제목만 쪽 끝에 남지 않게)
      parts.slice(1).forEach(p => B.push(`<div class="gn-sec gn-cont">${p}</div>`));
    });
    return B;
  },
  noteBodyHtml(n) { return this.noteBlocks(n).join(''); },

  /* ---------- 수정 화면 (draft 를 고치고, 줄을 더하거나 지우면 다시 그림) ---------- */
  dirty() { return !!(this.editing && this.draft && JSON.stringify(this.cleanNote(this.draft)) !== JSON.stringify(this.cleanNote(this.note(this.gk) || {}))); },
  inp(path, v, ph, cls) { return `<input type="text" class="${cls || ''}" data-gp="${path}" value="${esc(v == null ? '' : v)}" placeholder="${esc(ph || '')}" autocomplete="off">`; },
  ta(path, v, ph) { return `<textarea rows="2" data-gp="${path}" placeholder="${esc(ph || '')}">${esc(v == null ? '' : v)}</textarea>`; },
  xb(path, title) { return `<button type="button" class="btn sm ghost danger gm-x" data-gop="del" data-gp="${path}" title="${esc(title || '지우기')}">✕</button>`; },
  addb(path, label) { return `<button type="button" class="btn sm ghost" data-gop="add" data-gp="${path}">+ ${label}</button>`; },
  editHtml() {
    const d = this.draft;
    let h = `<div class="gm-ed"><p class="small muted">글자를 고치고, 줄을 더하거나(＋) 지울(✕) 수 있어요. <b>**굵게**</b>처럼 별표 두 개로 감싸면 굵은 글씨가 돼요. 다 고치면 위의 <b>저장</b>을 누르세요.</p>
      <div class="gm-edr"><label>제목</label>${this.inp('title', d.title, '제목', 'gm-wide')}</div>
      <div class="gm-edr"><label>요약</label>${this.ta('summary', d.summary, '핵심 한두 문장')}</div>`;
    (d.sections || []).forEach((s, i) => {
      const P = `sections.${i}`;
      h += `<div class="gm-eds"><div class="gm-edh"><span class="gn-no">${i + 1}</span>${this.inp(P + '.title', s.title, '섹션 제목', 'gm-wide')}
        <button type="button" class="btn sm ghost" data-gop="up" data-gp="${P}" title="위로" ${i ? '' : 'disabled'}>▲</button>
        <button type="button" class="btn sm ghost" data-gop="down" data-gp="${P}" title="아래로" ${i < d.sections.length - 1 ? '' : 'disabled'}>▼</button>
        ${this.xb(P, '이 섹션 지우기')}</div>`;
      // 문단
      const ps = this.paras(s);
      if (ps.length) h += `<div class="gm-edb"><div class="gm-edl">문단</div>${ps.map((p, j) => `<div class="gm-edrow">${this.ta(`${P}.text.${j}`, p, '문단')}${this.xb(`${P}.text.${j}`)}</div>`).join('')}${this.addb(P + '.text', '문단')}</div>`;
      // 표
      if (s.table) {
        const t = s.table, nc = t.head.length;
        h += `<div class="gm-edb"><div class="gm-edl">표 ${this.xb(P + '.table', '표 지우기')}</div><table class="gm-edt"><tr>${t.head.map((c, j) => `<th>${this.inp(`${P}.table.head.${j}`, c, '머리글')}</th>`).join('')}<th></th></tr>
          ${t.rows.map((r, k) => `<tr>${Array.from({ length: nc }, (_, j) => `<td>${this.inp(`${P}.table.rows.${k}.${j}`, r[j], '')}</td>`).join('')}<td>${this.xb(`${P}.table.rows.${k}`, '이 줄 지우기')}</td></tr>`).join('')}</table>
          ${this.addb(P + '.table.rows', '표 줄')}</div>`;
      }
      // 예문
      if (s.examples) {
        h += `<div class="gm-edb"><div class="gm-edl">예문</div>${s.examples.map((e, j) => `<div class="gm-edrow gm-edex">
            <select data-gp="${P}.examples.${j}.ok"><option value="1" ${e.ok ? 'selected' : ''}>O</option><option value="0" ${e.ok ? '' : 'selected'}>X</option></select>
            <div class="gm-edexf">${this.inp(`${P}.examples.${j}.en`, e.en, '영어 예문')}${this.inp(`${P}.examples.${j}.ko`, e.ko, '해석 (X는 비워도 됨)')}${this.inp(`${P}.examples.${j}.note`, e.note, '덧붙임 (예: → 고친 형태)')}</div>
            ${this.xb(`${P}.examples.${j}`)}</div>`).join('')}${this.addb(P + '.examples', '예문')}</div>`;
      }
      // 상자
      if (s.box) {
        h += `<div class="gm-edb"><div class="gm-edl">상자 <select data-gp="${P}.box.kind">${this.BOX_KINDS.map(k => `<option ${s.box.kind === k ? 'selected' : ''}>${k}</option>`).join('')}</select> ${this.xb(P + '.box', '상자 지우기')}</div>
          ${(s.box.items || []).map((t, j) => `<div class="gm-edrow">${this.ta(`${P}.box.items.${j}`, t, '항목')}${this.xb(`${P}.box.items.${j}`)}</div>`).join('')}${this.addb(P + '.box.items', '항목')}</div>`;
      }
      const more = [];
      if (!ps.length) more.push(this.addb(P + '.text', '문단'));
      if (!s.table) more.push(this.addb(P + '.table', '표'));
      if (!s.examples) more.push(this.addb(P + '.examples', '예문'));
      if (!s.box) more.push(this.addb(P + '.box', '상자'));
      if (more.length) h += `<div class="gm-edmore">${more.join('')}</div>`;
      h += '</div>';
    });
    return h + `<div style="margin-top:10px">${this.addb('sections', '섹션')}</div></div>`;
  },
  // path 'sections.2.table.rows.3.1' → [부모, 마지막 키]
  at(path) {
    const ks = path.split('.').map(k => /^\d+$/.test(k) ? +k : k);
    let o = this.draft;
    for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]];
    return [o, ks[ks.length - 1]];
  },
  edInput(e) {
    const t = e.target.closest('[data-gp]'); if (!t || t.matches('button') || t.matches('select')) return;
    const [o, k] = this.at(t.dataset.gp); o[k] = t.value;
  },
  edChange(e) {
    const t = e.target.closest('select[data-gp]'); if (!t) return;
    const [o, k] = this.at(t.dataset.gp); o[k] = k === 'ok' ? t.value === '1' : t.value;
  },
  edClick(e) {
    const b = e.target.closest('[data-gop]'); if (!b) return false;
    const op = b.dataset.gop, path = b.dataset.gp, d = this.draft;
    const sec = (p) => d.sections[+p.split('.')[1]];
    if (op === 'add') {
      if (path === 'sections') d.sections.push({ title: '새 섹션', text: [''] });
      else {
        const s = sec(path), tail = path.split('.').slice(2).join('.');
        if (tail === 'text') { s.text = this.paras(s); s.text.push(''); }
        else if (tail === 'table') s.table = { head: ['', ''], rows: [['', '']] };
        else if (tail === 'table.rows') s.table.rows.push(Array(s.table.head.length).fill(''));
        else if (tail === 'examples') { s.examples = s.examples || []; s.examples.push({ en: '', ok: true, ko: '', note: '' }); }
        else if (tail === 'box') s.box = { kind: '팁', items: [''] };
        else if (tail === 'box.items') s.box.items.push('');
      }
    } else if (op === 'del') {
      const ks = path.split('.');
      if (ks.length === 2) { if (!confirm(`“${sec(path).title}” 섹션을 지울까요?`)) return true; d.sections.splice(+ks[1], 1); }
      else if (ks[2] === 'table' && ks.length === 3) delete sec(path).table;
      else if (ks[2] === 'box' && ks.length === 3) delete sec(path).box;
      else {
        const [o, k] = this.at(path);
        if (Array.isArray(o)) o.splice(k, 1);
        const s = sec(path);
        if (ks[2] === 'text') { s.text = this.paras(s); if (!s.text.length) delete s.text; }
        if (ks[2] === 'examples' && !s.examples.length) delete s.examples;
        if (ks[2] === 'box' && !s.box.items.length) delete s.box;
      }
    } else if (op === 'up' || op === 'down') {
      const i = +path.split('.')[1], j = op === 'up' ? i - 1 : i + 1;
      if (j < 0 || j >= d.sections.length) return true;
      [d.sections[i], d.sections[j]] = [d.sections[j], d.sections[i]];
    }
    const sc = $('#main').scrollTop; App.render(); $('#main').scrollTop = sc;
    return true;
  },
  // 저장: 빈 줄 정리 → 동기화 저장
  cleanNote(n) {
    const tr = (s) => String(s == null ? '' : s).trim();
    const out = { format: this.FMT_NOTE, grammar: n.grammar, title: tr(n.title) };
    if (tr(n.summary)) out.summary = tr(n.summary);
    out.sections = (n.sections || []).map(s => {
      const x = { title: tr(s.title) };
      const ps = this.paras(s).map(tr).filter(Boolean);
      if (ps.length) x.text = ps.length === 1 ? ps[0] : ps;
      if (s.table) {
        const head = s.table.head.map(tr), rows = s.table.rows.map(r => head.map((_, j) => tr(r[j]))).filter(r => r.some(Boolean));
        if (head.some(Boolean) || rows.length) x.table = { head, rows };
      }
      if (s.examples) { const ex = s.examples.map(e => ({ en: tr(e.en), ok: !!e.ok, ko: tr(e.ko), ...(tr(e.note) ? { note: tr(e.note) } : {}) })).filter(e => e.en); if (ex.length) x.examples = ex; }
      if (s.box) { const it = (s.box.items || []).map(tr).filter(Boolean); if (it.length) x.box = { kind: s.box.kind || '팁', items: it }; }
      return x;
    }).filter(s => s.title || s.text || s.table || s.examples || s.box);
    return out;
  },
  async saveNote() {
    const r = this.noteRec(this.gk); if (!r || !this.draft) return;
    const n = this.cleanNote(this.draft);
    if (!n.title) { toast('제목을 비울 수 없어요.'); return; }
    if (n.sections.some(s => !s.title)) { toast('제목이 빈 섹션이 있어요.'); return; }
    const at = new Date().toISOString();
    try { await Banks.dbPut(Object.assign({}, r, { note: n, edited: !r.orig || JSON.stringify(n) !== JSON.stringify(this.cleanNote(r.orig)), updatedAt: at, at })); }
    catch (e) { alertDlg('저장하지 못했습니다', '이 PC의 저장소에 넣지 못했습니다. 다시 해 보세요.'); return; }
    this.editing = false; this.draft = null; this._cache = null;
    toast('개념정리를 저장했습니다'); App.render();
  },
  async restoreNote() {
    const r = this.noteRec(this.gk); if (!r || !r.orig) return;
    if (!await confirmDlg('고친 내용을 버리고 처음 올린 개념정리로 되돌릴까요?', '되돌리기', true)) return;
    const at = new Date().toISOString();
    try { await Banks.dbPut(Object.assign({}, r, { note: r.orig, edited: false, updatedAt: at, at })); }
    catch (e) { alertDlg('되돌리지 못했습니다', '이 PC의 저장소에 넣지 못했습니다. 다시 해 보세요.'); return; }
    this._cache = null; toast('처음 올린 내용으로 되돌렸습니다'); App.render();
  },
  async delNote(gk) {
    const r = this.noteRec(gk); if (!r) return;
    if (!await confirmDlg(`“${r.note.grammar.grade} · ${r.note.grammar.name}”의 개념정리를 지울까요?${r.edited ? '\n고친 내용도 함께 지워져요. 필요하면 먼저 “내려받기”로 받아 두세요.' : ''}\n(이 PC에서 지워집니다. 다른 PC의 것은 그대로 있어요)`, '삭제', true)) return;
    try { await Banks.dbDel(r.key); } catch (e) { alertDlg('지우지 못했습니다', '이 PC의 저장소에서 지우지 못했습니다. 다시 해 보세요.'); return; }
    this._cache = null; toast('개념정리를 지웠습니다'); App.render();
  },
  downNote(gk) {
    const n = this.note(gk); if (!n) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(n, null, 1)], { type: 'application/json' }));
    a.download = `${n.grammar.grade}_${n.grammar.name}_개념정리.json`.replace(/[\\/:*?"<>|]+/g, ' ');
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  },
  // 탭 내려받기 (2026-12-07): gk 있으면 그 문법만, 없으면 모두 → 문장 은행·개념정리 json 을 zip 하나로 (파일 올리기로 그대로 다시 올릴 수 있음)
  download(gk) {
    const list = this.list().filter(x => !gk || x.gk === gk);
    const nm = (x) => `${x.grade}_${x.name}`.replace(/[\\/:*?"<>|]+/g, ' ').trim();
    const files = [];
    list.forEach(x => {
      if (x.bank) files.push({ name: `${nm(x)}_문장은행.json`, text: JSON.stringify(x.bank) });
      if (x.rec) files.push({ name: `${nm(x)}_개념정리.json`, text: JSON.stringify(x.rec.note) });
    });
    if (!files.length) { toast('내려받을 파일이 없습니다.'); return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(Banks.zip(files));
    a.download = `중등문법_${gk && list[0] ? nm(list[0]) : '모든 문법'}_${todayStr()}.zip`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast(`${files.length}개 파일을 zip으로 내려받았습니다`);
  },

  /* =========================================================
     출제 — 문제 뽑기
     ========================================================= */
  loadSet() {
    if (this.set) return;
    this.set = { duplex: true };
    try { const s = JSON.parse(localStorage.getItem(this.LS) || 'null'); if (s && typeof s.duplex === 'boolean') this.set.duplex = s.duplex; } catch (e) { /* 기본값 */ }
  },
  saveSet() { try { localStorage.setItem(this.LS, JSON.stringify(this.set)); } catch (e) { /* 이번에만 */ } },
  hist(cls) { return cls ? Store.where('meta', r => r.kind === 'ghist' && r.cls === cls).sort((a, b) => String(b.at).localeCompare(String(a.at))) : []; },
  // 고른 문법 → [{ gk, n, bank, name }]
  chosen() {
    const L = this.list().filter(x => x.bank);
    return L.filter(x => (this.picks[x.gk] || 0) > 0).map(x => ({ gk: x.gk, n: Math.min(this.picks[x.gk], this.maxQ(x.bank)), bank: x.bank, name: x.name, grade: x.grade, x }));
  },
  // → [{ gk, name, stem:'ok'|'ng', ans(1~5), items:[{ f, se, s, ok }] }] (보기 a~e 순서)
  build() {
    const ch = this.chosen(); if (!ch.length) return [];
    const rnd = Inserts.rng(this.seed * 1000003 + ch.reduce((n, c) => n + c.n * 31, 7) + this.LEV.findIndex(l => l[0] === this.lev) * 17 + this.STEMS.findIndex(s => s[0] === this.stem));
    const shuf = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const total = ch.reduce((n, c) => n + c.n, 0);
    // 정답 개수: ①~⑤가 고르게 (5개씩 섞어 이어 붙임)
    const answers = []; while (answers.length < total) answers.push(...shuf([1, 2, 3, 4, 5]));
    // 발문
    const stems = this.stem === 'mix' ? shuf(Array.from({ length: total }, (_, i) => i % 2 ? 'ng' : 'ok')) : Array(total).fill(this.stem);
    // 반 기록
    const usedF = new Set(), usedS = new Set();
    this.hist(this.cls).forEach(h => (h.ids || []).forEach(id => { usedF.add(id); usedS.add(id.slice(0, -1)); }));
    const W = this.LEVW[this.lev] || this.LEVW.even;
    const stale = (s) => s.sentences.some(se => !usedS.has(se.id)) ? 0 : 1;   // 0 = 그 반에 안 낸 문장이 남음 (반을 안 고르면 모두 0 → 예전과 같은 결과)
    const out = [];
    let qi = 0;
    ch.forEach(c => {
      const sits = shuf(c.bank.situations.slice());
      const trapUse = {};
      const usedSit = new Set();
      for (let q = 0; q < c.n; q++, qi++) {
        const ans = answers[qi], stem = stems[qi];
        const nOk = stem === 'ok' ? ans : 5 - ans;
        const oks = shuf([...Array(5)].map((_, i) => i < nOk));
        // 상황 5개: 이 세트에서 안 쓴 것, 그 반에 안 낸 문장이 남은 상황 먼저(2026-12-20), 구분(함정 종류)은 덜 쓴 것부터, 한 문항 안에서는 다른 구분 우선
        const pickSits = [];
        const inQ = {};
        for (let k = 0; k < 5; k++) {
          const cand = sits.filter(s => !usedSit.has(s.id));
          cand.sort((a, b) => (stale(a) - stale(b)) || ((inQ[a.trap] || 0) - (inQ[b.trap] || 0)) || ((trapUse[a.trap] || 0) - (trapUse[b.trap] || 0)));
          const s = cand[0]; if (!s) break;
          usedSit.add(s.id); pickSits.push(s);
          inQ[s.trap] = (inQ[s.trap] || 0) + 1; trapUse[s.trap] = (trapUse[s.trap] || 0) + 1;
        }
        if (pickSits.length < 5) break;
        const items = pickSits.map((s, k) => {
          const want = oks[k];
          // 후보 보기: 맞는 판정 → 반 기록 단계(새 문장 0 · 같은 문장 다른 보기 1 · 낸 보기 2)가 가장 낮은 것 → 난이도 가중치로 뽑기
          const cands = [];
          s.sentences.forEach(se => se.forms.forEach(f => { if (f.ok === want) cands.push({ f, se, tier: usedF.has(f.id) ? 2 : usedS.has(se.id) ? 1 : 0 }); }));
          const best = Math.min(...cands.map(x => x.tier));
          const pool = cands.filter(x => x.tier === best);
          const ws = pool.map(x => W[x.f.level] || 1), sum = ws.reduce((a, b) => a + b, 0);
          let r = rnd() * sum, pick = pool[pool.length - 1];
          for (let i = 0; i < pool.length; i++) { r -= ws[i]; if (r <= 0) { pick = pool[i]; break; } }
          return { f: pick.f, se: pick.se, s, ok: want };
        });
        out.push({ gk: c.gk, name: c.name, grade: c.grade, stem, ans, items });
      }
    });
    return out;
  },

  /* ---------- 인쇄 창 ---------- */
  openPrint() {
    const L = this.list().filter(x => x.bank);
    if (!L.length) { toast('출제할 문장 은행이 없습니다. 먼저 파일을 올리세요.'); return; }
    const K = Prints.kit;
    this.loadSet(); K.ensureAssets(); Inserts.ensureCss(); this.ensureCss();
    Object.keys(this.picks).forEach(gk => { if (!L.some(x => x.gk === gk)) delete this.picks[gk]; });
    if (!Object.values(this.picks).some(n => n > 0)) { const x = L.find(y => y.gk === this.gk) || L[0]; this.picks[x.gk] = Math.min(25, this.maxQ(x.bank)); }
    if (this.cls && !Store.get('classes', this.cls)) this.cls = '';
    const radio = (name, val, cur, label) => `<label class="chk"><input type="radio" name="${name}" value="${val}" ${cur === val ? 'checked' : ''}>${label}</label>`;
    const classes = Classes.sorted(Store.all('classes').filter(c => c.active !== false));
    const body = `<div class="pr-wrap wx-pw">
      <aside class="panel pr-side wx-pside">
        <div class="pr-sec"><h2>문법 · 문항 수</h2><div data-gmpk>${this.picksHtml(L)}</div>
          <p class="pr-hint">문법마다 낼 문항 수예요. 한 문항에 상황 5개를 쓰고 한 세트 안에서 상황은 한 번만 쓰므로, 문법마다 최대 문항 수가 있어요. 여러 문법을 고르면 문법 순서대로 이어서 나와요.</p></div>
        <div class="pr-sec"><h2>발문</h2><div class="pr-nm-mode" role="radiogroup" aria-label="발문" style="flex-wrap:wrap">${this.STEMS.map(([v, nm]) => radio('gm-stem', v, this.stem, nm)).join('')}</div>
          <p class="pr-hint">반반 섞기 = '옳은 것의 개수'와 '틀린 것의 개수'를 반씩 섞어 문제를 끝까지 읽게 해요.</p></div>
        <div class="pr-sec"><h2>난이도</h2><div class="pr-nm-mode" role="radiogroup" aria-label="난이도" style="flex-wrap:wrap">${this.LEV.map(([v, nm]) => radio('gm-lev', v, this.lev, nm)).join('')}</div>
          <p class="pr-hint">보기마다 붙은 하·중·상을 보고 골라요. 정답 개수는 ①~⑤가 고르게 나와요.</p></div>
        <div class="pr-sec"><h2>반 (출제 기록)</h2>
          <select data-gmcls style="width:100%"><option value="">반 선택 안 함 (기록 안 함)</option>${classes.map(c => `<option value="${c.id}" ${this.cls === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
          <div class="small soft" data-gmhist style="margin-top:6px">${this.histHtml()}</div>
          <p class="pr-hint">반을 고르면 그 반에 낸 적 없는 문장부터 골라요. 인쇄할 때 그 반에 자동으로 기록돼요. 문법마다 <b>${this.SET_LIMIT}세트(25문항 = 1세트)</b>까지가 무난하고, 넘으면 빨갛게 바뀌어요.</p></div>
        <div class="pr-sec"><h2>개념정리</h2>
          <label class="chk pr-chk"><input type="checkbox" data-gmnote ${this.withNote ? 'checked' : ''}>문제지 앞에 개념정리 붙이기</label>
          <p class="pr-hint">고른 문법의 개념정리(고친 내용)를 문제지 앞에 넣어요. 개념정리만 인쇄하려면 문법 화면의 “인쇄”를 쓰세요.</p></div>
        <div class="pr-sec"><h2>글자</h2>
          <label class="pr-fld"><span>학원명</span><input type="text" data-gm-ac value="${esc(K.academy())}" placeholder="학원명을 입력하세요" maxlength="40" autocomplete="off"></label>
          <label class="pr-fld"><span>날짜 (선택)</span><div class="pr-inline"><input type="date" data-gm-date value="${esc(this.pr.date)}" aria-label="날짜"><button type="button" class="btn sm" data-gmp="date-clear">지우기</button></div></label>
          <p class="pr-hint">비워 두면 날짜 칸이 빈 줄로 나와요. 이름 칸은 늘 빈 줄로 나와요.</p></div>
        <div class="pr-sec"><h2>출력</h2>
          <button type="button" class="btn sm" data-gmp="reseed">다시 뽑기</button>
          <label class="chk pr-chk" style="margin-top:8px"><input type="checkbox" data-gm-duplex ${this.set.duplex ? 'checked' : ''}>양면 프린터 사용</label>
          <p class="pr-hint">${'켜면 묶음(개념정리·문제·해설)이 홀수 쪽일 때 빈 면을 넣어 다음 묶음이 늘 새 종이에서 시작해요.'}</p>
          <div class="pr-print" style="margin-top:10px"><button type="button" class="btn primary" data-gmp="print">인쇄 / PDF</button></div>
          <div class="pr-note"><b>부수</b>는 인쇄창에서 정하세요. 인쇄창에서 배율은 <b>기본값(100%)</b>으로 두세요.</div></div>
      </aside>
      <section class="wx-pview"><p class="pr-hint bk-psum" data-gmsum></p><div data-gmpv></div></section>
    </div>`;
    Modal.open({
      title: '중등 문법문제 출제', size: 'xl wx-pmodal', body, autofocus: false,
      onMount: (b, md) => {
        const upd = debounce(() => this.prevBuild(b, md), 200);
        b.addEventListener('click', (e) => {
          const bt = e.target.closest('[data-gmp]'); if (!bt) return;
          const a = bt.dataset.gmp;
          if (a === 'reseed') { this.seed = (this.seed * 7919 + 104729) % 2147483647 || 1; upd(); }
          else if (a === 'date-clear') { this.pr.date = ''; $('[data-gm-date]', b).value = ''; upd(); }
          else if (a === 'print') this.doPrint();
          else if (a === 'hist-clear') this.clearHist(b, upd);
          else if (a === 'hist-undo') this.undoHist(b, upd);
          else if (a === 'hist-gk') this.clearHistGk(b, upd, bt.dataset.gk);
        });
        b.addEventListener('input', (e) => {
          const t = e.target;
          if (t.matches('[data-gmn]')) { const x = L.find(y => y.gk === t.dataset.gmn), v = parseInt(t.value, 10); this.picks[t.dataset.gmn] = v > 0 ? Math.min(v, this.maxQ(x.bank)) : 0; upd(); }
          else if (t.matches('[data-gm-ac]')) { K.setAcademy(t.value); upd(); }
          else if (t.matches('[data-gm-date]')) { this.pr.date = isYmd(t.value) ? t.value : ''; upd(); }
        });
        b.addEventListener('change', (e) => {
          const t = e.target;
          if (t.matches('[data-gmon]')) {
            const x = L.find(y => y.gk === t.dataset.gmon);
            this.picks[x.gk] = t.checked ? Math.min(25, this.maxQ(x.bank)) : 0;
            $('[data-gmpk]', b).innerHTML = this.picksHtml(L); upd();
          } else if (t.matches('[data-gmn]')) { $('[data-gmpk]', b).innerHTML = this.picksHtml(L); }
          else if (t.matches('[name="gm-stem"]')) { this.stem = t.value; upd(); }
          else if (t.matches('[name="gm-lev"]')) { this.lev = t.value; upd(); }
          else if (t.matches('[data-gmcls]')) { this.cls = t.value; $('[data-gmhist]', b).innerHTML = this.histHtml(); upd(); }
          else if (t.matches('[data-gmnote]')) { this.withNote = t.checked; upd(); }
          else if (t.matches('[data-gm-duplex]')) { this.set.duplex = t.checked; this.saveSet(); upd(); }
        });
        this.prevBuild(b, md);
      },
      onClose: () => { this._tok++; },
      buttons: [{ text: '닫기' }],
    });
  },
  picksHtml(L) {
    return L.map(x => {
      const n = this.picks[x.gk] || 0, mx = this.maxQ(x.bank);
      return `<div class="gm-pk"><label class="chk"><input type="checkbox" data-gmon="${esc(x.gk)}" ${n > 0 ? 'checked' : ''}><span><b>${esc(x.grade)}</b> ${esc(x.name)}</span></label>
        <span class="gm-pkn"><input type="number" data-gmn="${esc(x.gk)}" min="1" max="${mx}" value="${n || ''}" ${n > 0 ? '' : 'disabled'} aria-label="문항 수">문항 <small class="soft">/ 최대 ${mx}</small></span></div>`;
    }).join('');
  },
  // 형태 id → 문법 gk 판별용 머리 ('perception-verb|중2' → 'perception-verb:m2:')
  idPre(gk) { const [id, gr] = gk.split('|'); return `${id}:m${String(gr || '').replace(/\D/g, '')}:`; },
  // 이 반의 문법별 출제량 → [{ gk, label, q(문항), sets(세트 환산), full(임계점 넘음) }] (2026-12-20)
  histByGk(hs) {
    const L = this.list(), m = new Map();
    hs.forEach(h => (h.gks || []).forEach(gk => { if (!m.has(gk)) m.set(gk, 0); m.set(gk, m.get(gk) + (h.ids || []).filter(id => id.startsWith(this.idPre(gk))).length); }));
    return [...m.entries()].filter(([, n]) => n > 0).map(([gk, n]) => {
      const x = L.find(y => y.gk === gk), q = Math.round(n / 5), sets = q / this.SET_Q;
      return { gk, label: x ? this.label(x) : gk.replace('|', ' · '), q, sets, full: sets >= this.SET_LIMIT };
    });
  },
  histHtml() {
    if (!this.cls) return '';
    const hs = this.hist(this.cls);
    if (!hs.length) return '이 반에는 아직 출제 기록이 없어요.';
    const n = new Set([].concat(...hs.map(h => h.ids || []))).size;
    const rows = this.histByGk(hs).map(g => `<div class="gm-hrow${g.full ? ' full' : ''}" title="25문항 = 1세트로 셈. ${this.SET_LIMIT}세트가 넘으면 학생이 본 문장이 많이 섞여요">
        <span class="gm-hname">${esc(g.label)}</span>
        <span class="gm-hset">${g.full ? '● ' : ''}약 ${g.sets.toFixed(1)}/${this.SET_LIMIT}세트${g.full ? ' · 다 참' : ''}</span>
        <button type="button" class="btn sm ghost danger" data-gmp="hist-gk" data-gk="${esc(g.gk)}" title="이 반에서 이 문법의 출제 기록만 지우기">지우기</button></div>`).join('');
    return `이 반 출제 기록 ${hs.length}회 · 보기 ${n}개 (최근 ${esc(fmtDate(String(hs[0].at).slice(0, 10), false))})
      <div class="gm-hrows">${rows}</div>
      <div class="gm-hbtns"><button type="button" class="btn sm ghost" data-gmp="hist-undo" title="가장 최근 인쇄 한 번의 기록만 지우기 (인쇄를 취소했을 때)">마지막 기록 되돌리기</button>
      <button type="button" class="btn sm ghost danger" data-gmp="hist-clear">모두 지우기</button></div>`;
  },
  async clearHist(b, upd) {
    const c = Store.get('classes', this.cls), hs = this.hist(this.cls);
    if (!hs.length || !await confirmDlg(`“${c ? c.name : ''}” 반의 중등 문법문제 출제 기록 ${hs.length}회를 모두 지울까요? (모든 문법)\n(다음 출제 때 이미 낸 문장도 다시 나올 수 있어요)`, '지우기', true)) return;
    hs.forEach(h => Store.del('meta', h.id));
    $('[data-gmhist]', b).innerHTML = this.histHtml(); upd();
  },
  // 2026-12-20: 마지막 인쇄 한 번의 기록만 지움
  async undoHist(b, upd) {
    const c = Store.get('classes', this.cls), h = this.hist(this.cls)[0];
    if (!h || !await confirmDlg(`“${c ? c.name : ''}” 반의 마지막 출제 기록을 지울까요?\n(${fmtDate(String(h.at).slice(0, 10), false)} · ${h.n || Math.round((h.ids || []).length / 5)}문항)`, '되돌리기', true)) return;
    Store.del('meta', h.id);
    $('[data-gmhist]', b).innerHTML = this.histHtml(); upd();
  },
  // 2026-12-20: 이 반에서 문법 하나의 기록만 지움 (다른 문법과 함께 낸 기록은 그 문법 보기만 빼고 남김)
  async clearHistGk(b, upd, gk) {
    const c = Store.get('classes', this.cls), g = this.histByGk(this.hist(this.cls)).find(x => x.gk === gk);
    if (!g || !await confirmDlg(`“${c ? c.name : ''}” 반의 “${g.label}” 출제 기록(약 ${g.q}문항)을 지울까요?\n(다른 문법 기록은 그대로 남아요)`, '지우기', true)) return;
    const pre = this.idPre(gk);
    this.hist(this.cls).filter(h => (h.gks || []).includes(gk)).forEach(h => {
      const ids = (h.ids || []).filter(id => !id.startsWith(pre)), gks = (h.gks || []).filter(x => x !== gk);
      if (!ids.length || !gks.length) Store.del('meta', h.id);
      else Store.put('meta', Object.assign({}, h, { ids, gks, n: Math.round(ids.length / 5) }));
    });
    $('[data-gmhist]', b).innerHTML = this.histHtml(); upd();
  },

  /* =========================================================
     종이
     ========================================================= */
  headHtml() {
    const K = Prints.kit, dt = K.dateText(this.pr.date);
    return `<div class="pn-head"><div class="pn-academy">${esc(K.academy())}</div><div class="pn-fields">
        <span class="pn-field">날짜<span class="pn-blank${dt ? ' pn-val' : ''}" style="width:30mm">${esc(dt)}</span></span>
        <span class="pn-field">이름<span class="pn-blank" style="width:38mm"></span></span></div></div>`;
  },
  stemHtml(stem) { return `다음 중 어법상 <b class="gm-key">${stem === 'ok' ? '옳은' : '틀린'}</b> 것의 개수는?`; },
  qHtml(q, no, showSrc) {
    return `<div class="in-q gm-q"><div class="in-qh"><span class="in-no">${no}.</span><span class="gm-stem">${this.stemHtml(q.stem)}</span></div>
      ${showSrc ? `<div class="gm-src"><span class="in-src">${esc(q.grade)} · ${esc(q.name)}</span></div>` : ''}
      <div class="gm-box">${q.items.map((it, i) => `<div class="gm-it"><span class="gm-il">${this.ABC[i]}.</span><span>${esc(it.f.text)}</span></div>`).join('')}</div>
      <div class="gm-opts">${[1, 2, 3, 4, 5].map(k => `<span>${this.LAB[k - 1]} ${k}개</span>`).join('')}</div></div>`;
  },
  akHtml(q, no) {
    const hit = q.items.map((it, i) => ({ it, l: this.ABC[i] })).filter(x => q.stem === 'ok' ? x.it.ok : !x.it.ok).map(x => x.l);
    return `<div class="gm-ak"><div class="gm-akh"><b>${no}.</b><span class="bk-aka">${this.LAB[q.ans - 1]}</span><span class="gm-aks">${q.stem === 'ok' ? '옳은' : '틀린'} 것: ${hit.join(', ')} (${q.ans}개)</span></div>
      ${q.items.map((it, i) => `<div class="gm-aki"><div class="gm-akl"><span class="gm-il">${this.ABC[i]}.</span><span class="gm-akox ${it.ok ? 'o' : 'x'}">${it.ok ? 'O' : 'X'}</span><span class="gm-aken">${esc(it.f.text)}</span></div>
        <div class="gm-akko">${esc(it.se.ko)}</div><div class="gm-akx">${esc(it.f.explain)}</div></div>`).join('')}</div>`;
  },
  // 개념정리 종이: 한 단으로 흘려 넣기
  noteFlow(host, n) {
    const pages = [], blocks = this.noteBlocks(n);
    let body = null;
    const newPage = () => { host.innerHTML = `<div class="pn-sheet gn-sheet">${this.headHtml()}<div class="gn-pb"></div></div>`; body = host.querySelector('.gn-pb'); };
    const fits = () => { const l = body.lastElementChild; return !l || l.getBoundingClientRect().bottom <= body.getBoundingClientRect().bottom - 1; };
    newPage();
    let i = 0;
    while (i < blocks.length) {
      const empty = !body.children.length;
      body.insertAdjacentHTML('beforeend', blocks[i]);
      if (empty || fits()) { i++; continue; }
      body.lastElementChild.remove();
      pages.push(body.outerHTML); newPage();
    }
    pages.push(body.outerHTML);
    return pages;
  },
  async notePages(gks) {
    await Inserts.fontsReady();
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-20000px;top:0;visibility:hidden;pointer-events:none;z-index:-1';
    document.body.appendChild(host);
    try { return gks.map(gk => this.note(gk)).filter(Boolean).map(n => ({ n, pages: this.noteFlow(host, n) })); }
    finally { host.remove(); }
  },
  // 한 부의 묶음: [개념정리…] [문제] [해설] → [{ pages:[본문], cls, cap }]
  async sections(qs) {
    const key = JSON.stringify([qs.map(q => q.items.map(it => it.f.id).join(',')), this.withNote, this.pr.date, Prints.kit.academy(),
      this.withNote ? this.chosen().map(c => (this.noteRec(c.gk) || {}).updatedAt) : 0]);
    if (this._cache && this._cache.key === key) return this._cache.secs;
    await Inserts.fontsReady();
    const secs = [];
    if (this.withNote) (await this.notePages([...new Set(qs.map(q => q.gk))])).forEach(({ n, pages }) => secs.push({ pages, cls: 'gn-sheet', cap: `개념정리(${n.grammar.name})` }));
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-20000px;top:0;visibility:hidden;pointer-events:none;z-index:-1';
    document.body.appendChild(host);
    try {
      const gks = [...new Set(qs.map(q => q.gk))], multi = gks.length > 1;
      const tag = multi ? `중등 문법 · ${qs.length}문항` : `${qs[0].grade} 문법 · ${qs[0].name} · ${qs.length}문항`;
      const dir = (t) => `<div class="in-dir"><span class="pn-tag">${esc(t)}</span></div>`;
      secs.push({ pages: Banks.flow.call(this, host, qs.map((q, i) => this.qHtml(q, i + 1, multi)), 'in-qs', dir(tag)), cls: 'in-qs', cap: '문제' });
      secs.push({ pages: Banks.flow.call(this, host, qs.map((q, i) => this.akHtml(q, i + 1)), 'in-aks', dir(tag.replace(/ · (\d+문항)$/, ' 정답·해설 · $1'))), cls: 'in-aks', cap: '해설' });
    } finally { host.remove(); }
    this._cache = { key, secs };
    return secs;
  },
  secPages(secs) {
    const blank = { html: '<div class="pn-sheet"></div>', cap: '빈 면 (양면 인쇄용)', blank: true };
    const out = [];
    secs.forEach(s => {
      s.pages.forEach((b, i) => out.push({ html: `<div class="pn-sheet ${s.cls}">${this.headHtml()}${b}</div>`, cap: `${s.cap} ${i + 1}/${s.pages.length}` }));
      if (this.set.duplex && s.pages.length % 2) out.push(blank);
    });
    return out;
  },
  async prevBuild(b, md) {
    const tok = ++this._tok;
    const pv = $('[data-gmpv]', b), sm = $('[data-gmsum]', b);
    const qs = this.build();
    if (!qs.length) { pv.innerHTML = '<div class="wx-pv-empty">왼쪽에서 문법을 고르고 문항 수를 넣으세요.</div>'; sm.textContent = ''; return; }
    if (!pv.children.length || $('.wx-pv-empty', pv)) pv.innerHTML = '<div class="wx-pv-empty">미리보기를 만드는 중…</div>';
    const secs = await this.sections(qs);
    if (tok !== this._tok || md.closed) return;
    this.showPages(pv, this.secPages(secs).filter(p => !p.blank));
    const lv = { 하: 0, 중: 0, 상: 0 }; qs.forEach(q => q.items.forEach(it => { lv[it.f.level]++; }));
    const fresh = this.cls ? (() => { const used = new Set([].concat(...this.hist(this.cls).map(h => h.ids || []))); return qs.reduce((n, q) => n + q.items.filter(it => !used.has(it.f.id)).length, 0); })() : null;
    sm.textContent = `${qs.length}문항 · 보기 하 ${lv.하} · 중 ${lv.중} · 상 ${lv.상}` + secs.map(s => ` · ${s.cap} ${s.pages.length}쪽`).join('') + (fresh != null ? ` · 이 반에 처음 내는 보기 ${fresh}/${qs.length * 5}` : '');
    if (fresh != null && fresh < qs.length * 5 * this.FRESH_WARN)          // 2026-12-20: 처음 내는 보기가 80% 미만이면 경고 (출력은 그대로)
      sm.insertAdjacentHTML('beforeend', `<span class="gm-fwarn">⚠ 이 반에 처음 내는 보기가 ${Math.round(fresh / (qs.length * 5) * 100)}%예요 — 학생이 본 문장이 많이 섞여요. 반 기록을 확인하세요.</span>`);
  },
  showPages(pv, pages) {
    const K = Prints.kit, s = 0.36;
    pv.innerHTML = `<div class="wx-pv-h">미리보기 · 한 부 · 누르면 크게 보기</div><div class="wx-pv-grid">${pages.map((p, i) => `<figure class="wx-th in-th" data-gmbig="${i}">
        <div class="wx-thb" style="width:${(K.PAGE_W * s).toFixed(1)}px;height:${(K.PAGE_H * s).toFixed(1)}px"><div style="transform:scale(${s});transform-origin:0 0;width:${K.PAGE_W}px;height:${K.PAGE_H}px">${p.html}</div></div>
        <figcaption>${esc(p.cap)}</figcaption></figure>`).join('')}</div>`;
    pv.onclick = (e) => {
      const f = e.target.closest('[data-gmbig]'); if (!f) return;
      const p = pages[+f.dataset.gmbig]; if (!p) return;
      const z = Math.min(1, (window.innerWidth * 0.9) / K.PAGE_W);
      Modal.open({ title: p.cap, size: 'xl', autofocus: false,
        body: `<div style="overflow:auto;max-height:calc(100vh - 160px)"><div class="wx-thb" style="width:${(K.PAGE_W * z).toFixed(1)}px;height:${(K.PAGE_H * z).toFixed(1)}px;margin:0 auto"><div style="transform:scale(${z});transform-origin:0 0;width:${K.PAGE_W}px;height:${K.PAGE_H}px">${p.html}</div></div></div>`,
        buttons: [{ text: '닫기', cls: 'primary', primary: true }] });
    };
  },
  async doPrint() {
    const qs = this.build();
    if (!qs.length) { toast('출제할 문법과 문항 수를 고르세요.'); return; }
    const secs = await this.sections(qs);
    const html = this.secPages(secs).map(p => p.html).join('');
    // 반을 골랐으면 그 반에 출제 기록 (보기 id)
    if (this.cls) {
      Store.put('meta', { id: uid('GH'), kind: 'ghist', cls: this.cls, at: new Date().toISOString(), gks: [...new Set(qs.map(q => q.gk))],
        n: qs.length, ids: [].concat(...qs.map(q => q.items.map(it => it.f.id))) });
      this._cache = null;
    }
    Prints.kit.printPaper(html, `중등문법_${todayStr()}`, Inserts.PAPER_CSS + Banks.PAPER_CSS + this.PAPER_CSS);
    if (this.cls) { const m = Modal.top(); const h = m && $('[data-gmhist]', m.body); if (h) h.innerHTML = this.histHtml(); toast('이 반에 출제 기록을 남겼습니다'); }
  },

  /* ---------- 개념정리만 인쇄 ---------- */
  openNotePrint(gk) {
    const n = this.note(gk); if (!n) return;
    const K = Prints.kit;
    this.loadSet(); K.ensureAssets(); Inserts.ensureCss(); this.ensureCss();
    const body = `<div class="pr-wrap wx-pw"><aside class="panel pr-side wx-pside">
        <div class="pr-sec"><h2>글자</h2>
          <label class="pr-fld"><span>학원명</span><input type="text" data-gm-ac value="${esc(K.academy())}" maxlength="40" autocomplete="off"></label>
          <label class="pr-fld"><span>날짜 (선택)</span><input type="date" data-gm-date value="${esc(this.pr.date)}"></label></div>
        <div class="pr-sec"><h2>출력</h2>
          <div class="pr-print"><button type="button" class="btn primary" data-gmp="print">인쇄 / PDF</button></div>
          <div class="pr-note"><b>부수</b>는 인쇄창에서 정하세요. 배율은 <b>기본값(100%)</b>으로 두세요.</div></div>
      </aside><section class="wx-pview"><p class="pr-hint bk-psum" data-gmsum></p><div data-gmpv></div></section></div>`;
    let pages = [];
    const build = async (b, md) => {
      const tok = ++this._tok;
      const [r] = await this.notePages([gk]);
      if (tok !== this._tok || md.closed) return;
      pages = r.pages.map((p, i) => ({ html: `<div class="pn-sheet gn-sheet">${this.headHtml()}${p}</div>`, cap: `개념정리 ${i + 1}/${r.pages.length}` }));
      this.showPages($('[data-gmpv]', b), pages);
      $('[data-gmsum]', b).textContent = `${n.grammar.grade} · ${n.grammar.name} · A4 ${pages.length}쪽`;
    };
    Modal.open({ title: `개념정리 인쇄 — ${n.grammar.grade} · ${n.grammar.name}`, size: 'xl wx-pmodal', body, autofocus: false,
      onMount: (b, md) => {
        const upd = debounce(() => build(b, md), 200);
        b.addEventListener('input', (e) => {
          if (e.target.matches('[data-gm-ac]')) { K.setAcademy(e.target.value); upd(); }
          else if (e.target.matches('[data-gm-date]')) { this.pr.date = isYmd(e.target.value) ? e.target.value : ''; upd(); }
        });
        b.addEventListener('click', (e) => { if (e.target.closest('[data-gmp="print"]') && pages.length) Prints.kit.printPaper(pages.map(p => p.html).join(''), `개념정리_${n.grammar.name}_${todayStr()}`, Inserts.PAPER_CSS + this.PAPER_CSS); });
        build(b, md);
      },
      onClose: () => { this._tok++; },
      buttons: [{ text: '닫기' }] });
  },

  /* ---------- 종이 CSS (삽입·변형문제 종이 CSS 위에 더함) ---------- */
  PAPER_CSS: `
.pn-sheet .gm-q{padding-bottom:4.4mm}
.pn-sheet .gm-stem{font-family:"Noto Serif KR",serif;font-size:9pt;font-weight:700;color:#1f272d;line-height:1.35}
.pn-sheet .gm-key{text-decoration:underline;text-underline-offset:0.6mm}
.pn-sheet .gm-src{margin:-0.4mm 0 1.2mm}
.pn-sheet .gm-box{border:0.3mm solid #39434a;padding:1.6mm 2.4mm;font-family:"Noto Serif KR",serif;font-size:8.7pt;line-height:1.55;color:#1f272d}
.pn-sheet .gm-it{display:flex;gap:1.6mm;overflow-wrap:anywhere}
.pn-sheet .gm-il{flex:none;width:3.4mm;font-weight:700}
.pn-sheet .gm-opts{display:flex;flex-wrap:wrap;gap:0.6mm 4.2mm;margin-top:2mm;font-family:"Noto Serif KR",serif;font-size:8.6pt;color:#1f272d}
.pn-sheet .gm-ak{padding-bottom:3mm;font-family:"Noto Serif KR",serif;color:#1f272d}
.pn-sheet .gm-akh{display:flex;align-items:baseline;gap:1.8mm;font-size:9pt;margin-bottom:0.8mm}
.pn-sheet .gm-aks{font-size:7.6pt;color:var(--pn-ink-soft)}
.pn-sheet .gm-aki{padding:0 0 1mm 0;break-inside:avoid}
.pn-sheet .gm-akl{display:flex;gap:1.2mm;align-items:baseline;font-size:8pt;line-height:1.4}
.pn-sheet .gm-akox{flex:none;width:3.6mm;text-align:center;font-weight:700;font-size:7.4pt;border-radius:0.8mm;line-height:1.35}
.pn-sheet .gm-akox.o{background:#e3f4ea;color:#14803c}.pn-sheet .gm-akox.x{background:#fde8e8;color:#c62828}
.pn-sheet .gm-aken{overflow-wrap:anywhere}
.pn-sheet .gm-akko,.pn-sheet .gm-akx{font-size:7.3pt;line-height:1.42;padding-left:9.6mm;overflow-wrap:anywhere}
.pn-sheet .gm-akko{color:#5b666d}
/* 개념정리 종이 */
.pn-sheet .gn-pb{flex:1;min-height:0;overflow:hidden;font-family:"Gowun Dodum","Malgun Gothic",sans-serif;color:#222;font-size:9.3pt;line-height:1.44}
.pn-sheet .gn-top{border-bottom:0.8mm solid #1f4e79;padding:1mm 0 1.6mm;margin-bottom:1.8mm}
.gn-grade{font-size:8pt;color:#1f4e79;font-weight:700;letter-spacing:0.3mm}
.gn-h1{font-family:"Gowun Batang",serif;font-size:16pt;margin:0.5mm 0 1.5mm;color:#1f4e79;line-height:1.25}
.gn-sum{background:#eef4fa;border-left:1.3mm solid #1f4e79;padding:1.6mm 2.6mm;margin:0;font-weight:700}
.gn-sec{margin:2.2mm 0 0}
.gn-sec.gn-cont{margin-top:1mm}
.gn-h2{font-size:11.5pt;margin:0 0 1.2mm;color:#1f4e79;display:flex;align-items:center;gap:1.6mm;font-family:"Gowun Batang",serif}
.gn-no{display:inline-block;background:#1f4e79;color:#fff;border-radius:50%;width:5.2mm;height:5.2mm;text-align:center;font-size:8.6pt;line-height:5.2mm;flex:none;font-family:"Gowun Dodum",sans-serif}
.gn-p{margin:0.6mm 0}
.gn-t{border-collapse:collapse;width:100%;margin:0.8mm 0;font-size:8.8pt}
.gn-t th{background:#1f4e79;color:#fff;padding:0.8mm 1.6mm;text-align:left;font-weight:700}
.gn-t td{border-bottom:0.25mm solid #cfd8e3;padding:0.7mm 1.6mm;vertical-align:top}
.gn-t tr:nth-child(odd) td{background:#f7f9fc}
.gn-ex{list-style:none;padding:0;margin:1mm 0;display:grid;grid-template-columns:1fr 1fr;column-gap:4mm}
.gn-ex li{display:flex;gap:1.6mm;padding:0.5mm 0;border-bottom:0.25mm dotted #ccc}
.gn-mk{flex:none;font-weight:700;text-align:center;border-radius:0.8mm;width:4.6mm;height:4.4mm;line-height:4.4mm;font-size:8pt}
.gn-mk.o{background:#e3f4ea;color:#14803c}.gn-mk.x{background:#fde8e8;color:#c62828}
.gn-en{font-family:"Noto Serif KR",serif;font-size:9.1pt}.gn-ko{color:#555;font-size:8.4pt}.gn-nt{color:#1f4e79;font-size:8.4pt}
.gn-box{border-radius:1.6mm;padding:1.2mm 2.6mm;margin:1mm 0}
.gn-box.tip{background:#fff8e1;border:0.3mm solid #f0c94d}.gn-box.warn{background:#fdecea;border:0.3mm solid #ef9a9a}
.gn-bk{font-size:8.6pt}.gn-box ul{margin:0.6mm 0 0;padding-left:4.4mm}
`,
  ensureCss() {
    if (document.getElementById('gm-paper-css')) return;
    const st = document.createElement('style');
    st.id = 'gm-paper-css';
    st.textContent = Banks.PAPER_CSS + this.PAPER_CSS;
    document.head.appendChild(st);
  },
};

/* 중등 문법문제 탭 화면 스타일 (테마 변수만 사용 · 나머지는 변형문제·서술형 탭의 wx-·in- 스타일을 같이 씀) */
(function () {
  const st = document.createElement('style');
  st.textContent = `
.gm-pill { display: inline-block; padding: 1px 8px; border-radius: 10px; background: var(--ok-soft, #E3F2E6); color: #24663A; font-size: 12px; }
.gm-pill.ed { background: var(--warn-soft); color: #A9650B; }
.warn-t { color: #A9650B; }
.gm-grade { display: inline-block; padding: 1px 8px; border-radius: 10px; background: var(--accent-soft, #E8EEF8); color: var(--accent, #1f4e79); font-size: 12px; font-weight: 700; }
.gm-sit { margin: 8px 0; padding: 6px 8px; border: 1px solid var(--line); border-radius: 8px; }
.gm-sith { font-weight: 700; font-size: 13px; margin-bottom: 4px; }
.gm-se { padding: 4px 0 6px; border-top: 1px dashed var(--line); }
.gm-se:first-of-type { border-top: 0; }
.gm-f { display: grid; grid-template-columns: 22px 22px minmax(200px, 1fr) minmax(200px, 1.3fr); gap: 6px; align-items: baseline; padding: 1px 0; }
.gm-ox { font-weight: 700; text-align: center; border-radius: 4px; font-size: 12px; }
.gm-ox.o { background: #e3f4ea; color: #14803c; } .gm-ox.x { background: #fde8e8; color: #c62828; }
.gm-lv { font-size: 12px; color: var(--muted); text-align: center; }
.gm-en { font-family: Georgia, 'Times New Roman', serif; }
.gm-ex { font-size: 12px; }
@media (max-width: 900px) { .gm-f { grid-template-columns: 22px 22px 1fr; } .gm-ex { grid-column: 3; } }
.gm-ntp { margin-top: 12px; }
.gn-view { max-width: 820px; margin-top: 8px; font-size: 14px; line-height: 1.55; }
.gn-view .gn-top { border-bottom: 3px solid #1f4e79; padding-bottom: 6px; margin-bottom: 10px; }
.gn-view .gn-grade { font-size: 12px; } .gn-view .gn-h1 { font-size: 22px; margin: 2px 0 6px; }
.gn-view .gn-sum { border-left-width: 5px; padding: 6px 10px; }
.gn-view .gn-sec { margin-top: 12px; } .gn-view .gn-sec.gn-cont { margin-top: 6px; }
.gn-view .gn-h2 { font-size: 16px; gap: 6px; } .gn-view .gn-no { width: 20px; height: 20px; line-height: 20px; font-size: 12px; }
.gn-view .gn-t { font-size: 13px; } .gn-view .gn-t th, .gn-view .gn-t td { padding: 4px 6px; }
.gn-view .gn-ex { column-gap: 14px; } .gn-view .gn-ex li { gap: 6px; padding: 3px 0; }
.gn-view .gn-mk { width: 18px; height: 18px; line-height: 18px; font-size: 12px; }
.gn-view .gn-en { font-size: 14px; } .gn-view .gn-ko, .gn-view .gn-nt { font-size: 12.5px; }
.gn-view .gn-box { padding: 6px 10px; } .gn-view .gn-bk { font-size: 12.5px; }
.gm-ed { margin-top: 8px; max-width: 900px; }
.gm-ed input[type=text], .gm-ed textarea, .gm-ed select { font-size: 13px; }
.gm-ed textarea { width: 100%; resize: vertical; min-height: 38px; }
.gm-edr { display: grid; grid-template-columns: 54px 1fr; gap: 8px; align-items: start; margin: 6px 0; }
.gm-edr label { font-weight: 700; font-size: 13px; padding-top: 6px; }
.gm-wide { width: 100%; }
.gm-eds { border: 1px solid var(--line-strong); border-radius: 10px; padding: 8px 10px; margin: 10px 0; background: var(--surface); }
.gm-edh { display: flex; gap: 6px; align-items: center; }
.gm-edh .gn-no { display: inline-block; background: #1f4e79; color: #fff; border-radius: 50%; width: 20px; height: 20px; text-align: center; font-size: 12px; line-height: 20px; flex: none; }
.gm-edb { margin: 8px 0 0 26px; }
.gm-edl { font-size: 12px; font-weight: 700; color: var(--muted); margin-bottom: 4px; display: flex; gap: 6px; align-items: center; }
.gm-edrow { display: flex; gap: 6px; align-items: flex-start; margin-bottom: 4px; }
.gm-edrow > textarea { flex: 1; }
.gm-edex select { width: 52px; flex: none; }
.gm-edexf { flex: 1; display: grid; grid-template-columns: 1.4fr 1fr 1fr; gap: 4px; }
@media (max-width: 900px) { .gm-edexf { grid-template-columns: 1fr; } }
.gm-edt { border-collapse: collapse; width: 100%; }
.gm-edt th, .gm-edt td { padding: 2px; }
.gm-edt input { width: 100%; }
.gm-edmore { margin: 8px 0 0 26px; display: flex; gap: 6px; flex-wrap: wrap; }
.gm-x { padding: 2px 7px !important; }
.gm-pk { display: flex; flex-direction: column; gap: 3px; padding: 5px 0; border-bottom: 1px solid var(--line); }
.gm-pkn { display: flex; gap: 4px; align-items: center; margin-left: 22px; font-size: 13px; }
.gm-pkn input { width: 60px; }
.gm-fwarn { display: block; margin-top: 4px; color: #B3261E; font-weight: 600; }
.gm-hrows { margin-top: 6px; display: flex; flex-direction: column; gap: 3px; }
.gm-hrow { display: flex; align-items: center; gap: 6px; padding: 3px 6px; border-radius: 6px; background: var(--ok-soft, #E3F2E6); }
.gm-hrow.full { background: #FCE4E2; color: #B3261E; }
.gm-hname { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gm-hset { font-weight: 600; white-space: nowrap; }
.gm-hbtns { margin-top: 6px; display: flex; gap: 6px; flex-wrap: wrap; }
`;
  document.head.appendChild(st);
})();
