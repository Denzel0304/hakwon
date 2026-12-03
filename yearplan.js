/* =========================================================
   yearplan.js — 연간 플랜 (해마다 반복되는 계획)
   · PC: 큰 달력의 '연간' 탭(표) · 큰 달력 달 보기의 흐린 칩 · 날짜 요약 '다가오는 일정'(목록 보기만, 타임라인에는 넣지 않음)
   · 모바일: 일정 탭의 '연간' · 할일 탭의 '다가오는 일정'
   테이블은 늘리지 않고 meta 테이블을 쓴다.

   플랜 meta: { id:'YP_…', kind:'yplan', text, cat(분류 이름, '' = 없음), month(1~12),
                mode:'day'|'week'|'part', day(1~31), week(1~4, 5 = 마지막), part:'early'|'mid'|'late',
                days(기간 일수, 1 = 하루), note(플랜 메모 — 할일에는 들어가지 않음),
                importance, memo, time, remind, checklist,   ← 만들어질 할일의 상세 ('할일 상세' 창에서 입력)
                off(사용 안 함), skip:[건너뛸 연도…], createdAt, updatedAt }
     · 시기: 날짜 = 그 달 N일(없는 날이면 그 달 마지막 날)
             N째 주 = 그 달 N번째 월요일 (마지막 = 그 달 마지막 월요일)
             상·중·하순 = 1일 · 11일 · 21일
   분류 meta: id 'YPCAT', { kind:'ypcat', list:[직접 입력한 분류…] } — 직접 입력한 분류는 다음부터 목록에 나온다
   할일 자동 생성 (sync · Makeups.retSync에서 함께 실행 = 처음 열 때 · 날짜가 바뀔 때 + 플랜을 저장·삭제할 때):
     · 그 해 시작일이 오늘 ~ 60일 뒤 안에 들어오면 할일을 만든다: todos id TDY_플랜ID_연도 (여러 기기에서 같은 id → 중복 없음)
     · 만든 기록 meta: id YPM_플랜ID_연도 { kind:'yplan_todo', planId, year, date, text, imp } — 할일을 직접 지워도 다시 만들지 않음
     · 중요도: 플랜의 '할일 상세' 중요도, 없으면 높음(3). 할일 목록에서는 내용 앞에 [연간] 표시 (todo-ext.js · ypKey)
     · 플랜의 시기·내용을 고치면 아직 안 한 할일도 따라감 (할일의 날짜·내용을 직접 바꾼 것은 그대로)
     · 플랜 삭제 · 사용 안 함 · 그 해 건너뛰기 → 아직 안 한(오늘 이후) 할일 삭제 (완료한 것·지난 것은 남김)
   ========================================================= */
const YearPlan = {
  AHEAD: 60,                                        // 며칠 전에 할일로 넣어 둘지
  CATS: [['시험 대비', '#DC5359'], ['특강·방학', '#2A9468'], ['상담·행정', '#8A6CCB']],
  XCOLORS: ['#2B7FC1', '#D68A1C', '#1F98A6', '#C2537C', '#5C7F2C', '#3E5FBF', '#A0662B'],   // 직접 입력한 분류 색 (입력한 차례대로)
  NOCAT: '#7A8794',
  WEEKS: ['첫째', '둘째', '셋째', '넷째', '마지막'],
  PARTS: { early: ['상순', 1], mid: ['중순', 11], late: ['하순', 21] },
  CAT_ID: 'YPCAT',
  year: 0,                                          // 연간 표에서 보고 있는 해 (0 = 올해)

  /* ---------- 데이터 ---------- */
  plans() { return Store.where('meta', m => m.kind === 'yplan'); },
  todoId(pid, y) { return 'TDY_' + pid + '_' + y; },
  markId(pid, y) { return 'YPM_' + pid + '_' + y; },
  curYear() { return this.year || +todayStr().slice(0, 4); },

  customCats() { const r = Store.get('meta', this.CAT_ID); return r && Array.isArray(r.list) ? r.list.filter(Boolean) : []; },
  catList() { const pre = this.CATS.map(c => c[0]); return pre.concat(this.customCats().filter(c => !pre.includes(c))); },
  addCat(name) {
    name = (name || '').trim();
    if (!name || this.catList().includes(name)) return;
    const old = Store.get('meta', this.CAT_ID) || { id: this.CAT_ID, kind: 'ypcat', list: [] };
    Store.put('meta', Object.assign({}, old, { list: (old.list || []).concat(name), updatedAt: new Date().toISOString() }));
  },
  catColor(cat) {
    const p = this.CATS.find(c => c[0] === cat);
    if (p) return p[1];
    const i = this.customCats().indexOf(cat);
    return i >= 0 ? this.XCOLORS[i % this.XCOLORS.length] : this.NOCAT;
  },

  /* ---------- 날짜 계산 ---------- */
  // 그 해의 시작일 (사용 안 함 · 건너뛰기와 상관없이)
  dateOf(p, y) {
    const m = Math.min(12, Math.max(1, +p.month || 1)), last = new Date(y, m, 0).getDate();
    let d;
    if (p.mode === 'week') d = this.nthMon(y, m, Math.min(5, Math.max(1, +p.week || 1)));
    else if (p.mode === 'part') d = (this.PARTS[p.part] || this.PARTS.early)[1];
    else d = Math.min(last, Math.max(1, +p.day || 1));
    return y + '-' + pad(m) + '-' + pad(d);
  },
  // 그 달 N번째 월요일 — 할일 반복(TodoX.match '매월 N번째 요일')과 같은 규칙
  //   그 달 안에서 센다: 1~7일의 월요일 = 첫째, 8~14일 = 둘째 … / 5 = 마지막(말일 전 7일 안의 월요일)
  //   달력의 '몇째 줄'로 세지 않으므로 1일과 지난달 말일이 같은 줄에 있어도 어긋나지 않는다
  nthMon(y, m, wk) {
    const last = new Date(y, m, 0).getDate();
    for (let d = 1; d <= last; d++) {
      if (new Date(y, m - 1, d).getDay() !== 1) continue;
      if (wk === 5 ? d > last - 7 : Math.ceil(d / 7) === wk) return d;
    }
    return 1;
  },
  span(p) { return Math.max(1, Math.min(92, Math.round(+p.days || 1))); },
  skipped(p, y) { return !!p.off || (Array.isArray(p.skip) && p.skip.includes(y)); },
  // 그 해 회차 { p, y, date, end } (사용 안 함 · 건너뜀이면 null)
  occ(p, y) {
    if (this.skipped(p, y)) return null;
    const date = this.dateOf(p, y);
    return { p, y, date, end: addDaysStr(date, this.span(p) - 1) };
  },
  // from ~ to에 걸치는 회차
  occurrences(from, to) {
    const y0 = +from.slice(0, 4) - 1, y1 = +to.slice(0, 4), out = [];
    this.plans().forEach(p => {
      for (let y = y0; y <= y1; y++) { const o = this.occ(p, y); if (o && o.end >= from && o.date <= to) out.push(o); }
    });
    return out.sort((a, b) => ko(a.date, b.date) || ko(a.p.text, b.p.text));
  },
  // 다가오는 일정: 보고 있는 날 다음 날 ~ end 사이에 시작하는 회차
  upcoming(date, end) { return this.occurrences(addDaysStr(date, 1), end).filter(o => o.date > date && o.date <= end); },

  /* ---------- 표기 ---------- */
  whenLabel(p) {
    const m = (+p.month || 1) + '월';
    if (p.mode === 'week') return `${m} ${this.WEEKS[Math.min(5, Math.max(1, +p.week || 1)) - 1]} 주 월요일`;
    if (p.mode === 'part') return `${m} ${(this.PARTS[p.part] || this.PARTS.early)[0]}`;
    return `${m} ${+p.day || 1}일`;
  },
  rangeLabel(o) { return o.end > o.date ? fmtMD(o.date) + ' ~ ' + fmtMD(o.end) : fmtMD(o.date); },
  // 연간 표의 주 칸 (1~4주 + 마지막 주): N째 주 = N (마지막 = 5) / 날짜 = 1~7일 1주, 8~14일 2주, 15~21일 3주, 22~28일 4주, 29일~ 마지막 주
  COLS: ['1주', '2주', '3주', '4주', '마지막 주'],
  col(p, y) {
    if (p.mode === 'week') return Math.min(5, Math.max(1, +p.week || 1));
    const d = +this.dateOf(p, y).slice(8);
    return d >= 29 ? 5 : Math.ceil(d / 7);
  },
  // 그 해 할일 상태: done 완료 / made 할일에 들어감 / gone 만들었다가 지움 / '' 아직
  status(p, y) {
    const t = Store.get('todos', this.todoId(p.id, y));
    if (t) return t.done ? 'done' : 'made';
    return Store.get('meta', this.markId(p.id, y)) ? 'gone' : '';
  },
  statusText(st) { return { done: '할일 완료', made: '할일에 들어감', gone: '할일을 지움' }[st] || ''; },
  catBadge(p) {
    const c = this.catColor(p.cat || '');
    return `<span class="badge yp-badge" style="--c:${c}">${esc(p.cat || '플랜')}</span>`;
  },
  // 다가오는 일정 · 큰 달력 '+N' 목록용 표시: [연간] (할일 목록 · 큰 달력과 같은 진한 테마색)
  upBadge(o) { return `<span class="yp-tag" title="${esc(o.p.cat ? '연간 플랜 · ' + o.p.cat : '연간 플랜')}">[연간]</span>`; },

  /* ---------- 할일 자동 생성 ---------- */
  sync() {
    if (!Store.firstPullDone || !Auth.key() || typeof TodoX === 'undefined') return 0;
    const today = todayStr(), lim = addDaysStr(today, this.AHEAD), y0 = +today.slice(0, 4), iso = new Date().toISOString();
    let add = 0, chg = 0;
    // 플랜 삭제 · 사용 안 함 · 그 해 건너뜀 → 아직 안 한 할일만 삭제 + 만든 기록 삭제
    Store.where('meta', m => m.kind === 'yplan_todo').forEach(m => {
      const p = Store.get('meta', m.planId);
      if (p && p.kind === 'yplan' && this.occ(p, m.year)) return;
      const t = Store.get('todos', this.todoId(m.planId, m.year));
      if (t && !t.done && t.date >= today) { Store.del('todos', t.id); chg++; }
      Store.del('meta', m.id);
    });
    this.plans().forEach(p => {
      [y0, y0 + 1].forEach(y => {
        const o = this.occ(p, y);
        if (!o) return;
        const mid = this.markId(p.id, y), tid = this.todoId(p.id, y), meta = Store.get('meta', mid), text = (p.text || '').trim();
        if (!meta) {
          if (o.date < today || o.date > lim) return;
          Store.put('meta', { id: mid, kind: 'yplan_todo', planId: p.id, year: y, date: o.date, text, imp: 1, createdAt: iso });
          if (!Store.get('todos', tid)) {
            const det = TodoX.detailVals(p);
            det.checklist = det.checklist.map(x => ({ t: x.t, d: false }));
            det.importance = det.importance || 3;                       // 중요도 기본 = 높음
            Store.put('todos', Object.assign({ id: tid, lessonId: '', classId: '', date: o.date, text, done: false, createdAt: iso,
              order: TodoX.maxOrder(o.date) + 1, doneAt: '', remindDone: false, ypKey: p.id + '_' + y }, det));
            add++;
          }
          return;
        }
        // 플랜을 고쳤을 때: 아직 안 한 할일 따라가기 (할일의 날짜·내용을 직접 바꾼 것은 그대로)
        const t = Store.get('todos', tid), tp = {}, mp = {};
        // 중요도가 없던 때 만든 할일: 아직 안 했으면 한 번만 높음으로 (기록 imp로 다시 하지 않음)
        if (!meta.imp) {
          mp.imp = 1;
          if (t && !t.done && !(+t.importance)) { Store.put('todos', Object.assign({}, t, { importance: 3 })); chg++; }
          Store.put('meta', Object.assign({}, meta, mp));
        }
        if (!t || t.done || t.date < today) return;
        if (o.date !== meta.date && t.date === meta.date && o.date >= today) {
          Object.assign(tp, { date: o.date, order: TodoX.maxOrder(o.date) + 1, remindDone: false });
          mp.date = o.date;
        }
        if (text !== meta.text && t.text === meta.text) { tp.text = text; mp.text = text; }
        if (Object.keys(tp).length) { Store.put('todos', Object.assign({}, Store.get('todos', tid), tp)); chg++; }
        if (Object.keys(mp).length) Store.put('meta', Object.assign({}, Store.get('meta', mid), mp));
      });
    });
    if (add) toast(`연간 플랜 할일 ${add}개를 추가했습니다`);
    return add + chg;
  },

  /* ---------- 추가·수정 창 ---------- */
  // preset: { year(건너뛰기·미리보기 기준 해), month, mode, week }
  edit(id, preset = {}) {
    const p0 = id ? Store.get('meta', id) : null;
    if (id && !(p0 && p0.kind === 'yplan')) { toast('삭제된 플랜입니다'); return; }
    const ty = +todayStr().slice(0, 4), cy = +preset.year || this.curYear();
    const v = Object.assign({ text: '', cat: '', importance: 3, month: preset.month || new Date().getMonth() + 1, mode: preset.mode || 'week', day: 1,
      week: preset.week || 1, part: 'early', days: 1, off: false, skip: [] }, p0 || {});
    let det = TodoX.detailVals(v);
    // 플랜 메모(note)는 할일 메모(memo)와 별개 — 잠시 메모 칸이 할일 메모와 같았던 때 저장한 플랜은 그 메모를 플랜 메모 칸에 보여 준다 (할일 메모는 그대로)
    const note = typeof v.note === 'string' ? v.note : (v.memo || '');
    const cats = this.catList();
    if (v.cat && !cats.includes(v.cat)) cats.push(v.cat);
    const sel = (a, b) => (String(a) === String(b) ? 'selected' : '');
    // 창 배치: 왼쪽 = 입력(내용 · 분류/기간 · 시기 · 메모) / 오른쪽 = 확인·설정(날짜 · 할일 상세 · 건너뛰기/사용 안 함)
    const body = `<div class="yp-ed">
      <div class="yp-ed-main">
        <div class="yp-f"><label class="req">내용</label><input type="text" name="text" value="${esc(v.text)}" maxlength="60" placeholder="예: 겨울방학 특강 준비"></div>
        <div class="yp-f2">
          <div class="yp-f"><label>분류</label><div class="row"><select name="cat"><option value="">(없음)</option><option value="__new">(직접 입력)</option>${cats.map(c => `<option value="${esc(c)}" ${sel(c, v.cat)}>${esc(c)}</option>`).join('')}</select>
            <input type="text" name="catNew" maxlength="12" placeholder="새 분류 이름" hidden style="width:120px"></div></div>
          <div class="yp-f"><label>기간</label><div class="row"><input type="number" name="days" min="1" max="92" value="${this.span(v) > 1 ? this.span(v) : ''}" placeholder="1" style="width:64px"> 일 동안 <span class="hint">비우면 하루</span></div></div>
        </div>
        <div class="yp-f"><label class="req">시기</label><div class="row">
          <select name="month">${Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}" ${sel(i + 1, v.month)}>${i + 1}월</option>`).join('')}</select>
          <select name="mode"><option value="week" ${sel('week', v.mode)}>N째 주</option><option value="part" ${sel('part', v.mode)}>상·중·하순</option><option value="day" ${sel('day', v.mode)}>날짜</option></select>
          <span data-m="week"><select name="week">${this.WEEKS.map((w, i) => `<option value="${i + 1}" ${sel(i + 1, v.week)}>${w} 주</option>`).join('')}</select> 월요일</span>
          <span data-m="part"><select name="part">${Object.keys(this.PARTS).map(k => `<option value="${k}" ${sel(k, v.part)}>${this.PARTS[k][0]} (${this.PARTS[k][1]}일)</option>`).join('')}</select></span>
          <span data-m="day"><input type="number" name="day" min="1" max="31" value="${+v.day || 1}" style="width:64px"> 일</span></div></div>
        <div class="yp-f"><label>메모</label><textarea name="note" rows="5" placeholder="이 플랜에 대한 메모 (할일 메모와는 따로 저장됩니다)">${esc(note)}</textarea></div>
      </div>
      <div class="yp-ed-side">
        <div class="yp-sec"><div class="yp-st">날짜</div><div class="yp-pv" data-yppv></div></div>
        <div class="yp-sec"><div class="yp-st">할일 상세</div><div class="row"><button type="button" class="btn sm" data-ypdet>설정</button><span class="small soft" data-ypdets></span></div></div>
        <div class="yp-sec"><div class="yp-st">설정</div><div class="yp-chks"><label class="chk"><input type="checkbox" name="skip" ${(v.skip || []).includes(cy) ? 'checked' : ''}>${cy}년만 건너뛰기</label>
          <label class="chk"><input type="checkbox" name="off" ${v.off ? 'checked' : ''}>사용 안 함 (할일을 만들지 않음)</label></div></div>
        <p class="hint" style="margin:auto 0 0">해마다 이 날짜 ${this.AHEAD}일 전에 할일로 자동 추가됩니다. 만들어진 할일은 보통 할일처럼 고치거나 옮길 수 있습니다.</p>
      </div>
    </div>`;
    // 입력 칸 → 플랜 값
    const read = (b) => {
      const g = (n) => $(`[name=${n}]`, b);
      const skip = (v.skip || []).filter(y => y !== cy);
      if (g('skip').checked) skip.push(cy);
      return {
        text: g('text').value.trim(), month: +g('month').value, mode: g('mode').value, week: +g('week').value, part: g('part').value,
        day: Math.min(31, Math.max(1, Math.round(+g('day').value || 1))), days: Math.min(92, Math.max(1, Math.round(+g('days').value || 1))),
        off: g('off').checked, skip: skip.sort(),
      };
    };
    const draw = (b) => {
      const mode = $('[name=mode]', b).value;
      $$('[data-m]', b).forEach(s => { s.hidden = s.dataset.m !== mode; });
      $('[name=catNew]', b).hidden = $('[name=cat]', b).value !== '__new';
      const d = Object.assign({ id: p0 ? p0.id : '' }, read(b));
      const yrs = [...new Set([cy, cy === ty ? ty + 1 : ty])].sort();
      $('[data-yppv]', b).innerHTML = yrs.map(y => {
        const date = this.dateOf(d, y), end = addDaysStr(date, this.span(d) - 1);
        const st = p0 ? this.statusText(this.status(p0, y)) : '';
        const sk = this.skipped(d, y) ? ' <span class="badge gray">건너뜀</span>' : '';
        return `<div>${y}년: <b>${esc(end > date ? fmtMD(date) + ' ~ ' + fmtMD(end) : fmtMD(date))}</b>${sk}${st ? ` <span class="small soft">· ${st}</span>` : ''}</div>`;
      }).join('');
      $('[data-ypdets]', b).textContent = TodoX.detailSummary(det) || '없음';
    };
    Modal.open({
      title: p0 ? '연간 플랜 수정' : '연간 플랜 추가', size: 'lg', body,
      onMount: (b) => {
        enhanceTextarea($('[name=note]', b), { autoGrow: true });   // 할일 메모와 같은 기능: 자동 번호(1. ) · 글머리(* ) · 링크 표시 (util.js)
        draw(b);
        b.addEventListener('input', () => draw(b));
        b.addEventListener('change', (e) => {
          draw(b);
          if (e.target.matches('[name=cat]') && e.target.value === '__new') setTimeout(() => $('[name=catNew]', b).focus(), 0);
        });
        $('[data-ypdet]', b).addEventListener('click', async () => {
          const r = read(b), d = Object.assign({ text: r.text, date: this.dateOf(r, cy) }, det);
          if (await TodoX.detailDlg(d, '이 플랜으로 만들어지는 할일에 들어갈 설정입니다.')) { det = TodoX.detailVals(d); draw(b); }
        });
        if (!p0) setTimeout(() => $('[name=text]', b).focus(), 30);
      },
      buttons: [
        ...(p0 ? [{ text: '삭제', cls: 'danger', left: true, onClick: async () => {
          if (!await confirmDlg('이 연간 플랜을 삭제할까요?\n이미 들어간 할일 중 아직 안 한 것도 함께 지웁니다.', '삭제', true)) return false;
          Store.del('meta', p0.id);
          this.sync();
          toast('연간 플랜을 삭제했습니다'); App.render();
        } }] : []),
        { text: '취소' },
        { text: '저장', cls: 'primary', primary: true, onClick: (m) => {
          const b = m.body, r = read(b);
          if (!r.text) { toast('내용을 입력하세요'); return false; }
          let cat = $('[name=cat]', b).value;
          if (cat === '__new') {
            cat = $('[name=catNew]', b).value.trim();
            if (!cat) { toast('새 분류 이름을 입력하세요'); return false; }
            this.addCat(cat);
          }
          det.checklist = (det.checklist || []).map(x => ({ t: x.t, d: false }));
          const now = new Date().toISOString();
          const rec = Object.assign({}, p0 || { id: uid('YP'), kind: 'yplan', createdAt: now }, r, { cat }, det, { note: stripZws($('[name=note]', b).value).trim(), updatedAt: now });
          Store.put('meta', rec);
          this.sync();
          toast('연간 플랜을 저장했습니다'); App.render();
        } },
      ],
    });
  },

  /* ---------- PC: 큰 달력 '연간' 탭 ---------- */
  // 제목줄 오른쪽 (BigCal.head에서 부름)
  headHtml() {
    const y = this.curYear(), cur = y === +todayStr().slice(0, 4);
    return `<div class="dnav dnav-m">
      <button type="button" class="dnav-arr" data-ypy="-1" title="이전 해" aria-label="이전 해">‹</button>
      <button type="button" class="dnav-ttl yp-ytt" tabindex="-1">${y}년</button>
      <button type="button" class="dnav-arr" data-ypy="1" title="다음 해" aria-label="다음 해">›</button>
      <button type="button" class="dnav-now${cur ? ' is-cur' : ''}" data-ypy="0" ${cur ? 'disabled' : ''} title="올해로">올해</button></div>
      <button class="btn primary" data-a="ypadd">+ 플랜 추가</button>
      <span class="yp-cats">${this.catList().map(c => `<span class="badge yp-badge" style="--c:${this.catColor(c)}">${esc(c)}</span>`).join('')}</span>`;
  },
  // 칩 안 글자: 내용 + 날짜 + 상태
  chipHtml(p, y, cut) {
    const date = this.dateOf(p, y), end = addDaysStr(date, this.span(p) - 1), skip = this.skipped(p, y), st = skip ? '' : this.status(p, y);
    const tip = [p.text, this.whenLabel(p), (end > date ? fmtMD(date) + ' ~ ' + fmtMD(end) : fmtMD(date)), p.cat, skip ? (p.off ? '사용 안 함' : y + '년 건너뜀') : this.statusText(st)].filter(Boolean).join(' · ');
    return `<span class="yp-chip${skip ? ' off' : ''}${st === 'done' ? ' done' : ''}" data-yp="${p.id}" data-ypyear="${y}" style="--c:${this.catColor(p.cat || '')}" title="${esc(tip)}">`
      + `${st === 'done' ? '✓ ' : st === 'made' ? '<i class="yp-dot"></i>' : ''}<b>${esc(p.text)}</b><small>${esc(fmtMD(date))}${end > date ? '~' : ''}</small>${cut ? ' →' : ''}</span>`;
  },
  render(main) {
    const y = this.curYear(), today = todayStr(), ty = +today.slice(0, 4);
    const nowM = y === ty ? +today.slice(5, 7) : 0, nowD = +today.slice(8);
    const nowW = nowD >= 29 ? 5 : Math.ceil(nowD / 7);
    const keep = (() => { const w = $('.yp-wrap', main); return w ? w.scrollTop : 0; })();   // 다시 그릴 때 표 안 스크롤 위치 유지
    const plans = this.plans();
    const hint = plans.length
      ? `빈 칸을 누르면 그 달·주에 플랜 추가 · 칩을 누르면 수정 · 날짜 ${this.AHEAD}일 전에 할일로 자동 추가 &nbsp;<i class="yp-dot"></i>할일에 들어감 · ✓ 완료 · 흐린 칩 = 건너뜀/사용 안 함`
      : '등록된 연간 플랜이 없습니다. “+ 플랜 추가”나 빈 칸을 눌러 해마다 반복되는 계획을 넣어 보세요.';
    let h = `${BigCal.head(today.slice(0, 7))}<p class="yp-hint">${hint}</p>
      <div class="yp-wrap"><div class="yp-hrow"><span></span>${this.COLS.map(a => `<span><b>${a}</b></span>`).join('')}</div>`;
    for (let m = 1; m <= 12; m++) {
      // 이 달의 플랜 → 칸(주) 범위 · 줄(lane) 배정 (기간이 다음 달로 넘어가면 이 달 끝까지만 + →)
      const items = plans.filter(p => (+p.month || 1) === m).map(p => {
        const c0 = this.col(p, y), date = this.dateOf(p, y), end = addDaysStr(date, this.span(p) - 1);
        const sameM = end.slice(0, 7) === date.slice(0, 7), ed = +end.slice(8);
        const c1 = sameM ? Math.max(c0, ed >= 29 ? 5 : Math.ceil(ed / 7)) : 5;
        return { p, c0, c1, cut: !sameM, date };
      }).sort((a, b) => a.c0 - b.c0 || b.c1 - a.c1 || ko(a.date, b.date) || ko(a.p.text, b.p.text));
      const lanes = [];
      items.forEach(it => {
        let k = lanes.findIndex(e => e < it.c0);
        if (k < 0) { k = lanes.length; lanes.push(0); }
        lanes[k] = it.c1; it.ln = k;
      });
      const L = Math.max(1, lanes.length);
      h += `<div class="yp-row${m === nowM ? ' cur' : ''}" style="--ln:${L}"><span class="yp-m" style="grid-row:1 / span ${L}"><b>${m}</b>월</span>`;
      for (let w = 1; w <= 5; w++) {
        const now = m === nowM && w === nowW;
        h += `<span class="yp-cell${now ? ' now' : ''}" data-ypcell="${m}|${w}" style="grid-column:${w + 1};grid-row:1 / span ${L}" title="${m}월 ${this.COLS[w - 1]}에 플랜 추가">${now ? '<em>이번 주</em>' : ''}</span>`;
      }
      items.forEach(it => { h += `<span class="yp-slot" style="grid-column:${it.c0 + 1} / ${it.c1 + 2};grid-row:${it.ln + 1}">${this.chipHtml(it.p, y, it.cut)}</span>`; });
      h += '</div>';
    }
    h += '</div>';
    main.innerHTML = h;
    // 높이: 표 끝이 왼쪽 아래 '동기화됨' 칸 윗선(맥주잔 아래 연한 선)에 맞게 (큰 달력 달 보기와 같은 계산)
    //   달마다 칸 높이 = 남는 높이 ÷ 12 (최소 56px) / 한 달에 플랜이 많아 넘치면 표 안에서 스크롤
    const wrap = $('.yp-wrap', main), sb = $('#sync-bar');
    if (wrap && sb) {
      const bottom = Math.min(sb.getBoundingClientRect().top, window.innerHeight - sb.offsetHeight);
      const fit = Math.max(360, Math.floor(bottom - wrap.getBoundingClientRect().top - 3));
      const hh = $('.yp-hrow', wrap).offsetHeight;
      wrap.style.maxHeight = fit + 'px';
      wrap.style.setProperty('--rowh', Math.max(56, Math.floor((fit - hh - 4) / 12) - 1) + 'px');
      wrap.scrollTop = keep;
    }
    main.onclick = (e) => {
      const mb = e.target.closest('[data-mode]'); if (mb) { BigCal.mode = mb.dataset.mode; App.go('calendar', {}); return; }
      const yb = e.target.closest('[data-ypy]');
      if (yb) { const n = +yb.dataset.ypy; this.year = n ? this.curYear() + n : 0; App.render(); return; }
      if (e.target.closest('[data-a=ypadd]')) { this.edit(null, { year: y }); return; }
      const ch = e.target.closest('[data-yp]'); if (ch) { this.edit(ch.dataset.yp, { year: +ch.dataset.ypyear }); return; }
      const c = e.target.closest('[data-ypcell]');
      if (c) { const [m, w] = c.dataset.ypcell.split('|').map(Number); this.edit(null, { year: y, month: m, mode: 'week', week: w }); }
    };
    main.onchange = main.oninput = null;
  },

  /* ---------- PC: 큰 달력 달 보기의 흐린 칩 ---------- */
  calChip(o) {
    return `<span class="bc-item yp-cal" data-yp="${o.p.id}" data-ypyear="${o.y}" style="--c:${this.catColor(o.p.cat || '')}" title="${esc(['연간 플랜', o.p.text, this.rangeLabel(o), this.statusText(this.status(o.p, o.y))].filter(Boolean).join(' · '))}"><span class="yp-tag">[연간]</span> ${esc(o.p.text)}</span>`;
  },

  /* ---------- 모바일: 일정 탭 '연간' (달마다 목록) ---------- */
  mobileHtml() {
    const y = this.curYear(), today = todayStr(), ty = +today.slice(0, 4), nowM = y === ty ? +today.slice(5, 7) : 0;
    const plans = this.plans();
    let h = `<div class="panel" style="padding:8px 10px"><div class="mc-head" style="margin:0"><span class="mc-title">${y}년 연간 플랜</span>
      <button type="button" class="mc-nav" data-ypy="-1" aria-label="이전 해">‹</button>
      <button type="button" class="mc-today" data-ypy="0">올해</button>
      <button type="button" class="mc-nav" data-ypy="1" aria-label="다음 해">›</button></div></div>`;
    for (let m = 1; m <= 12; m++) {
      const list = plans.filter(p => (+p.month || 1) === m).map(p => ({ p, date: this.dateOf(p, y) })).sort((a, b) => ko(a.date, b.date) || ko(a.p.text, b.p.text));
      h += `<div class="m-sec-t${m === nowM ? ' yp-mcur' : ''}">${m}월${m === nowM ? ' <span class="badge">이번 달</span>' : ''}<span class="m-grow"></span><button type="button" class="btn sm ghost" data-ypaddm="${m}" aria-label="${m}월에 플랜 추가">+</button></div>`;
      if (!list.length) { h += '<div class="small muted" style="padding:0 4px 4px">없음</div>'; continue; }
      h += '<div class="m-evs">' + list.map(({ p, date }) => {
        const end = addDaysStr(date, this.span(p) - 1), skip = this.skipped(p, y), st = skip ? '' : this.status(p, y);
        const bits = [this.whenLabel(p), end > date ? fmtMD(date) + ' ~ ' + fmtMD(end) : fmtMD(date), skip ? (p.off ? '사용 안 함' : '건너뜀') : this.statusText(st)].filter(Boolean);
        return `<div class="m-ev click${skip ? ' past' : ''}" data-ypo="${p.id}" data-ypyear="${y}">${this.catBadge(p)}
          <span class="m-ev-b"><b>${st === 'done' ? '✓ ' : ''}${esc(p.text)}</b><span class="small soft">${esc(bits.join(' · '))}</span></span></div>`;
      }).join('') + '</div>';
    }
    return h;
  },
};

/* ---------- 스타일 (PC · 모바일 공용) ---------- */
(function () {
  const st = document.createElement('style');
  st.textContent = `
.badge.yp-badge { background: color-mix(in srgb, var(--c) 16%, var(--surface)); color: var(--c); }
.yp-dot { display: inline-block; width: 7px; height: 7px; border-radius: 50%; background: var(--c, var(--accent)); margin-right: 4px; vertical-align: 1px; }
.yp-cats { display: inline-flex; gap: 6px; flex-wrap: wrap; align-items: center; }
.dnav > button.yp-ytt, .dnav > button.yp-ytt:hover { cursor: default; background: transparent; width: 104px; }
.yp-hint { margin: -4px 2px 8px; font-size: 12.5px; color: var(--ink-mute); }
/* 연간 표: 큰 달력 달 보기(.bc2)와 같은 틀 · 글자 */
.yp-wrap { background: var(--surface); border: 2px solid var(--frame); border-radius: 12px; overflow-x: hidden; overflow-y: auto; overscroll-behavior: contain; }
.yp-hrow, .yp-row { display: grid; grid-template-columns: 72px repeat(5, minmax(0, 1fr)); }
.yp-hrow { position: sticky; top: 0; z-index: 3; background: var(--surface); border-bottom: 1px solid var(--line-strong); }
.yp-hrow span { display: flex; align-items: baseline; justify-content: center; gap: 6px; padding: 9px 4px 8px; white-space: nowrap; }
.yp-hrow span + span { border-left: 1px solid var(--line); }
.yp-hrow b { font-size: 17px; font-weight: 800; color: var(--ink); }
.yp-row { min-height: var(--rowh, 64px); grid-template-rows: repeat(var(--ln), minmax(34px, auto)); border-bottom: 1px solid var(--line); }
.yp-row:last-child { border-bottom: 0; }
.yp-m { grid-column: 1; display: flex; align-items: center; justify-content: center; gap: 1px; color: var(--ink-soft); font-size: 14px; font-weight: 700; }
.yp-m b { font-size: 21px; font-weight: 800; color: var(--ink); line-height: 26px; }
.yp-row.cur .yp-m { color: var(--accent-ink); }
.yp-row.cur .yp-m b { color: var(--accent-ink); }
.yp-row.cur { background: color-mix(in srgb, var(--accent-soft) 45%, transparent); }
.yp-cell { border-left: 1px solid var(--line); cursor: pointer; position: relative; }
.yp-cell:hover { background: var(--tint-2); }
.yp-row.cur .yp-cell:hover { background: var(--accent-soft); }
.yp-cell.now { background: var(--accent-soft); box-shadow: inset 0 0 0 2px var(--accent-line); }
.yp-cell em { position: absolute; right: 6px; bottom: 4px; font-style: normal; font-size: 11.5px; font-weight: 800; color: var(--accent-ink); pointer-events: none; }
.yp-slot { z-index: 1; min-width: 0; padding: 3px 5px; pointer-events: none; display: flex; align-items: center; }
/* 칩: 큰 달력 하루 일정(.bc-item)과 같은 모양 — 왼쪽 색 띠 + 연한 바탕 + 진한 굵은 글씨 */
.yp-chip { pointer-events: auto; cursor: pointer; display: flex; align-items: center; gap: 5px; width: 100%; min-width: 0; padding: 4px 8px 4px 7px; border-left: 4px solid var(--c); border-radius: 4px;
  background: color-mix(in srgb, var(--c) 15%, var(--surface)); color: color-mix(in srgb, var(--c) 55%, #10202E); font-size: 13px; white-space: nowrap; overflow: hidden; }
.yp-chip b { font-weight: 700; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
.yp-chip small { flex: none; font-size: 11.5px; font-weight: 600; opacity: .7; }
.yp-chip:hover { background: color-mix(in srgb, var(--c) 25%, var(--surface)); }
.yp-chip.done b { text-decoration: line-through; text-decoration-thickness: 1px; opacity: .75; }
.yp-chip.off { opacity: .45; position: relative; border-left: 0; padding-left: 11px; border-radius: 0 4px 4px 0; }
/* 점선 띠: 테두리(border dashed)는 둥근 모서리에서 휘어 보이므로, 곧은 띠를 따로 그린다 */
.yp-chip.off::before, .bc-item.yp-cal::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 4px;
  background: repeating-linear-gradient(to bottom, var(--c) 0 4px, transparent 4px 7px); }
.bc2 .bc2-items .bc-item.yp-cal, .bc-item.yp-cal { --c: var(--ink-soft); position: relative; border-left: 0; padding-left: 10px; border-radius: 0 4px 4px 0; background: transparent; color: var(--ink-soft); font-weight: 600; opacity: .85; }
.bc-item.yp-cal::before { width: 3px; }
.yp-tag { color: var(--accent-ink); font-weight: 800; white-space: nowrap; }   /* 할일 목록의 [연간]과 같은 색 */
.m-ev > .yp-tag { flex: none; margin-top: 1px; }
.bc2 .bc2-items .bc-item.yp-cal:hover { background: color-mix(in srgb, var(--c) 14%, var(--surface)); opacity: 1; }
.yp-chks { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; }
/* 플랜 추가·수정 창: 왼쪽 입력 / 오른쪽 확인·설정 (좁은 화면은 한 줄로) */
.yp-ed { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 18px; align-items: stretch; }
.yp-ed [hidden] { display: none !important; }
.yp-ed-main { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
.yp-f { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.yp-f > label, .yp-st { font-size: 13.5px; font-weight: 700; color: var(--ink-soft); }
.yp-f > label.req::after { content: ' *'; color: var(--danger); }
.yp-f input[type=text] { width: 100%; }
.yp-f2 { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 14px 24px; }
.yp-ed .row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.yp-ed .hint { font-size: 12px; color: var(--ink-mute); white-space: nowrap; }
.yp-ed-side .hint { white-space: normal; }
.yp-ed textarea { min-height: 112px; }
.yp-ed-side { display: flex; flex-direction: column; gap: 14px; padding: 14px; background: var(--tint); border: 1px solid var(--line); border-radius: 10px; min-width: 0; }
.yp-sec { display: flex; flex-direction: column; gap: 6px; }
.yp-pv { font-size: 14px; line-height: 1.7; }
@media (max-width: 720px) { .yp-ed, .yp-f2 { grid-template-columns: 1fr; } }
.m-sec-t.yp-mcur { color: var(--accent-ink); }
`;
  document.head.appendChild(st);
})();
