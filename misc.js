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
    let h = `${stickOpen()}<div class="page-head"><h1>상담 기록</h1><button class="btn primary" data-a="add">+ 상담 기록</button>
      <button class="btn sm pdf" data-a="pdf" ${Store.all('counsels').length ? '' : 'disabled'} title="기간·대상을 골라 상담 기록을 A4 세로로 인쇄 · PDF 저장">PDF 저장</button></div>
      <div class="toolbar"><input type="search" data-q value="${esc(this.q)}" placeholder="학생 이름이나 상담 내용 검색" style="width:280px">
        <input type="date" data-from value="${esc(this.from)}"> ~ <input type="date" data-to value="${esc(this.to)}">
        ${this.from || this.to || this.q ? '<button class="btn sm ghost" data-a="clear">조건 지우기</button>' : ''}
        <span class="muted small">${list.length}건</span></div>${stickClose()}`;
    // 월별로 묶어 보여 줌 (검색·기간 조건이 있으면 모든 달을 펼침) · 상담 내용은 3줄까지만, '더 보기'로 펼침
    h += list.length ? '<div class="panel co-wrap">' + this.listHtml(list, { scope: 'page', q, name: true, attr: 'data-id', small: true, all: !!(q || this.from || this.to) }) + '</div>'
      : `<div class="panel"><div class="empty">${Store.all('counsels').length ? '조건에 맞는 상담이 없습니다.' : '상담 기록이 없습니다.'}</div></div>`;
    main.innerHTML = h;
    this.paintMore(main);
    main.onclick = (e) => {
      if (this.listClick(e, 'page', () => App.render())) return;
      const a = e.target.closest('[data-a]');
      if (a) { if (a.dataset.a === 'add') this.openModal(null); else if (a.dataset.a === 'pdf') this.pdfDlg(); else { this.q = this.from = this.to = ''; App.render(); } return; }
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

  /* ---------- PDF 저장 (A4 세로 · 상급자 보고용) ----------
     저장 창에서 기간(이번 달 / 지난 달 / 직접) · 대상(전체 / 반 / 학생) · 정렬(날짜순 / 학생별)을 고름
     기간·검색어는 상담 화면의 조건이 기본값으로 들어감 · 대상·정렬은 앱을 켜 둔 동안 기억 */
  pdfOpt: { tgt: 'all', sort: 'date', cls: [], sids: [] },
  monthRange(off) {
    const t = new Date(), d = new Date(t.getFullYear(), t.getMonth() + off, 1);
    return [ymd(d), ymd(new Date(d.getFullYear(), d.getMonth() + 1, 0))];
  },
  // 학생별 수강 기록 묶음 { sid: [enrollment] }
  enrMap() {
    const m = {};
    Store.all('enrollments').forEach(e => { (m[e.studentId] = m[e.studentId] || []).push(e); });
    return m;
  },
  // 그 날짜에 다니던 반 (없으면 지금 다니는 반) — PDF 표시용
  clsAt(enr, sid, date) {
    const pick = (d) => [...new Set((enr[sid] || []).filter(e => isYmd(d) && Classes.enrollValid(e, d)).map(e => e.classId))].map(id => Store.get('classes', id)).filter(Boolean);
    let cs = pick(date);
    if (!cs.length) cs = pick(todayStr()).filter(c => c.active !== false);
    return Classes.sorted(cs);
  },
  // 저장 창의 조건으로 고른 상담 (날짜 오름차순)
  pdfList(o) {
    const enr = this.enrMap(), today = todayStr();
    const clsSet = new Set(o.cls), sidSet = new Set(o.sids);
    return Store.all('counsels').filter(c => {
      if (o.from && c.date < o.from) return false;
      if (o.to && c.date > o.to) return false;
      if (o.q) { const s = Store.get('students', c.studentId); if (!((s && s.name.includes(o.q)) || String(c.content || '').includes(o.q))) return false; }
      if (o.tgt === 'st') return sidSet.has(c.studentId);
      if (o.tgt === 'cls') {   // 상담 당시 그 반이었거나, 지금 그 반에 다니는 학생
        return (enr[c.studentId] || []).some(e => clsSet.has(e.classId) && (Classes.enrollValid(e, c.date) || Classes.enrollValid(e, today)));
      }
      return true;
    }).sort((a, b) => ko(a.date, b.date) || ko(a.createdAt, b.createdAt));
  },

  pdfDlg() {
    const all = Store.all('counsels');
    if (!all.length) { toast('상담 기록이 없습니다'); return; }
    const o = this.pdfOpt, q = this.q.trim();
    const per = (this.from || this.to) ? 'custom' : 'this';
    const [f0, t0] = per === 'custom' ? [this.from, this.to] : this.monthRange(0);
    // 반: 진행 중인 반 먼저(시간표 순) → 종료된 반
    const cls = Classes.sorted(Store.all('classes').filter(c => c.active !== false)).concat(Classes.sorted(Store.all('classes').filter(c => c.active === false)));
    // 학생: 상담 기록이 있는 학생만 (학생 화면 순서) · 상담 건수 표시
    const cnt = {};
    all.forEach(c => { cnt[c.studentId] = (cnt[c.studentId] || 0) + 1; });
    const sts = Students.sortList(Object.keys(cnt).map(id => Store.get('students', id)).filter(Boolean));
    const stBadge = (s) => (s.status && s.status !== 'active') ? ` <span class="badge gray">${esc(Students.statusText(s))}</span>` : '';
    const body = `<div class="form co-pdf">
      <label>기간</label><div>
        <div class="row">${[['this', '이번 달'], ['prev', '지난 달'], ['custom', '직접 지정']].map(([k, t]) => `<label class="chk"><input type="radio" name="coper" value="${k}" ${per === k ? 'checked' : ''}>${t}</label>`).join('')}</div>
        <div class="row" style="margin-top:6px"><input type="date" data-cofrom value="${esc(f0)}"> ~ <input type="date" data-coto value="${esc(t0)}"><span class="small muted">비우면 처음부터 / 끝까지</span></div></div>
      <label>대상</label><div class="row">${[['all', '전체 학생'], ['cls', '반 고르기'], ['st', '학생 고르기']].map(([k, t]) => `<label class="chk"><input type="radio" name="cotgt" value="${k}" ${o.tgt === k ? 'checked' : ''}>${t}</label>`).join('')}</div>
      <label class="top" data-cotg="cls">반</label><div data-cotg="cls"><div class="pick-list">${cls.length ? cls.map(c => `<label><input type="checkbox" name="cocls" value="${c.id}" ${o.cls.includes(c.id) ? 'checked' : ''}>${Classes.dot(c)}${esc(c.name)}${c.active === false ? ' <span class="badge gray">종료</span>' : ''}</label>`).join('') : '<div class="empty small">반이 없습니다.</div>'}</div>
        <div class="small muted" style="margin-top:4px">상담 당시 그 반이었거나 지금 그 반에 다니는 학생의 상담이 들어갑니다.</div></div>
      <label class="top" data-cotg="st">학생</label><div data-cotg="st">
        <div class="row" style="margin-bottom:6px"><input type="search" data-cosq placeholder="이름 검색" style="flex:1;min-width:0"><button type="button" class="btn sm ghost" data-coall="1">모두 선택</button><button type="button" class="btn sm ghost" data-coall="0">모두 해제</button></div>
        <div class="pick-list">${sts.map(s => `<label data-conm="${esc(s.name)}"><input type="checkbox" name="cost" value="${s.id}" ${o.sids.includes(s.id) ? 'checked' : ''}><b>${esc(s.name)}</b><span class="small muted">${esc(stTag(s))}</span>${stBadge(s)}<span class="small soft" style="margin-left:auto">${cnt[s.id]}건</span></label>`).join('')}</div></div>
      ${q ? `<label>검색어</label><div><label class="chk"><input type="checkbox" data-coq checked>‘${esc(q)}’ 들어간 상담만</label></div>` : ''}
      <label>정렬</label><div class="row">${[['date', '날짜순'], ['st', '학생별']].map(([k, t]) => `<label class="chk"><input type="radio" name="cosort" value="${k}" ${o.sort === k ? 'checked' : ''}>${t}</label>`).join('')}
        <span class="small muted" data-cosorth></span></div>
    </div>
    <div class="co-pdf-cnt" data-cocnt></div>
    <p class="small muted" style="margin:8px 0 0">인쇄 창에서 대상을 “PDF로 저장”으로 고르면 파일로, 프린터를 고르면 바로 출력됩니다. 상담 내용은 줄이지 않고 전부 나옵니다.</p>`;
    // 창의 값 → 조건
    const read = (b) => {
      const tgt = $('[name=cotgt]:checked', b).value;
      return {
        from: $('[data-cofrom]', b).value, to: $('[data-coto]', b).value, tgt,
        cls: $$('[name=cocls]:checked', b).map(i => i.value),
        sids: $$('[name=cost]:checked', b).map(i => i.value),
        q: q && $('[data-coq]', b) && $('[data-coq]', b).checked ? q : '',
        sort: $('[name=cosort]:checked', b).value,
        per: $('[name=coper]:checked', b).value,
      };
    };
    const sync = (b) => {
      const v = read(b);
      $$('[data-cotg]', b).forEach(x => { x.style.display = x.dataset.cotg === v.tgt ? '' : 'none'; });
      $('[data-cosorth]', b).textContent = v.sort === 'st' ? '학생마다 묶어서, 그 안은 오래된 날짜부터' : '오래된 날짜부터 차례로';
      const bad = v.from && v.to && v.from > v.to;
      const list = bad ? [] : this.pdfList(v);
      const n = new Set(list.map(c => c.studentId)).size;
      const el = $('[data-cocnt]', b);
      el.classList.toggle('none', !list.length);
      el.textContent = bad ? '기간의 시작이 끝보다 늦습니다.'
        : (v.tgt === 'cls' && !v.cls.length) ? '반을 고르세요.'
        : (v.tgt === 'st' && !v.sids.length) ? '학생을 고르세요.'
        : list.length ? `PDF에 들어갈 상담: ${list.length}건 (학생 ${n}명)` : '조건에 맞는 상담이 없습니다.';
    };
    Modal.open({
      title: '상담 기록 PDF 저장', size: 'md', autofocus: false, body,
      onMount: (b) => {
        sync(b);
        b.addEventListener('change', (e) => {
          const t = e.target;
          if (t.name === 'coper' && t.value !== 'custom') {          // 이번 달 / 지난 달 → 날짜칸을 그 달로 채움
            const [f, to] = this.monthRange(t.value === 'prev' ? -1 : 0);
            $('[data-cofrom]', b).value = f; $('[data-coto]', b).value = to;
          } else if (t.matches('[data-cofrom], [data-coto]')) {      // 날짜를 직접 고치면 '직접 지정'
            const r = $('[name=coper][value=custom]', b); if (r) r.checked = true;
          }
          sync(b);
        });
        b.addEventListener('input', (e) => {
          if (!e.target.matches('[data-cosq]')) return;
          const k = e.target.value.trim();
          $$('[data-conm]', b).forEach(l => { l.style.display = !k || l.dataset.conm.includes(k) ? '' : 'none'; });
        });
        b.addEventListener('click', (e) => {
          const a = e.target.closest('[data-coall]');
          if (!a) return;
          // 이름 검색으로 보이는 학생만 선택 / 해제
          $$('[data-conm]', b).forEach(l => { if (l.style.display !== 'none') $('input', l).checked = a.dataset.coall === '1'; });
          sync(b);
        });
      },
      buttons: [
        { text: '취소' },
        { text: 'PDF 저장', cls: 'primary', primary: true, onClick: (m) => {
          const v = read(m.body);
          if (v.from && v.to && v.from > v.to) { toast('기간의 시작이 끝보다 늦습니다'); return false; }
          if (v.tgt === 'cls' && !v.cls.length) { toast('반을 고르세요'); return false; }
          if (v.tgt === 'st' && !v.sids.length) { toast('학생을 고르세요'); return false; }
          const list = this.pdfList(v);
          if (!list.length) { toast('조건에 맞는 상담이 없습니다'); return false; }
          this.pdfOpt = { tgt: v.tgt, sort: v.sort, cls: v.cls, sids: v.sids };
          this.pdf(list, v, cls, sts);
        } },
      ],
    });
  },

  // list: 날짜 오름차순 상담 · v: 저장 창 조건 · cls/sts: 창에 보인 반·학생 순서
  pdf(list, v, cls, sts) {
    const today = todayStr(), enr = this.enrMap();
    const txt = (s) => stripZws(String(s || '')).replace(/\s+$/, '');   // 날 글 (줄에 넣을 때 esc)
    const ymdDot = (s) => fmtDate(s, false);
    const ym = (s) => isYmd(s) ? `${+s.slice(0, 4)}년 ${+s.slice(5, 7)}월` : '날짜 없음';
    // 기간 표시
    let per;
    if (v.per !== 'custom' && v.from && v.to && v.from.slice(0, 7) === v.to.slice(0, 7)) per = ym(v.from);
    else if (!v.from && !v.to) per = '전체 기간';
    else per = `${v.from ? ymdDot(v.from) : '처음'} ~ ${v.to ? ymdDot(v.to) : '현재'}`;
    // 대상 표시
    let tgt = '전체 학생';
    if (v.tgt === 'cls') tgt = cls.filter(c => v.cls.includes(c.id)).map(c => esc(c.name)).join(', ');
    else if (v.tgt === 'st') { const ns = sts.filter(s => v.sids.includes(s.id)).map(s => esc(s.name)); tgt = ns.length > 8 ? ns.slice(0, 8).join(', ') + ` 외 ${ns.length - 8}명` : ns.join(', '); }
    const sub = `기간 <b>${per}</b><span class="sep">|</span>대상 <b>${tgt}</b>${v.q ? `<span class="sep">|</span>검색어 <b>‘${esc(v.q)}’</b>` : ''}`;
    // 쪽 나누기용 묶음: secs = [{ cls(표 class), head(cont) → colgroup+thead, mark(이름) — 학생별만, rows: [{ text, build(cont, text) }] }]
    //   build(cont, text): 상담 한 건의 줄 (text = 이 쪽에 들어갈 내용 · cont = 앞 쪽에서 이어지는 부분)
    const ctTag = '<small class="ct">이어서</small>';
    const dCell = (c, cont) => `<td class="d">${isYmd(c.date) ? `${ymdDot(c.date)}<small>${DOW[dowOf(c.date)]}요일</small>` : '-'}${cont ? ctTag : ''}</td>`;
    const clsTxt = (cs) => cs.map(c => `<span class="cl"><span class="dot" style="background:${Classes.colorOf(c)}"></span>${esc(c.name)}</span>`).join(' ');
    const secs = [];
    if (v.sort === 'st') {
      // 학생별: 학생 화면 순서 (삭제된 학생은 맨 뒤) · 학생마다 표 하나
      const order = {};
      sts.forEach((s, i) => { order[s.id] = i; });
      const g = new Map();
      list.forEach(c => { if (!g.has(c.studentId)) g.set(c.studentId, []); g.get(c.studentId).push(c); });
      [...g.keys()].sort((a, b) => (a in order ? order[a] : 1e9) - (b in order ? order[b] : 1e9)).forEach(sid => {
        const s = Store.get('students', sid), items = g.get(sid);
        const cs = this.clsAt(enr, sid, today).length ? this.clsAt(enr, sid, today) : this.clsAt(enr, sid, items[items.length - 1].date);
        const nm = s ? esc(s.name) : '(삭제된 학생)';
        secs.push({
          cls: 'st', mark: nm,
          head: (cont) => `<colgroup><col class="c-d"><col></colgroup><thead><tr><th colspan="2" class="ttl">
            <b>${nm}</b>${s ? `<span class="tag">${esc(stTag(s))}</span>` : ''}${s && s.status && s.status !== 'active' ? `<span class="tag">· ${esc(Students.statusText(s))}</span>` : ''}${cs.length ? `<span class="cls">${clsTxt(cs)}</span>` : ''}${cont ? '<span class="ctt">앞 쪽에서 이어짐</span>' : ''}<span class="n">${items.length}건</span></th></tr>
            <tr><th>날짜</th><th>상담 내용</th></tr></thead>`,
          rows: items.map(c => ({ text: txt(c.content), build: (cont, t) => `<tr>${dCell(c, cont)}<td class="c">${esc(t)}</td></tr>` })),
        });
      });
    } else {
      // 날짜순: 여러 달이면 달마다 구분 줄 (구분 줄은 그 달 첫 상담과 붙어 다님)
      const multi = new Set(list.map(c => String(c.date || '').slice(0, 7))).size > 1;
      let cur = null;
      secs.push({
        cls: 'dt', mark: '',
        head: () => '<colgroup><col class="c-d"><col class="c-s"><col></colgroup><thead><tr><th>날짜</th><th>학생</th><th>상담 내용</th></tr></thead>',
        rows: list.map(c => {
          const m = String(c.date || '').slice(0, 7), mon = multi && m !== cur;
          if (mon) cur = m;
          const s = Store.get('students', c.studentId), cs = this.clsAt(enr, c.studentId, c.date);
          const stu = `<td class="s"><b>${s ? esc(s.name) : '(삭제된 학생)'}</b>${s ? `<small>${esc(stTag(s))}</small>` : ''}${cs.length ? `<small class="cls">${clsTxt(cs)}</small>` : ''}</td>`;
          return { text: txt(c.content), build: (cont, t) => `${mon && !cont ? `<tr class="mon"><td colspan="3">${ym(c.date)}</td></tr>` : ''}<tr>${dCell(c, cont)}${stu}<td class="c">${esc(t)}</td></tr>` };
        }),
      });
    }
    const title = `상담기록_${v.from || '처음'}~${v.to || today}`;
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>
      @page { size: A4 portrait; margin: 12mm 10mm; }
      * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      body { margin: 0; color: #111; font-family: 'Malgun Gothic', '맑은 고딕', 'Apple SD Gothic Neo', sans-serif; font-size: 9.5pt; }
      h1 { font-size: 15pt; margin: 0 0 2mm; display: flex; justify-content: space-between; align-items: baseline; }
      h1 small { font-size: 8pt; font-weight: normal; color: #666; }
      .sub { margin: 0 0 4mm; padding: 2mm 3mm; border: 0.5pt solid #c5ccd4; border-radius: 1.5mm; background: #f6f8fa; font-size: 8.5pt; color: #444; }
      .sub b { color: #111; } .sub .sep { color: #b9c0c8; margin: 0 3mm; }
      table { width: 100%; border-collapse: collapse; table-layout: fixed; margin-bottom: 5mm; }
      thead { display: table-header-group; }
      tr { break-inside: avoid; page-break-inside: avoid; }
      th, td { border: 0.5pt solid #9aa3ad; padding: 1.6mm 2mm; vertical-align: top; text-align: left; }
      th { background: #eef2f7; font-weight: bold; font-size: 8.5pt; text-align: center; padding: 1.2mm 2mm; }
      col.c-d { width: 24mm; } col.c-s { width: 34mm; }
      td.d { text-align: center; white-space: nowrap; font-size: 8.5pt; }
      td.d small { display: block; color: #777; font-size: 7pt; margin-top: 0.5mm; }
      td.s b { display: block; font-size: 9.5pt; }
      td.s small { display: block; color: #666; font-size: 7.5pt; margin-top: 0.5mm; line-height: 1.35; }
      td.c { white-space: pre-wrap; word-break: break-all; line-height: 1.55; }
      tr.mon td { background: #dfe7f1; font-weight: bold; font-size: 9pt; padding: 1.2mm 2mm; }
      th.ttl { text-align: left; background: #dfe7f1; font-size: 10.5pt; padding: 1.8mm 2mm; }
      th.ttl .tag { font-weight: normal; color: #555; font-size: 8pt; margin-left: 4pt; }
      th.ttl .cls { font-weight: normal; font-size: 8pt; color: #333; margin-left: 8pt; }
      th.ttl .n { float: right; font-weight: normal; color: #555; font-size: 8pt; }
      .cl { white-space: nowrap; }
      .dot { display: inline-block; width: 6pt; height: 6pt; border-radius: 50%; margin-right: 2pt; vertical-align: 0; }
      .pg { width: 190mm; break-after: page; page-break-after: always; }
      .pg:last-child { break-after: auto; page-break-after: auto; }
      td.d small.ct { display: inline-block; margin-top: 1mm; padding: 0 1.5mm; border-radius: 1mm; background: #fff3d6; color: #8a5a00; font-size: 7pt; }
      th.ttl .ctt { font-weight: normal; font-size: 7.5pt; color: #8a5a00; background: #fff3d6; border-radius: 1mm; padding: 0.3mm 1.5mm; margin-left: 6pt; }
      tr.cont td { border: 0; padding: 1.2mm 1mm 0; text-align: right; font-size: 8pt; color: #8a5a00; background: none; }
    </style></head><body><div id="pages"></div></body></html>`;
    const fr = document.createElement('iframe');
    fr.style.cssText = 'position:fixed;left:-10000px;top:0;width:900px;height:1200px;border:0;opacity:0;pointer-events:none';   // 쪽 나누기 때 높이를 재야 해서 화면 밖에 실제 크기로
    document.body.appendChild(fr);
    const doc = fr.contentDocument;
    doc.open(); doc.write(html); doc.close();
    const tt = document.title;
    setTimeout(() => {
      try { this.paginate(doc, secs, `<h1>상담 기록<small>출력일 ${today}</small></h1><div class="sub">${sub}</div>`); }
      catch (e) { console.warn('[mg77] 상담 PDF 쪽 나누기 실패', e); }
      document.title = title;                 // 저장 파일 이름
      try { fr.contentWindow.focus(); fr.contentWindow.print(); } finally {
        document.title = tt;
        setTimeout(() => fr.remove(), 1000);
      }
    }, 300);
  },

  /* A4 쪽 나누기 (인쇄 전에 실제 높이를 재서 직접 나눔)
     · 상담 한 건이 쪽 끝에 걸리면 들어가는 만큼 적고 아래에 '다음 쪽에 이어집니다', 다음 쪽 첫 줄에 날짜·(이름) + '이어서'
     · 학생별: 학생 묶음이 다음 쪽으로 넘어가면 그 쪽 끝에 '○○ 학생 상담이 다음 쪽에 이어집니다', 다음 쪽 머리에 이름 + '앞 쪽에서 이어짐'
     · 학생 머리(이름)만 쪽 끝에 홀로 남지 않게 — 상담이 한 줄도 안 들어가면 머리째 다음 쪽으로 */
  paginate(doc, secs, top) {
    const root = doc.getElementById('pages');
    const probe = doc.createElement('div'); probe.style.height = '100mm'; root.appendChild(probe);
    const mm = probe.getBoundingClientRect().height / 100; probe.remove();
    const LIM = 269 * mm;                 // A4 297mm - 위아래 여백 24mm - 여유 4mm
    const MIN = 20;                       // 이보다 적게 들어가면 자르지 않고 다음 쪽으로
    let pg, inner, tb = null, pgRows = 0, first = true;
    const newPage = () => {
      pg = doc.createElement('div'); pg.className = 'pg';
      inner = doc.createElement('div'); pg.appendChild(inner); root.appendChild(pg);
      if (first) { inner.innerHTML = top; first = false; }
      tb = null; pgRows = 0;
    };
    const add = (html) => { const t = doc.createElement('tbody'); t.innerHTML = html; const ns = [...t.children]; ns.forEach(n => tb.appendChild(n)); return ns; };
    const drop = (ns) => ns.forEach(n => n.remove());
    const markHtml = (sec, split) => `<tr class="cont"><td colspan="${sec.cls === 'st' ? 2 : 3}">▶ ${sec.mark ? sec.mark + ' 학생 상담이' : '이 상담은'} 다음 쪽에 이어집니다</td></tr>`;
    // 쪽 끝 표시 한 줄의 높이 (자를 때 자리를 남겨 둠)
    newPage();
    const tmp = doc.createElement('table'); tmp.innerHTML = '<tbody></tbody>'; inner.appendChild(tmp); tb = tmp.tBodies[0];
    add(markHtml(secs[0] || { cls: 'st', mark: '' }, true));
    const markH = tmp.getBoundingClientRect().height; tmp.remove(); tb = null;
    const fits = (reserve) => inner.getBoundingClientRect().height + (reserve ? markH : 0) <= LIM;
    const openTable = (sec, cont) => {
      const t = doc.createElement('table'); t.className = sec.cls;
      t.innerHTML = sec.head(cont) + '<tbody></tbody>';
      inner.appendChild(t); tb = t.tBodies[0];
    };
    // 이 쪽에 들어가는 가장 긴 앞부분 (줄바꿈 · 띄어쓰기에서 끊음) — 0이면 못 자름
    const cutAt = (r, cont, text) => {
      let lo = 0, hi = text.length;
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        const ns = add(r.build(cont, text.slice(0, mid)));
        const ok = fits(true); drop(ns);
        if (ok) lo = mid; else hi = mid - 1;
      }
      if (lo >= text.length || lo < MIN) return 0;
      const nl = text.lastIndexOf('\n', lo), sp = text.lastIndexOf(' ', lo);
      let n = lo;
      if (nl >= MIN && nl > lo - 120) n = nl; else if (sp >= MIN && sp > lo - 25) n = sp;
      return n;
    };
    secs.forEach(sec => {
      let shown = 0;                       // 이 묶음에서 이미 찍은 줄 수 (머리의 '앞 쪽에서 이어짐')
      tb = null;
      sec.rows.forEach((r, ri) => {
        const more = !!sec.mark && ri < sec.rows.length - 1;   // 학생 묶음이 더 남음 → 쪽 끝 표시 자리 남김
        let text = r.text, cont = false;
        for (let guard = 0; guard < 500; guard++) {
          if (!tb) openTable(sec, shown > 0);
          const ns = add(r.build(cont, text));
          if (fits(more)) { pgRows++; shown++; break; }
          drop(ns);
          const n = cutAt(r, cont, text);
          if (n) {                          // 들어가는 만큼 적고 다음 쪽에 이어서
            add(r.build(cont, text.slice(0, n)));
            add(markHtml(sec, true));
            text = text.slice(n).replace(/^\s+/, '');
            cont = true; shown++;
            newPage();
            continue;
          }
          if (!pgRows) { add(r.build(cont, text)); pgRows++; shown++; break; }   // 빈 쪽에도 못 자르는 경우 (생기지 않음) — 그대로 둠
          // 한 줄도 안 들어감 → 다음 쪽으로 (머리만 남으면 머리째)
          if (!tb.rows.length) tb.parentNode.remove();
          else if (sec.mark) add(markHtml(sec, false));
          newPage();
        }
      });
    });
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

/* ---------- 상담 PDF 저장 창 ---------- */
(function () {
  const st = document.createElement('style');
  st.textContent = `
.co-pdf .pick-list { max-height: 220px; }
.co-pdf .pick-list label b { font-weight: 700; }
.co-pdf-cnt { margin-top: 12px; padding: 8px 12px; border-radius: 8px; background: var(--accent-soft); color: var(--accent-ink); font-weight: 700; font-size: 13.5px; }
.co-pdf-cnt.none { background: var(--warn-soft); color: #A9650B; }
`;
  document.head.appendChild(st);
})();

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
