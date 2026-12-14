/* =========================================================
   calendar.js — 일정(시험 일정·직전 보강·영어 시험·기타) / 미니 달력 / 큰 달력 / 날짜 요약 / 큰 달력의 목록 보기
   event: { type:'exam'|'pre'|'weekend'|'etc', date(시작일), endDate(기간일 때 끝날, 아니면 ''),
            start, end(시간, 선택), school, grades:[학년…](여러 개), classId(기타 일정의 대상이 반일 때), title, memo,
            ※ 대상 필수: 시험 일정·직전 보강·영어 시험 = 학교 + 학년 / 기타 일정 = 학교 + 학년 또는 반 (둘 중 하나)
            year, semester, kind:'mid'|'final' }  ← 시험 일정만 (학교·학년과 함께 필수) — 시험+교재의 시험 기간이 이것으로 자동 연동
   ※ 예전 기록의 grade(학년 하나)도 그대로 읽는다 (evGrades)
   ※ 영어 시험의 저장 키는 예전 이름 'weekend'를 그대로 쓴다 (하루짜리 일정)
   ※ 시험+교재 탭의 시험 기간은 학교·학년·연도·학기·중간/기말이 같은 '시험 일정'에서 자동으로 가져온다 (Exams.syncDates)
   ※ 공휴일: type 'holiday', { date, endDate, title(이름) } — '공휴일 관리' 창(HolidayManager → HolidayModal)으로만 입력·수정·삭제.
      공휴일에는 수업이 없다고 본다: 출석부는 '휴'(누를 수 없음, 기록이 있으면 그대로) · 수업일지는 작성 대상에서 뺀다
      (미니 달력 '일지 미작성' 없음 · 수업일지/날짜 요약에 안내, '그래도 일지 쓰기' 가능) · 결석 예정 등록 불가. 시간표에는 영향 없음
   ※ 큰 달력의 목록 보기: 시작일의 연도로 '올해(+내년 이후)' / '이전 해'를 나눠 보여준다 (1월 1일이 되면 저절로 넘어감)
   ※ 월초 공휴일 확인 창(HolidayRemind): 달마다 처음 열 때 띄움. 확인 = 다음에 또 뜸 / 완료 = 그 달은 다시 안 뜸
      (완료 기록 meta: id HR_YYYYMM, { kind:'hol_done', ym, createdAt })
   ========================================================= */
const EVENT_TYPES = {
  exam: { label: '시험 일정' },
  pre: { label: '직전 보강' },
  weekend: { label: '영어 시험' },      // 키는 예전 '주말 보강'의 것을 그대로 사용
  etc: { label: '기타 일정' },
  holiday: { label: '공휴일' },          // 공휴일 추가 창으로만 입력 (일정 추가 창의 종류에는 없음)
};
const EXAM_KIND = { mid: '중간', final: '기말' };
const NEED_TIME = { pre: true };          // 직전 보강만 시간 필수
const ONE_DAY = { weekend: true };        // 영어 시험은 하루짜리 (기간 없음)
const NO_TITLE = { pre: true, weekend: true };   // 직전 보강·영어 시험: 제목 없음 (종류 + 학교·학년이 그 자체로 이름)

// 시험정보(시험 범위 기록) 표시용
function examTitle(ex) {
  return schoolGradeLabel(ex.school, ex.grade).replace(/^학교미정 /, '') + ' ' + (EXAM_KIND[ex.kind] || '') + '고사';
}
// 날짜가 속한 학기 (3~8월 1학기 / 9~12월 2학기 / 1~2월은 지난해 2학기) — 시험 일정의 연도·학기 기본값
function evTerm(d) {
  if (!isYmd(d)) { const n = new Date(); return { year: n.getFullYear(), sem: n.getMonth() >= 6 ? 2 : 1 }; }
  const y = +d.slice(0, 4), m = +d.slice(5, 7);
  return m >= 3 && m <= 8 ? { year: y, sem: 1 } : m >= 9 ? { year: y, sem: 2 } : { year: y - 1, sem: 2 };
}
function evType(ev) { return EVENT_TYPES[ev.type] ? ev.type : 'etc'; }
// 일정의 학년 목록 (예전 기록은 grade 하나)
function evGrades(ev) {
  const gs = Array.isArray(ev.grades) ? ev.grades : (ev.grade ? [ev.grade] : []);
  return [...new Set(gs.map(Number).filter(Boolean))].sort((a, b) => a - b);
}
// 학교가 있으면 "1·2", 없으면 "고1·2" / 학교급이 섞이면 "중3·고1"
function gradesLabel(gs, withLevel) {
  if (!gs.length) return '';
  if (!withLevel) return gs.map(gradeNum).join('·');
  const pre = (g) => gradeLabel(g).slice(0, 1);
  return gs.map((g, i) => (i && pre(g) === pre(gs[i - 1]) ? gradeNum(g) : gradeLabel(g))).join('·');
}
function eventTarget(ev) {
  if (ev.classId) { const c = Store.get('classes', ev.classId); return c ? c.name : '(삭제된 반)'; }   // 기타 일정: 반이 대상
  const gs = evGrades(ev);
  if (ev.school) return schoolShort(ev.school) + gradesLabel(gs, false);
  return gradesLabel(gs, true);
}
function eventTitle(ev) {
  const tg = eventTarget(ev), tt = NO_TITLE[evType(ev)] ? '' : ev.title;   // 직전 보강·영어 시험은 예전에 넣은 제목도 쓰지 않음
  return EVENT_TYPES[evType(ev)].label + (tg ? ' ' + tg : '') + (tt ? ' · ' + tt : '');
}
// 달력 띠·칸에 쓰는 짧은 이름: "금천고1·2 기말" / "영어 시험 금천고1"
function eventShort(ev) {
  const tg = eventTarget(ev);
  if (evType(ev) === 'holiday') return ev.title || '공휴일';
  if (evType(ev) === 'exam') return (tg ? tg + ' ' : '') + (ev.title || '시험');
  const tt = NO_TITLE[evType(ev)] ? '' : ev.title;                          // 직전 보강·영어 시험은 제목 없음
  return EVENT_TYPES[evType(ev)].label + (tg ? ' ' + tg : '') + (tt ? ' · ' + tt : '');
}
// 종류 라벨 + 글자 (날짜 요약의 다가오는 일정·일정 / 큰 달력이 같은 것을 씀)
//   라벨: 시험 · 기타 · 영어(영어 시험) · 직보(직전 보강) / 공휴일은 라벨 없음
//   글자: 라벨에 이미 있는 종류 이름은 빼서 같은 말이 두 번 나오지 않게
const EV_TAG = { exam: ['red', '시험'], etc: ['purple', '기타'], weekend: ['orange', '영어'], pre: ['green', '직보'] };
function evTagHtml(ev, extra) { const g = EV_TAG[evType(ev)]; return g ? `<span class="badge ${g[0]}${extra ? ' ' + extra : ''}">${g[1]}</span> ` : ''; }
function evText(ev) {
  const ty = evType(ev);
  if (NO_TITLE[ty]) return eventTarget(ev) || EVENT_TYPES[ty].label;
  // 제목 없는 시험 일정: '시험' 라벨이 있으므로 '금천고2 시험' 대신 '금천고2 기말'
  if (ty === 'exam' && !ev.title) return [eventTarget(ev), EXAM_KIND[ev.kind] || ''].filter(Boolean).join(' ') || EVENT_TYPES.exam.label;
  const t = eventShort(ev), lb = EVENT_TYPES.etc.label;
  return ty === 'etc' && t.startsWith(lb) ? t.slice(lb.length).replace(/^ (· )?/, '') || lb : t;
}
function eventTime(ev) { return ev.start ? ev.start + (ev.end ? '~' + ev.end : '') : ''; }
function evEnd(ev) { return isYmd(ev.endDate) && ev.endDate > ev.date ? ev.endDate : ev.date; }
function isRange(ev) { return evEnd(ev) !== ev.date; }
function eventDates(ev) {
  if (!isYmd(ev.date)) return [];
  const end = evEnd(ev), out = [];
  let d = ev.date;
  for (let i = 0; i < 62 && d <= end; i++) { out.push(d); d = addDaysStr(d, 1); }
  return out;
}
function eventRangeLabel(ev) { return isRange(ev) ? fmtMD(ev.date) + ' ~ ' + fmtMD(evEnd(ev)) : fmtMD(ev.date); }

// 기간 띠 색: 같은 학교·학년의 같은 종류(·제목)는 같은 색
const BAR_COLORS = ['#DC5359', '#2B7FC1', '#2A9468', '#8A6CCB', '#D68A1C', '#1F98A6', '#C2537C', '#5C7F2C', '#3E5FBF', '#A0662B'];
function barKey(ev) { return evType(ev) + '|' + (ev.classId || '') + '|' + (ev.school || '') + '|' + evGrades(ev).join(',') + '|' + (ev.title || '') + (evType(ev) === 'exam' ? '' : '|' + ev.id); }
// 화면에 보이는 기간 일정들에 색을 차례로 배정 → 서로 다른 일정은 다른 색
function barColorMap(list) {
  const map = {};
  let n = 0;
  list.forEach(ev => { const k = barKey(ev); if (!(k in map)) map[k] = BAR_COLORS[n++ % BAR_COLORS.length]; });
  return map;
}

/* 날짜별 일정 색인: { 'YYYY-MM-DD': { exam:[], pre:[], weekend:[], etc:[] } } */
const CalIndex = {
  build() {
    const idx = {};
    const slot = (d) => (idx[d] = idx[d] || { exam: [], pre: [], weekend: [], etc: [], holiday: [] });
    Store.all('events').forEach(ev => eventDates(ev).forEach(d => slot(d)[evType(ev)].push(ev)));
    Object.values(idx).forEach(o => Object.keys(o).forEach(k => o[k].sort((a, b) => ko(a.start, b.start) || ko(eventShort(a), eventShort(b)))));
    return idx;
  },
};

/* ---------- 공휴일 ---------- */
const Holidays = {
  // 공휴일 날짜 → 이름 { 'YYYY-MM-DD': '추석' } (기간이면 그 안의 날짜 모두)
  map() {
    const m = {};
    Store.all('events').filter(ev => evType(ev) === 'holiday').forEach(ev => eventDates(ev).forEach(d => { m[d] = m[d] ? m[d] + ', ' + eventShort(ev) : eventShort(ev); }));
    return m;
  },
  has(d, map) { return !!(map || this.map())[d]; },
  name(d) { return this.map()[d] || ''; },
  // 그 달(YYYY-MM)에 걸친 공휴일 일정
  ofMonth(ym) {
    return Store.all('events').filter(ev => evType(ev) === 'holiday' && isYmd(ev.date) && ev.date.slice(0, 7) <= ym && evEnd(ev).slice(0, 7) >= ym)
      .sort((a, b) => ko(a.date, b.date));
  },
};

/* ---------- 공휴일 추가·수정 창 ---------- */
const HolidayModal = {
  // onSaved: 저장·삭제 뒤 부를 함수 (월초 확인 창의 목록 갱신용)
  open(id, preset = {}, onSaved) {
    const ev = id ? Store.get('events', id) : null;
    const v = ev || { date: preset.date || App.selDate, endDate: '', title: '' };
    const ranged = isRange(v);
    const body = `<div class="form ev-form">
      <label class="req">날짜</label><div class="row" style="flex-wrap:nowrap;gap:6px"><input type="date" name="date" value="${esc(v.date)}" style="width:148px">
        <label class="chk"><input type="checkbox" name="ranged" ${ranged ? 'checked' : ''}>기간</label>
        <span data-endwrap ${ranged ? '' : 'class="off"'}>~ <input type="date" name="endDate" value="${esc(ranged ? v.endDate : '')}" ${ranged ? '' : 'disabled'} style="width:148px"></span></div>
      <label class="req">이름</label><input type="text" name="title" value="${esc(v.title || '')}" placeholder="예: 추석, 개천절, 학원 휴무" maxlength="30">
      <div></div><div class="hint">이 날은 출석부에 '휴'로 표시되고, 수업일지를 쓰지 않아도 됩니다. (시간표는 그대로)</div>
    </div>`;
    Modal.open({
      title: ev ? '공휴일 수정' : '공휴일 추가', size: 'md', body,
      onMount: (b) => {
        const chk = $('[name=ranged]', b), endIn = $('[name=endDate]', b), wrap = $('[data-endwrap]', b), dIn = $('[name=date]', b);
        chk.addEventListener('change', () => {
          endIn.disabled = !chk.checked;
          wrap.classList.toggle('off', !chk.checked);
          if (chk.checked && (!endIn.value || endIn.value <= dIn.value) && isYmd(dIn.value)) endIn.value = addDaysStr(dIn.value, 1);
        });
        setTimeout(() => $('[name=title]', b).focus(), 30);
      },
      buttons: [
        ...(ev ? [{ text: '삭제', cls: 'danger', left: true, onClick: async () => {
          if (!await confirmDlg('이 공휴일을 삭제할까요?', '삭제', true)) return false;
          Store.del('events', ev.id);
          toast('공휴일을 삭제했습니다'); App.render();
          if (onSaved) onSaved();
        } }] : []),
        { text: '취소' },
        { text: '저장', cls: 'primary', primary: true, onClick: (m) => {
          const b = m.body;
          const ranged2 = $('[name=ranged]', b).checked;
          const rec = Object.assign({}, ev || { id: uid('EV'), createdAt: new Date().toISOString() }, {
            type: 'holiday', date: $('[name=date]', b).value, endDate: ranged2 ? $('[name=endDate]', b).value : '',
            start: '', end: '', school: '', grades: [], title: $('[name=title]', b).value.trim(), memo: (ev && ev.memo) || '',
          });
          if (!isYmd(rec.date)) { toast('날짜를 선택하세요'); return false; }
          if (!rec.title) { toast('공휴일 이름을 입력하세요'); return false; }
          if (ranged2) {
            if (!isYmd(rec.endDate)) { toast('끝나는 날짜를 선택하세요'); return false; }
            if (rec.endDate < rec.date) { toast('끝나는 날짜가 시작일보다 빠릅니다'); return false; }
            if (rec.endDate === rec.date) rec.endDate = '';
          }
          Store.put('events', rec);
          toast('공휴일을 저장했습니다');
          App.render();
          if (onSaved) onSaved();
        } },
      ],
    });
  },
};

/* ---------- 공휴일 관리 창 (연도별 목록 · 등록 · 수정 · 삭제) ---------- */
const HolidayManager = {
  year: null,
  open(year) {
    const all = () => Store.all('events').filter(ev => evType(ev) === 'holiday' && isYmd(ev.date));
    const thisY = +todayStr().slice(0, 4);
    this.year = year || this.year || +String(App.selDate || todayStr()).slice(0, 4) || thisY;
    const years = () => {
      const set = new Set([thisY - 1, thisY, thisY + 1, this.year]);
      all().forEach(ev => { set.add(+ev.date.slice(0, 4)); set.add(+evEnd(ev).slice(0, 4)); });
      return [...set].filter(Boolean).sort((a, b) => a - b);
    };
    const ofYear = (y) => all().filter(ev => +ev.date.slice(0, 4) <= y && +evEnd(ev).slice(0, 4) >= y).sort((a, b) => ko(a.date, b.date));
    const listHtml = () => {
      const hs = ofYear(this.year);
      return hs.length ? `<div class="list hm-list">${hs.map(ev => `<div class="list-item hm-row">
          <span class="when">${esc(eventRangeLabel(ev))} <span class="small muted">(${DOW[dowOf(ev.date)]}${isRange(ev) ? '~' + DOW[dowOf(evEnd(ev))] : ''})</span></span>
          <div class="what"><b>${esc(eventShort(ev))}</b></div>
          <span class="hm-act"><button type="button" class="btn sm ghost" data-hmedit="${ev.id}">수정</button><button type="button" class="btn sm ghost danger" data-hmdel="${ev.id}">삭제</button></span>
        </div>`).join('')}</div>`
        : `<div class="empty">${this.year}년에 등록된 공휴일이 없습니다.</div>`;
    };
    const headHtml = () => `<div class="hm-head"><select data-hmyear>${years().map(y => `<option value="${y}" ${y === this.year ? 'selected' : ''}>${y}년</option>`).join('')}</select>
      <span class="small soft">${ofYear(this.year).length}개</span></div>`;
    Modal.open({
      title: '공휴일 관리', size: 'md', autofocus: false,
      body: `<div data-hmhead>${headHtml()}</div><div data-hmlist>${listHtml()}</div>`,
      onMount: (b) => {
        const refresh = () => { $('[data-hmhead]', b).innerHTML = headHtml(); $('[data-hmlist]', b).innerHTML = listHtml(); };
        b.addEventListener('change', (e) => { if (e.target.matches('[data-hmyear]')) { this.year = +e.target.value; refresh(); } });
        b.addEventListener('click', async (e) => {
          const ed = e.target.closest('[data-hmedit]');
          if (ed) { HolidayModal.open(ed.dataset.hmedit, {}, refresh); return; }
          const dl = e.target.closest('[data-hmdel]');
          if (dl) {
            const ev = Store.get('events', dl.dataset.hmdel); if (!ev) return;
            if (!await confirmDlg(`'${eventShort(ev)}'(${eventRangeLabel(ev)}) 공휴일을 삭제할까요?`, '삭제', true)) return;
            Store.del('events', ev.id);
            toast('공휴일을 삭제했습니다'); App.render(); refresh();
          }
        });
        this._refresh = refresh;
      },
      buttons: [
        { text: '+ 공휴일 등록', left: true, onClick: () => {
          const sel = String(App.selDate || '');
          const date = sel.slice(0, 4) === String(this.year) ? sel : this.year + '-01-01';
          HolidayModal.open(null, { date }, () => { if (this._refresh) this._refresh(); });
          return false;
        } },
        { text: '닫기', cls: 'primary', primary: true },
      ],
    });
  },
};

/* ---------- 월초 공휴일 확인 창 (PC) ---------- */
const HolidayRemind = {
  shown: '',                   // 이번에 연 동안 이미 띄운 달 (확인을 누르면 다음에 열 때 다시 뜸)
  doneId(ym) { return 'HR_' + ym.replace('-', ''); },
  check() {
    if (!Store.firstPullDone) return;
    const ym = todayStr().slice(0, 7);
    if (this.shown === ym || Store.get('meta', this.doneId(ym))) return;
    this.shown = ym;
    const [Y, M] = ym.split('-').map(Number);
    const listHtml = () => {
      const hs = Holidays.ofMonth(ym);
      return hs.length ? hs.map(ev => `<div class="small">· ${esc(eventRangeLabel(ev))} <b>${esc(eventShort(ev))}</b></div>`).join('')
        : '<div class="small muted">아직 등록된 공휴일이 없습니다.</div>';
    };
    Modal.open({
      title: `${M}월 공휴일 확인`, size: 'sm', autofocus: false,
      body: `<p class="confirm-msg">${Y}년 ${M}월 공휴일·쉬는 날을 입력했는지 확인하세요.</p>
        <div class="small soft" style="margin:8px 0 4px">이번 달에 등록된 공휴일</div><div data-hrlist>${listHtml()}</div>
        <p class="small muted" style="margin:10px 0 0">확인: 다음에 열 때 다시 알려줍니다 · 완료: 이번 달은 다시 띄우지 않습니다</p>`,
      buttons: [
        { text: '공휴일 추가', left: true, onClick: (m) => {
          HolidayModal.open(null, { date: ym + '-01' }, () => { const el = $('[data-hrlist]', m.body); if (el) el.innerHTML = listHtml(); });
          return false;
        } },
        { text: '확인' },
        { text: '완료', cls: 'primary', primary: true, onClick: () => {
          Store.put('meta', { id: this.doneId(ym), kind: 'hol_done', ym, createdAt: new Date().toISOString() });
          toast(`${M}월 공휴일 확인을 완료했습니다`);
        } },
      ],
    });
  },
};

/* ---------- 미니 달력 (좌상단) ---------- */
const MiniCal = {
  month: null,
  bound: false,
  render() {
    const el = $('#mini-cal');
    if (!this.month) { const d = parseYmd(App.selDate); this.month = new Date(d.getFullYear(), d.getMonth(), 1); }
    const y = this.month.getFullYear(), m = this.month.getMonth();
    const today0 = todayStr();
    const first = new Date(y, m, 1);
    const start = addDays(first, -first.getDay());
    const last = new Date(y, m + 1, 0);
    const weeks = Math.ceil((first.getDay() + last.getDate()) / 7);
    // 할일 점 (반복 일정 회차 · 상기 포함, todo-ext.js)
    const tdIdx = TodoX.dotIndex(ymd(start), weeks * 7, today0);
    const today = todayStr();
    // 일지 미작성 수업이 있는 날 (오늘까지, 보이는 칸만 계산)
    const actCls = Store.all('classes').filter(c => c.active !== false);
    const noLog = (k) => k <= today && actCls.some(c => Lessons.needsLog(c, k));
    const hol = Holidays.map();                 // 공휴일은 날짜를 빨간색으로
    let h = `<div class="mc-head">
      <button class="mc-nav" data-mc="prev" aria-label="이전 달">‹</button>
      <button type="button" class="mc-title ym-btn" data-ympick title="년·월 이동">${y}년 ${m + 1}월 ▾</button>
      <button class="mc-today" data-mc="today">오늘</button><button class="mc-today" data-mc="big">큰 달력</button>
      <button class="mc-nav" data-mc="next" aria-label="다음 달">›</button>
    </div><div class="mc-grid">`;
    DOW.forEach((w, i) => { h += `<div class="mc-wd ${i === 0 ? 'sun' : i === 6 ? 'sat' : ''}">${w}</div>`; });
    for (let i = 0; i < weeks * 7; i++) {
      const d = addDays(start, i), k = ymd(d), o = tdIdx[k];
      const cls = ['mc-day'];
      if (d.getMonth() !== m) cls.push('other');
      if (d.getDay() === 0) cls.push('sun');
      if (d.getDay() === 6) cls.push('sat');
      if (k === today) cls.push('today');
      if (k === App.selDate) cls.push('sel');
      if (hol[k]) cls.push('hol');
      let dots = '';
      if (o) {
        if (o.late) dots += '<i class="dot-late"></i>';
        if (o.todo) dots += '<i class="dot-todo"></i>';
      }
      if (noLog(k)) dots += '<i class="dot-nolog"></i>';
      h += `<button class="${cls.join(' ')}" data-date="${k}"${hol[k] ? ` title="${esc(hol[k])}"` : ''}><span class="n">${d.getDate()}</span><span class="mc-dots">${dots}</span></button>`;
    }
    h += `</div><div class="mc-legend"><span><i class="dot-todo"></i>할일</span><span><i class="dot-late"></i>밀린 할일</span><span><i class="dot-nolog"></i>일지 미작성</span></div>`;
    el.innerHTML = h;
    if (!this.bound) {
      this.bound = true;
      el.addEventListener('click', (e) => {
        if (e.target.closest('[data-ympick]')) {
          MonthPick.open(this.month.getFullYear(), this.month.getMonth() + 1).then(r => { if (r) { this.month = new Date(r.y, r.m - 1, 1); this.render(); } });
          return;
        }
        const nav = e.target.closest('[data-mc]');
        if (nav) {
          const a = nav.dataset.mc;
          if (a === 'big') { App.go('calendar', { month: this.month.getFullYear() + '-' + pad(this.month.getMonth() + 1) }); return; }
          if (a === 'prev') this.month = new Date(this.month.getFullYear(), this.month.getMonth() - 1, 1);
          else if (a === 'next') this.month = new Date(this.month.getFullYear(), this.month.getMonth() + 1, 1);
          else { const t = new Date(); this.month = new Date(t.getFullYear(), t.getMonth(), 1); App.pickDate(todayStr()); return; }
          this.render();
          return;
        }
        const day = e.target.closest('[data-date]');
        if (day) App.pickDate(day.dataset.date);
      });
    }
  },
  showMonthOf(dateStr) { const d = parseYmd(dateStr); this.month = new Date(d.getFullYear(), d.getMonth(), 1); },
};


/* ---------- 큰 달력 ---------- */
const BigCal = {
  filters: { exam: true, pre: true, weekend: true, etc: true, holiday: true, plan: true },   // plan: 연간 플랜 (yearplan.js)
  userH: 0,                        // 끌어서 바꾼 높이 (큰 달력을 떠나면 초기화)
  mode: 'cal',                     // 'cal' 달력 / 'list' 목록 (EventsPage) / 'year' 연간 플랜 (yearplan.js) — 큰 달력을 떠나면 달력으로
  onLeave() { this.userH = 0; this.mode = 'cal'; },
  // 제목줄: 달력·목록 공통 (달력에서만 달 이동·종류 체크박스)
  head(mKey) {
    const list = this.mode === 'list', yr = this.mode === 'year', f = this.filters;
    const ypOk = typeof YearPlan !== 'undefined';
    return `<div class="page-head">
      <h1>큰 달력</h1>
      <div class="bc-mode">${[['cal', '달력'], ['list', '목록']].concat(ypOk ? [['year', '연간']] : []).map(([k, t]) => `<button type="button" data-mode="${k}" class="${this.mode === k ? 'active' : ''}">${t}</button>`).join('')}</div>
      ${yr ? YearPlan.headHtml() : `${list ? '' : NavBar.month(mKey, { prev: 'data-a="prev"', next: 'data-a="next"', now: 'data-a="this"', pick: 'data-ympick' })}
      <button class="btn primary" data-a="add">+ 일정 추가</button><button class="btn" data-a="addhol">공휴일 관리</button>
      ${list ? '' : `<span class="grow"></span>
      ${Object.keys(EVENT_TYPES).map(k => `<label class="chk"><input type="checkbox" data-f="${k}" ${f[k] ? 'checked' : ''}>${EVENT_TYPES[k].label}</label>`).join('')}${ypOk ? `<label class="chk"><input type="checkbox" data-f="plan" ${f.plan ? 'checked' : ''}>연간 플랜</label>` : ''}`}`}
    </div>`;
  },
  render(main, p) {
    if (this.mode === 'list') { EventsPage.render(main, p); return; }
    if (this.mode === 'year' && typeof YearPlan !== 'undefined') { YearPlan.render(main, p); return; }
    const base = p.month ? parseYmd(p.month + '-01') : parseYmd(App.selDate);
    const y = base.getFullYear(), m = base.getMonth();
    const mKey = y + '-' + pad(m + 1);
    const first = new Date(y, m, 1);
    const start = addDays(first, -first.getDay());
    const weeks = Math.ceil((first.getDay() + new Date(y, m + 1, 0).getDate()) / 7);
    const today = todayStr();
    const f = this.filters;
    const evs = Store.all('events').filter(ev => isYmd(ev.date) && f[evType(ev)]);
    const ranges = evs.filter(isRange).sort((a, b) => ko(a.date, b.date) || ko(evEnd(b), evEnd(a)));
    const singles = evs.filter(ev => !isRange(ev));
    // 달력에 쓰는 이름: 날짜 요약(다가오는 일정)과 같은 라벨(시험·기타·영어·직보) + 같은 글자 (evTagHtml · evText)
    const calHtml = (ev) => evTagHtml(ev, 'bc-tag') + esc(evText(ev));
    const colors = barColorMap(ranges.filter(ev => evEnd(ev) >= ymd(start) && ev.date <= ymd(addDays(start, weeks * 7 - 1))));
    // 연간 플랜: 시작일 칸에 흐린 칩 (yearplan.js · '연간 플랜' 체크로 켜고 끔)
    const ypOcc = f.plan && typeof YearPlan !== 'undefined' ? YearPlan.occurrences(ymd(start), ymd(addDays(start, weeks * 7 - 1))) : [];

    const bcHol = Holidays.map();
    let h = `${this.head(mKey)}<div class="bc2"><div class="bc2-wds">${DOW.map((w, i) => `<div class="bc-wd ${i === 0 ? 'sun' : i === 6 ? 'sat' : ''}">${w}</div>`).join('')}</div>`;

    for (let w = 0; w < weeks; w++) {
      const wd = Array.from({ length: 7 }, (_, i) => ymd(addDays(start, w * 7 + i)));
      const ws = wd[0], we = wd[6];
      // 이 주에 걸치는 기간 일정 → 줄(lane) 배정
      const lanes = [];
      const segs = [];
      ranges.forEach(ev => {
        const s = ev.date, e = evEnd(ev);
        if (e < ws || s > we) return;
        const c0 = s < ws ? 0 : wd.indexOf(s), c1 = e > we ? 6 : wd.indexOf(e);
        let ln = lanes.findIndex(end => end < c0);
        if (ln < 0) { ln = lanes.length; lanes.push(-1); }
        lanes[ln] = c1;
        segs.push({ ev, c0, c1, ln, contL: s < ws, contR: e > we });
      });
      h += `<div class="bc2-week" style="--lanes:${lanes.length}">`;
      wd.forEach((k, i) => {
        const d = parseYmd(k);
        const cls = ['bc2-cell'];
        if (d.getMonth() !== m) cls.push('other');
        if (i === 0) cls.push('sun');
        if (i === 6) cls.push('sat');
        if (bcHol[k]) cls.push('hol');                 // 공휴일은 날짜를 빨간색으로 (미니 달력과 같게)
        if (k === today) cls.push('today');
        const items = singles.filter(ev => ev.date === k).sort((a, b) => ko(a.start, b.start)).map(ev => {
          const tip = (ev.start ? ev.start + ' ' : '') + eventShort(ev);       // 마우스를 올리면 종류까지 전체 이름
          return `<span class="bc-item ${evType(ev)}" data-ev="${ev.id}" title="${esc(tip)}">${ev.start ? esc(ev.start) + ' ' : ''}${calHtml(ev)}</span>`;
        }).join('') + ypOcc.filter(o => o.date === k).map(o => YearPlan.calChip(o)).join('');
        h += `<div class="${cls.join(' ')}" data-date="${k}"><span class="n" title="${esc(fmtMD(k))} 날짜 요약 보기">${d.getDate()}</span><div class="bc2-items">${items}</div></div>`;
      });
      segs.forEach(sg => {
        const col = colors[barKey(sg.ev)];
        const label = (sg.contL ? '→ ' : '') + calHtml(sg.ev) + esc((sg.ev.start && !sg.contL ? ' ' + sg.ev.start : '') + (sg.contR ? '  →' : ''));
        h += `<div class="bc2-bar ${sg.contL ? 'cont-l' : 'tl'} ${sg.contR ? 'cont-r' : 'tr'}" data-ev="${sg.ev.id}" data-c0="${sg.c0}" data-c1="${sg.c1}"
          style="left:calc(${sg.c0 / 7 * 100}% + 3px);width:calc(${(sg.c1 - sg.c0 + 1) / 7 * 100}% - 6px);top:calc(var(--bar-top) + ${sg.ln} * var(--bar-h));background:${col}"
          title="${esc(eventShort(sg.ev) + ' (' + eventRangeLabel(sg.ev) + ')')}">${label}</div>`;
      });
      h += '</div>';
    }
    h += `</div><div class="bc2-resize" title="끌어서 달력 높이 조절"><span></span></div>`;
    main.innerHTML = h;

    // 높이: 처음에는 달력 끝이 왼쪽 아래 '동기화됨' 칸 윗선에 오도록 맞춤 (스크롤 없음)
    const box = $('.bc2', main);
    const grip = $('.bc2-resize', main);
    const minH = weeks * 70;
    const sb = $('#sync-bar');
    // 왼쪽 메뉴가 화면보다 길어 '동기화됨' 칸이 화면 밖이면 화면 아래에서 그 칸 높이만큼 띄움
    const bottom = Math.min(sb.getBoundingClientRect().top, window.innerHeight - sb.offsetHeight);
    const boxTop = box.getBoundingClientRect().top + main.scrollTop;      // 스크롤 맨 위 기준 위치
    const fit = bottom - boxTop - $('.bc2-wds', box).offsetHeight - grip.offsetHeight - 3;
    box.style.setProperty('--wh', Math.max(minH, this.userH || fit) / weeks + 'px');
    this.fitCells(box);
    let saved = 0;
    grip.addEventListener('mousedown', (e) => {
      e.preventDefault();
      const y0 = e.clientY, h0 = box.getBoundingClientRect().height - $('.bc2-wds', box).offsetHeight - 2;
      document.body.classList.add('resizing');
      const mv = (ev) => {
        const nh = Math.max(minH, h0 + ev.clientY - y0);
        box.style.setProperty('--wh', nh / weeks + 'px');
        saved = nh;
        // 아래로 끌면 화면도 따라 내려간다
        if (ev.clientY > window.innerHeight - 30) main.scrollTop += 20;
      };
      const up = () => {
        document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up);
        document.body.classList.remove('resizing');
        if (saved) this.userH = Math.round(saved);
        this.fitCells(box);                    // 높이가 바뀌면 '+N' 다시 계산
      };
      document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
    });
    grip.addEventListener('dblclick', () => { this.userH = 0; App.render(); });

    main.onclick = (e) => {
      if (e.target.closest('[data-ympick]')) {
        MonthPick.open(y, m + 1).then(r => { if (r) App.go('calendar', { month: r.y + '-' + pad(r.m) }); });
        return;
      }
      const mb = e.target.closest('[data-mode]');
      if (mb) { this.mode = mb.dataset.mode; App.go('calendar', { month: mKey }); return; }
      const a = e.target.closest('[data-a]');
      if (a) {
        const act = a.dataset.a;
        if (act === 'add') { EventModal.open(null, { date: App.selDate }); return; }
        if (act === 'addhol') { HolidayManager.open(); return; }
        let nm;
        if (act === 'prev') nm = new Date(y, m - 1, 1);
        else if (act === 'next') nm = new Date(y, m + 1, 1);
        else nm = new Date();
        App.go('calendar', { month: nm.getFullYear() + '-' + pad(nm.getMonth() + 1) });
        return;
      }
      const more = e.target.closest('[data-more]');
      if (more) { this.dayPop(more.dataset.more); return; }
      const yp = e.target.closest('[data-yp]');
      if (yp) { YearPlan.edit(yp.dataset.yp, { year: +yp.dataset.ypyear }); return; }
      const ev = e.target.closest('[data-ev]');
      if (ev) { EventModal.open(ev.dataset.ev); return; }
      const cell = e.target.closest('[data-date]');
      if (cell) App.pickDate(cell.dataset.date);
    };
    main.onchange = (e) => {
      const fi = e.target.closest('[data-f]');
      if (fi) { this.filters[fi.dataset.f] = fi.checked; App.go('calendar', { month: mKey }); }
    };
  },

  /* 칸에 다 안 들어가는 일정 → 가리고 칸 아래에 '+N' (누르면 그날 전체 목록 창 dayPop)
     · 하루 일정·연간 플랜 칩은 그 칸에서, 기간 띠는 걸친 칸 모두에서 하나로 센다
     · 처음 그릴 때 · 달력 높이를 끌어서 바꾼 뒤 다시 계산 */
  fitCells(box) {
    const MORE = 21;                                    // '+N' 줄 높이
    $$('.bc2-week', box).forEach(wk => {
      $$('.bc-more', wk).forEach(x => x.remove());
      $$('[data-ofh]', wk).forEach(x => { x.style.display = ''; x.removeAttribute('data-ofh'); });
      const cells = $$('.bc2-cell', wk), bars = $$('.bc2-bar', wk);
      const bottom = wk.getBoundingClientRect().bottom - 3, lim = bottom - MORE;
      const inCol = (bar, i) => +bar.dataset.c0 <= i && +bar.dataset.c1 >= i;
      const items = cells.map(c => $$('.bc2-items > *', c));
      const over = cells.map((c, i) => items[i].some(x => x.getBoundingClientRect().bottom > bottom)
        || bars.some(bar => inCol(bar, i) && bar.getBoundingClientRect().bottom > bottom));
      const cnt = cells.map(() => 0), hide = new Set(), hideBar = new Set();
      cells.forEach((c, i) => {                         // 넘치는 칸: '+N' 줄 자리까지 비움
        if (!over[i]) return;
        items[i].forEach(x => { if (x.getBoundingClientRect().bottom > lim) { hide.add(x); cnt[i]++; } });
        bars.forEach(bar => { if (inCol(bar, i) && bar.getBoundingClientRect().bottom > lim) hideBar.add(bar); });
      });
      hideBar.forEach(bar => { hide.add(bar); for (let i = +bar.dataset.c0; i <= +bar.dataset.c1; i++) cnt[i]++; });
      hide.forEach(x => { x.dataset.ofh = '1'; x.style.display = 'none'; });
      cells.forEach((c, i) => {
        if (cnt[i]) c.insertAdjacentHTML('beforeend', `<button type="button" class="bc-more" data-more="${c.dataset.date}" title="이 날 일정 모두 보기">+${cnt[i]}</button>`);
      });
    });
  },
  // 그날 일정 모두 (큰 달력에 켜 둔 종류만 · 기간 일정 포함 · 연간 플랜은 시작일) → 누르면 그 일정 창
  dayPop(d) {
    const f = this.filters, ORD = ['holiday', 'exam', 'pre', 'weekend', 'etc'];
    const evs = Store.all('events').filter(ev => isYmd(ev.date) && f[evType(ev)] && eventDates(ev).includes(d))
      .sort((a, b) => ORD.indexOf(evType(a)) - ORD.indexOf(evType(b)) || ko(a.start, b.start) || ko(eventShort(a), eventShort(b)));
    const yps = f.plan && typeof YearPlan !== 'undefined' ? YearPlan.occurrences(d, d).filter(o => o.date === d) : [];
    const evRow = (ev) => `<div class="list-item click" data-pev="${ev.id}"><span class="when">${isRange(ev) ? esc(eventRangeLabel(ev)) : (esc(eventTime(ev)) || '시간 없음')}</span>
      <div class="what">${evTagHtml(ev)}<b>${esc(evText(ev))}</b>${isRange(ev) && ev.start ? ` <span class="small muted">${esc(eventTime(ev))}</span>` : ''}</div></div>`;
    const ypRow = (o) => `<div class="list-item click" data-pyp="${o.p.id}" data-ypyear="${o.y}"><span class="when">${esc(YearPlan.rangeLabel(o))}</span>
      <div class="what">${YearPlan.upBadge(o)} <b>${esc(o.p.text)}</b></div></div>`;
    Modal.open({
      title: `${fmtMD(d)} 일정 ${evs.length + yps.length}개`, size: 'sm', autofocus: false,
      body: `<div class="list">${evs.map(evRow).join('')}${yps.map(ypRow).join('')}</div>`,
      onMount: (b, m) => {
        b.addEventListener('click', (e) => {
          const r = e.target.closest('[data-pev]');
          if (r) { m.close(); EventModal.open(r.dataset.pev); return; }
          const y = e.target.closest('[data-pyp]');
          if (y) { m.close(); YearPlan.edit(y.dataset.pyp, { year: +y.dataset.ypyear }); }
        });
      },
      buttons: [
        { text: '날짜 요약 보기', left: true, onClick: () => { App.pickDate(d); } },
        { text: '+ 일정 추가', onClick: () => { EventModal.open(null, { date: d }); } },
        { text: '닫기', cls: 'primary', primary: true },
      ],
    });
  },
};

/* ---------- 날짜 요약: 다가오는 일정 카드 (목록 / 타임라인) ---------- */
(function () {
  const st = document.createElement('style');
  st.textContent = `
.up-card h2 { display: flex; align-items: center; gap: 0; }
.bc2-cell { position: relative; }
.bc2-cell .n { cursor: pointer; }
.bc2-cell.hol .n { color: var(--danger); font-weight: 700; }
.hm-head { display: flex; align-items: center; gap: 10px; margin-bottom: 10px; }
.hm-head select { width: auto; min-width: 110px; }
.hm-list { max-height: 52vh; overflow-y: auto; }
.hm-row { display: flex; align-items: center; gap: 10px; }
.hm-row .when { min-width: 150px; }
.hm-row .what { flex: 1; }
.hm-act { display: flex; gap: 4px; flex-shrink: 0; }
.hm-act .danger { color: var(--danger); }
.bc2-cell .n:hover { text-decoration: underline; text-underline-offset: 3px; }
.bc-more { position: absolute; left: 6px; right: 6px; bottom: 3px; height: 18px; padding: 0 6px; border: 0; border-radius: 4px; background: transparent; text-align: left;
  font: inherit; font-size: 12.5px; font-weight: 800; color: var(--accent-ink); cursor: pointer; line-height: 18px; }
.bc-more:hover { background: var(--accent-soft); }
.up-tg { margin-left: auto; display: inline-flex; flex: none; border: 1px solid var(--line-strong); border-radius: 8px; overflow: hidden; letter-spacing: 0; }
.up-tg button { border: 0; background: var(--surface); padding: 3px 10px; font: inherit; font-size: 12.5px; font-weight: 600; color: var(--ink-soft); cursor: pointer; white-space: nowrap; }
.up-tg button + button { border-left: 1px solid var(--line-strong); }
.up-tg button.on { background: var(--accent); color: #fff; }
.up-card .up-tl, .up-card.v-tl .up-list { display: none; }
.up-card.v-tl .up-tl { display: block; }
.up-sec { font-size: 12.5px; font-weight: 700; color: var(--ink-soft); margin: 12px 0 2px; padding: 0 4px; }
.up-sec:first-child { margin-top: 0; }
.up-sec span { font-weight: 500; color: var(--ink-mute); margin-left: 4px; }
.up-list .list-item.up-now { box-shadow: inset 3px 0 0 var(--danger); padding-left: 10px; }
.up-kid { display: flex; align-items: center; gap: 2px; margin-top: 5px; font-size: 13px; color: var(--ink-soft); }
.up-kid .badge { font-size: 11px; }
.up-kid:hover span { text-decoration: underline; text-underline-offset: 2px; }
.up-rep { font-size: 12px; color: var(--ink-mute); }
.up-tl { min-width: 0; overflow: hidden; }
.up-grid { display: grid; grid-template-columns: 58px minmax(0, 1.7fr) repeat(var(--n1), minmax(0, 1fr)); width: 100%; min-width: 0; }
.up-hd { min-width: 0; overflow: hidden; white-space: nowrap; text-align: center; line-height: 1.15; padding: 3px 0 5px; color: var(--ink-soft); border-bottom: 1px solid var(--line); }
.up-hd b { display: block; font-size: 12px; font-weight: 700; color: var(--ink); }
.up-hd small { display: block; font-size: 10.5px; }
.up-hd.sun b, .up-hd.sun small { color: var(--danger); }
.up-hd.sat b, .up-hd.sat small { color: var(--sat); }
.up-hd.cur { border-radius: 6px 6px 0 0; }
.up-lb { min-width: 0; display: flex; align-items: center; height: calc(var(--nl, 1) * 12px + 18px); padding-right: 6px; font-size: 12.5px; font-weight: 700; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; border-bottom: 1px dashed var(--line); }
.up-lb.up-hd { height: auto; border-bottom: 1px solid var(--line); }
.up-c { position: relative; min-width: 0; overflow: hidden; height: calc(var(--nl, 1) * 12px + 18px); border-bottom: 1px dashed var(--line); background-image: linear-gradient(to right, var(--line) 1px, transparent 1px); }
.up-hd { border-left: 1px solid transparent; }
.up-hd.wk { border-left-color: var(--line-strong); }
.up-c.wk { background-image: linear-gradient(to right, var(--line-strong) 1px, transparent 1px); }
.up-hd.hol, .up-c.hol { background-color: var(--danger-soft); }
.up-hd.cur, .up-c.cur { background-color: var(--accent-soft); }
.up-bar { position: absolute; display: block; left: 0; right: 0; top: calc(9px + var(--ln, 0) * 12px); height: 10px; cursor: pointer; }
.up-bar.s { left: 2px; border-top-left-radius: 4px; border-bottom-left-radius: 4px; }
.up-bar.e { right: 2px; border-top-right-radius: 4px; border-bottom-right-radius: 4px; }
.up-dots { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; gap: 1px; pointer-events: none; z-index: 1; }
.up-dot { display: block; flex: none; width: 11px; height: 11px; border-radius: 50%; border: 1.5px solid var(--surface); cursor: pointer; pointer-events: auto; }
.up-dot.t-weekend { width: 10px; height: 10px; border-radius: 2px; transform: rotate(45deg); }
.up-bar:hover, .up-dot:hover { filter: brightness(.85); }
.up-bar.t-exam, .up-dot.t-exam { background: var(--danger); }
.up-bar.t-weekend, .up-dot.t-weekend { background: var(--warn); }
.up-bar.t-pre, .up-dot.t-pre { background: var(--ok); }
.up-bar.t-etc, .up-dot.t-etc { background: var(--early); }
.up-empty { grid-column: 1 / -1; padding: 14px 0; text-align: center; color: var(--ink-mute); font-size: 13px; }
.up-lg { display: flex; flex-wrap: wrap; gap: 4px 12px; margin-top: 8px; font-size: 11.5px; color: var(--ink-mute); }
.up-lg > span { display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; }
.up-lg .up-bar { position: static; width: 14px; height: 8px; cursor: default; }
.up-lg .up-dot { width: 9px; height: 9px; cursor: default; }
.up-lg .up-dot.t-weekend { width: 8px; height: 8px; }
.up-lg .up-lg-cur { background: var(--accent-soft); color: var(--accent-ink); padding: 0 6px; border-radius: 4px; }
`;
  document.head.appendChild(st);
})();

/* ---------- 날짜 요약 (오늘 / 달력에서 고른 날짜) ---------- */
const DayPage = {
  /* ---------- 다가오는 일정 카드 (2주) — 목록 / 타임라인 ----------
     · 진행 중: 보고 있는 날짜에 걸친 시험 (예전 '시험 일정' 카드를 합침)
     · 합치기: 같은 학교 · 학년(시험 학년 안)의 영어 시험(시험 기간 안) · 직전 보강(시작 7일 전 ~ 끝날)은 그 시험 줄 아래 작은 줄로
     · 목록: 진행 중 / 이번 주 / 다음 주 / 다다음 주로 나눔 · D-3 이내 빨강, D-7 이내 주황 · 같은 기타 일정이 반복되면 '○와 같은 일정'
     · 타임라인: 대상(학교·학년 / 반)마다 한 줄, 2주를 하루 한 칸으로 — 시험·기간 일정은 막대, 하루 일정은 점. 카드 너비 안에서만 그림 */
  upView: (() => { try { return localStorage.getItem('mg77_upview') === 'tl' ? 'tl' : 'list'; } catch (e) { return 'list'; } })(),
  setUpView(v, card) {
    this.upView = v === 'tl' ? 'tl' : 'list';
    try { localStorage.setItem('mg77_upview', this.upView); } catch (e) {}
    if (!card) return;
    card.classList.toggle('v-tl', this.upView === 'tl');
    $$('[data-upv]', card).forEach(b => b.classList.toggle('on', b.dataset.upv === this.upView));
  },
  // ongoing: 보고 있는 날짜에 걸친 시험 → { end14, ongoing, rows(합쳐지지 않은 다가오는 일정), kids{시험id:[합친 일정]} }
  upData(date, ongoing) {
    const end14 = addDaysStr(date, 14);
    const byDate = (a, b) => ko(a.date, b.date) || ko(a.start, b.start);
    const all = Store.all('events').filter(ev => isYmd(ev.date));
    const ups = all.filter(ev => ev.date > date && ev.date <= end14);
    ongoing = ongoing.slice().sort(byDate);
    const exams = ongoing.concat(ups.filter(ev => evType(ev) === 'exam').sort(byDate));
    const under = (ch, ex) => {                       // 같은 학교 + 일정의 학년이 모두 시험 학년 안
      if (!ex.school || ch.school !== ex.school || ch.classId) return false;
      const eg = evGrades(ex), cg = evGrades(ch);
      return cg.length > 0 && cg.every(g => eg.includes(g));
    };
    // inToday: 보고 있는 날짜의 일정도 합침 (타임라인용 — 다음 날이 되기 전까지 보이게)
    const pickKids = (inToday) => {
      const kids = {}, used = new Set();
      exams.forEach(ex => {
        const s = ex.date, e = evEnd(ex), ps = addDaysStr(s, -7);
        kids[ex.id] = all.filter(ch => !used.has(ch.id) && (inToday ? ch.date >= date : ch.date > date) && under(ch, ex)
          && ((evType(ch) === 'weekend' && ch.date >= s && ch.date <= e) || (evType(ch) === 'pre' && ch.date >= ps && ch.date <= e))).sort(byDate);
        kids[ex.id].forEach(ch => used.add(ch.id));
      });
      return { kids, used };
    };
    const { kids, used } = pickKids(false);
    // 타임라인: 보고 있는 날짜에 걸친 시험 외 일정(하루 일정 · 오늘까지 이어지는 기간 일정)도 넣음
    const tl = pickKids(true);
    const nowEvs = all.filter(ev => evType(ev) !== 'exam' && ev.date <= date && evEnd(ev) >= date);
    const tlRows = nowEvs.concat(ups).filter(ev => !tl.used.has(ev.id)).sort(byDate);
    return { end14, ongoing, rows: ups.filter(ev => !used.has(ev.id)).sort(byDate), kids, tlRows, tlKids: tl.kids };
  },
  upHtml(date, isToday, ongoing) {
    const d = this.upData(date, ongoing);
    d.plans = typeof YearPlan !== 'undefined' ? YearPlan.upcoming(date, d.end14) : [];   // 연간 플랜: 목록 보기에만 (타임라인에는 넣지 않음)
    if (!d.ongoing.length && !d.rows.length && !d.plans.length && !d.tlRows.length) return '';   // 오늘 일정만 있어도 타임라인에 보이게
    const v = this.upView;
    return `<div class="panel up-card${v === 'tl' ? ' v-tl' : ''}" style="--o:1"><h2>다가오는 일정 <span class="sub">2주</span>
      <span class="up-tg" role="group" aria-label="보기 방식"><button type="button" data-upv="list" class="${v === 'list' ? 'on' : ''}">목록</button><button type="button" data-upv="tl" class="${v === 'tl' ? 'on' : ''}">타임라인</button></span></h2>
      <div class="up-list">${this.upListHtml(date, isToday, d)}</div><div class="up-tl">${this.upTlHtml(date, d)}</div></div>`;
  },
  upListHtml(date, isToday, d) {
    const days = (a, b) => Math.round((parseYmd(a) - parseYmd(b)) / 864e5);
    // 남은 날: D-3 이내 빨강 · D-7 이내 주황 · 그 뒤 회색 / 진행 중: 첫날 · 마지막 날 · 내일 끝 · 진행 중
    const dBadge = (ev) => {
      const n = days(ev.date, date);
      if (n > 0) return ` <span class="badge ${n <= 3 ? 'red' : n <= 7 ? 'orange' : 'gray'}">D-${n}</span>`;
      if (!isRange(ev)) return ` <span class="badge orange">${isToday ? '오늘' : '당일'}</span>`;
      const left = days(evEnd(ev), date);
      const t = n === 0 ? '첫날' : left === 0 ? '마지막 날' : left === 1 ? (isToday ? '내일 끝' : '다음 날 끝') : '진행 중';
      return ` <span class="badge orange">${t}</span>`;
    };
    // 시험 줄 아래 작은 줄: [영어] 12/10(목) · 마지막 날 · 고2 / [직보] 12/5(토) 14:00~16:00
    const kidHtml = (ch, ex) => {
      const eg = evGrades(ex), cg = evGrades(ch);
      const bits = [fmtMD(ch.date)];
      if (eventTime(ch)) bits[0] += ' ' + eventTime(ch);
      if (evType(ch) === 'weekend' && isRange(ex)) bits.push(ch.date === ex.date ? '첫날' : ch.date === evEnd(ex) ? '마지막 날' : (days(ch.date, ex.date) + 1) + '일째');
      if (cg.length < eg.length) bits.push(gradesLabel(cg, true));
      return `<div class="up-kid" data-ev="${ch.id}" title="눌러서 이 일정 고치기">${evTagHtml(ch)}<span>${esc(bits.join(' · '))}</span></div>`;
    };
    // 같은 기타 일정 (대상·제목·시간이 같음)이 앞에 있으면 표시
    const repKey = (ev) => [ev.classId || '', ev.school || '', evGrades(ev).join(','), ev.title || '', ev.start || '', ev.end || ''].join('|');
    const seen = {};
    const row = (ev, now) => {
      let rep = '';
      if (evType(ev) === 'etc') { const k = repKey(ev); if (seen[k]) rep = ` <span class="up-rep">· ${fmtMD(seen[k])}와 같은 일정</span>`; else seen[k] = ev.date; }
      const ks = d.kids[ev.id] || [];
      return `<div class="list-item click${now ? ' up-now' : ''}" data-ev="${ev.id}"><span class="when">${isRange(ev) ? esc(eventRangeLabel(ev)) : `${fmtMD(ev.date)} ${esc(ev.start || '')}`}</span>
        <div class="what">${evTagHtml(ev)}<b>${esc(evText(ev))}</b>${dBadge(ev)}${isRange(ev) && ev.start ? ` <span class="small muted">${esc(eventTime(ev))}</span>` : ''}${rep}
        ${now && ev.memo ? `<div class="pre small soft">${esc(ev.memo)}</div>` : ''}${ks.map(ch => kidHtml(ch, ev)).join('')}</div></div>`;
    };
    let h = '';
    if (d.ongoing.length) h += `<div class="up-sec">진행 중</div><div class="list">${d.ongoing.map(ev => row(ev, true)).join('')}</div>`;
    const mon0 = mondayOf(parseYmd(date)), WK = ['이번 주', '다음 주', '다다음 주'];
    let cur = -1;
    // 연간 플랜 줄: [플랜] 내용 D-n · 할일 상태 (누르면 플랜 수정)
    const ypRow = (o) => {
      const st = YearPlan.statusText(YearPlan.status(o.p, o.y));
      return `<div class="list-item click" data-yp="${o.p.id}" data-ypyear="${o.y}"><span class="when">${esc(YearPlan.rangeLabel(o))}</span>
        <div class="what">${YearPlan.upBadge(o)} <b>${esc(o.p.text)}</b>${dBadge({ date: o.date, endDate: o.end })}${st ? ` <span class="up-rep">· ${st}</span>` : ''}</div></div>`;
    };
    // 일정과 플랜을 날짜순으로 (같은 날이면 일정 먼저)
    d.rows.map(ev => ({ ev, date: ev.date })).concat((d.plans || []).map(o => ({ o, date: o.date }))).sort((a, b) => ko(a.date, b.date)).forEach(it => {
      const w = Math.round((mondayOf(parseYmd(it.date)) - mon0) / (7 * 864e5));
      if (w !== cur) {
        if (cur !== -1) h += '</div>';
        cur = w;
        const m = addDays(mon0, w * 7);
        h += `<div class="up-sec">${WK[w] || w + '주 뒤'} <span>${fmtMD(ymd(m))} ~ ${fmtMD(ymd(addDays(m, 6)))}</span></div><div class="list">`;
      }
      h += it.ev ? row(it.ev, false) : ypRow(it.o);
    });
    if (cur !== -1) h += '</div>';
    if (!h) h = '<div class="up-empty">2주 안에 다가오는 일정이 없습니다.</div>';   // 오늘 일정만 있을 때 (그 일정은 아래 '일정' 카드에 있음)
    return h;
  },
  upTlHtml(date, d) {
    const N = 15, cols = Array.from({ length: N }, (_, i) => addDaysStr(date, i));
    const idxOf = (s) => Math.round((parseYmd(s) - parseYmd(date)) / 864e5);
    const tip = (ev) => [eventShort(ev), eventRangeLabel(ev), eventTime(ev)].filter(Boolean).join(' · ');
    // 줄: 대상(학교·학년 / 반)마다 — 공휴일은 줄 대신 날짜 칸 색으로
    const lines = new Map();
    const lineOf = (ev) => {
      const k = eventTarget(ev) || EVENT_TYPES[evType(ev)].label;
      if (!lines.has(k)) lines.set(k, { name: k, bars: [], dots: [] });
      return lines.get(k);
    };
    const put = (ev, ln) => {
      const a = Math.max(0, idxOf(ev.date)), b = Math.min(N - 1, idxOf(evEnd(ev)));
      if (b < a || a > N - 1) return;
      if (evType(ev) === 'exam' || isRange(ev)) ln.bars.push({ ev, a, b, cut: [idxOf(ev.date) < 0, idxOf(evEnd(ev)) > N - 1] });
      else ln.dots.push({ ev, i: a });
    };
    d.ongoing.concat(d.tlRows).forEach(ev => {
      if (evType(ev) === 'holiday') return;
      const ln = lineOf(ev);
      put(ev, ln);
      (d.tlKids[ev.id] || []).forEach(ch => put(ch, ln));
    });
    const hol = cols.map(c => Holidays.name(c) || '');
    const mon = (c) => dowOf(c) === 1;
    let h = '<div class="up-grid" style="--n:' + N + ';--n1:' + (N - 1) + '"><div class="up-lb up-hd"></div>';
    cols.forEach((c, i) => {
      const dw = dowOf(c), dd = +c.slice(8, 10);
      h += `<div class="up-hd${i === 0 ? ' cur' : ''}${dw === 0 || hol[i] ? ' sun' : dw === 6 ? ' sat' : ''}${mon(c) && i ? ' wk' : ''}${hol[i] ? ' hol' : ''}" title="${esc(fmtMD(c) + (hol[i] ? ' ' + hol[i] : ''))}"><b>${i === 0 || dd === 1 ? (+c.slice(5, 7)) + '/' + dd : dd}</b><small>${DOW[dw]}</small></div>`;
    });
    if (!lines.size) h += `<div class="up-empty">2주 안에 표시할 일정이 없습니다.</div>`;
    lines.forEach(ln => {
      // 막대가 겹치면 아래 칸(lane)으로
      const lanes = [];
      ln.bars.sort((x, y) => x.a - y.a || y.b - x.b).forEach(x => {
        let k = lanes.findIndex(e => e < x.a);
        if (k < 0) { k = lanes.length; lanes.push(-1); }
        lanes[k] = x.b; x.lane = k;
      });
      const nl = Math.max(1, lanes.length);
      h += `<div class="up-lb" title="${esc(ln.name)}" style="--nl:${nl}">${esc(ln.name)}</div>`;
      cols.forEach((c, i) => {
        let inner = '';
        ln.bars.forEach(x => {
          if (i < x.a || i > x.b) return;
          const s = i === x.a && !x.cut[0], e = i === x.b && !x.cut[1];
          inner += `<i class="up-bar t-${evType(x.ev)}${s ? ' s' : ''}${e ? ' e' : ''}" style="--ln:${x.lane}" data-ev="${x.ev.id}" title="${esc(tip(x.ev))}"></i>`;
        });
        const ds = ln.dots.filter(x => x.i === i);
        if (ds.length) inner += `<span class="up-dots">${ds.map(x => `<i class="up-dot t-${evType(x.ev)}" data-ev="${x.ev.id}" title="${esc(tip(x.ev))}"></i>`).join('')}</span>`;
        h += `<div class="up-c${i === 0 ? ' cur' : ''}${mon(c) && i ? ' wk' : ''}${hol[i] ? ' hol' : ''}" style="--nl:${nl}">${inner}</div>`;
      });
    });
    h += '</div><div class="up-lg"><span><i class="up-bar t-exam s e"></i>시험</span><span><i class="up-dot t-weekend"></i>영어</span><span><i class="up-dot t-pre"></i>직보</span><span><i class="up-dot t-etc"></i>기타</span><span class="up-lg-cur">보고 있는 날</span></div>';
    return h;
  },
  render(main, p) {
    const today = todayStr();
    const date = isYmd(p.date) ? p.date : App.selDate;
    const isToday = date === today;
    const idx = CalIndex.build();
    const o = idx[date] || { exam: [], pre: [], weekend: [], etc: [], holiday: [] };
    const evs = [...o.holiday, ...o.pre, ...o.weekend, ...o.etc].sort((a, b) => ko(a.start, b.start));
    const classes = Lessons.classesOn(date);
    // 할일 (todo-ext.js: 반복·상기·체크리스트·중요도 포함)
    const tdList = TodoX.listHtml(date);
    const tdLate = isToday ? TodoX.lateHtml(today) : { n: 0, html: '' };
    const pending = isToday ? Promo.pendingStudents() : [];
    // 종류 배지 + 글자: 공용 함수 evTagHtml · evText (큰 달력과 같은 표기)
    const evTag = (ev) => evTagHtml(ev);
    const evRow = (ev) => `<div class="list-item click" data-ev="${ev.id}"><span class="when">${isRange(ev) ? esc(eventRangeLabel(ev)) : (esc(eventTime(ev)) || '시간 없음')}</span>
      <div class="what">${evTag(ev)}<b>${esc(evText(ev))}</b>${isRange(ev) && ev.start ? ` <span class="small muted">${esc(eventTime(ev))}</span>` : ''}${ev.memo ? `<div class="pre small soft">${esc(ev.memo)}</div>` : ''}</div></div>`;

    let h = `<div class="page-head"><h1 class="dnav-h1">${isToday ? '오늘' : '날짜'}</h1>
      ${NavBar.day(date)}
      <button class="btn primary" data-a="addtodo">+ 할일 추가</button>
      <button class="btn tx-sbtn" data-a="tdsearch" title="지난 할일·앞으로 할 일 모두 검색"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg>할일 검색</button></div>`;
    if (pending.length) h += `<div class="panel notice" style="margin-bottom:14px"><b>학교 입력이 필요한 학생 ${pending.length}명</b> <span class="small soft">진급으로 학교미정이 된 학생입니다.</span> <button class="btn sm" data-a="school">학교 입력</button></div>`;
    // 카드 배치: 왼쪽 열(수업 → 다가오는 일정 → 시험 일정 → 일정) / 오른쪽 열(할일 → 밀린 할일)
    // 수업·할일은 항상 맨 위에 고정, 일정 카드들은 수업 아래에 붙는다.
    // 두 열은 따로 쌓여서, 한쪽 카드가 길어도 다른 쪽에 빈 공간이 생기지 않는다.
    // 화면이 좁아 한 열이 되면 --o 순서(다가오는 일정 → 시험 일정 → 일정 → 수업 → 할일 → 밀린 할일)로 보인다.
    // 다가오는 일정 · 일정은 있을 때만 표시 (그날 진행 중인 시험은 다가오는 일정 카드의 '진행 중' 칸으로 들어감)
    const tops = [];
    if (evs.length) tops.push(`<div class="panel" style="--o:3"><h2>일정</h2><div class="list">${evs.map(ev => evRow(ev)).join('')}</div></div>`);
    const upHtml = this.upHtml(date, isToday, o.exam);

    const unwritten = classes.filter(c => !Lessons.isSaved(c.id, date) && !Lessons.isSkipped(c.id, date));
    const hol = Holidays.name(date);           // 공휴일: 수업 목록을 흐리게 + 안내 (일지는 눌러서 쓸 수 있음)
    const tvOk = classes.length && !hol;       // TV(tv.js): 수업이 있는 날만 (공휴일 제외) — 왼쪽 열 남는 공간에
    h += `<div class="grid-2 day-cols"><div class="day-col${tvOk ? ' has-tv' : ''}">
      <div class="panel" style="--o:4"><h2>수업 <span class="sub">${DOW[dowOf(date)]}요일</span>${!hol && unwritten.length > 1 ? '<button class="btn sm ghost" data-skipall style="float:right;margin-top:-3px" title="이 날 아직 쓰지 않은 수업 일지를 모두 건너뜁니다">남은 일지 모두 건너뛰기</button>' : ''}</h2>`;
    if (hol && classes.length) h += `<div class="hol-note">공휴일(${esc(hol)})입니다. 수업이 없어 일지를 쓰지 않아도 됩니다.</div>`;
    h += classes.length ? `<div class="list${hol ? ' hol-dim' : ''}">` + classes.map(c => {
      const les = Lessons.isSaved(c.id, date) ? Store.get('lessons', Lessons.lessonId(c.id, date)) : null;
      const sk = !les && Lessons.isSkipped(c.id, date);
      const roster = Classes.rosterOn(c.id, date);
      // 출석 = 실제로 온 학생(출석·지각·조퇴 + 미리 온 선보강), checked = 출결을 입력한 학생
      const checked = les ? roster.filter(s => les.att && les.att[s.id]).length : 0;
      const came = les ? roster.filter(s => les.att && ['P', 'L', 'E', 'M'].includes(les.att[s.id])).length : 0;
      const absent = les ? roster.filter(s => les.att && les.att[s.id] === 'A').length : 0;
      return `<div class="list-item click" data-class="${c.id}"><span class="when">${esc(Classes.dayTimeLabel(c, dowOf(date)))}</span>
        <div class="what">${Classes.dot(c)}<b>${esc(c.name)}</b> <span class="muted small">${roster.length}명</span>
        ${les ? (checked >= roster.length ? '<span class="badge green">작성 완료</span>' : '<span class="badge orange">작성 중</span>') : sk ? Lessons.skipBadge(c.id, date) : hol ? '<span class="badge gray">공휴일</span>' : '<span class="badge gray">일지 작성 전</span>'}
        ${les && checked ? `<span class="badge">출석 ${came}/${roster.length}</span>` : ''}${absent ? ` <span class="badge red">결석 ${absent}</span>` : ''}</div>
        ${les || (hol && !sk) ? '' : sk ? `<button class="btn sm ghost" data-unskip="${c.id}" title="건너뛰기 취소">건너뛰기 취소</button>` : `<button class="btn sm ghost" data-skip="${c.id}" title="이 수업은 일지를 쓰지 않음">일지 건너뛰기</button>`}</div>`;
    }).join('') + '</div>' : '<div class="empty">이 요일에 정규 수업이 없습니다.</div>';
    h += `</div>${upHtml}${tops.join('')}${tvOk ? '<div class="tv-slot"></div>' : ''}</div><div class="day-col">
      <div class="panel todo-panel" style="--o:5"><h2>할일 <span class="sub">${tdList.left}개 남음</span></h2>
      ${tdList.html}</div>
      ${tdLate.n ? `<div class="panel todo-panel late" style="--o:6"><h2>밀린 할일 <span class="sub">${tdLate.n}개</span></h2>${tdLate.html}</div>` : ''}
    </div></div>`;
    main.innerHTML = h;
    TodoX.mount(main);
    // 오늘 날씨 ('할일 검색' 오른쪽 · PC 전용 weather.js · 실패하면 표시 안 함)
    try { if (typeof Weather !== 'undefined') Weather.mount(main, isToday); } catch (e) {}
    // 왼쪽 열 고정 위치 = 고정된 제목줄 바로 아래 (처음 놓인 자리 그대로, 스크롤해도 움직이지 않음)
    // --dh: 고정 위치(sticky top) / --dmax: 왼쪽 열 최대 높이 (넘치면 왼쪽 열 안에서 따로 스크롤) — style.css .day-cols
    // 제목줄 높이나 창 높이가 바뀌면 다시 맞춘다
    const dHead = $('.page-head', main), dCols = $('.day-cols', main);
    if (this._dhRO) { this._dhRO.disconnect(); this._dhRO = null; }
    if (dHead && dCols) {
      const setDh = () => {
        if (!dHead.isConnected) return;
        const hs = getComputedStyle(dHead), padT = parseFloat(getComputedStyle(main).paddingTop) || 0;
        const top = (parseFloat(hs.top) || 0) + dHead.offsetHeight + (parseFloat(hs.marginBottom) || 0);   // 제목줄 아래 + 간격 (main 위 여백 기준)
        dCols.style.setProperty('--dh', top + 'px');
        dCols.style.setProperty('--dmax', Math.max(200, main.clientHeight - padT - top - 16) + 'px');
      };
      setDh();
      if (window.ResizeObserver) { this._dhRO = new ResizeObserver(setDh); this._dhRO.observe(dHead); this._dhRO.observe(main); }
    }
    // 레트로 TV (PC 전용 tv.js · 자리가 없으면 TV를 떼고 멈춤)
    try { if (typeof TvBox !== 'undefined') TvBox.mount(main); } catch (e) {}
    main.onclick = (e) => {
      if (e.target.closest('[data-dpick]')) { DatePicker.open(date, '날짜 이동').then(d => { if (d && d !== date) App.pickDate(d); }); return; }
      // 다가오는 일정: 목록 ↔ 타임라인 (다시 그리지 않고 그 카드 안에서만 바꿈 · 이 기기에 기억)
      const uv = e.target.closest('[data-upv]');
      if (uv) { this.setUpView(uv.dataset.upv, uv.closest('.up-card')); return; }
      const a = e.target.closest('[data-a]');
      if (a) {
        const act = a.dataset.a;
        if (act === 'add') { EventModal.open(null, { date }); return; }
        if (act === 'addtodo') { TodoX.add(date); return; }
        if (act === 'tdsearch') { TodoX.search(); return; }
        if (act === 'school') { Promo.openSchoolModal(); return; }
        App.pickDate(act === 'today' ? today : addDaysStr(date, act === 'prev' ? -1 : 1));
        return;
      }
      if (e.target.closest('[data-skipall]')) {
        Lessons.askSkip(Lessons.classesOn(date).filter(c => !Lessons.isSaved(c.id, date) && !Lessons.isSkipped(c.id, date)).map(c => c.id), date);
        return;
      }
      const sk = e.target.closest('[data-skip]'); if (sk) { Lessons.askSkip([sk.dataset.skip], date); return; }
      const us = e.target.closest('[data-unskip]'); if (us) { Lessons.unskip(us.dataset.unskip, date); return; }
      if (TodoX.handleClick(e)) return;
      const yp = e.target.closest('[data-yp]'); if (yp) { YearPlan.edit(yp.dataset.yp, { year: +yp.dataset.ypyear }); return; }   // 다가오는 일정의 연간 플랜
      const ev = e.target.closest('[data-ev]'); if (ev) { EventModal.open(ev.dataset.ev); return; }
      const cl = e.target.closest('[data-class]'); if (cl) { Lessons.open(date, cl.dataset.class); }
    };
    main.onchange = null;
  },
};

/* ---------- 년·월 고르기 (달력 제목 '2026년 11월 ▾'을 누르면) ----------
   MonthPick.open(년, 월 1~12) → Promise<{ y, m } | null>. 연도는 ‹ ›, 월은 버튼 */
const MonthPick = {
  _css: false,
  css() {
    if (this._css) return;
    this._css = true;
    const st = document.createElement('style');
    st.textContent = `
.ym-btn { background: none; border: 0; padding: 0; margin: 0; cursor: pointer; text-align: left; font-family: inherit; }
.ym-btn:hover { text-decoration: underline; text-underline-offset: 3px; }
.ym-h { font-size: inherit; font-weight: inherit; color: inherit; }
.ym-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 10px; }
.ym-head b { font-size: 17px; }
.ym-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
.ym-m { padding: 10px 0; border: 1px solid var(--line, #D6E7F4); border-radius: 8px; background: var(--surface, #fff); color: var(--ink, #1E3243); font: inherit; font-size: 14px; cursor: pointer; }
.ym-m:hover { border-color: var(--accent, #2B7FC1); }
.ym-m.today { font-weight: 800; color: var(--accent, #2B7FC1); }
.ym-m.sel { background: var(--accent, #2B7FC1); border-color: var(--accent, #2B7FC1); color: #fff; }`;
    document.head.appendChild(st);
  },
  open(y, m) {
    this.css();
    return new Promise(res => {
      let yy = +y, picked = null;
      const now = new Date(), ty = now.getFullYear(), tm = now.getMonth() + 1;
      const draw = (box) => {
        box.innerHTML = `<div class="ym-head"><button type="button" class="mc-nav" data-yp="-1" aria-label="이전 해">‹</button><b>${yy}년</b><button type="button" class="mc-today" data-yp="0">올해</button><button type="button" class="mc-nav" data-yp="1" aria-label="다음 해">›</button></div>
          <div class="ym-grid">${Array.from({ length: 12 }, (_, i) => i + 1).map(k => `<button type="button" class="ym-m${yy === +y && k === +m ? ' sel' : ''}${yy === ty && k === tm ? ' today' : ''}" data-mp="${k}">${k}월</button>`).join('')}</div>`;
      };
      Modal.open({
        title: '년·월 이동', size: 'sm', autofocus: false, body: '<div class="ym-box"></div>',
        onMount: (b, md) => {
          const box = $('.ym-box', b);
          draw(box);
          box.addEventListener('click', (e) => {
            const n = e.target.closest('[data-yp]');
            if (n) { const v = +n.dataset.yp; yy = v ? yy + v : ty; draw(box); return; }
            const k = e.target.closest('[data-mp]');
            if (k) { picked = { y: yy, m: +k.dataset.mp }; md.close(); }
          });
        },
        onClose() { res(picked); },
      });
    });
  },
};
MonthPick.css();     // 제목 버튼 모양은 처음부터 필요

/* ---------- 날짜 고르기 모달 (달력) ---------- */
const DatePicker = {
  open(init, title = '날짜 선택') {
    return new Promise(res => {
      let cur = parseYmd(isYmd(init) ? init : todayStr());
      let month = new Date(cur.getFullYear(), cur.getMonth(), 1);
      let picked = null;
      const draw = (box) => {
        const y = month.getFullYear(), m = month.getMonth();
        const first = new Date(y, m, 1), start = addDays(first, -first.getDay());
        const weeks = Math.ceil((first.getDay() + new Date(y, m + 1, 0).getDate()) / 7);
        const today = todayStr();
        let h = `<div class="mc-head"><button class="mc-nav" data-dp="prev">‹</button><button type="button" class="mc-title ym-btn" data-ympick title="년·월 이동">${y}년 ${m + 1}월 ▾</button><button class="mc-today" data-dp="today">오늘</button><button class="mc-nav" data-dp="next">›</button></div><div class="mc-grid">`;
        DOW.forEach((w, i) => { h += `<div class="mc-wd ${i === 0 ? 'sun' : i === 6 ? 'sat' : ''}">${w}</div>`; });
        for (let i = 0; i < weeks * 7; i++) {
          const d = addDays(start, i), k = ymd(d);
          const cls = ['mc-day'];
          if (d.getMonth() !== m) cls.push('other');
          if (d.getDay() === 0) cls.push('sun');
          if (d.getDay() === 6) cls.push('sat');
          if (k === today) cls.push('today');
          if (k === init) cls.push('sel');
          h += `<button type="button" class="${cls.join(' ')}" data-pick="${k}"><span class="n">${d.getDate()}</span></button>`;
        }
        box.innerHTML = h + '</div>';
      };
      Modal.open({
        title, size: 'sm', autofocus: false, body: '<div class="dp-box"></div>',
        onMount: (b, m) => {
          const box = $('.dp-box', b);
          draw(box);
          box.addEventListener('click', (e) => {
            if (e.target.closest('[data-ympick]')) {
              MonthPick.open(month.getFullYear(), month.getMonth() + 1).then(r => { if (r) { month = new Date(r.y, r.m - 1, 1); draw(box); } });
              return;
            }
            const n = e.target.closest('[data-dp]');
            if (n) {
              if (n.dataset.dp === 'today') { picked = todayStr(); m.close(); return; }
              month = new Date(month.getFullYear(), month.getMonth() + (n.dataset.dp === 'prev' ? -1 : 1), 1);
              draw(box); return;
            }
            const d = e.target.closest('[data-pick]');
            if (d) { picked = d.dataset.pick; m.close(); }
          });
        },
        onClose() { res(picked); },
      });
    });
  },
};


/* ---------- 날짜·시간·년월 입력칸 (PC 모든 화면 공용) ----------
   화면에 <input type="date|time|month">가 생기면 자동으로 바꾼다 (기존 코드는 그대로: .value·change·input·disabled·min·max 모두 같음)
   · 칸에는 보기 좋은 글자(2026.11.18 (수) / 17:30 / 2026년 11월)를 보이고, .value는 원래 형식(YYYY-MM-DD / HH:MM / YYYY-MM)을 돌려준다
   · 누르면 칸 아래에 선택판: 날짜 = 날짜 이동 달력과 같은 모양 / 시간 = 시(9~23시)·분(5분) 버튼 / 년월 = 년·월 판
   · 고르면 input·change 이벤트를 보낸다 · 모든 선택판에 '지우기'
   · 시간 범위: 기본 9~23시, 사이드바 근무시간 설정(.sn-sheet)과 data-hours="0-23" 칸은 0~23시 (이미 들어 있는 시각은 범위 밖이어도 보임)
   · 모바일 화면(body.m-body)은 휴대폰 기본 선택기를 그대로 쓴다 */
const FieldPick = {
  KINDS: ['date', 'time', 'month'],
  pop: null, input: null,
  on() { return !document.body.classList.contains('m-body'); },
  _desc: Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value'),

  norm(kind, v) {
    v = String(v == null ? '' : v).trim();
    if (kind === 'date') return isYmd(v) ? v : '';
    if (kind === 'month') return /^\d{4}-\d{2}$/.test(v) ? v : '';
    const m = v.match(/^(\d{1,2}):(\d{2})/);
    return m && +m[1] < 24 && +m[2] < 60 ? pad(+m[1]) + ':' + m[2] : '';
  },
  label(kind, v) {
    if (!v) return '';
    if (kind === 'date') return fmtDate(v);
    if (kind === 'month') { const [y, m] = v.split('-').map(Number); return y + '년 ' + m + '월'; }
    return v;
  },

  enhance(inp) {
    if (inp.dataset.fp || !this.KINDS.includes(inp.type)) return;
    const kind = inp.type, raw = inp.value, desc = this._desc, self = this;
    inp.dataset.fp = kind;
    inp.type = 'text';
    inp.readOnly = true;
    inp.autocomplete = 'off';
    inp.classList.add('fp-in', 'fp-' + kind);
    if (!inp.placeholder) inp.placeholder = { date: '날짜 선택', time: '시간 선택', month: '년·월 선택' }[kind];
    Object.defineProperty(inp, 'value', {
      configurable: true,
      get() { return this._fpv || ''; },
      set(v) {
        this._fpv = self.norm(kind, v);
        desc.set.call(this, self.label(kind, this._fpv));
        this.classList.toggle('fp-empty', !this._fpv);
      },
    });
    inp.value = raw;
    inp.addEventListener('click', () => { if (this.input === inp) this.close(); else this.open(inp); });
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') { e.preventDefault(); if (this.input !== inp) this.open(inp); }
      else if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); this.commit(inp, ''); }
    });
  },
  scan(root) {
    if (!root || root.nodeType !== 1) return;
    if (root.matches('input')) { this.enhance(root); return; }
    root.querySelectorAll('input[type=date], input[type=time], input[type=month]').forEach(x => this.enhance(x));
  },
  start() {
    if (!this.on()) return;
    this.scan(document.body);
    new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => this.scan(n)))).observe(document.body, { childList: true, subtree: true });
  },

  // 값을 넣고 이벤트를 보낸다 (바뀐 경우만)
  commit(inp, v) {
    this.close();
    if (!inp.isConnected || inp.disabled) return;
    const before = inp.value;
    inp.value = v;
    if (inp.value === before) return;
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    inp.dispatchEvent(new Event('change', { bubbles: true }));
  },

  /* ---------- 선택판 ---------- */
  open(inp) {
    this.close();
    if (inp.disabled) return;
    const kind = inp.dataset.fp;
    const pop = document.createElement('div');
    pop.className = 'fp-pop fp-pop-' + kind;
    pop.addEventListener('mousedown', (e) => e.preventDefault());   // 칸의 포커스 유지
    document.body.appendChild(pop);
    this.pop = pop; this.input = inp;
    inp.classList.add('fp-open');
    if (kind === 'date') this.dateUi(pop, inp);
    else if (kind === 'month') this.monthUi(pop, inp);
    else this.timeUi(pop, inp);
    this.place();
    document.addEventListener('mousedown', this._out, true);
    document.addEventListener('keydown', this._esc, true);
    document.addEventListener('scroll', this._scroll, true);
    window.addEventListener('resize', this._close);
    BackGuard.add(this._close);
  },
  close() {
    if (!this.pop) return;
    this.pop.remove();
    if (this.input) this.input.classList.remove('fp-open');
    this.pop = null; this.input = null;
    document.removeEventListener('mousedown', this._out, true);
    document.removeEventListener('keydown', this._esc, true);
    document.removeEventListener('scroll', this._scroll, true);
    window.removeEventListener('resize', this._close);
    BackGuard.remove(this._close);
  },
  // 칸 바로 아래 (아래가 모자라면 위), 화면 밖으로 나가지 않게
  place() {
    const p = this.pop, r = this.input.getBoundingClientRect();
    const w = p.offsetWidth, h = p.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
    let top = r.bottom + 6;
    if (top + h > vh - 8 && r.top - h - 6 > 8) top = r.top - h - 6;
    top = Math.max(8, Math.min(top, vh - h - 8));
    const left = Math.max(8, Math.min(r.left, vw - w - 8));
    p.style.top = top + 'px'; p.style.left = left + 'px';
  },
  _out(e) { const F = FieldPick; if (F.pop && !F.pop.contains(e.target) && e.target !== F.input) F.close(); },
  _esc(e) { const F = FieldPick; if (e.key === 'Escape' && F.pop) { e.preventDefault(); e.stopPropagation(); F.close(); } },
  _scroll(e) { const F = FieldPick; if (F.pop && !F.pop.contains(e.target)) F.close(); },
  _close() { FieldPick.close(); },

  foot(v, extra = '') {
    return `<div class="fp-foot"><button type="button" class="fp-clear" data-fpclr ${v ? '' : 'disabled'}>지우기</button><span></span>${extra}</div>`;
  },

  // 날짜: 날짜 이동 달력과 같은 모양 (min·max 밖은 흐리게, 못 고름)
  dateUi(pop, inp) {
    const v = inp.value, today = todayStr();
    const lo = isYmd(inp.getAttribute('min')) ? inp.getAttribute('min') : '', hi = isYmd(inp.getAttribute('max')) ? inp.getAttribute('max') : '';
    const out = (k) => (lo && k < lo) || (hi && k > hi);
    let month = parseYmd(v || (lo && today < lo ? lo : hi && today > hi ? hi : today));
    month = new Date(month.getFullYear(), month.getMonth(), 1);
    let ymMode = false, yy = month.getFullYear();
    const draw = () => {
      const y = month.getFullYear(), m = month.getMonth();
      if (ymMode) {
        const ty = new Date().getFullYear(), tm = new Date().getMonth() + 1;
        pop.innerHTML = `<div class="mc-head"><button type="button" class="mc-nav" data-fpy="-1" aria-label="이전 해">‹</button><b class="mc-title fp-ttl">${yy}년</b><button type="button" class="mc-nav" data-fpy="1" aria-label="다음 해">›</button></div>
          <div class="ym-grid fp-ymg">${Array.from({ length: 12 }, (_, i) => i + 1).map(k => `<button type="button" class="ym-m${yy === y && k === m + 1 ? ' sel' : ''}${yy === ty && k === tm ? ' today' : ''}" data-fpm="${k}">${k}월</button>`).join('')}</div>${this.foot(v)}`;
        return;
      }
      const first = new Date(y, m, 1), st = addDays(first, -first.getDay());
      const weeks = Math.ceil((first.getDay() + new Date(y, m + 1, 0).getDate()) / 7);
      const hol = typeof Holidays !== 'undefined' ? Holidays.map() : {};
      let h = `<div class="mc-head"><button type="button" class="mc-nav" data-fpd="-1" aria-label="이전 달">‹</button><button type="button" class="mc-title ym-btn fp-ttl" data-fpym title="년·월 고르기">${y}년 ${m + 1}월 ▾</button><button type="button" class="mc-today" data-fppick="${today}" ${out(today) ? 'disabled' : ''}>오늘</button><button type="button" class="mc-nav" data-fpd="1" aria-label="다음 달">›</button></div><div class="mc-grid">`;
      DOW.forEach((w, i) => { h += `<div class="mc-wd ${i === 0 ? 'sun' : i === 6 ? 'sat' : ''}">${w}</div>`; });
      for (let i = 0; i < weeks * 7; i++) {
        const d = addDays(st, i), k = ymd(d), cls = ['mc-day'];
        if (d.getMonth() !== m) cls.push('other');
        if (d.getDay() === 0 || hol[k]) cls.push('sun'); else if (d.getDay() === 6) cls.push('sat');
        if (k === today) cls.push('today');
        if (k === v) cls.push('sel');
        if (out(k)) cls.push('fp-off');
        h += `<button type="button" class="${cls.join(' ')}" data-fppick="${k}" ${out(k) ? 'disabled' : ''}${hol[k] ? ` title="${esc(hol[k])}"` : ''}><span class="n">${d.getDate()}</span></button>`;
      }
      pop.innerHTML = h + '</div>' + this.foot(v);
    };
    draw();
    pop.addEventListener('click', (e) => {
      const t = e.target;
      if (t.closest('[data-fpclr]')) { this.commit(inp, ''); return; }
      const pk = t.closest('[data-fppick]'); if (pk && !pk.disabled) { this.commit(inp, pk.dataset.fppick); return; }
      const nd = t.closest('[data-fpd]'); if (nd) { month = new Date(month.getFullYear(), month.getMonth() + +nd.dataset.fpd, 1); draw(); return; }
      if (t.closest('[data-fpym]')) { ymMode = true; yy = month.getFullYear(); draw(); this.place(); return; }
      const ny = t.closest('[data-fpy]'); if (ny) { yy += +ny.dataset.fpy; draw(); return; }
      const nm = t.closest('[data-fpm]'); if (nm) { month = new Date(yy, +nm.dataset.fpm - 1, 1); ymMode = false; draw(); this.place(); }
    });
  },

  // 년·월 (max·min 밖은 못 고름)
  monthUi(pop, inp) {
    const v = inp.value, lo = inp.getAttribute('min') || '', hi = inp.getAttribute('max') || '';
    const now = new Date(), ty = now.getFullYear(), tm = now.getMonth() + 1;
    let yy = v ? +v.slice(0, 4) : ty;
    const draw = () => {
      pop.innerHTML = `<div class="mc-head"><button type="button" class="mc-nav" data-fpy="-1" aria-label="이전 해">‹</button><b class="mc-title fp-ttl">${yy}년</b><button type="button" class="mc-today" data-fpy="0">올해</button><button type="button" class="mc-nav" data-fpy="1" aria-label="다음 해">›</button></div>
        <div class="ym-grid fp-ymg">${Array.from({ length: 12 }, (_, i) => i + 1).map(k => {
          const key = yy + '-' + pad(k), off = (lo && key < lo) || (hi && key > hi);
          return `<button type="button" class="ym-m${key === v ? ' sel' : ''}${yy === ty && k === tm ? ' today' : ''}${off ? ' fp-off' : ''}" data-fpm="${key}" ${off ? 'disabled' : ''}>${k}월</button>`;
        }).join('')}</div>${this.foot(v)}`;
    };
    draw();
    pop.addEventListener('click', (e) => {
      const t = e.target;
      if (t.closest('[data-fpclr]')) { this.commit(inp, ''); return; }
      const ny = t.closest('[data-fpy]'); if (ny) { const d = +ny.dataset.fpy; yy = d ? yy + d : ty; draw(); return; }
      const nm = t.closest('[data-fpm]'); if (nm && !nm.disabled) this.commit(inp, nm.dataset.fpm);
    });
  },

  // 시간: 시를 고르고 분을 누르면 들어감 (분을 안 고르고 '확인'이면 정각)
  timeUi(pop, inp) {
    const v = inp.value;
    const wide = inp.dataset.hours === '0-23' || !!inp.closest('.sn-sheet');
    const H = Array.from({ length: wide ? 24 : 15 }, (_, i) => i + (wide ? 0 : 9));
    let ph = v ? +v.slice(0, 2) : null, pm = v ? +v.slice(3, 5) : null;
    if (ph != null && !H.includes(ph)) { H.push(ph); H.sort((a, b) => a - b); }
    const M = Array.from({ length: 12 }, (_, i) => i * 5);
    if (pm != null && !M.includes(pm)) { M.push(pm); M.sort((a, b) => a - b); }
    const ampm = (h) => (h < 12 ? '오전' : '오후');
    const draw = () => {
      const show = ph == null ? '<span class="fp-tph">시를 고르세요</span>' : `<span class="fp-tap">${ampm(ph)}</span><b>${pad(ph)}</b><i>:</i><b class="${pm == null ? 'fp-dim' : ''}">${pm == null ? '--' : pad(pm)}</b>`;
      pop.innerHTML = `<div class="fp-tshow">${show}</div>
        <div class="fp-tlb">시</div><div class="fp-hours${wide ? ' wide' : ''}">${H.map(h => `<button type="button" class="fp-tb${h === ph ? ' on' : ''}" data-fph="${h}">${h}</button>`).join('')}</div>
        <div class="fp-tlb">분</div><div class="fp-mins">${M.map(m => `<button type="button" class="fp-tb${m === pm && ph != null ? ' on' : ''}" data-fpmin="${m}" ${ph == null ? 'disabled' : ''}>${pad(m)}</button>`).join('')}</div>
        ${this.foot(v, `<button type="button" class="fp-ok" data-fpok ${ph == null ? 'disabled' : ''}>확인</button>`)}`;
    };
    draw();
    pop.addEventListener('click', (e) => {
      const t = e.target;
      if (t.closest('[data-fpclr]')) { this.commit(inp, ''); return; }
      const hb = t.closest('[data-fph]'); if (hb) { ph = +hb.dataset.fph; draw(); return; }
      const mb = t.closest('[data-fpmin]'); if (mb && ph != null) { this.commit(inp, pad(ph) + ':' + pad(+mb.dataset.fpmin)); return; }
      if (t.closest('[data-fpok]') && ph != null) this.commit(inp, pad(ph) + ':' + pad(pm == null ? 0 : pm));
    });
  },
};
FieldPick.start();

/* ---------- 날짜 이동 줄 (모든 화면 공통) ----------
   월: [‹][2026년 11월 ▾][›][이번 달]   일: [‹][2026년 11월 17일 (화) ▾][›][오늘]
   폭이 고정된 한 묶음이라 달·날짜가 바뀌어도 버튼 위치·순서가 절대 바뀌지 않는다.
   '이번 달'·'오늘'은 이미 그 달·그 날이면 흐리게 남는다(사라지지 않음).
   a: 각 버튼에 붙일 data 속성 문자열 { prev, next, now, pick } — 화면마다 쓰던 클릭 처리를 그대로 쓴다 */
const NavBar = {
  month(ym, a = {}) {
    const [y, m] = String(ym).split('-').map(Number);
    const cur = todayStr().slice(0, 7) === y + '-' + pad(m);
    return `<div class="dnav dnav-m">
      <button type="button" class="dnav-arr" ${a.prev || 'data-m="-1"'} title="이전 달" aria-label="이전 달">‹</button>
      <button type="button" class="dnav-ttl" ${a.pick || 'data-mpick'} title="년·월 고르기">${y}년 ${m}월<i>▾</i></button>
      <button type="button" class="dnav-arr" ${a.next || 'data-m="1"'} title="다음 달" aria-label="다음 달">›</button>
      <button type="button" class="dnav-now${cur ? ' is-cur' : ''}" ${a.now || 'data-m="0"'} ${cur ? 'disabled' : ''} title="이번 달로">이번 달</button></div>`;
  },
  day(date, a = {}) {
    const d = parseYmd(date);
    const cur = date === todayStr();
    return `<div class="dnav dnav-d">
      <button type="button" class="dnav-arr" ${a.prev || 'data-a="prev"'} title="전날" aria-label="전날">‹</button>
      <button type="button" class="dnav-ttl" ${a.pick || 'data-dpick'} title="날짜 고르기">${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 <span class="dnav-dow${d.getDay() === 0 ? ' sun' : d.getDay() === 6 ? ' sat' : ''}">(${DOW[d.getDay()]})</span><i>▾</i></button>
      <button type="button" class="dnav-arr" ${a.next || 'data-a="next"'} title="다음날" aria-label="다음날">›</button>
      <button type="button" class="dnav-now${cur ? ' is-cur' : ''}" ${a.now || 'data-a="today"'} ${cur ? 'disabled' : ''} title="오늘로">오늘</button></div>`;
  },
  // 월 고르기 → 'YYYY-MM' (취소하면 null)
  pickMonth(ym) {
    const [y, m] = String(ym).split('-').map(Number);
    return MonthPick.open(y, m).then(r => (r ? r.y + '-' + pad(r.m) : null));
  },
};

/* ---------- 일정 입력 모달 ---------- */
const EventModal = {
  open(id, preset = {}) {
    const ev = id ? Store.get('events', id) : null;
    if (ev && evType(ev) === 'holiday') { HolidayModal.open(id); return; }     // 공휴일은 공휴일 창에서 고친다
    const d0 = preset.date || App.selDate;
    const v = ev || Object.assign({ type: '', date: d0, endDate: '', start: '', end: '', school: '', grades: [], title: '', memo: '' }, preset);
    let grades = evGrades(v);          // 고른 학년 (여러 개)
    const ranged = isRange(v);
    const tm = evTerm(v.date);         // 시험 일정의 연도·학기 기본값 (날짜 기준)
    const exY = v.year || tm.year, exS = +v.semester || tm.sem, exK = v.kind || '';
    const body = `<div class="form ev-form">
      <label class="req">종류</label><div class="row">${Object.keys(EVENT_TYPES).filter(k => k !== 'holiday').map(k => `<label class="chk"><input type="radio" name="type" value="${k}" ${v.type && evType(v) === k ? 'checked' : ''}>${EVENT_TYPES[k].label}</label>`).join('')}</div>
      <label class="req">날짜</label><div class="row" style="flex-wrap:nowrap;gap:6px"><input type="date" name="date" value="${esc(v.date)}" style="width:148px">
        <label class="chk" data-rangedwrap><input type="checkbox" name="ranged" ${ranged ? 'checked' : ''}>기간</label>
        <span data-endwrap ${ranged ? '' : 'class="off"'}>~ <input type="date" name="endDate" value="${esc(ranged ? v.endDate : '')}" ${ranged ? '' : 'disabled'} style="width:148px"></span></div>
      <label data-timelabel>시간</label><div class="row"><input type="time" name="start" step="300" value="${esc(v.start)}"> ~ <input type="time" name="end" step="300" value="${esc(v.end)}"></div>
      <label class="req" data-tgrow>대상</label><div class="row" data-tgrow><label class="chk"><input type="radio" name="tgt" value="sg" ${v.classId ? '' : 'checked'}>학교·학년</label><label class="chk"><input type="radio" name="tgt" value="cls" ${v.classId ? 'checked' : ''}>반</label></div>
      <label class="req" data-clsrow>반</label><div class="row" data-clsrow><select name="classId" style="min-width:180px"><option value="">반을 고르세요</option>${Classes.sorted(Store.all('classes').filter(c => c.active !== false || c.id === v.classId)).map(c => `<option value="${esc(c.id)}" ${c.id === v.classId ? 'selected' : ''}>${esc(c.name)}${c.active === false ? ' (종료)' : ''}</option>`).join('')}</select></div>
      <label data-schlabel data-sgrow>학교·학년</label><div class="row" data-sgrow><input type="text" name="school" class="combo-input" autocomplete="off" value="${esc(v.school)}" placeholder="예: 금천고" style="width:180px"><button type="button" class="msel" data-gsel></button></div>
      <label class="req" data-exrow>시험</label><div class="row" data-exrow><input type="number" name="exYear" min="2000" max="2100" value="${esc(exY)}" style="width:90px">년
        <select name="exSem"><option value="1" ${exS === 1 ? 'selected' : ''}>1학기</option><option value="2" ${exS === 2 ? 'selected' : ''}>2학기</option></select>
        <select name="exKind"><option value="" ${exK ? '' : 'selected'}>선택 안 함</option><option value="mid" ${exK === 'mid' ? 'selected' : ''}>중간고사</option><option value="final" ${exK === 'final' ? 'selected' : ''}>기말고사</option></select>
        <span class="hint">시험+교재의 같은 시험에 기간이 자동으로 들어갑니다</span></div>
      <label>제목</label><input type="text" name="title" value="${esc(v.title)}" placeholder="선택 (예: 기말, 3과 집중)" data-ttl>
      <label class="top">메모</label><textarea name="memo" rows="4">${esc(v.memo)}</textarea>
    </div>`;
    Modal.open({
      title: ev ? '일정 수정' : '일정 추가', size: 'md', body,     // 날짜 ~ 끝날이 '기간'과 함께 한 줄에 들어가게 (공휴일 창과 같은 폭)
      onMount: (b, m) => {
        enhanceAll(b);
        bindCombo($('[name=school]', b), schoolOptions);
        const chk = $('[name=ranged]', b), endIn = $('[name=endDate]', b), wrap = $('[data-endwrap]', b), dIn = $('[name=date]', b);
        const sync = () => {
          endIn.disabled = !chk.checked;
          wrap.classList.toggle('off', !chk.checked);
          if (chk.checked && (!endIn.value || endIn.value <= dIn.value) && isYmd(dIn.value)) endIn.value = addDaysStr(dIn.value, 1);
        };
        chk.addEventListener('change', sync);
        const tl = $('[data-timelabel]', b), rw = $('[data-rangedwrap]', b);
        // 시험 일정: 연도·학기는 날짜를 따라가다가, 직접 고치면 그대로 둔다
        let exTouched = !!(ev && ev.year);
        ['exYear', 'exSem'].forEach(n => $(`[name=${n}]`, b).addEventListener('change', () => { exTouched = true; }));
        dIn.addEventListener('change', () => { if (exTouched) return; const t = evTerm(dIn.value); $('[name=exYear]', b).value = t.year; $('[name=exSem]', b).value = t.sem; });
        const typeSync = () => {
          const t = $('[name=type]:checked', b);
          const isEx = !!(t && t.value === 'exam');      // 시험 일정만 연도·학기·중간/기말 필수
          $$('[data-exrow]', b).forEach(x => { x.style.display = isEx ? '' : 'none'; });
          // 대상: 기타 일정만 학교·학년 / 반 중에서 고른다. 나머지는 학교·학년 필수
          const isEtc = !!(t && t.value === 'etc');
          const byCls = isEtc && $('[name=tgt]:checked', b).value === 'cls';
          $$('[data-tgrow]', b).forEach(x => { x.style.display = isEtc ? '' : 'none'; });
          $$('[data-clsrow]', b).forEach(x => { x.style.display = byCls ? '' : 'none'; });
          $$('[data-sgrow]', b).forEach(x => { x.style.display = byCls ? 'none' : ''; });
          $('[data-schlabel]', b).classList.toggle('req', !!t);
          tl.classList.toggle('req', !!(t && NEED_TIME[t.value]));
          // 영어 시험은 하루짜리: 기간 끄고 숨김
          const one = !!(t && ONE_DAY[t.value]);
          rw.style.display = one ? 'none' : '';
          if (one && chk.checked) { chk.checked = false; sync(); }
          wrap.style.display = one ? 'none' : '';
          // 직전 보강·영어 시험: 제목 칸 비활성 (종류 + 학교·학년이 그 자체로 이름)
          const nt = !!(t && NO_TITLE[t.value]), ti = $('[data-ttl]', b);
          if (nt && !ti.disabled) { ti.dataset.keep = ti.value; ti.value = ''; }               // 비활성 칸에는 글자를 비워 두고
          else if (!nt && ti.disabled) { ti.value = ti.dataset.keep || ''; }                  // 다른 종류로 바꾸면 되살린다
          ti.disabled = nt;
          ti.placeholder = nt ? '제목 없음 (종류 + 학교·학년이 이름이 됩니다)' : '선택 (예: 기말, 3과 집중)';
        };
        b.addEventListener('change', (e) => { if (e.target.name === 'type' || e.target.name === 'tgt') typeSync(); });
        typeSync();

        // 학년 여러 개 고르기 (누르면 펼쳐지는 체크 목록, 선택 안 해도 됨)
        const gBtn = $('[data-gsel]', b), schIn = $('[name=school]', b);
        const drawBtn = () => { gBtn.textContent = grades.length ? gradesLabel(grades, true) : '학년 선택'; gBtn.classList.toggle('empty', !grades.length); };
        // 학교 이름으로 학교급을 짐작해 그 학년만 보여 준다 (이미 고른 학년은 항상 보임)
        const gradeList = () => {
          const sc = schoolShort(schIn.value);
          const lv = /고$/.test(sc) ? GRADES.filter(isHigh) : /중$/.test(sc) ? GRADES.filter(isMiddle) : /초$/.test(sc) ? GRADES.filter(g => g <= 6) : GRADES;
          return GRADES.filter(g => lv.includes(g) || grades.includes(g));
        };
        let pop = null;
        const hidePop = () => {
          if (!pop) return;
          pop.remove(); pop = null;
          document.removeEventListener('mousedown', outside, true);
          document.removeEventListener('keydown', escKey, true);
          BackGuard.remove(hidePop);
        };
        const outside = (e) => { if (pop && !pop.contains(e.target) && e.target !== gBtn) hidePop(); };
        const escKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); hidePop(); } };
        const drawPop = () => {
          pop.innerHTML = gradeList().map(g => `<label class="combo-item msel-item"><input type="checkbox" data-g="${g}" ${grades.includes(g) ? 'checked' : ''}>${gradeLabel(g)}</label>`).join('')
            + `<div class="combo-item msel-clear" data-gclear>선택 해제</div>`;
        };
        gBtn.addEventListener('click', () => {
          if (pop) { hidePop(); return; }
          pop = document.createElement('div');
          pop.className = 'combo-box msel-pop';
          drawPop();
          const r = gBtn.getBoundingClientRect();
          pop.style.left = r.left + 'px'; pop.style.top = (r.bottom + 2) + 'px'; pop.style.minWidth = r.width + 'px';
          document.body.appendChild(pop);
          document.addEventListener('mousedown', outside, true);
          document.addEventListener('keydown', escKey, true);
          BackGuard.add(hidePop);   // 뒤로가기 → 펼친 목록 닫기
          pop.addEventListener('change', (e) => {
            const g = +e.target.dataset.g; if (!g) return;
            grades = e.target.checked ? [...new Set([...grades, g])].sort((x, y) => x - y) : grades.filter(x => x !== g);
            drawBtn();
          });
          pop.addEventListener('click', (e) => { if (e.target.closest('[data-gclear]')) { grades = []; drawBtn(); drawPop(); } });
        });
        b.closest('.mg-modal-body').addEventListener('scroll', hidePop, { passive: true });
        schIn.addEventListener('input', hidePop);
        m.onClose = hidePop;            // 모달을 닫으면 펼친 목록도 닫는다
        drawBtn();
      },
      buttons: [
        ...(ev ? [{ text: '삭제', cls: 'danger', left: true, onClick: async () => {
          if (!await confirmDlg('이 일정을 삭제할까요?', '삭제', true)) return false;
          Store.del('events', ev.id);
          if (typeof Exams !== 'undefined') Exams.syncDates();   // 이 일정에서 가져온 시험 기간도 맞춘다
          toast('일정을 삭제했습니다'); App.render();
        } }] : []),
        { text: '취소' },
        { text: '저장', cls: 'primary', primary: true, onClick: (m) => {
          const b = m.body;
          const ranged2 = $('[name=ranged]', b).checked;
          if (!$('[name=type]:checked', b)) { toast('종류를 선택하세요'); return false; }
          const rec = Object.assign({}, ev || { id: uid('EV'), createdAt: new Date().toISOString() }, {
            type: $('[name=type]:checked', b).value,
            date: $('[name=date]', b).value,
            endDate: ranged2 ? $('[name=endDate]', b).value : '',
            start: $('[name=start]', b).value,
            end: $('[name=end]', b).value,
            school: $('[name=school]', b).value.trim(),
            grades: grades.slice(),
            title: $('[name=title]', b).value.trim(),
            memo: stripZws($('[name=memo]', b).value),
          });
          delete rec.grade;                                   // 예전 학년 하나 필드는 grades로 대체
          // 대상: 기타 일정이고 '반'을 고르면 반 필수 (학교·학년은 비움) / 그 밖에는 학교·학년 필수
          if (rec.type === 'etc' && $('[name=tgt]:checked', b).value === 'cls') {
            rec.classId = $('[name=classId]', b).value;
            if (!rec.classId) { toast('반을 고르세요'); return false; }
            rec.school = ''; rec.grades = [];
          } else {
            delete rec.classId;
            if (!rec.school) { toast('학교를 입력하세요'); return false; }
            if (!rec.grades.length) { toast('학년을 고르세요'); return false; }
          }
          if (NO_TITLE[rec.type]) rec.title = '';             // 직전 보강·영어 시험은 제목 없음
          if (rec.type === 'exam') {                          // 시험 일정: 학교·학년·연도·학기·중간/기말 필수
            rec.year = +$('[name=exYear]', b).value; rec.semester = +$('[name=exSem]', b).value; rec.kind = $('[name=exKind]', b).value;
            if (!rec.year || rec.year < 2000) { toast('시험 연도를 확인하세요'); return false; }
            if (!rec.kind) { toast('중간고사·기말고사를 고르세요'); return false; }
          } else { delete rec.year; delete rec.semester; delete rec.kind; }
          if (ONE_DAY[rec.type]) rec.endDate = '';            // 영어 시험은 하루짜리
          if (!isYmd(rec.date)) { toast('날짜를 선택하세요'); return false; }
          if (ranged2 && !ONE_DAY[rec.type]) {
            if (!isYmd(rec.endDate)) { toast('끝나는 날짜를 선택하세요'); return false; }
            if (rec.endDate < rec.date) { toast('끝나는 날짜가 시작일보다 빠릅니다'); return false; }
            if (rec.endDate === rec.date) rec.endDate = '';
          }
          if (NEED_TIME[rec.type] && !rec.start) { toast('직전 보강은 시작 시간을 입력하세요'); return false; }
          if (rec.end && !rec.start) { toast('시작 시간을 입력하세요'); return false; }
          if (rec.start && rec.end && rec.end <= rec.start) { toast('종료 시간이 시작 시간보다 늦어야 합니다'); return false; }
          Store.put('events', rec);
          if (typeof Exams !== 'undefined') Exams.syncDates();   // 같은 시험의 시험 기간을 바로 맞춘다
          toast('일정을 저장했습니다');
          App.render();
        } },
      ],
    });
  },
};

/* ---------- 큰 달력의 목록 보기: 모든 일정을 모아 관리 (BigCal.mode === 'list') ---------- */
const EventsPage = {
  type: '', q: '', hidePast: false,
  view: 'cur',          // 'cur' 올해(+내년 이후) / 'past' 이전 해
  pastYear: '',
  render(main, p = {}) {
    const today = todayStr();
    const mKey = p.month || App.selDate.slice(0, 7);      // 달력으로 돌아갈 때 보던 달
    const q = this.q.trim();
    const thisY = today.slice(0, 4);
    const every = Store.all('events').filter(ev => isYmd(ev.date));
    // 일정은 시작일의 연도에 속한다 → 1월 1일이 되면 지난해 일정은 저절로 '이전 해'로 넘어간다
    const pastYears = [...new Set(every.map(ev => ev.date.slice(0, 4)).filter(y => y < thisY))].sort().reverse();
    if (!pastYears.includes(this.pastYear)) this.pastYear = pastYears[0] || '';
    const curAll = every.filter(ev => ev.date.slice(0, 4) >= thisY);
    const all = this.view === 'past' ? every.filter(ev => ev.date.slice(0, 4) === this.pastYear) : curAll;
    const pastCnt = this.view === 'past' ? 0 : all.filter(ev => evEnd(ev) < today).length;
    const list = all.filter(ev => (!this.type || evType(ev) === this.type))
      .filter(ev => this.view === 'past' || !this.hidePast || evEnd(ev) >= today)
      .filter(ev => !q || [ev.school, eventShort(ev), ev.title, ev.memo].some(v => String(v || '').includes(q)))
      .sort((a, b) => {
        const pa = evEnd(a) < today, pb = evEnd(b) < today;
        if (pa !== pb) return pa ? 1 : -1;                 // 다가오는 일정 먼저
        return pa ? ko(b.date, a.date) : ko(a.date, b.date) || ko(a.start, b.start);
      });
    let h = `${BigCal.head(mKey)}<div class="bc-list">
      <div class="tabs"><button data-view="cur" class="${this.view === 'cur' ? 'active' : ''}">${thisY}년<span class="cnt">${curAll.length}</span></button><button data-view="past" class="${this.view === 'past' ? 'active' : ''}">이전 해<span class="cnt">${every.length - curAll.length}</span></button></div>
      <div class="toolbar">${this.view === 'past' ? (pastYears.length ? `<select data-pyear>${pastYears.map(y => `<option value="${y}" ${y === this.pastYear ? 'selected' : ''}>${y}년</option>`).join('')}</select>` : '') : ''}<select data-type><option value="">전체 종류</option>${Object.keys(EVENT_TYPES).map(k => `<option value="${k}" ${this.type === k ? 'selected' : ''}>${EVENT_TYPES[k].label}</option>`).join('')}</select>
      <input type="search" data-q value="${esc(this.q)}" placeholder="학교, 제목, 메모 검색" style="width:240px">
      ${this.view === 'past' ? '' : `<label class="chk small"><input type="checkbox" data-past ${this.hidePast ? 'checked' : ''}>지난 일정 숨기기 (${pastCnt})</label>`}
      <span class="muted small">${list.length}건</span></div>`;
    h += list.length ? `<div class="tbl-wrap"><table class="tbl compact"><thead><tr><th>날짜</th><th>시간</th><th>종류</th><th>대상</th><th>제목·메모</th></tr></thead><tbody>${list.map(ev => {
      const past = evEnd(ev) < today;
      const tcls = { exam: 'red', pre: '', weekend: 'green', etc: 'purple', holiday: 'orange' }[evType(ev)];
      return `<tr class="click ${past ? 'past' : ''}" data-ev="${ev.id}"><td class="nowrap"><b>${esc(eventRangeLabel(ev))}</b></td><td class="nowrap">${esc(eventTime(ev)) || '<span class="muted">-</span>'}</td>
        <td class="nowrap"><span class="badge ${tcls}">${EVENT_TYPES[evType(ev)].label}</span></td><td class="nowrap">${highlight(eventTarget(ev), q) || '<span class="muted">-</span>'}</td>
        <td>${ev.title ? `<b>${highlight(ev.title, q)}</b> ` : ''}<span class="small soft">${highlight(firstLine(ev.memo), q)}</span></td></tr>`;
    }).join('')}</tbody></table></div>` : `<div class="panel"><div class="empty">${all.length ? '조건에 맞는 일정이 없습니다.' : this.view === 'past' ? '이전 해 일정이 없습니다.' : '등록된 일정이 없습니다. “일정 추가”로 시험 일정이나 보강을 등록하세요.'}</div></div>`;
    h += '</div>';
    main.innerHTML = h;
    main.onclick = (e) => {
      const mb = e.target.closest('[data-mode]'); if (mb) { BigCal.mode = mb.dataset.mode; App.go('calendar', { month: mKey }); return; }
      const vb = e.target.closest('[data-view]'); if (vb) { this.view = vb.dataset.view; App.render(true); return; }
      if (e.target.closest('[data-a=add]')) { EventModal.open(null, { date: today }); return; }
      if (e.target.closest('[data-a=addhol]')) { HolidayManager.open(); return; }
      const tr = e.target.closest('[data-ev]'); if (tr) EventModal.open(tr.dataset.ev);
    };
    main.onchange = (e) => {
      if (e.target.matches('[data-type]')) { this.type = e.target.value; App.render(); }
      if (e.target.matches('[data-past]')) { this.hidePast = e.target.checked; App.render(); }
      if (e.target.matches('[data-pyear]')) { this.pastYear = e.target.value; App.render(); }
    };
    main.oninput = debounce((e) => {
      if (e.target.matches('[data-q]')) { this.q = e.target.value; App.render(); const i = $('[data-q]', main); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
    }, 250);
  },
};
