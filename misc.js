/* =========================================================
   misc.js — 상담 / 오늘 / 설정 / 진급 처리
   counsel: { studentId, date, content }
   meta(id='meta'): { promotedYear }
   ========================================================= */

/* ---------- 상담 ---------- */
const Counsels = {
  q: '', from: '', to: '',
  ex: new Set(),          // 펼쳐 본 상담 id (앱을 켜 둔 동안 기억)
  mTog: {},               // 직접 접거나 편 달 { '구역|2026-12': true/false } — 없으면 기본값 (가장 최근 달 · 이번 달 펼침)

  /* ---------- 월별 묶음 목록 (상담 페이지 · 학생 상세 창 상담 칸이 같이 씀) ----------
     list: 날짜 최신순으로 정렬된 상담 · o: { scope(접힘 기억 구역), q(검색어 강조), name(학생 이름 표시), attr(누르면 수정 창을 여는 data 속성), small, all(모든 달 펼침) } */
  monthOpen(scope, ym, idx, all) {
    const k = scope + '|' + ym;
    if (k in this.mTog) return this.mTog[k];
    return !!all || idx === 0 || ym === todayStr().slice(0, 7);
  },
  listHtml(list, o) {
    const groups = [];
    list.forEach(c => {
      const ym = /^\d{4}-\d{2}/.test(String(c.date || '')) ? c.date.slice(0, 7) : '';
      let g = groups[groups.length - 1];
      if (!g || g.ym !== ym) groups.push(g = { ym, items: [] });
      g.items.push(c);
    });
    return groups.map((g, i) => {
      const on = this.monthOpen(o.scope, g.ym, i, o.all);
      const lab = g.ym ? `${+g.ym.slice(0, 4)}년 ${+g.ym.slice(5, 7)}월` : '날짜 없음';
      return `<div class="co-m${on ? ' on' : ''}"><button type="button" class="co-mh" data-cmon="${esc(g.ym)}"><span class="co-ar">${on ? '▼' : '▶'}</span><b>${lab}</b><span class="small soft">${g.items.length}건</span></button>
        ${on ? `<div class="list co-list">${g.items.map(c => {
          const s = o.name ? Store.get('students', c.studentId) : null, open = this.ex.has(c.id);
          return `<div class="list-item click" ${o.attr}="${c.id}"><span class="when">${fmtDate(c.date)}</span>
            <div class="what">${o.name ? `<b data-st="${c.studentId}">${s ? highlight(s.name, o.q) : '(삭제된 학생)'}</b><span class="tag">${esc(stTag(s))}</span>` : ''}
            <div class="pre${o.small ? ' small' : ''} co-txt${open ? ' open' : ''}" data-cotxt="${c.id}">${o.q ? highlight(c.content, o.q) : esc(c.content)}</div>
            <button type="button" class="co-more" data-cmore="${c.id}" hidden>${open ? '접기 ▲' : '더 보기 ▼'}</button></div></div>`;
        }).join('')}</div>` : ''}</div>`;
    }).join('');
  },
  // 3줄을 넘는 상담에만 '더 보기' 단추를 보여 줌 (그린 뒤 실제 높이로 잼)
  paintMore(root) {
    $$('[data-cotxt]', root).forEach(t => {
      const b = t.parentElement.querySelector('[data-cmore]');
      if (b) b.hidden = !(t.classList.contains('open') || t.scrollHeight > t.clientHeight + 1);
    });
  },
  // 목록 안 클릭: 펼치기 · 달 접기 → true (처리함)
  listClick(e, scope, redraw) {
    const mb = e.target.closest('[data-cmore]');
    if (mb) {
      const id = mb.dataset.cmore, t = mb.parentElement.querySelector('[data-cotxt]');
      if (this.ex.has(id)) this.ex.delete(id); else this.ex.add(id);
      const open = this.ex.has(id);
      if (t) t.classList.toggle('open', open);
      mb.textContent = open ? '접기 ▲' : '더 보기 ▼';
      return true;
    }
    const mh = e.target.closest('[data-cmon]');
    if (mh) {
      const m = mh.closest('.co-m');
      this.mTog[scope + '|' + mh.dataset.cmon] = !(m && m.classList.contains('on'));
      redraw();
      return true;
    }
    return false;
  },

  render(main) {
    const q = this.q.trim();
    const list = Store.all('counsels').filter(c => {
      if (this.from && c.date < this.from) return false;
      if (this.to && c.date > this.to) return false;
      if (!q) return true;
      const s = Store.get('students', c.studentId);
      return (s && s.name.includes(q)) || String(c.content || '').includes(q);
    }).sort((a, b) => ko(b.date, a.date) || ko(b.createdAt, a.createdAt));
    let h = `<div class="page-head"><h1>상담</h1><button class="btn primary" data-a="add">+ 상담 기록</button></div>
      <div class="toolbar"><input type="search" data-q value="${esc(this.q)}" placeholder="학생 이름이나 상담 내용 검색" style="width:280px">
        <input type="date" data-from value="${esc(this.from)}"> ~ <input type="date" data-to value="${esc(this.to)}">
        ${this.from || this.to || this.q ? '<button class="btn sm ghost" data-a="clear">조건 지우기</button>' : ''}
        <span class="muted small">${list.length}건</span></div>`;
    // 월별로 묶어 보여 줌 (검색·기간 조건이 있으면 모든 달을 펼침) · 상담 내용은 3줄까지만, '더 보기'로 펼침
    h += list.length ? '<div class="panel co-wrap">' + this.listHtml(list, { scope: 'page', q, name: true, attr: 'data-id', small: true, all: !!(q || this.from || this.to) }) + '</div>'
      : `<div class="panel"><div class="empty">${Store.all('counsels').length ? '조건에 맞는 상담이 없습니다.' : '상담 기록이 없습니다.'}</div></div>`;
    main.innerHTML = h;
    this.paintMore(main);
    main.onclick = (e) => {
      if (this.listClick(e, 'page', () => App.render())) return;
      const a = e.target.closest('[data-a]');
      if (a) { if (a.dataset.a === 'add') this.openModal(null); else { this.q = this.from = this.to = ''; App.render(); } return; }
      const it = e.target.closest('[data-id]'); if (it) this.openModal(it.dataset.id);
    };
    main.onchange = (e) => {
      if (e.target.matches('[data-from]')) { this.from = e.target.value; App.render(); }
      if (e.target.matches('[data-to]')) { this.to = e.target.value; App.render(); }
    };
    main.oninput = debounce((e) => {
      if (e.target.matches('[data-q]')) { this.q = e.target.value; App.render(); const i = $('[data-q]', main); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
    }, 250);
  },

  openModal(id, preset = {}, after) {
    const c = id ? Store.get('counsels', id) : null;
    const v = c || Object.assign({ studentId: '', date: todayStr(), content: '' }, preset);
    const map = Books.stuChoicesSorted(s => (s.status || 'active') === 'active');   // 교재 등록과 같은 목록 (학생 탭 순서 · 재원생만) — 휴원·퇴원생 기록은 아래 저장 때 원래 학생 그대로
    Modal.open({
      title: c ? '상담 수정' : '상담 기록', size: 'lg',
      body: `<div class="form"><label class="req">학생</label>${studentInputHtml('dl-counsel-st', v.studentId ? labelOfStudent(v.studentId) : '')}
        <label class="req">날짜</label><div class="row"><input type="date" name="date" value="${esc(v.date)}"></div>
        <label class="top req">상담 내용</label><textarea name="content" rows="10">${esc(v.content)}</textarea></div>`,
      onMount: (b) => { bindStudentInput(b, 'dl-counsel-st', map); enhanceAll(b); },
      buttons: [
        ...(c ? [{ text: '삭제', cls: 'danger', left: true, onClick: async () => {
          if (!await confirmDlg('이 상담 기록을 삭제할까요?', '삭제', true)) return false;
          Store.del('counsels', c.id); toast('삭제했습니다'); App.render(); if (after) after();
        } }] : []),
        { text: '취소' },
        { text: '저장', cls: 'primary', primary: true, onClick: (m) => {
          const label = $('.st-input', m.body).value.trim();
          const sid = map[label] || (v.studentId && label === labelOfStudent(v.studentId) ? v.studentId : '');
          const date = $('[name=date]', m.body).value;
          const content = stripZws($('[name=content]', m.body).value);
          if (!sid) { toast('목록에서 학생을 선택하세요'); return false; }
          if (!isYmd(date)) { toast('날짜를 선택하세요'); return false; }
          if (!content.trim()) { toast('상담 내용을 입력하세요'); return false; }
          Store.put('counsels', Object.assign({}, c || { id: uid('CO'), createdAt: new Date().toISOString() }, { studentId: sid, date, content }));
          toast('상담 기록을 저장했습니다'); App.render(); if (after) after();
        } },
      ],
    });
  },
};

/* ---------- 오늘 (= 오늘 날짜 요약) ---------- */
const Today = {
  render(main) { App.selDate = todayStr(); DayPage.render(main, { date: todayStr() }); },
};

/* ---------- 설정 ---------- */
const Settings = {
  render(main) {
    const meta = Store.get('meta', 'meta');
    const last = Store.lastSyncAt ? new Date(Store.lastSyncAt).toLocaleString('ko-KR') : '아직 없음';
    const n = (t) => Store.all(t).length;
    main.innerHTML = `<div class="page-head"><h1>설정</h1></div>
      <div class="grid-2"><div class="panel"><h2>동기화</h2>
        <p class="small">마지막 동기화: <b>${esc(last)}</b><br>저장 대기: <b>${Store.pendingCount()}</b>개</p>
        <p class="small muted">다른 기기에서 고친 내용은 이 화면으로 돌아올 때, 그리고 켜 둔 동안 1분마다 확인해서 받아옵니다.</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" data-a="sync">지금 동기화</button><button class="btn" data-a="full">전체 다시 받기</button></div>
      </div><div class="panel"><h2>진급</h2>
        <p class="small">마지막 진급 처리: <b>${meta && meta.promotedYear ? meta.promotedYear + '년' : '-'}</b></p>
        <p class="small muted">매년 1월 1일 이후 처음 접속할 때 전 학년이 한 단계 올라가고, 고3은 졸업 처리됩니다. 초6·중3은 학교미정으로 바뀌고, 3월 4일 이후 첫 평일부터 학교 입력 창이 뜹니다.</p>
        <button class="btn" data-a="school">학교미정 학생 학교 입력 (${Promo.pendingStudents().length}명)</button>
      </div></div>
      <div class="grid-2" style="margin-top:14px"><div class="panel"><h2>데이터</h2>
        <p class="small">학생 ${n('students')}명 · 반 ${n('classes')}개 · 수업일지 ${n('lessons')}건 · 시험정보 ${n('exams')}건 · 상담 ${n('counsels')}건</p>
      </div><div class="panel"><h2>로그인</h2>
        <p class="small muted">이 기기는 로그아웃하기 전까지 로그인이 유지됩니다. PIN을 바꾸면 모든 기기가 로그아웃됩니다.</p>
        <button class="btn danger" data-a="logout">이 기기에서 로그아웃</button></div></div>
      <div class="panel" style="margin-top:14px"><h2>테마</h2>
        <p class="small muted">프로그램 색을 고릅니다. 고른 테마는 서버에 저장되어 모바일 화면도 같은 색으로 따라갑니다.</p>
        <div class="theme-picks">${Theme.LIST.map(t => `<button type="button" class="theme-pick${t.id === Theme.current() ? ' on' : ''}" data-a="theme" data-t="${t.id}" title="${esc(t.label)}"><span class="sw" style="background:${t.bg}"><i style="background:${t.side}"></i><b style="background:${t.dot}"></b></span><span class="nm">${esc(t.label)}</span></button>`).join('')}</div>
      </div>${this.wxHtml()}`;
    main.onclick = async (e) => {
      const a = e.target.closest('[data-a]'); if (!a) return;
      if (a.dataset.a === 'sync') { await Store.syncNow(); toast('동기화했습니다'); App.render(); }
      if (a.dataset.a === 'full') { await Store.syncNow(true); toast('전체 데이터를 다시 받았습니다'); App.render(); }
      if (a.dataset.a === 'school') Promo.openSchoolModal();
      if (a.dataset.a === 'logout') App.logout(false);
      if (a.dataset.a === 'theme') {
        Theme.set(a.dataset.t);
        main.querySelectorAll('.theme-pick').forEach(b => b.classList.toggle('on', b.dataset.t === Theme.current()));
      }
      if (a.dataset.a === 'wxfind') this.wxFind(main);
      if (a.dataset.a === 'wxpick') {
        const r = (this._wxRes || [])[+a.dataset.i];
        if (r && typeof Weather !== 'undefined') { Weather.setLoc(r); this._wxRes = null; this._wxMsg = ''; toast(`날씨 지역을 '${r.name}'(으)로 정했습니다`); App.render(); }
      }
      if (a.dataset.a === 'wxreset' && typeof Weather !== 'undefined') { Weather.resetLoc(); this._wxRes = null; this._wxMsg = ''; toast('날씨 지역을 서울(기본값)로 되돌렸습니다'); App.render(); }
    };
    main.onchange = null;
    // 날씨 지역 검색창에서 Enter → 검색
    main.onkeydown = (e) => { if (e.key === 'Enter' && e.target.closest('[data-wxq]')) { e.preventDefault(); this.wxFind(main); } };
  },

  /* ---------- 날씨 지역 (weather.js · 이 기기에만 저장) ---------- */
  _wxRes: null, _wxMsg: '', _wxQ: '',
  wxHtml() {
    if (typeof Weather === 'undefined') return '';
    const l = Weather.loc();
    const res = this._wxRes && this._wxRes.length ? `<div class="wx-res">${this._wxRes.map((r, i) => `<button type="button" class="btn sm" data-a="wxpick" data-i="${i}"><b>${esc(r.name)}</b>${r.sub ? ` <span class="small muted">${esc(r.sub)}</span>` : ''}</button>`).join('')}</div>` : '';
    return `<div class="panel" style="margin-top:14px"><h2>날씨 지역</h2>
      <p class="small muted">날짜 요약 화면의 '할일 검색' 오른쪽에 보이는 오늘 날씨의 지역입니다. 이 기기에만 저장되며, 정하지 않으면 서울로 보여 줍니다. (날씨 정보: Open-Meteo.com)</p>
      <p class="small">현재 지역: <b>${esc(l.name)}</b>${l.sub ? ` <span class="muted">${esc(l.sub)}</span>` : ''}${l.def ? ' <span class="badge gray">기본값</span>' : ''}</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><input type="search" data-wxq value="${esc(this._wxQ)}" placeholder="예: 분당구, 수원시, 해운대구" style="width:240px">
        <button class="btn" data-a="wxfind">검색</button>${l.def ? '' : '<button class="btn ghost" data-a="wxreset">서울로 되돌리기</button>'}</div>
      ${this._wxMsg ? `<p class="small muted" style="margin:8px 0 0">${esc(this._wxMsg)}</p>` : ''}${res}</div>`;
  },
  async wxFind(main) {
    if (typeof Weather === 'undefined') return;
    const inp = main.querySelector('[data-wxq]');
    const q = inp ? inp.value.trim() : '';
    this._wxQ = q;
    if (q.length < 2) { toast('지역 이름을 두 글자 이상 입력하세요'); return; }
    const res = await Weather.search(q);
    this._wxRes = res || [];
    this._wxMsg = res === null ? '검색하지 못했습니다. 인터넷 연결을 확인한 뒤 다시 해 보세요.'
      : !res.length ? '찾는 지역이 없습니다. 시·구 이름(예: 성남시, 분당구)으로 다시 검색해 보세요.'
      : '아래에서 지역을 고르세요.';
    if (inp) inp.blur();
    if (App.page === 'settings') App.render();
  },
};

/* =========================================================
   진급 처리 (1월 1일) + 학교 입력 알림 (3월 4일 이후 첫 평일)
   ========================================================= */
const Promo = {
  running: false,

  pendingStudents() {
    return Store.where('students', s => (s.status || 'active') === 'active' && s.schoolPending).sort((a, b) => Students.sortFn(a, b));   // 휴원·퇴원 제외 (복귀하면 다시 나옴)
  },

  noticeDate(y) {
    let d = new Date(y, 2, 4);
    while (d.getDay() === 0 || d.getDay() === 6) d = addDays(d, 1);
    return ymd(d);
  },

  // 첫 동기화가 끝난 뒤(서버 최신 상태 기준) 호출
  check() {
    if (this.running || !Store.firstPullDone) return;
    this.running = true;
    try {
      const Y = new Date().getFullYear();
      const meta = Store.get('meta', 'meta');
      if (!meta) {
        // 처음 사용: 올해는 이미 진급된 것으로 보고 시작
        Store.put('meta', { id: 'meta', promotedYear: Y });
      } else if ((+meta.promotedYear || Y) < Y) {
        this.promote(+meta.promotedYear, Y, meta);
        return;
      }
      this.checkSchoolNotice();
    } finally { this.running = false; }
  },

  promote(fromY, toY, meta) {
    const steps = Math.min(toY - fromY, 12);
    const jan1 = toY + '-01-01';
    let up = 0, grad = 0, pend = 0;
    const gradList = [];      // 졸업 처리된 재원생 → 구글 주소록에서 삭제
    Store.where('students', s => s.status !== 'left' && +s.grade).forEach(s => {
      let g = +s.grade, school = s.school, pending = !!s.schoolPending, graduated = false;
      for (let i = 0; i < steps; i++) {
        if (g >= 12) { graduated = true; break; }
        g++;
        if (g === 7 || g === 10) { school = ''; pending = true; }
      }
      if (graduated) {
        Classes.closeEnrollments(s.id, jan1);
        Store.put('students', Object.assign({}, s, { status: 'left', leftKind: 'graduate', statusDate: jan1, statusReason: '' }));
        Students.addLog(s.id, 'graduate', jan1, '', {}, 'LG_grad_' + s.id + '_' + toY);
        if ((s.status || 'active') === 'active') gradList.push(s);
        grad++;
        return;
      }
      if (g === +s.grade) return;
      Store.put('students', Object.assign({}, s, { grade: g, school, schoolPending: pending }));
      Students.addLog(s.id, 'promote', jan1, '', { note: gradeLabel(s.grade) + ' → ' + gradeLabel(g) + (school !== s.school ? ' (학교미정)' : '') }, 'LG_promo_' + s.id + '_' + toY);
      up++;
      if (pending && !s.schoolPending) pend++;
    });
    Store.put('meta', Object.assign({}, meta, { promotedYear: toY }));
    Store.syncNow();
    App.render();
    Students.contactRemove(gradList);
    alertDlg(toY + '년 진급 처리 완료',
      `진급 ${up}명, 졸업 ${grad}명을 처리했습니다.` +
      (pend ? `\n학교미정 ${pend}명은 ${fmtDate(this.noticeDate(toY))}부터 학교 입력 창이 뜹니다.` : '') +
      '\n자세한 내용은 학생별 “상태·이력”에서 볼 수 있습니다.');
  },

  checkSchoolNotice() {
    const today = todayStr();
    if (today < this.noticeDate(new Date().getFullYear())) return;
    if (!this.pendingStudents().length) return;
    if (localStorage.getItem(CFG.LS_SNOOZE) === today) return;
    if (Modal.stack.length) return;
    this.openSchoolModal(true);
  },

  openSchoolModal(isNotice) {
    const list = this.pendingStudents();
    if (!list.length) { toast('학교 입력이 필요한 학생이 없습니다'); return; }
    Modal.open({
      title: '진학 학교 입력', size: 'lg',
      body: `<p class="small soft" style="margin-top:0">진급하면서 학교미정이 된 학생입니다. 아는 학생만 입력하고 저장하면 됩니다.</p>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>이름</th><th>학년</th><th>학교</th></tr></thead><tbody>${list.map(s => `
        <tr><td><b>${esc(s.name)}</b></td><td>${gradeLabel(s.grade)}</td><td><input type="text" list="dl-schools" data-sid="${s.id}" placeholder="학교 이름" style="width:100%"></td></tr>`).join('')}</tbody></table></div>`,
      buttons: [
        { text: isNotice ? '오늘은 그만 보기' : '닫기', onClick() { if (isNotice) localStorage.setItem(CFG.LS_SNOOZE, todayStr()); } },
        { text: '저장', cls: 'primary', primary: true, onClick: (m) => {
          let n = 0;
          $$('[data-sid]', m.body).forEach(inp => {
            const v = inp.value.trim(); if (!v) return;
            const s = Store.get('students', inp.dataset.sid); if (!s) return;
            Store.put('students', Object.assign({}, s, { school: v, schoolPending: false }));
            Students.addLog(s.id, 'school', todayStr(), '', { note: v });
            n++;
          });
          if (!n) { toast('입력한 학교가 없습니다'); return false; }
          toast(n + '명의 학교를 저장했습니다'); App.render();
        } },
      ],
    });
  },
};
