/* =========================================================
   essays.js — 변형 문제 › 서술형 (고등 서술형 대비 문장 + 따라쓰기 노트)
   · 시험 교재(모의고사·교과서·부교재)마다 하위 항목을 만들고, 그 안에 문장(영어 + 한글 해석)을 넣는다
       모의고사: 문항 번호(18~45) → 번호 순으로 자동 정렬
       교과서·부교재: 과·강 → 하위 항목(예: 본문 1, 대화문 — 이름 직접 입력) → 같은 과·강 안에서 ↑↓로 순서
     하위 항목 안의 문장은 ↑↓로 순서를 바꾼다
   · 저장: meta 테이블 (다른 기기와 동기화 · 테이블 추가 없음)
       id 'WR_'+교재id, { kind:'wrset', matId, groups:[
         { id, num, sents:[{ id, en, ko }] }               ← 모의고사
         { id, unitId, name, sents:[{ id, en, ko }] }      ← 교과서·부교재
       ] }
   · 인쇄 (이 탭의 인쇄 창): 위에서 고른 교재 하나(교과서·부교재는 보고 있는 과·강)의 하위 항목을 고름 (안 고르면 열지 않음, 2026-12-15) → 한 부 = 요약(영문 + 한글) → 따라쓰기 노트(한 장에 2문장)
       양면 프린터 사용: 요약이 홀수 쪽이면 빈 면, 노트가 홀수 쪽이면 빈 면 → 다음 부가 늘 새 종이에서 시작
       종이·머리글(학원명·날짜·이름)·인쇄 방식은 표지+양식(Prints.kit)의 것을 그대로 씀
   · 교재 고르기 (2026-12-05, 변형문제·제목+동반의어 탭과 같은 모양)
       모의고사 묶음 → 교과서마다 '교과서 · 교재 이름' 묶음 아래 과별 항목 (Banks.textMats 그대로 — 중등 교과서·단위 없는 교과서는 안 보임) → 부교재 묶음 (예전 그대로, 교재 한 줄)
       과를 고르면 그 교과서가 열리고 그 과 칩이 선택됨 (값 = 교재id.단위id). 저장은 예전처럼 교재 단위 (WR_교재id)
       중등 교과서는 목록·인쇄·추출에서도 뺌 (변형문제 탭과 같음, 저장된 문장은 지우지 않음)
   · 서술형 조건 (2026-12-05, 모의 시험 서술형 영작에 씀 — essaytest.js)
       Claude가 만든 조건 파일(mg77-essay-cond-v1)을 '조건 파일 올리기'로 올림 → meta id 'WC_'+교재id, { kind:'wrcond', matId, conds:{ 문장id: 조건 } } (동기화)
       조건 = { en(만들 때의 문장), easy:{ chunks, rules }, hard:{ chunks, rules, words }, deduct:[{ t, p }], point }
       문장 글자를 고치면 en 이 달라져 그 조건은 무효 (문장 옆 '조건 다시 필요') → 다시 추출해서 만들어 올림
       추출하기의 '조건이 필요한 문장만'(기본 켬) = 조건이 없거나 무효인 문장만 내보냄 → Claude는 새 문장만 작업 (이전 작업 파일 필요 없음: 프로그램이 기억)
       진행 표시 (2026-12-05): 서술형 탭 게이지 · 탭 이름 옆 '조건 −N' · 변형문제 탭 '모의 시험' 옆 칩 · 모의 시험 창 서술형 칸
       조건 파일 올리기: 새로 추가 / 다시 만든 것 / 바꾼 것 / 건너뜀을 보여 주고 확인을 받은 뒤 저장. 지운 문장의 조건은 그때 함께 정리
       Claude 창에서 할 말: "서술형에서 추출한 파일이야. 조건 파일 만들어줘." (스킬 essay-condition)
   ========================================================= */
const Essays = {
  matId: '',              // 지금 보고 있는 교재
  unitOf: {},             // 교재별로 보고 있던 과·강 (교재 id → 단위 id | '__gone')
  sel: new Set(),         // 인쇄 창에서 고른 하위 항목 id (앱을 켜 둔 동안 기억)
  pr: { date: '' },      // 학생 이름 칸은 종이에 빈 줄로 나옴 (학생이 직접 씀)
  set: null,              // { gap(줄 간격 mm), duplex(양면 프린터) } — 이 기기에 저장
  LS: 'mg77_wr_settings2',   // 줄 간격 기본값을 10 → 8mm로 바꾸면서 새 키 (예전 저장값 10mm가 남지 않게)
  _tok: 0,
  _cache: null,           // 쪽 나누기 결과 { key, sum:[본문 HTML], note:[본문 HTML] }

  /* ---------- 저장 ---------- */
  rid(matId) { return 'WR_' + matId; },
  rec(matId) { const r = Store.get('meta', this.rid(matId)); return r && r.kind === 'wrset' ? r : null; },
  groupsOf(matId) { const r = this.rec(matId); return (r && Array.isArray(r.groups)) ? r.groups : []; },
  nSents(groups) { return groups.reduce((n, g) => n + (g.sents || []).length, 0); },
  // 탭 옆 숫자: 서술형 문장이 등록된 교재 수
  count() { return Store.where('meta', r => r.kind === 'wrset' && this.okMat(NP.mat(r.matId)) && this.nSents(r.groups || []) > 0).length; },
  /* ---------- 서술형 조건 (모의 시험 서술형 영작용) ---------- */
  COND_FORMAT: 'mg77-essay-cond-v1',
  cid(matId) { return 'WC_' + matId; },
  conds(matId) { const r = Store.get('meta', this.cid(matId)); return r && r.kind === 'wrcond' && r.conds ? r.conds : {}; },
  // 지금 문장 글자와 같을 때만 유효
  condOf(matId, sid, en) { const c = this.conds(matId)[sid]; return c && c.en === en ? c : null; },
  condState(matId, s) { const c = this.conds(matId)[s.id]; return !c ? 'none' : (c.en === s.en ? 'ok' : 'stale'); },
  okChunks(v) { return !!v && Array.isArray(v.chunks) && v.chunks.length > 0 && v.chunks.every(x => typeof x === 'string' && x.trim()) && (!v.rules || (Array.isArray(v.rules) && v.rules.every(x => typeof x === 'string'))); },
  CMD: '서술형에서 추출한 파일이야. 조건 파일 만들어줘.',
  // 조건 진행 상황 { total, ok, stale(문장을 고쳐 다시 필요), none(새 문장) } — matId 없으면 이 탭의 모든 교재
  condStats(matId) {
    const st = { total: 0, ok: 0, stale: 0, none: 0 };
    (matId ? [NP.mat(matId)] : this.mats()).forEach(m => {
      if (!m) return;
      this.groupsOf(m.id).forEach(g => (g.sents || []).forEach(s => { if (!s.en || !s.ko) return; st.total++; st[this.condState(m.id, s)]++; }));
    });
    return st;
  },
  gaugeHtml(st) {
    const pct = st.total ? Math.round(st.ok * 100 / st.total) : 0;
    return `<span class="wx-gauge${st.ok === st.total ? ' done' : ''}" title="${st.ok}/${st.total}"><i style="width:${pct}%"></i></span>`;
  },
  // 서술형 탭 맨 위: 조건 진행 게이지 (+ 남은 문장 추출하기)
  condPanelHtml() {
    const st = this.condStats();
    if (!st.total) return '';
    const left = st.none + st.stale;
    return `<div class="wx-cp${left ? '' : ' done'}"><b>서술형 조건</b>${this.gaugeHtml(st)}<span class="wx-cpn"><b>${st.ok}</b> / ${st.total}문장</span>
      ${left ? `<span class="wx-cleft">남은 ${left}문장 (새 문장 ${st.none}${st.stale ? ` · 고친 문장 ${st.stale}` : ''})</span><span style="flex:1"></span>
        <button type="button" class="btn sm wx-condbtn" data-wa="extneed" title="조건이 필요한 문장만 골라서 추출합니다">남은 문장 추출하기</button>`
        : '<span class="wx-cdone">모두 완료 ✓ — 모의 시험 영작이 모두 정식 조건으로 나가요</span>'}</div>`;
  },
  // 변형문제 탭 '모의 시험' 옆 칩 (누르면 서술형 탭)
  condChipHtml() {
    const st = this.condStats();
    if (!st.total) return '';
    const left = st.none + st.stale;
    return `<button class="btn bk-cond${left ? ' todo' : ' ok'}" data-bka="condgo" title="서술형 탭 문장 중 영작 조건이 만들어진 문장 수${left ? ` — 남은 ${left}문장은 서술형 탭에서 추출해 Claude로 조건을 만드세요` : ''}">${this.gaugeHtml(st)}서술형 조건 ${st.ok}/${st.total}${left ? '' : ' ✓'}</button>`;
  },
  // 조건 파일 올리기: 내용을 나눠 보여 주고 확인을 받은 뒤 저장 (지운 문장의 조건은 함께 정리)
  async uploadCond(files) {
    const where = new Map();      // 문장 id → { matId, en }
    Store.where('meta', r => r.kind === 'wrset').forEach(r => (r.groups || []).forEach(g => (g.sents || []).forEach(s => where.set(s.id, { matId: r.matId, en: s.en }))));
    const put = new Map(), bad = [], seen = new Set();
    const n = { add: 0, redo: 0, over: 0, same: 0, changed: 0, unknown: 0, broken: 0 };
    for (const f of files) {
      let d = null;
      try { d = JSON.parse(await f.text()); } catch (e) { d = null; }
      if (!d || d.format !== this.COND_FORMAT || !Array.isArray(d.items)) { bad.push(f.name); continue; }
      d.items.forEach(it => {
        if (!it || typeof it.id !== 'string' || typeof it.en !== 'string' || !this.okChunks(it.easy) || (it.hard && !this.okChunks(it.hard))) { n.broken++; return; }
        if (seen.has(it.id)) return;
        seen.add(it.id);
        const w = where.get(it.id);
        if (!w) { n.unknown++; return; }
        if (w.en !== it.en) { n.changed++; return; }
        const old = this.conds(w.matId)[it.id];
        const deduct = (Array.isArray(it.deduct) ? it.deduct : []).filter(x => x && (typeof x === 'string' || typeof x.t === 'string'))
          .map(x => typeof x === 'string' ? x : { t: x.t, p: +x.p || 0 });
        const rec = { en: it.en, easy: { chunks: it.easy.chunks, rules: it.easy.rules || [] },
          hard: it.hard ? { chunks: it.hard.chunks, rules: it.hard.rules || [], words: +it.hard.words || 0 } : null,
          deduct, point: typeof it.point === 'string' ? it.point : '' };
        const key = (c) => JSON.stringify([c.easy, c.hard, c.deduct, c.point]);
        if (!old) n.add++;
        else if (old.en !== it.en) n.redo++;
        else if (key(old) === key(rec)) { n.same++; return; }
        else n.over++;
        if (!put.has(w.matId)) put.set(w.matId, {});
        put.get(w.matId)[it.id] = Object.assign(rec, { at: new Date().toISOString() });
      });
    }
    const skip = [];
    if (n.same) skip.push(`이미 같은 조건 ${n.same}`);
    if (n.changed) skip.push(`그 사이 문장을 고침 ${n.changed} (다시 추출해서 만드세요)`);
    if (n.unknown) skip.push(`지금 없는 문장 ${n.unknown}`);
    if (n.broken) skip.push(`형식 오류 ${n.broken}`);
    if (bad.length) skip.push(`조건 파일이 아님: ${bad.join(', ')}`);
    const total = n.add + n.redo + n.over;
    if (!total) { toast(`저장할 조건이 없어요${skip.length ? ' — ' + skip.join(' · ') : ''}`); return; }
    const before = this.condStats();
    const lines = [`조건 파일에서 ${total}문장을 저장할까요?`, ''];
    if (n.add) lines.push(`· 새로 추가: ${n.add}문장`);
    if (n.redo) lines.push(`· 고친 문장 다시 만든 것: ${n.redo}문장`);
    if (n.over) lines.push(`· 이미 있던 조건을 새것으로 바꿈: ${n.over}문장`);
    if (skip.length) lines.push(`· 건너뜀: ${skip.join(' · ')}`);
    lines.push('', `저장하면 조건 완료 ${before.ok} → ${Math.min(before.total, before.ok + n.add + n.redo)} / ${before.total}문장`);
    if (!await confirmDlg(lines.join('\n'), '저장')) return;
    // 교재마다: 지금 있는 문장의 조건만 남기고 (지운 문장 정리) 새것을 덮어씀
    const live = (matId) => { const ids = new Set(); this.groupsOf(matId).forEach(g => (g.sents || []).forEach(s => ids.add(s.id))); return ids; };
    put.forEach((add, matId) => {
      const ids = live(matId), conds = {};
      Object.entries(this.conds(matId)).forEach(([k, v]) => { if (ids.has(k)) conds[k] = v; });
      Object.assign(conds, add);
      Store.put('meta', { id: this.cid(matId), kind: 'wrcond', matId, conds, updatedAt: new Date().toISOString() });
    });
    const after = this.condStats();
    toast(`조건 ${total}문장 저장 · 조건 완료 ${after.ok}/${after.total}${after.ok === after.total ? ' ✓' : ` · 남은 ${after.total - after.ok}`}`);
    App.render();
  },
  // 이 탭에서 쓰는 교재: 시험 교재 전체에서 중등 교과서만 뺌 (변형문제 탭과 같은 규칙 Banks.isMidText · 부교재는 그대로)
  okMat(m) { return !!m && !(m.type === 'text' && Banks.isMidText(m)); },
  mats() { return NP.sortMats(NP.examMats()).filter(m => this.okMat(m)); },
  // 교과서·부교재에서 지금 보고 있는 과·강 (없거나 지워졌으면: 문장이 있는 첫 과 → 첫 과 → 지운 단위 항목)
  curUnit(m) {
    const groups = this.groupsOf(m.id), units = m.units || [], ids = units.map(u => u.id);
    const gone = groups.filter(g => !ids.includes(g.unitId));
    let cur = this.unitOf[m.id];
    if (!(cur === '__gone' ? gone.length : ids.includes(cur))) cur = (units.find(u => groups.some(g => g.unitId === u.id)) || units[0] || {}).id || (gone.length ? '__gone' : '');
    return cur;
  },
  // 사본을 고쳐서 저장 (하위 항목이 하나도 없으면 기록을 지움)
  edit(matId, fn) {
    const groups = JSON.parse(JSON.stringify(this.groupsOf(matId)));
    if (fn(groups) === false) return false;
    if (groups.length) Store.put('meta', { id: this.rid(matId), kind: 'wrset', matId, groups, updatedAt: new Date().toISOString() });
    else Store.del('meta', this.rid(matId));
    App.render();
    return true;
  },

  /* ---------- 하위 항목 순서 · 이름 ---------- */
  isMock(m) { return m && m.type === 'mock'; },
  // 화면·인쇄 순서: 모의고사는 번호 순, 교과서·부교재는 과·강 순서 → 그 안에서 저장된 순서 → (지운 과·강의 항목은 맨 뒤)
  ordered(m, groups) {
    if (this.isMock(m)) return groups.slice().sort((a, b) => a.num - b.num);
    const ids = (m.units || []).map(u => u.id);
    return (m.units || []).reduce((a, u) => a.concat(groups.filter(g => g.unitId === u.id)), [])
      .concat(groups.filter(g => !ids.includes(g.unitId)));
  },
  unitLabel(m, g) { return (m.units || []).some(u => u.id === g.unitId) ? NP.unitName(m, g.unitId) : '(삭제된 단위)'; },
  // 요약·노트에 쓰는 이름: 18번 / 4과 · 본문 1
  gLabel(m, g) { return this.isMock(m) ? `${g.num}번` : `${this.unitLabel(m, g)} · ${g.name}`; },

  /* =========================================================
     화면 (서술형 탭)
     ========================================================= */
  render(main) {
    const mats = this.mats();
    if (this.matId && !this.okMat(NP.mat(this.matId))) this.matId = '';
    const m = this.matId ? NP.mat(this.matId) : null;
    const opt = (x) => { const n = this.nSents(this.groupsOf(x.id)); return `<option value="${x.id}" ${m && m.id === x.id ? 'selected' : ''}>${esc(NP.matName(x))}${n ? ` (${n}문장)` : ''}</option>`; };
    // 교과서: 변형문제 탭과 같은 '교과서 · 교재 이름' 묶음 → 과별 항목 (값 = 교재id.단위id)
    const cu = m && m.type === 'text' ? this.curUnit(m) : '';
    const uopt = (t, u) => { const n = this.nSents(this.groupsOf(t.id).filter(g => g.unitId === u.id)); return `<option value="${t.id}${Banks.GSEP}${u.id}" ${m && m.id === t.id && cu === u.id ? 'selected' : ''}>${esc(Banks.gName(Banks.textGrp(t, u)))}${n ? ` (${n}문장)` : ''}</option>`; };
    const mocks = mats.filter(x => x.type === 'mock'), subs = mats.filter(x => x.type === 'sub');
    let h = stickOpen() + Variants.headHtml() + Variants.tabsHtml();
    h += `<div class="toolbar"><select data-wrmat style="min-width:280px"><option value="">교재를 고르세요</option>${mocks.length ? `<optgroup label="${MAT_TYPE.mock}">${mocks.map(opt).join('')}</optgroup>` : ''}${Banks.textMats().map(t => `<optgroup label="${MAT_TYPE.text} · ${esc(t.name)}">${t.units.map(u => uopt(t, u)).join('')}</optgroup>`).join('')}${subs.length ? `<optgroup label="${MAT_TYPE.sub}">${subs.map(opt).join('')}</optgroup>` : ''}</select>
      <span style="flex:1"></span>
      <span class="small wx-srvok" title="서술형 문장·조건은 서버에 저장되어 다른 기기에도 자동으로 같아집니다 (변형 문제 자료와는 따로 저장)">✓ 서버 동기화됨</span><button class="btn" data-wa="extract" title="문장(교재·번호·문장·해석)을 JSON 파일로 내려받아 Claude로 서술형 조건을 만들 때 씁니다">추출하기</button><button class="btn wx-condbtn" data-wa="condup" title="Claude가 만든 서술형 조건 파일(.json)을 올립니다 — 모의 시험 서술형 영작에 씀">파일 올리기</button><button class="btn primary" data-wa="print">인쇄</button>
      <input type="file" data-wrcfile accept=".json,application/json" multiple hidden></div>${stickClose()}${this.condPanelHtml()}`;
    if (!m) h += this.overviewHtml(mats);
    else h += this.matHtml(m);
    main.innerHTML = h;
    main.onclick = (e) => this.onClick(e, main);
    main.onchange = (e) => {
      if (e.target.matches('[data-wrcfile]')) { const fs = [...(e.target.files || [])]; e.target.value = ''; if (fs.length) this.uploadCond(fs); return; }
      if (e.target.matches('[data-wrmat]')) {
        const v = e.target.value, i = v.indexOf(Banks.GSEP);   // 교과서 과: 교재id.단위id → 그 교재 + 그 과 칩
        if (i < 0) this.matId = v;
        else { this.matId = v.slice(0, i); this.unitOf[this.matId] = v.slice(i + 1); }
        App.render();
      }
    };
    main.oninput = null;
    main.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.isComposing && e.target.matches('[data-wrnum]')) { e.preventDefault(); this.addNum(main); }
    };
  },

  // 교재를 고르기 전: 문장이 있는 교재 목록
  overviewHtml(mats) {
    if (!mats.length) return '<div class="panel"><div class="empty">등록된 시험 교재가 없습니다.</div></div>';
    const list = mats.filter(m => this.groupsOf(m.id).length);
    if (!list.length) return '<div class="panel"><div class="empty">위에서 교재를 고른 뒤 문항(모의고사) 또는 과·강의 하위 항목(교과서·부교재)을 추가하고 문장을 넣으세요.</div></div>';
    return `<div class="tbl-wrap"><table class="tbl compact"><thead><tr><th>종류</th><th>이름</th><th class="num">항목</th><th class="num">문장</th><th>서술형 조건</th><th>최근 변경</th></tr></thead><tbody>${list.map(m => {
      const gs = this.groupsOf(m.id), up = String((this.rec(m.id) || {}).updatedAt || '').slice(0, 10), cs = this.condStats(m.id);
      return `<tr class="click" data-wrgo="${m.id}"><td class="nowrap"><span class="np-tag ${m.type}">${MAT_TYPE[m.type]}</span></td><td class="nowrap"><b>${esc(NP.matName(m))}</b></td>
        <td class="num">${gs.length}</td><td class="num">${this.nSents(gs)}</td><td class="nowrap">${cs.total ? `${this.gaugeHtml(cs)} <span class="small${cs.ok < cs.total ? ' wx-cwarn' : ''}">${cs.ok}/${cs.total}</span>` : ''}</td><td class="nowrap">${esc(up)}</td></tr>`;
    }).join('')}</tbody></table></div>`;
  },

  matHtml(m) {
    const groups = this.groupsOf(m.id);
    let h = `<div class="panel"><div class="wx-bar"><span class="np-tag ${m.type}">${MAT_TYPE[m.type]}</span><b class="wx-mname">${esc(NP.matName(m))}</b>
      <span class="small soft">${groups.length}개 항목 · ${this.nSents(groups)}문장</span>${(() => { const cs = this.condStats(m.id); return cs.total ? `<span class="small">${this.gaugeHtml(cs)} 조건 ${cs.ok}/${cs.total}</span>` : ''; })()}<span style="flex:1"></span>`;
    if (this.isMock(m)) {
      h += `<input type="number" data-wrnum min="${NP.MOCK_MIN}" max="${NP.MOCK_MAX}" placeholder="번호" style="width:84px"><button class="btn sm primary" data-wa="addnum" title="없는 번호는 새로 만들고, 있는 번호는 그 번호에 문장을 이어서 추가합니다">+ 문장</button></div>`;
      const gs = this.ordered(m, groups);
      h += gs.length ? gs.map((g, i) => this.grpHtml(m, g, i, gs.length)).join('')
        : `<div class="empty">문항이 없습니다. 번호(${NP.MOCK_MIN}~${NP.MOCK_MAX})를 넣고 “+ 문장”을 누르세요. 같은 번호를 다시 넣으면 그 번호에 문장이 이어서 추가됩니다.</div>`;
      return h + '</div>';
    }
    // 교과서·부교재: 과·강 고르기 → 하위 항목
    const units = m.units || [], ids = units.map(u => u.id);
    const gone = groups.filter(g => !ids.includes(g.unitId));
    const cur = this.curUnit(m);
    this.unitOf[m.id] = cur;
    const unitWord = m.type === 'sub' ? '강' : '과';
    h += `</div><div class="np-chips wx-units">${units.map(u => {
      const n = this.nSents(groups.filter(g => g.unitId === u.id));
      return `<button type="button" class="np-c ${cur === u.id ? 'on' : ''}" data-wrunit="${u.id}">${esc(u.name)}${n ? `<small class="wx-cnt">${n}</small>` : ''}</button>`;
    }).join('')}${gone.length ? `<button type="button" class="np-c ${cur === '__gone' ? 'on' : ''}" data-wrunit="__gone">(삭제된 단위)<small class="wx-cnt">${this.nSents(gone)}</small></button>` : ''}</div>`;
    if (!units.length && !gone.length) return h + `<div class="empty">이 교재에 ${unitWord}가 없습니다. 시험 교재 탭에서 단위를 먼저 추가하세요.</div></div>`;
    const gs = cur === '__gone' ? gone : groups.filter(g => g.unitId === cur);
    if (cur !== '__gone') h += `<div class="wx-bar" style="margin-top:8px"><b>${esc(NP.unitName(m, cur))}</b><span class="small soft">${gs.length}개 항목</span><span style="flex:1"></span>
      <button class="btn sm primary" data-wa="gadd">+ 하위 항목</button></div>`;
    else h += '<div class="hint" style="margin-top:8px">교재에서 지운 과·강에 있던 항목입니다. 필요 없으면 삭제하세요.</div>';
    h += gs.length ? gs.map((g, i) => this.grpHtml(m, g, i, gs.length)).join('')
      : '<div class="empty">하위 항목이 없습니다. “+ 하위 항목”으로 본문 1, 본문 2 … 를 만드세요.</div>';
    return h + '</div>';
  },

  grpHtml(m, g, i, n) {
    const ss = g.sents || [], mock = this.isMock(m);
    return `<div class="wx-grp" data-g="${g.id}"><div class="wx-gh"><b class="wx-gl">${esc(mock ? g.num + '번' : g.name)}</b><span class="small soft">${ss.length}문장</span>
      ${mock ? '' : `<button type="button" class="icon-btn" data-wa="gup" title="위로" ${i ? '' : 'disabled'}>↑</button><button type="button" class="icon-btn" data-wa="gdn" title="아래로" ${i < n - 1 ? '' : 'disabled'}>↓</button>
        <button type="button" class="btn sm ghost" data-wa="gren">이름 수정</button>`}
      <span style="flex:1"></span><button type="button" class="btn sm" data-wa="sadd">+ 문장</button><button type="button" class="btn sm ghost danger" data-wa="gdel">항목 삭제</button></div>
      ${ss.length ? `<ol class="wx-sl">${ss.map((s, j) => `<li class="wx-s" data-s="${s.id}"><span class="wx-sn">${j + 1}</span>
        <div class="wx-st" data-wa="sedit" title="눌러서 수정"><div class="wx-en">${esc(s.en)}</div><div class="wx-ko">${esc(s.ko)}</div>${this.condBadge(m.id, s)}</div>
        <div class="wx-sa"><button type="button" class="icon-btn" data-wa="sup" title="위로" ${j ? '' : 'disabled'}>↑</button><button type="button" class="icon-btn" data-wa="sdn" title="아래로" ${j < ss.length - 1 ? '' : 'disabled'}>↓</button>
        <button type="button" class="icon-btn" data-wa="sdel" title="삭제">✕</button></div></li>`).join('')}</ol>`
        : '<div class="small muted" style="margin-top:6px">문장이 없습니다. “+ 문장”으로 추가하세요.</div>'}</div>`;
  },

  condBadge(matId, s) {
    const st = this.condState(matId, s);
    return st === 'ok' ? '<span class="wx-cond ok">서술형 조건 ✓</span>' : st === 'stale' ? '<span class="wx-cond stale">조건 다시 필요 (문장을 고침)</span>' : '<span class="wx-cond">조건 없음</span>';
  },
  onClick(e, main) {
    if (Variants.commonClick(e, main)) return;
    const go = e.target.closest('tr[data-wrgo]');
    if (go) { this.matId = go.dataset.wrgo; App.render(true); return; }
    const u = e.target.closest('[data-wrunit]');
    if (u) { this.unitOf[this.matId] = u.dataset.wrunit; App.render(); return; }
    const b = e.target.closest('[data-wa]');
    if (!b || b.disabled) return;
    const a = b.dataset.wa, m = NP.mat(this.matId);
    if (a === 'print') {   // 인쇄 = 위에서 고른 교재 하나 (교과서·부교재는 보고 있는 과·강) (2026-12-15)
      if (!m || !this.okMat(m)) { toast('먼저 위에서 인쇄할 교재를 고르세요.'); $('[data-wrmat]', main).focus(); return; }
      this.openPrint(); return;
    }
    if (a === 'extract') { this.openExtract(); return; }
    if (a === 'extneed') { this.openExtract(true); return; }
    if (a === 'condup') { const fi = $('[data-wrcfile]', main); if (fi) fi.click(); return; }
    if (!m) return;
    if (a === 'addnum') { this.addNum(main); return; }
    if (a === 'gadd') { this.addGroup(m); return; }
    const gEl = b.closest('[data-g]'), gid = gEl && gEl.dataset.g;
    const sEl = b.closest('[data-s]'), sid = sEl && sEl.dataset.s;
    if (!gid) return;
    if (a === 'sadd') { this.openSent(m.id, gid, null); return; }
    if (a === 'sedit') { this.openSent(m.id, gid, sid); return; }
    if (a === 'gren') { this.renameGroup(m, gid); return; }
    if (a === 'gdel') { this.delGroup(m, gid); return; }
    if (a === 'gup' || a === 'gdn') {
      this.edit(m.id, (gs) => {
        const g = gs.find(x => x.id === gid); if (!g) return false;
        const ids = (m.units || []).map(x => x.id);
        const same = gs.filter(x => ids.includes(g.unitId) ? x.unitId === g.unitId : !ids.includes(x.unitId));
        const i = same.indexOf(g), j = i + (a === 'gup' ? -1 : 1);
        if (j < 0 || j >= same.length) return false;
        const p = gs.indexOf(g), q = gs.indexOf(same[j]);
        [gs[p], gs[q]] = [gs[q], gs[p]];
      });
      return;
    }
    if (a === 'sup' || a === 'sdn' || a === 'sdel') {
      if (a === 'sdel') {
        const s = ((this.groupsOf(m.id).find(x => x.id === gid) || {}).sents || []).find(x => x.id === sid);
        if (!s) return;
        confirmDlg(`이 문장을 삭제할까요?\n\n${s.en}`, '삭제', true).then(ok => {
          if (ok) this.edit(m.id, (gs) => { const g = gs.find(x => x.id === gid); if (!g) return false; g.sents = g.sents.filter(x => x.id !== sid); });
        });
        return;
      }
      this.edit(m.id, (gs) => {
        const g = gs.find(x => x.id === gid); if (!g) return false;
        const i = g.sents.findIndex(x => x.id === sid), j = i + (a === 'sup' ? -1 : 1);
        if (i < 0 || j < 0 || j >= g.sents.length) return false;
        [g.sents[i], g.sents[j]] = [g.sents[j], g.sents[i]];
      });
    }
  },

  // 모의고사: 번호에 문장 추가 (없는 번호면 새로 만들고, 있는 번호면 그 번호의 맨 아래에 이어서)
  addNum(main) {
    const m = NP.mat(this.matId); if (!m) return;
    const inp = $('[data-wrnum]', main);
    const v = String(inp.value || '').trim(), n = +v;
    if (!/^\d+$/.test(v) || n < NP.MOCK_MIN || n > NP.MOCK_MAX) { toast(`번호는 ${NP.MOCK_MIN}~${NP.MOCK_MAX} 사이로 넣으세요`); inp.focus(); return; }
    const ex = this.groupsOf(m.id).find(g => +g.num === n);
    inp.value = '';
    if (ex) { this.openSent(m.id, ex.id, null); return; }
    this.openSent(m.id, null, null, { num: n });          // 번호는 문장을 저장할 때 만든다
  },

  // 교과서·부교재 하위 항목 추가 (기본 이름: 본문 (그 과의 마지막 번호 + 1)). 이미 있는 이름이면 그 항목에 문장을 이어서 추가
  //   교과서: 그 과의 변형문제·제목+동반의어를 이 PC에 올려 두었으면 본문 번호(1~N)를 가져와 칩으로 보여 줌 (2026-12-05)
  //           → 칩을 누르면 '본문 N' 으로 바로 추가 · 올린 파일이 없으면 예전처럼 직접 입력만
  async addGroup(m) {
    const unitId = this.unitOf[m.id];
    if (!unitId || unitId === '__gone') return;
    const same = this.groupsOf(m.id).filter(g => g.unitId === unitId);
    const max = same.reduce((x, g) => { const r = String(g.name || '').match(/(\d+)\s*$/); return r ? Math.max(x, +r[1]) : x; }, 0);
    const have = new Set(same.map(g => g.name));
    const chips = (await this.bodyNums(m, unitId)).map(n => ({ name: `본문 ${n}`, used: have.has(`본문 ${n}`) }));
    const first = chips.find(c => !c.used);
    const name = await this.nameDlg(`하위 항목 추가 — ${NP.unitName(m, unitId)}`, first ? first.name : `본문 ${max + 1}`, null, chips);
    if (!name) return;
    const ex = this.groupsOf(m.id).find(g => g.unitId === unitId && g.name === name);
    if (ex) { this.openSent(m.id, ex.id, null); return; }
    this.openSent(m.id, null, null, { unitId, name });    // 하위 항목은 문장을 저장할 때 만든다
  },
  async renameGroup(m, gid) {
    const gs0 = this.groupsOf(m.id), g = gs0.find(x => x.id === gid); if (!g) return;
    const name = await this.nameDlg('하위 항목 이름 수정', g.name, gs0.filter(x => x.id !== gid && x.unitId === g.unitId).map(x => x.name));
    if (!name || name === g.name) return;
    this.edit(m.id, (gs) => { const x = gs.find(y => y.id === gid); if (!x) return false; x.name = name; });
  },
  async delGroup(m, gid) {
    const g = this.groupsOf(m.id).find(x => x.id === gid); if (!g) return;
    const n = (g.sents || []).length;
    if (n && !await confirmDlg(`“${this.gLabel(m, g)}” 항목과 문장 ${n}개를 삭제할까요?`, '삭제', true)) return;
    this.sel.delete(gid);
    this.edit(m.id, (gs) => { const i = gs.findIndex(x => x.id === gid); if (i < 0) return false; gs.splice(i, 1); });
  },
  // 교과서 과의 본문 번호 → [1, 2, …] (이 PC에 올린 변형문제 은행·삽입·순서 + 제목+동반의어에서, 없으면 [])
  async bodyNums(m, unitId) {
    if (!m || m.type !== 'text' || typeof Banks === 'undefined') return [];
    const unit = (m.units || []).find(u => u.id === unitId); if (!unit) return [];
    try { await Banks.load(); } catch (e) { return []; }
    const g = Banks.textGrp(m, unit), ns = new Set();
    try {
      Banks.allItems(g).forEach(x => ns.add(String(x.num)));
      if (typeof Notes !== 'undefined') Notes.passages(g.id).forEach(p => ns.add(String(p.num)));
    } catch (e) { /* 못 읽으면 직접 입력만 */ }
    return [...ns].filter(n => /^\d+$/.test(n)).map(Number).sort((a, b) => a - b);
  },
  // 이름 입력 창 → 이름 (취소면 null). taken: 같은 과·강에 이미 있는 이름
  //   chips: [{ name, used }] — 있으면 입력 칸 위에 칩으로 보여 주고, 누르면 그 이름으로 바로 확인 (used = 이미 있는 항목 → 흐리게, 누르면 그 항목에 이어서 추가)
  nameDlg(title, val, taken, chips) {
    return new Promise(res => {
      let done = false;
      const cs = chips || [];
      Modal.open({
        title, size: 'sm',
        body: `${cs.length ? `<div class="hint" style="margin-bottom:6px">이 과에 올린 변형문제·제목+동반의어의 본문이에요. 누르면 바로 추가돼요.</div>
          <div class="np-chips" style="margin-bottom:10px">${cs.map(c => `<button type="button" class="np-c sm" data-wnc="${esc(c.name)}"${c.used ? ' style="opacity:.45" title="이미 있는 항목 — 누르면 이어서 문장을 추가해요"' : ''}>${esc(c.name)}</button>`).join('')}</div>
          <div class="hint" style="margin-bottom:4px">목록에 없는 항목(대화문 등)은 직접 입력하세요.</div>` : ''}<input type="text" data-wnm value="${esc(val)}" maxlength="30" style="width:100%" autocomplete="off">
          <div class="hint" style="margin-top:6px">예: 본문 1, 대화문, Special Lesson</div>`,
        onMount: (b, md) => {
          const i = $('[data-wnm]', b);
          b.addEventListener('click', (e) => {
            const c = e.target.closest('[data-wnc]'); if (!c) return;
            if ((taken || []).includes(c.dataset.wnc)) { toast('같은 이름의 항목이 이미 있습니다'); return; }
            done = true; res(c.dataset.wnc); md.close();
          });
          setTimeout(() => i.select(), 40);
          i.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); $('[data-primary]', md.foot).click(); } });
        },
        onClose: () => { if (!done) res(null); },
        buttons: [{ text: '취소' }, { text: '확인', cls: 'primary', primary: true, onClick: (md) => {
          const v = stripZws($('[data-wnm]', md.body).value).replace(/\s+/g, ' ').trim();
          if (!v) { toast('이름을 입력하세요'); return false; }
          if ((taken || []).includes(v)) { toast('같은 이름의 항목이 이미 있습니다'); return false; }
          done = true; res(v);
        } }],
      });
    });
  },

  // 문장 추가·수정 창. 추가는 “저장 후 다음 문장”으로 이어서 넣을 수 있음
  // newG: 아직 없는 번호·하위 항목 ({ num } 또는 { unitId, name }) → 저장 버튼을 눌러 문장이 저장될 때 함께 만든다
  //       (창을 닫거나 바깥을 누르면 아무것도 저장되지 않음)
  openSent(matId, gid, sid, newG) {
    const m = NP.mat(matId);
    const g0 = newG ? Object.assign({ sents: [] }, newG) : this.groupsOf(matId).find(x => x.id === gid);
    if (!m || !g0) return;
    const s0 = sid ? (g0.sents || []).find(x => x.id === sid) : null;
    if (sid && !s0) return;
    const head = `${NP.shortName(m)} · ${this.gLabel(m, g0)}`;
    const body = `<div class="form">
        <label class="top req">영어 문장</label><textarea data-wen rows="3" placeholder="예: The more you practice, the better you become.">${esc(s0 ? s0.en : '')}</textarea>
        <label class="top req">한글 해석</label><textarea data-wko rows="3" placeholder="예: 연습을 많이 할수록 더 잘하게 된다.">${esc(s0 ? s0.ko : '')}</textarea>
      </div><div class="hint" style="margin-top:8px" data-whint>영어 칸에서 Enter → 한글 칸으로 · 두 칸을 모두 채우고 저장 버튼을 눌러야 저장됩니다</div>`;
    const norm = (v) => stripZws(v || '').replace(/\s+/g, ' ').trim();
    // 저장 → true / 실패 → false
    const save = (md) => {
      const en = norm($('[data-wen]', md.body).value), ko = norm($('[data-wko]', md.body).value);
      if (!en) { toast('영어 문장을 입력하세요'); $('[data-wen]', md.body).focus(); return false; }
      if (!ko) { toast('한글 해석을 입력하세요'); $('[data-wko]', md.body).focus(); return false; }
      let ok = true;
      this.edit(matId, (gs) => {
        let g = gid ? gs.find(x => x.id === gid) : null;
        if (!g && !gid && newG) {
          // 그사이 다른 기기에서 같은 번호·항목이 생겼으면 거기에 넣는다
          g = gs.find(x => newG.num != null ? +x.num === +newG.num : (x.unitId === newG.unitId && x.name === newG.name));
          if (!g) { g = Object.assign({ id: uid('WG') }, newG, { sents: [] }); gs.push(g); }
          gid = g.id;                                      // “저장 후 다음 문장”은 같은 항목에 이어서
        }
        if (!g) { ok = false; return false; }
        g.sents = g.sents || [];
        if (s0) { const s = g.sents.find(x => x.id === s0.id); if (!s) { ok = false; return false; } s.en = en; s.ko = ko; }
        else g.sents.push({ id: uid('WS'), en, ko });
      });
      if (!ok) { toast('이 항목이 지워져 저장하지 못했습니다'); return true; }
      return true;
    };
    let added = 0;
    const saveNext = (md) => {
      if (!save(md)) return false;
      added++;
      $('[data-wen]', md.body).value = ''; $('[data-wko]', md.body).value = '';
      $('[data-wen]', md.body).focus();
      $('.mg-modal-head h3', md.el).textContent = `문장 추가 — ${head} (${added}개 저장함)`;
      return false;
    };
    Modal.open({
      title: `${s0 ? '문장 수정' : '문장 추가'} — ${head}`, size: 'md', body,
      onMount: (b, md) => {
        b.addEventListener('keydown', (e) => {
          if (e.key !== 'Enter' || e.isComposing || e.shiftKey) return;
          if (e.target.matches('[data-wen]')) { e.preventDefault(); $('[data-wko]', b).focus(); }
          else if (e.target.matches('[data-wko]')) e.preventDefault();      // 저장은 버튼으로만
        });
      },
      buttons: s0 ? [
        { text: '삭제', cls: 'danger', left: true, onClick: async () => {
          if (!await confirmDlg('이 문장을 삭제할까요?', '삭제', true)) return false;
          this.edit(matId, (gs) => { const g = gs.find(x => x.id === gid); if (!g) return false; g.sents = (g.sents || []).filter(x => x.id !== s0.id); });
        } },
        { text: '취소' },
        { text: '저장', cls: 'primary', primary: true, onClick: (md) => save(md) },
      ] : [
        { text: '닫기' },
        { text: '저장 후 다음 문장', onClick: (md) => saveNext(md) },
        { text: '저장', cls: 'primary', primary: true, onClick: (md) => save(md) },
      ],
    });
  },

  /* =========================================================
     인쇄 창
     ========================================================= */
  loadSet() {
    if (this.set) return;
    this.set = { gap: 8, duplex: true };
    let s = null;
    try { s = JSON.parse(localStorage.getItem(this.LS) || 'null'); } catch (e) { s = null; }
    if (s) {
      if (typeof s.gap === 'number' && s.gap >= 7 && s.gap <= 12) this.set.gap = s.gap;
      if (typeof s.duplex === 'boolean') this.set.duplex = s.duplex;
    }
  },
  saveSet() { try { localStorage.setItem(this.LS, JSON.stringify(this.set)); } catch (e) { /* 저장 못 해도 이번에는 그대로 씀 */ } },

  // 인쇄할 수 있는 교재 (문장이 있는 하위 항목이 있는 것) → [{ m, gs:[하위 항목(화면 순서)] }]
  printMats() {
    return this.mats().map(m => ({ m, gs: this.ordered(m, this.groupsOf(m.id)).filter(g => (g.sents || []).length) })).filter(x => x.gs.length);
  },
  // 인쇄 창에 보이는 범위 (2026-12-15): 위에서 고른 교재 하나 — 교과서·부교재는 화면에서 보고 있는 과·강의 항목만
  //   (추출하기 창은 그대로 printMats() 전체를 씀. 선택 this.sel 은 추출하기와 같이 쓰므로 범위 밖 선택은 지우지 않고 인쇄에서만 뺌)
  pMats() {
    const m = this.matId ? NP.mat(this.matId) : null;
    const x = m ? this.printMats().find(y => y.m.id === m.id) : null;
    if (!x) return [];
    if (this.isMock(m)) return [x];
    const cur = this.curUnit(m), ids = (m.units || []).map(u => u.id);
    const gs = x.gs.filter(g => cur === '__gone' ? !ids.includes(g.unitId) : g.unitId === cur);
    return gs.length ? [{ m, gs }] : [];
  },
  // 고른 하위 항목의 문장 (교재 순서 → 항목 순서 → 문장 순서) — 인쇄 창 범위 안에서만
  // no: 한 항목(18번·본문 4 등) 안에 문장이 2개 이상일 때만 그 항목 안의 번호 1, 2, … (1개면 번호 없음)
  items() {
    const out = [];
    this.pMats().forEach(({ m, gs }) => gs.forEach(g => {
      if (!this.sel.has(g.id)) return;
      g.sents.forEach((s, j) => out.push({ key: s.id, m, g, no: g.sents.length > 1 ? j + 1 : 0, label: this.gLabel(m, g), en: s.en, ko: s.ko }));
    }));
    return out;
  },

  openPrint() {
    const K = Prints.kit;
    const m0 = this.matId ? NP.mat(this.matId) : null;
    const pm = this.pMats();
    if (!pm.length) { toast(this.isMock(m0) ? '이 교재에 등록된 서술형 문장이 없습니다. 먼저 문장을 등록하세요.' : `지금 보고 있는 ${m0 && m0.type === 'sub' ? '강' : '과'}에 등록된 서술형 문장이 없습니다. 먼저 문장을 등록하세요.`); return; }
    this.loadSet();
    K.ensureAssets(); this.ensureCss();
    // 없어진 항목은 선택에서 뺀다
    const live = new Set(this.printMats().reduce((a, x) => a.concat(x.gs.map(g => g.id)), []));
    [...this.sel].forEach(id => { if (!live.has(id)) this.sel.delete(id); });
    // 범위(이 교재 · 이 과) 안에서 고른 항목이 없으면 범위 전체를 골라 둔다
    const scope = pm[0].gs;
    if (!scope.some(g => this.sel.has(g.id))) scope.forEach(g => this.sel.add(g.id));
    const body = `<div class="pr-wrap wx-pw">
      <aside class="panel pr-side wx-pside">
        <div class="pr-sec"><h2>범위</h2>
          <div class="wx-psbtn"><button type="button" class="btn sm" data-wa="wp-all">전체 선택</button><button type="button" class="btn sm" data-wa="wp-none">선택 해제</button></div>
          <div class="wx-pslist" data-wrsel>${this.selHtml(pm)}</div>
          <p class="pr-hint" data-wrsum></p></div>
        <div class="pr-sec"><h2>글자</h2>
          <label class="pr-fld"><span>학원명</span><input type="text" data-wp-ac value="${esc(K.academy())}" placeholder="학원명을 입력하세요" maxlength="40" autocomplete="off"></label>
          <p class="pr-hint">표지+양식의 학원명과 같은 값이에요.</p>
          <label class="pr-fld"><span>날짜 (선택)</span>
            <div class="pr-inline"><input type="date" data-wp-date value="${esc(this.pr.date)}" aria-label="날짜"><button type="button" class="btn sm" data-wa="wp-date-clear">지우기</button></div></label>
          <p class="pr-hint">비워 두면 날짜 칸이 빈 줄로 나와요. 이름 칸은 늘 빈 줄로 나와요.</p></div>
        <div class="pr-sec"><h2>노트</h2>
          <div class="pr-fld"><span>줄 간격</span>
            <div class="pr-range"><input type="range" data-wp-gap min="7" max="12" step="0.5" value="${this.set.gap}" aria-label="줄 간격"><output data-wp-gapout>${this.set.gap.toFixed(1)}mm</output></div></div>
          <p class="pr-hint">한 장에 2문장. 한글 해석 아래 첫 줄에 영어 문장이 연하게, 나머지는 따라 쓰는 빈 줄이에요.</p></div>
        <div class="pr-sec"><h2>출력</h2>
          <label class="chk pr-chk"><input type="checkbox" data-wp-duplex ${this.set.duplex ? 'checked' : ''}>양면 프린터 사용</label>
          <p class="pr-hint" data-wp-dxhint>${this.dxHint()}</p>
          <div class="pr-print" style="margin-top:10px">
            <button type="button" class="btn primary" data-wa="wp-print">인쇄 / PDF</button>
          </div>
          <div class="pr-note"><b>부수</b>는 인쇄창에서 정하세요. 인쇄창에서 배율은 <b>기본값(100%)</b>으로 두세요. 양면 프린터를 사용할 땐 인쇄창의 <b>양면 인쇄</b>도 켜져 있어야 해요.</div></div>
      </aside>
      <section class="wx-pview" data-wrprev></section>
    </div>`;
    Modal.open({
      title: '서술형 노트 인쇄', size: 'xl wx-pmodal', body, autofocus: false,
      onMount: (b, md) => {
        this._md = md;
        const upd = debounce(() => this.prevBuild(b, md), 150);
        const syncIndet = () => $$('[data-indet]', b).forEach(x => { x.indeterminate = true; });
        const refreshSel = () => {
          const box = $('[data-wrsel]', b), top = box.scrollTop;
          box.innerHTML = this.selHtml(this.pMats()); box.scrollTop = top; syncIndet(); upd();
        };
        syncIndet();
        b.addEventListener('click', (e) => {
          const chip = e.target.closest('[data-wsg]');
          if (chip) { const id = chip.dataset.wsg; if (this.sel.has(id)) this.sel.delete(id); else this.sel.add(id); refreshSel(); return; }
          const bt = e.target.closest('[data-wa]'); if (!bt) return;
          const a = bt.dataset.wa;
          if (a === 'wp-all') { this.pMats().forEach(x => x.gs.forEach(g => this.sel.add(g.id))); refreshSel(); }
          else if (a === 'wp-none') { this.pMats().forEach(x => x.gs.forEach(g => this.sel.delete(g.id))); refreshSel(); }   // 추출하기 선택은 그대로
          else if (a === 'wp-date-clear') { this.pr.date = ''; $('[data-wp-date]', b).value = ''; upd(); }
          else if (a === 'wp-print') this.doPrint(b);
        });
        b.addEventListener('input', (e) => {
          const t = e.target;
          if (t.matches('[data-wp-ac]')) { K.setAcademy(t.value); upd(); }
          else if (t.matches('[data-wp-date]')) { this.pr.date = isYmd(t.value) ? t.value : ''; upd(); }
          else if (t.matches('[data-wp-gap]')) {
            this.set.gap = parseFloat(t.value); this.saveSet();
            $('[data-wp-gapout]', b).textContent = this.set.gap.toFixed(1) + 'mm'; upd();
          }
        });
        b.addEventListener('change', (e) => {
          const t = e.target;
          if (t.matches('[data-wsm]')) {
            const x = this.pMats().find(y => y.m.id === t.dataset.wsm);
            if (x) x.gs.forEach(g => { if (t.checked) this.sel.add(g.id); else this.sel.delete(g.id); });
            refreshSel();
          } else if (t.matches('[data-wp-duplex]')) {
            this.set.duplex = t.checked; this.saveSet();
            $('[data-wp-dxhint]', b).textContent = this.dxHint(); upd();
          }
        });
        this.prevBuild(b, md);
      },
      onClose: () => { this._tok++; this._md = null; },
      buttons: [{ text: '닫기' }],
    });
  },
  dxHint() {
    return this.set.duplex ? '요약·노트가 각각 홀수 쪽이면 빈 면을 넣어, 노트와 다음 부가 늘 새 종이에서 시작해요.' : '단면 프린터용: 빈 면 없이 차례대로 인쇄해요.';
  },

  // 범위 고르기: 교재별 체크 + 항목 칩 (교과서·부교재는 과·강별 줄)
  // pm 을 주면 그 범위만 (인쇄 창 = pMats()), 안 주면 전체 (추출하기 창)
  selHtml(pm) {
    pm = pm || this.printMats();
    return pm.map(({ m, gs }) => {
      const on = gs.filter(g => this.sel.has(g.id)).length;
      const chip = (g) => `<button type="button" class="np-c sm ${this.sel.has(g.id) ? 'on' : ''}" data-wsg="${g.id}">${esc(this.isMock(m) ? g.num + '번' : g.name)}<small class="wx-cnt">${g.sents.length}</small></button>`;
      let rows;
      if (this.isMock(m)) rows = `<div class="np-chips">${gs.map(chip).join('')}</div>`;
      else {
        const byU = [];
        gs.forEach(g => { const l = this.unitLabel(m, g); let r = byU.find(x => x.l === l); if (!r) byU.push(r = { l, gs: [] }); r.gs.push(g); });
        rows = byU.map(r => `<div class="wx-psu"><span class="wx-psul">${esc(r.l)}</span><div class="np-chips">${r.gs.map(chip).join('')}</div></div>`).join('');
      }
      return `<div class="wx-psm"><label class="chk wx-psmh"><input type="checkbox" data-wsm="${m.id}" ${on === gs.length ? 'checked' : ''}${on && on < gs.length ? ' data-indet' : ''}>
        <span class="np-tag ${m.type}">${MAT_TYPE[m.type]}</span><b>${esc(NP.matName(m))}</b></label>${rows}</div>`;
    }).join('');
  },

  /* =========================================================
     추출하기 (2026-12-03) — 고른 하위 항목의 문장을 JSON 으로 내려받음 → Claude 로 서술형 문제를 만들 때 원본으로 씀
     · 범위 고르기는 인쇄 창과 같은 선택(this.sel)을 함께 씀. 학교 시험을 고르면 그 시험 범위의 항목이 골라짐
     · 파일: { format:'mg77-essay-src-v1', exportedAt, exam|null, nGroups, nSents,
               groups:[{ matId, type, typeName, mat, year, month, grade, num | unit·part, label, sents:[{ id, no, en, ko }] }] }
     ========================================================= */
  exFormat: 'mg77-essay-src-v1',
  exExamId: '',
  exNoCond: true,         // 조건이 필요한 문장만 (조건 없음 · 다시 필요) — 기본 켬: Claude는 새 문장만 작업
  exSents(m, g) { return this.exNoCond ? g.sents.filter(s => this.condState(m.id, s) !== 'ok') : g.sents; },
  // 진행 중인 학교 시험 중 서술형 문장이 있는 교재가 범위에 든 것
  exExams() {
    const has = new Set(this.printMats().map(x => x.m.id));
    return Store.all('exams').filter(e => !e.done && (e.items || []).some(it => has.has(it.matId)))
      .sort((a, b) => String(a.start || '9').localeCompare(String(b.start || '9')) || ko(schoolShort(a.school), schoolShort(b.school)));
  },
  exExamLabel(e) { return `${schoolShort(e.school)} ${gradeLabel(e.grade)} · ${e.year}년 ${e.semester}학기 ${EXAM_KIND[e.kind] || ''}`.trim(); },
  // 시험 범위 → 하위 항목 id (모의고사: 범위 번호, 교과서·부교재: 범위의 과·강에 든 항목 전부)
  exExamGids(e) {
    const out = new Set(), pm = this.printMats();
    (e.items || []).forEach(it => {
      const x = pm.find(y => y.m.id === it.matId); if (!x) return;
      if (this.isMock(x.m)) { const ns = new Set((it.nums || []).map(Number)); x.gs.forEach(g => { if (!ns.size || ns.has(+g.num)) out.add(g.id); }); }
      else { const us = new Set((it.units || []).map(u => u.id)); x.gs.forEach(g => { if (us.has(g.unitId)) out.add(g.id); }); }
    });
    return out;
  },
  exSumText() {
    let ng = 0, ns = 0;
    this.printMats().forEach(({ m, gs }) => gs.forEach(g => { if (this.sel.has(g.id)) { const n = this.exSents(m, g).length; if (n) { ng++; ns += n; } } }));
    return ng ? `${ng}개 항목 · ${ns}문장을 추출해요.` : (this.exNoCond && this.sel.size ? '고른 항목의 문장은 모두 조건이 있어요 ✓' : '추출할 항목을 고르세요.');
  },
  exData() {
    const ex = this.exExamId ? Store.get('exams', this.exExamId) : null;
    const groups = [];
    this.printMats().forEach(({ m, gs }) => gs.forEach(g => {
      if (!this.sel.has(g.id)) return;
      const ss = this.exSents(m, g);
      if (!ss.length) return;
      const mock = this.isMock(m);
      const r = { matId: m.id, type: m.type, typeName: MAT_TYPE[m.type], mat: NP.matName(m) };
      if (m.year) r.year = m.year;
      if (m.month) r.month = m.month;
      if (m.grade) r.grade = gradeLabel(m.grade);
      if (mock) r.num = g.num; else { r.unit = this.unitLabel(m, g); r.part = g.name; }
      r.label = `${NP.shortName(m)} ${this.gLabel(m, g)}`;
      r.sents = ss.map(s => ({ id: s.id, no: g.sents.indexOf(s) + 1, en: s.en, ko: s.ko }));
      groups.push(r);
    }));
    return {
      format: this.exFormat, exportedAt: new Date().toISOString(),
      purpose: this.exNoCond ? 'cond-needed' : 'all',     // cond-needed = 조건이 필요한 문장만 (이미 만든 문장은 빠져 있음)
      exam: ex ? { school: ex.school, grade: gradeLabel(ex.grade), year: ex.year, semester: ex.semester, kind: EXAM_KIND[ex.kind] || '' } : null,
      nGroups: groups.length, nSents: groups.reduce((n, g) => n + g.sents.length, 0), groups,
    };
  },
  exDownload() {
    const d = this.exData();
    if (!d.nSents) { toast(this.exNoCond ? '고른 항목에 조건 없는 문장이 없어요.' : '추출할 항목을 고르세요.'); return false; }
    const ex = this.exExamId ? Store.get('exams', this.exExamId) : null;
    const tag = (this.exNoCond ? '조건용_' : '') + (ex ? `${schoolShort(ex.school)}${gradeLabel(ex.grade)}_${ex.year}-${ex.semester}${EXAM_KIND[ex.kind] || ''}_` : '') + `${d.nSents}문장`;
    const blob = new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `서술형문장_${tag}_${todayStr()}.json`.replace(/[\\/:*?"<>|\s]+/g, '');
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    if (this.exNoCond) {
      // Claude 창에 할 말을 보여 주고 복사할 수 있게
      Modal.open({ title: '추출했습니다', size: 'sm', autofocus: false,
        body: `<p>${d.nSents}문장 (조건이 필요한 문장만)을 내려받았어요.</p><p>Claude 창에 이 파일을 올리고 아래처럼 말하세요.</p>
          <div class="wx-cmd" data-wxcmd>${esc(this.CMD)}</div>
          <p class="pr-hint">받은 조건 파일은 서술형 탭 <b>파일 올리기</b>로 올리면 돼요. 이미 조건을 만든 문장은 파일에 들어 있지 않아 Claude는 새 문장만 작업해요.</p>`,
        buttons: [{ text: '말 복사', onClick: () => { try { navigator.clipboard.writeText(this.CMD); toast('복사했습니다'); } catch (e) { /* 복사 못 하면 직접 */ } return false; } }, { text: '닫기', cls: 'primary', primary: true }] });
    } else toast(`${d.nGroups}개 항목 · ${d.nSents}문장을 추출했습니다`);
    return true;
  },
  // need = 진행 게이지의 '남은 문장 추출하기': 조건이 필요한 문장이 있는 항목을 모두 골라서 엶
  openExtract(need) {
    const pm = this.printMats();
    if (!pm.length) { toast('추출할 문장이 없습니다. 먼저 문장을 등록하세요.'); return; }
    if (need) {
      this.exNoCond = true; this.exExamId = '';
      this.sel = new Set();
      pm.forEach(({ m, gs }) => gs.forEach(g => { if (g.sents.some(s => this.condState(m.id, s) !== 'ok')) this.sel.add(g.id); }));
      if (!this.sel.size) { toast('조건이 필요한 문장이 없어요. 모두 완료 ✓'); return; }
    }
    const live = new Set(pm.reduce((a, x) => a.concat(x.gs.map(g => g.id)), []));
    [...this.sel].forEach(id => { if (!live.has(id)) this.sel.delete(id); });
    if (this.exExamId && !Store.get('exams', this.exExamId)) this.exExamId = '';
    const exs = this.exExams();
    const body = `<div class="wx-pside">
        ${exs.length ? `<label class="pr-fld"><span>학교 시험 범위로 고르기</span><select data-wxexam style="width:100%"><option value="">직접 고르기</option>${exs.map(e => `<option value="${esc(e.id)}" ${e.id === this.exExamId ? 'selected' : ''}>${esc(this.exExamLabel(e))}</option>`).join('')}</select></label>` : ''}
        <div class="wx-psbtn" style="margin-top:8px"><button type="button" class="btn sm" data-wxa="all">전체 선택</button><button type="button" class="btn sm" data-wxa="none">선택 해제</button></div>
        <div class="wx-pslist wx-exlist" data-wrsel>${this.selHtml()}</div>
        <label class="chk pr-chk" style="margin-top:6px"><input type="checkbox" data-wxnocond ${this.exNoCond ? 'checked' : ''}>조건이 필요한 문장만 (새 문장 · 고친 문장) — 조건 파일을 만들 때는 켜 두세요</label>
        <p class="pr-hint" data-wxsum>${esc(this.exSumText())}</p>
        <p class="pr-hint">교재 · 연도 · 번호(과·강) · 문장 · 해석이 JSON 파일로 저장돼요. 인쇄 창과 같은 선택을 써요.<br>Claude 창에서: <b>“${esc(this.CMD)}”</b></p></div>`;
    Modal.open({
      title: '서술형 문장 추출', size: 'lg', body, autofocus: false,
      onMount: (b) => {
        const syncIndet = () => $$('[data-indet]', b).forEach(x => { x.indeterminate = true; });
        const refresh = () => {
          const box = $('[data-wrsel]', b), top = box.scrollTop;
          box.innerHTML = this.selHtml(); box.scrollTop = top; syncIndet();
          $('[data-wxsum]', b).textContent = this.exSumText();
        };
        syncIndet();
        b.addEventListener('click', (e) => {
          const chip = e.target.closest('[data-wsg]');
          if (chip) { const id = chip.dataset.wsg; if (this.sel.has(id)) this.sel.delete(id); else this.sel.add(id); refresh(); return; }
          const bt = e.target.closest('[data-wxa]'); if (!bt) return;
          if (bt.dataset.wxa === 'all') this.printMats().forEach(x => x.gs.forEach(g => this.sel.add(g.id)));
          else this.sel.clear();
          refresh();
        });
        b.addEventListener('change', (e) => {
          const t = e.target;
          if (t.matches('[data-wsm]')) {
            const x = this.printMats().find(y => y.m.id === t.dataset.wsm);
            if (x) x.gs.forEach(g => { if (t.checked) this.sel.add(g.id); else this.sel.delete(g.id); });
            refresh();
          } else if (t.matches('[data-wxnocond]')) {
            this.exNoCond = t.checked; refresh();
          } else if (t.matches('[data-wxexam]')) {
            this.exExamId = t.value;
            const ex = t.value ? Store.get('exams', t.value) : null;
            if (ex) { this.sel = this.exExamGids(ex); if (!this.sel.size) toast('이 시험 범위에 등록된 서술형 문장이 없어요.'); }
            refresh();
          }
        });
      },
      buttons: [{ text: '닫기' }, { text: 'JSON으로 추출', cls: 'primary', primary: true, onClick: () => this.exDownload() }],
    });
  },

  /* ---------- 종이 ---------- */
  // 머리글: 표지+양식 › 시험지·노트와 같은 모양 (학원명 · 날짜 · 이름)
  headHtml(nm) {
    const K = Prints.kit, dt = K.dateText(this.pr.date), n = String(nm || '').trim();
    return `<div class="pn-head"><div class="pn-academy">${esc(K.academy())}</div><div class="pn-fields">
        <span class="pn-field">날짜<span class="pn-blank${dt ? ' pn-val' : ''}" style="width:30mm">${esc(dt)}</span></span>
        <span class="pn-field">이름<span class="pn-blank${n ? ' pn-val' : ''}" style="width:38mm">${esc(n)}</span></span>
      </div></div>`;
  },
  // 글꼴이 다 온 뒤에 재야 쪽 나누기가 인쇄와 같아진다
  async fontsReady() {
    const ln = document.getElementById('pr-paper-font');
    if (ln && !ln.sheet) await new Promise(r => { ln.addEventListener('load', r, { once: true }); ln.addEventListener('error', r, { once: true }); setTimeout(r, 4000); });
    if (!document.fonts || !document.fonts.load) return;
    const fs = ['16px "Gowun Dodum"', '700 16px "Gowun Batang"', '400 16px "IBM Plex Sans KR"', '500 16px "IBM Plex Sans KR"', '700 16px "IBM Plex Sans KR"'];
    await Promise.race([Promise.all(fs.map(f => document.fonts.load(f).catch(() => null))), new Promise(r => setTimeout(r, 4000))]);
  },
  // 쪽 나누기 (화면 밖에 실제 크기로 그려서 잰다) → { sum:[요약 본문], note:[노트 본문] }
  async paginate(items) {
    const gap = this.set.gap;
    const key = items.map(it => `${it.key}:${it.no}:${it.en}:${it.ko}:${it.label}`).join('|') + '#' + gap;
    if (this._cache && this._cache.key === key) return this._cache;
    await this.fontsReady();
    const K = Prints.kit, MM = K.MM_PER_PX;
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-20000px;top:0;visibility:hidden;pointer-events:none;z-index:-1';
    document.body.appendChild(host);
    try {
      // 1) 요약: 교재 이름 → 항목 이름 → 문장(영문 + 한글). 넘치면 다음 쪽 (교재·항목 이름은 새 쪽에서 다시)
      const sum = [];
      let body = null, curM = null, curG = null, nOnPage = 0, first = true;
      const newPage = () => {
        host.innerHTML = `<div class="pn-sheet wr-sum">${this.headHtml('')}<div class="wr-body"></div></div>`;
        body = host.querySelector('.wr-body');
        if (first) { body.insertAdjacentHTML('beforeend', `<div class="pn-tagrow"><span class="pn-tag">서술형 대비 문장 · ${items.length}문장</span></div>`); first = false; }
        curM = curG = null; nOnPage = 0;
      };
      // 마지막 블록의 아래 끝이 본문 칸을 넘는지 (scrollHeight는 칸 높이보다 작아지지 않아 쓰지 않음)
      const over = () => { const l = body.lastElementChild; return !!l && l.getBoundingClientRect().bottom > body.getBoundingClientRect().bottom - 6; };
      const blk = (it) => `<div class="wr-blk">${it.m.id !== curM ? `<div class="wr-mt">${esc(NP.matName(it.m))}</div>` : ''}${it.g.id !== curG ? `<div class="wr-gl">${esc(it.label)}</div>` : ''}
        <div class="wr-it">${it.no ? `<span class="wr-no">${it.no}</span>` : ''}<div class="wr-tx"><div class="wr-en">${esc(it.en)}</div><div class="wr-ko">${esc(it.ko)}</div></div></div></div>`;
      newPage();
      items.forEach(it => {
        body.insertAdjacentHTML('beforeend', blk(it));
        if (over() && nOnPage) { body.lastElementChild.remove(); sum.push(body.outerHTML); newPage(); body.insertAdjacentHTML('beforeend', blk(it)); }
        curM = it.m.id; curG = it.g.id; nOnPage++;
      });
      sum.push(body.outerHTML);
      // 2) 노트: 한 장에 2문장 (위·아래). 문장 수가 홀수면 마지막 장 아래는 빈 줄 노트
      const note = [];
      const half = (it) => it ? `<section class="wr-half"><div class="wr-nh">${it.no ? `<span class="wr-no">${it.no}</span>` : ''}<span class="pn-tag">${esc(NP.shortName(it.m) + ' · ' + it.label)}</span></div>
          <div class="wr-ko2">${esc(it.ko)}</div><div class="pn-box wr-lines"><div class="wr-trace">${esc(it.en)}</div></div></section>`
        : '<section class="wr-half"><div class="pn-box wr-lines"></div></section>';
      for (let i = 0; i < items.length; i += 2) {
        host.innerHTML = `<div class="pn-sheet wr-note">${this.headHtml('')}<div class="wr-halves">${half(items[i])}${half(items[i + 1])}</div></div>`;
        host.querySelectorAll('.wr-lines').forEach(box => {
          const hMm = box.clientHeight * MM;
          const n = Math.max(1, Math.round(hMm / gap)), g = hMm / n;
          let out = '';
          for (let k = 1; k < n; k++) out += `<div class="ln" style="top:${(k * g).toFixed(3)}mm"></div>`;
          box.insertAdjacentHTML('afterbegin', out);   // 줄은 글자 뒤에
          // 영어 문장: 첫 줄(길면 이어지는 줄)에 연하게, 글자 아래가 줄에 닿도록
          const tr = box.querySelector('.wr-trace');
          if (tr) {
            const f = 11.5 * 25.4 / 72;                     // 요약의 영어 문장과 같은 11.5pt (mm)
            tr.style.top = (g / 2 - 1 - 0.375 * f).toFixed(2) + 'mm';
            tr.style.lineHeight = g.toFixed(3) + 'mm';
            tr.style.fontSize = f.toFixed(2) + 'mm';
          }
        });
        note.push(host.querySelector('.wr-halves').outerHTML);
      }
      this._cache = { key, sum, note };
      return this._cache;
    } finally { host.remove(); }
  },
  // 한 부 = 요약 (+빈 면) + 노트 (+빈 면) → [{ html, cap, blank }]
  copyPages(pg, nm) {
    const blank = { html: '<div class="pn-sheet"></div>', cap: '빈 면 (양면 인쇄용)', blank: true };
    const out = [];
    pg.sum.forEach((b, i) => out.push({ html: `<div class="pn-sheet wr-sum">${this.headHtml(nm)}${b}</div>`, cap: `요약 ${i + 1}/${pg.sum.length}` }));
    if (this.set.duplex && pg.sum.length % 2) out.push(blank);
    pg.note.forEach((b, i) => out.push({ html: `<div class="pn-sheet wr-note">${this.headHtml(nm)}${b}</div>`, cap: `노트 ${i + 1}/${pg.note.length}` }));
    if (this.set.duplex && pg.note.length % 2) out.push(blank);
    return out;
  },
  // 미리보기: 한 부 (이름 칸은 빈 줄)
  async prevBuild(b, md) {
    const tok = ++this._tok;
    const pv = $('[data-wrprev]', b), sm = $('[data-wrsum]', b);
    const items = this.items();
    if (!items.length) {
      pv.innerHTML = '<div class="wx-pv-empty">왼쪽 범위에서 인쇄할 문항·본문을 고르세요.</div>';
      sm.textContent = '고른 문장: 없음';
      return;
    }
    if (!pv.children.length || $('.wx-pv-empty', pv)) pv.innerHTML = '<div class="wx-pv-empty">미리보기를 만드는 중…</div>';
    const pg = await this.paginate(items);
    if (tok !== this._tok || md.closed) return;
    const pages = this.copyPages(pg, '').filter(p => !p.blank);      // 빈 면은 인쇄할 때만 넣고 미리보기에는 보이지 않음
    sm.textContent = `고른 문장 ${items.length}개 → 요약 ${pg.sum.length}쪽 + 노트 ${pg.note.length}쪽`;
    const K = Prints.kit, s = 0.36;
    pv.innerHTML = `<div class="wx-pv-h">미리보기 · 한 부</div><div class="wx-pv-grid">${pages.map(p => `<figure class="wx-th">
        <div class="wx-thb" style="width:${(K.PAGE_W * s).toFixed(1)}px;height:${(K.PAGE_H * s).toFixed(1)}px"><div style="transform:scale(${s});transform-origin:0 0;width:${K.PAGE_W}px;height:${K.PAGE_H}px">${p.html}</div></div>
        <figcaption>${esc(p.cap)}</figcaption></figure>`).join('')}</div>`;
  },

  async doPrint(b) {
    const items = this.items();
    if (!items.length) { toast('인쇄할 문항·본문을 고르세요.'); return; }
    // 1부만 만들고 (이름 칸은 빈 줄), 부수는 인쇄창에서 정한다 — 프로그램에서 부수만큼 늘리면 인쇄물이 너무 커짐
    const pg = await this.paginate(items);
    const html = this.copyPages(pg, '').map(p => p.html).join('');
    Prints.kit.printPaper(html, `서술형노트_${todayStr()}`, this.PAPER_CSS);
  },

  /* ---------- 종이 CSS (표지+양식의 .pn-sheet 위에 더함 · 테마와 상관없이 고정) ---------- */
  PAPER_CSS: `
.pn-sheet .wr-body{flex:1;min-height:0;overflow:hidden}
.pn-sheet .wr-body .pn-tagrow{height:9mm}
.pn-sheet .wr-blk{padding-bottom:3.4mm}
.pn-sheet .wr-mt{font-family:"Gowun Batang",serif;font-size:13pt;font-weight:700;color:var(--pn-ink);border-bottom:0.3mm solid var(--pn-line);padding:0.5mm 0 1.5mm;margin:1mm 0 3mm}
.pn-sheet .wr-gl{display:inline-block;font-family:"Gowun Batang",serif;font-size:10pt;font-weight:700;background:var(--pn-tag-bg);color:var(--pn-tag-ink);padding:0.6mm 3.2mm;border-radius:10mm;line-height:1.35;margin:0 0 2.2mm}
.pn-sheet .wr-it{display:flex;gap:3mm;align-items:flex-start}
.pn-sheet .wr-no{flex:none;min-width:6mm;height:6mm;padding:0 1.4mm;border-radius:3mm;background:var(--pn-ink);color:#fff;font-size:9pt;font-weight:700;line-height:6mm;text-align:center}
.pn-sheet .wr-it .wr-no{margin-top:0.4mm}
.pn-sheet .wr-tx{flex:1;min-width:0}
.pn-sheet .wr-en{font-family:"IBM Plex Sans KR",sans-serif;font-size:11.5pt;font-weight:500;line-height:1.55;color:#1f272d;overflow-wrap:anywhere}
.pn-sheet .wr-ko{font-size:10.5pt;line-height:1.55;color:var(--pn-ink-soft);margin-top:0.6mm;word-break:keep-all;overflow-wrap:anywhere}
.pn-sheet .wr-halves{flex:1;min-height:0;display:flex;flex-direction:column;gap:7mm}
.pn-sheet .wr-half{flex:1 1 0;min-height:0;display:flex;flex-direction:column}
.pn-sheet .wr-nh{flex-shrink:0;display:flex;align-items:center;gap:2.5mm;margin-bottom:2.5mm}
.pn-sheet .wr-ko2{flex-shrink:0;font-size:10.5pt;font-weight:700;line-height:1.55;color:var(--pn-ink);margin:0 1mm 3mm;word-break:keep-all;overflow-wrap:anywhere}
.pn-sheet .wr-trace{position:absolute;left:4mm;right:4mm;font-family:"IBM Plex Sans KR",sans-serif;font-weight:500;color:#97a2ab;overflow-wrap:anywhere}
`,
  ensureCss() {
    if (document.getElementById('wr-paper-css')) return;
    const st = document.createElement('style');
    st.id = 'wr-paper-css';
    st.textContent = this.PAPER_CSS;
    document.head.appendChild(st);
  },
};

/* 서술형 탭·인쇄 창 화면 스타일 (테마 변수만 사용) */
(function () {
  const st = document.createElement('style');
  st.textContent = `
.wx-bar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.wx-mname { font-size: 16px; }
.wx-units { margin-top: 12px; }
.np-c .wx-cnt { font-size: 11px; opacity: .75; margin-left: 4px; font-weight: 600; }
.wx-grp { border: 1px solid var(--line); border-radius: 10px; padding: 10px 12px; margin-top: 10px; background: var(--surface); }
.wx-gh { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.wx-gl { font-size: 15px; color: var(--accent-ink); margin-right: 2px; }
.wx-sl { list-style: none; margin: 8px 0 0; padding: 0; }
.wx-s { display: flex; gap: 10px; align-items: flex-start; padding: 7px 2px; border-top: 1px dashed var(--line); }
.wx-sn { flex: none; width: 22px; text-align: right; color: var(--ink-mute); font-size: 13px; padding-top: 3px; }
.wx-st { flex: 1; min-width: 0; cursor: pointer; border-radius: 6px; padding: 1px 6px; }
.wx-st:hover { background: var(--accent-soft); }
.wx-en { font-weight: 600; line-height: 1.5; overflow-wrap: anywhere; }
.wx-ko { color: var(--ink-soft); font-size: 13.5px; line-height: 1.5; margin-top: 2px; overflow-wrap: anywhere; }
.wx-sa { flex: none; display: flex; gap: 2px; }
.wx-cond { display: inline-block; margin-top: 3px; font-size: 11.5px; padding: 0 6px; border-radius: 9px; border: 1px solid var(--line); color: var(--ink-mute); }
.wx-cond.ok { color: var(--accent-ink); border-color: var(--accent); background: var(--accent-soft); }
.wx-cond.stale { color: var(--danger, #c62828); border-color: var(--danger, #c62828); }
/* 조건 진행 (서술형 탭 게이지 · 변형문제 탭 칩 공용) */
.wx-condbtn { background: var(--accent-soft); color: var(--accent-ink); border-color: var(--accent); }
.wx-srvok { color: var(--ink-soft); white-space: nowrap; }
.wx-gauge { display: inline-block; vertical-align: middle; width: 70px; height: 8px; border-radius: 4px; background: var(--line); overflow: hidden; margin-right: 6px; }
.wx-gauge > i { display: block; height: 100%; background: var(--warn, #e08a00); border-radius: 4px; }
.wx-gauge.done > i { background: var(--ok, #2e7d32); }
.wx-cp { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin: 0 0 10px; padding: 8px 12px; border: 1px solid var(--warn, #e08a00); border-radius: 10px; background: var(--surface); font-size: 13.5px; }
.wx-cp.done { border-color: var(--line); }
.wx-cp .wx-gauge { width: 160px; height: 10px; }
.wx-cleft { color: var(--warn-ink, #b26a00); font-weight: 600; }
.wx-cdone { color: var(--ok, #2e7d32); font-weight: 600; }
.wx-cwarn { color: var(--warn-ink, #b26a00); font-weight: 600; }
.wx-cmd { margin: 8px 0; padding: 10px 12px; border: 1px dashed var(--accent); border-radius: 8px; background: var(--accent-soft); font-weight: 700; user-select: all; }
.bk-cond { display: inline-flex; align-items: center; }
.bk-cond.todo { border-color: var(--warn, #e08a00); color: var(--warn-ink, #b26a00); font-weight: 600; }
.bk-cond .wx-gauge { width: 36px; }
.wx-tbhint { flex: 1 1 0; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* 인쇄 창 */
.mg-modal.wx-pmodal { width: min(1280px, 96vw); }
.wx-pmodal .mg-modal-body { height: calc(100vh - 150px); overflow: hidden; padding: 12px 14px; }
.wx-pw { height: 100%; align-items: stretch; }
.wx-pside { overflow-y: auto; min-height: 0; }
.wx-pside input[type=checkbox], .wx-pside input[type=radio] { accent-color: var(--accent); width: 16px; height: 16px; margin: 0 4px 0 0; }
.wx-psbtn { display: flex; gap: 6px; margin-bottom: 8px; }
.wx-pslist { max-height: 320px; overflow-y: auto; border: 1px solid var(--line); border-radius: 8px; padding: 4px 10px; background: var(--tint-strong); }
.wx-psm { padding: 8px 0; border-top: 1px dashed var(--line); }
.wx-psm:first-child { border-top: 0; }
.wx-psmh { display: flex; align-items: center; gap: 6px; font-size: 14px; margin-bottom: 4px; }
.wx-psu { display: flex; gap: 6px; align-items: flex-start; margin: 2px 0 0 22px; }
.wx-psul { flex: none; min-width: 44px; font-size: 12.5px; color: var(--ink-soft); padding-top: 6px; }
.wx-psm > .np-chips { margin-left: 22px; }
.wx-exlist { max-height: min(52vh, 460px); }
.wx-pview { min-height: 0; overflow-y: auto; border: 1px solid var(--line); border-radius: 12px; background: var(--tint-2); padding: 12px 14px; }
.wx-pv-h { font-size: 13px; font-weight: 700; color: var(--ink-soft); margin-bottom: 10px; }
.wx-pv-grid { display: flex; flex-wrap: wrap; gap: 16px; }
.wx-pv-empty { padding: 40px 10px; text-align: center; color: var(--ink-mute); }
.wx-th { margin: 0; }
.wx-thb { overflow: hidden; background: #fff; box-shadow: 0 1px 4px rgba(0,0,0,.18); border-radius: 2px; }
.wx-th figcaption { text-align: center; font-size: 12.5px; color: var(--ink-soft); margin-top: 5px; }
@media (max-width: 1100px) {
  .wx-pmodal .mg-modal-body { height: auto; overflow-y: auto; }
  .wx-pside, .wx-pview { overflow: visible; }
}
`;
  document.head.appendChild(st);
})();
