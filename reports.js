/* =========================================================
   reports.js — Report · 주간 테스트 (학생 › Report)
   탭 두 개: Report(기간마다 하나) / 주간 테스트(학생마다 그 달의 1~5주차에 하나씩)
   Report 기간: 1달(월간 리포트 · 처음 값 = 지난달) / 3달(분기별 리포트 · 12~2월 · 3~5월 · 6~8월 · 9~11월,
                다음 달(3·6·9·12월)에 보냄 · 처음 값 = 끝난 지난 분기) / 직접 지정(리포트)
   두 탭 모두 단어·문법·독해·듣기·일반 5개 영역 중 입력한 영역만 A4 비율 이미지(JPG 저장 / PNG 복사)로 만든다.
   Report의 단어·문법·독해는 '그래프'를 체크하면 그 영역에 교재 진척 그래프가 함께 실린다 (메모는 그 아래에 그대로)
     단어: 단어기록(wtest)의 합격한 시험 중 가장 큰 Day / 단어장 Day 수 (지난 기간까지 → 이번 기간 → 남은 Day)
     독해·문법: 학생이 다니는 반의 수업일지 비내신 진도(gp) 완결 날짜 / 일반 교재 단위 수 (진도 요약의 직접 완료는 '이전'으로 봄)
   디자인은 탭마다 다르다 (Report: 네이비·골드 / 주간: 딥 틸 머리띠). 내용이 길면 여러 장으로 나눈다.
   주차: 월요일 시작, 그 주의 목요일이 이 달에 있으면 이 달의 주 (예: 2026년 11월 3주차 = 11/16~11/22)
   기록은 meta 테이블에 저장 (서버 SQL 변경 없음):
   1달:    { id 'RP_학생ID_YYYY-MM', kind:'report', studentId, month:'YYYY-MM',
             word, gram, read, listen, general(영역별 자유 서술), graph:{ word, gram, read }(그래프 체크), createdAt, updatedAt }
   3달:    { id 'RP_학생ID_QYYYY-MM'(분기 마지막 달), kind:'report', studentId, pmode:'q', month(분기 마지막 달), from, to, … }
   직접:   { id 'RP_학생ID_CYYYY-MM-DD_YYYY-MM-DD', kind:'report', studentId, pmode:'c', from, to, … }
   주간:   { id 'RP_학생ID_YYYY-MM_W3', kind:'report', studentId, month, week:3, word … general, createdAt, updatedAt }
           (kind가 같아서 학생을 지우면 주간·분기·직접 기록도 함께 지워진다)
   설정:   { id 'RP_CFG', kind:'rpcfg', academy(학원 이름), logo(이미지 dataURL), sub(학생 표시 문구),
             title·file(1달), qtitle·qfile(3달), ctitle·cfile(직접 지정), labels(Report 영역 제목), wtitle·wfile·wlabels(주간), updatedAt }
   문구 안의 {년} {월} {주} {기간} {이름} {학교} 는 자동으로 바뀐다
     ({학교} = 금천고1 처럼 학교·학년, {주} = 주차 숫자, {년} {월} = 기간이 시작하는 달, {기간} = 2026년 9~11월 처럼 기간)
   월별 요약: 그 달의 1달 Report · (2·5·8·11월이면) 그 달에 끝나는 분기 Report · 1~5주차 (직접 지정 Report는 세지 않음)
   저장된 리포트 = 보낸 리포트로 본다 (월별 요약에서 반별로 확인 · PDF 저장)
   PDF 저장 버튼 → 창에서 고름: 현황표 PDF / 학생별 이미지 ZIP (작성한 학생만, 반별 폴더 · JPG 저장과 같은 이미지·파일 이름)
   리포트 제외 반: 설정의 excl:[반ID…] ('_none' = 반 없음). 월간·주간 공통. 학생은 앞 순서의 반 하나에만 묶이므로
   그 반이 제외면 학생도 목록·요약·통계·PDF에서 빠진다 (⚙ 설정 › 리포트 대상 반에서 고름)
   ========================================================= */
const RP_AREAS = [['word', '단어'], ['gram', '문법'], ['read', '독해'], ['listen', '듣기'], ['general', '일반']];
const RP_KEYS = RP_AREAS.map(a => a[0]);
const RP_GKEYS = ['word', 'gram', 'read'];          // 그래프를 넣을 수 있는 영역 (듣기·일반은 없음)
const RP_CFG_ID = 'RP_CFG';
const RP_DEF = {
  academy: '',
  logo: '',
  title: '{년}년 {월}월 월간 리포트',
  sub: '{이름} · {학교}',
  file: '리포트_{년}년{월}월_{이름}',
  qtitle: '{기간} 분기별 리포트',
  qfile: '분기리포트_{기간}_{이름}',
  ctitle: '{기간} 리포트',
  cfile: '리포트_{기간}_{이름}',
  wtitle: '{월}월 {주}주차 주간 테스트',
  wfile: '주간테스트_{년}년{월}월{주}주차_{이름}',
};
// 기간 종류: 이미지 제목 · 영문 표시
const RP_KIND = { w: '주간 테스트', m: '월간 리포트', q: '분기별 리포트', c: '리포트' };
const RP_EN = { m: 'MONTHLY REPORT', q: 'QUARTERLY REPORT', c: 'REPORT' };
const RP_MODES = [['m', '1달'], ['q', '3달'], ['c', '직접 지정']];

const Reports = {
  month: '',           // 주간 테스트 · 월별 요약의 달
  sid: '',
  tab: 'week',         // week(주간 테스트, 처음 보이는 탭) | month(Report)
  week: 0,             // 주간 탭에서 고른 주차 (0 = 아직 안 고름 → 오늘이 든 주 / 1주)
  rmode: 'm',          // Report 기간: m(1달) | q(3달) | c(직접 지정)
  rmonth: '',          // 1달: 고른 달 (처음 = 지난달)
  rq: '',              // 3달: 고른 분기의 마지막 달 'YYYY-MM' (2·5·8·11월, 처음 = 끝난 지난 분기)
  cfrom: '', cto: '',  // 직접 지정 기간 (처음 = 지난달 1일~말일)
  view: 'edit',        // edit(입력) | sum(월별 요약)
  _t: null,            // 자동 저장 타이머
  _cp: null,           // 2장 이상 이미지 복사 진행 { key(학생·달·주·내용), done(복사한 장 번호 Set), full(다 채운 모습 보이는 중) }
  _cpTok: 0,           // 복사 버튼 장 수 계산 순번 (늦게 끝난 옛 계산은 버림)

  /* ---------- 주차 ---------- */
  // 그 달의 주 목록 [{ n, from, to }] — 월요일 시작, 목요일이 이 달에 있는 주
  weeksOf(month) {
    const [Y, M] = month.split('-').map(Number);
    let d = new Date(Y, M - 1, 1);
    while (d.getDay() !== 4) d = addDays(d, 1);
    let mon = addDays(d, -3);
    const out = [];
    while (addDays(mon, 3).getMonth() === M - 1) {
      out.push({ n: out.length + 1, from: ymd(mon), to: ymd(addDays(mon, 6)) });
      mon = addDays(mon, 7);
    }
    return out;
  },
  wkOf(month, n) { return this.weeksOf(month).find(w => w.n === +n) || null; },
  // 주간 탭 기본 주차: 오늘이 이 달의 어느 주에 들면 그 주, 아니면 1주
  defWeek(month) {
    const t = todayStr();
    const w = this.weeksOf(month).find(x => x.from <= t && t <= x.to);
    return w ? w.n : 1;
  },
  curWeek() {
    const ws = this.weeksOf(this.month);
    if (!ws.some(w => w.n === this.week)) this.week = this.defWeek(this.month);
    return this.week;
  },
  // 11/16~22 · 11/30~12/6
  wkRange(w) {
    const a = parseYmd(w.from), b = parseYmd(w.to);
    return `${a.getMonth() + 1}/${a.getDate()}~${a.getMonth() === b.getMonth() ? '' : (b.getMonth() + 1) + '/'}${b.getDate()}`;
  },

  /* ---------- 기간 (P) ----------
     P = { mode:'w'|'m'|'q'|'c', month, week, from, to }
       w 주간: month + week / m 1달: month / q 3달: month = 분기 마지막 달 / c 직접: from ~ to */
  ymAdd(ym, n) { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); },
  lastDay(ym) { const [y, m] = ym.split('-').map(Number); return ym + '-' + pad(new Date(y, m, 0).getDate()); },
  isQEnd(ym) { return +ym.slice(5, 7) % 3 === 2; },                  // 2·5·8·11월 = 분기 마지막 달
  defMonth() { return this.ymAdd(todayStr().slice(0, 7), -1); },      // 지난달
  defQ() { let ym = this.ymAdd(todayStr().slice(0, 7), -1); while (!this.isQEnd(ym)) ym = this.ymAdd(ym, -1); return ym; },   // 끝난 지난 분기
  mkP(mode, a, b) {
    if (mode === 'w') { const w = this.wkOf(a, b); return { mode, month: a, week: +b, from: w ? w.from : '', to: w ? w.to : '' }; }
    if (mode === 'm') return { mode, month: a, week: 0, from: a + '-01', to: this.lastDay(a) };
    if (mode === 'q') return { mode, month: a, week: 0, from: this.ymAdd(a, -2) + '-01', to: this.lastDay(a) };
    const f = a <= b ? a : b, t = a <= b ? b : a;
    return { mode: 'c', month: '', week: 0, from: f, to: t };
  },
  // 지금 화면의 기간
  curP() {
    if (this.tab === 'week') return this.mkP('w', this.month, this.curWeek());
    if (this.rmode === 'q') return this.mkP('q', this.rq || (this.rq = this.defQ()));
    if (this.rmode === 'c') {
      if (!isYmd(this.cfrom) || !isYmd(this.cto)) { const m = this.defMonth(); this.cfrom = m + '-01'; this.cto = this.lastDay(m); }
      return this.mkP('c', this.cfrom, this.cto);
    }
    return this.mkP('m', this.rmonth || (this.rmonth = this.defMonth()));
  },
  // 입력 화면 data-pk ↔ P
  pkStr(P) { return [P.mode, P.month, P.week || '', P.from, P.to].join('|'); },
  pkParse(s) { const [mode, month, week, from, to] = String(s || '').split('|'); return mode === 'w' ? this.mkP('w', month, +week) : mode === 'c' ? this.mkP('c', from, to) : this.mkP(mode, month); },
  // 기간 글: 2026년 11월 / 2026년 9~11월 / 2026년 12월~2027년 2월 / 2026년 10월 5일~11월 20일
  pLabel(P) {
    const a = parseYmd(P.from), b = parseYmd(P.to);
    const Ya = a.getFullYear(), Yb = b.getFullYear(), Ma = a.getMonth() + 1, Mb = b.getMonth() + 1;
    if (P.mode === 'm' || P.mode === 'w') return `${Ya}년 ${Ma}월`;
    if (P.mode === 'q') return Ya === Yb ? `${Ya}년 ${Ma}~${Mb}월` : `${Ya}년 ${Ma}월~${Yb}년 ${Mb}월`;
    return `${Ya}년 ${Ma}월 ${a.getDate()}일~` + (Ya === Yb ? '' : Yb + '년 ') + `${Mb}월 ${b.getDate()}일`;
  },
  // 분기 Report를 보내는 달 (분기 다음 달)
  qSend(P) { return +this.ymAdd(P.month, 1).slice(5, 7) + '월 발송'; },

  /* ---------- 데이터 ---------- */
  rid(sid, P) {
    if (P.mode === 'w') return 'RP_' + sid + '_' + P.month + '_W' + P.week;
    if (P.mode === 'q') return 'RP_' + sid + '_Q' + P.month;
    if (P.mode === 'c') return 'RP_' + sid + '_C' + P.from + '_' + P.to;
    return 'RP_' + sid + '_' + P.month;
  },
  rec(sid, P) { return Store.get('meta', this.rid(sid, P)); },
  hasText(r) { return !!r && RP_KEYS.some(k => String(r[k] || '').trim()); },
  gOn(r, k) { return !!(r && r.graph && r.graph[k]); },
  // 작성한 것 = 글이 있거나 그래프를 체크한 영역이 있음
  hasCont(r) { return this.hasText(r) || RP_GKEYS.some(k => this.gOn(r, k)); },
  cfg() {
    const r = Store.get('meta', RP_CFG_ID) || {};
    const labels = {}, wlabels = {};
    RP_AREAS.forEach(([k, t]) => {
      labels[k] = String((r.labels || {})[k] || '').trim() || t;
      wlabels[k] = String((r.wlabels || {})[k] || '').trim() || t;
    });
    return {
      academy: r.academy || RP_DEF.academy,
      logo: r.logo || '',
      title: String(r.title || '').trim() || RP_DEF.title,
      // 예전 기본 문구('{이름} 학생 · {학교}')로 저장돼 있으면 새 기본 문구로 ('학생' 글자 빼기)
      sub: r.sub != null && r.sub !== '{이름} 학생 · {학교}' ? r.sub : RP_DEF.sub,
      file: String(r.file || '').trim() || RP_DEF.file,
      qtitle: String(r.qtitle || '').trim() || RP_DEF.qtitle,
      qfile: String(r.qfile || '').trim() || RP_DEF.qfile,
      ctitle: String(r.ctitle || '').trim() || RP_DEF.ctitle,
      cfile: String(r.cfile || '').trim() || RP_DEF.cfile,
      labels,
      wtitle: String(r.wtitle || '').trim() || RP_DEF.wtitle,
      wfile: String(r.wfile || '').trim() || RP_DEF.wfile,
      wlabels,
      excl: Array.isArray(r.excl) ? r.excl : [],
    };
  },
  // 문구의 {년} {월} {주} {기간} {이름} {학교} 채우기 (빈 값 때문에 앞뒤에 남는 · - | , 는 지움)
  fill(tpl, s, P) {
    const [Y, M] = (P.month || P.from.slice(0, 7)).split('-').map(Number);
    const a = parseYmd(P.from);
    const Y0 = P.mode === 'w' ? Y : a.getFullYear(), M0 = P.mode === 'w' ? M : a.getMonth() + 1;   // {년} {월} = 기간이 시작하는 달
    return String(tpl || '')
      .replace(/\{년\}/g, Y0).replace(/\{월\}/g, M0).replace(/\{주\}/g, P.week || '')
      .replace(/\{기간\}/g, this.pLabel(P))
      .replace(/\{이름\}/g, s ? s.name : '').replace(/\{학교\}/g, stTag(s))
      .replace(/^[\s·|,\-]+|[\s·|,\-]+$/g, '').replace(/\s{2,}/g, ' ');
  },
  // 기간 종류별 제목·파일 문구
  tplOf(P, c) {
    return P.mode === 'w' ? { title: c.wtitle, file: c.wfile } : P.mode === 'q' ? { title: c.qtitle, file: c.qfile }
      : P.mode === 'c' ? { title: c.ctitle, file: c.cfile } : { title: c.title, file: c.file };
  },
  fileBase(s, P) {
    const c = this.cfg();
    return (this.fill(this.tplOf(P, c).file, s, P).replace(/[\\/:*?"<>|]/g, '_').trim())
      || ((P.mode === 'w' ? '주간테스트_' : '리포트_') + (P.month || P.from + '_' + P.to) + (P.week ? '_' + P.week + '주' : '') + '_' + (s ? s.name : ''));
  },

  /* ---------- 진척 그래프 데이터 ----------
     prog(sid, P, 영역) → [{ name(교재), day(단어면 true), N(전체 Day·단위 수), st:[칸마다 'prev'|'now'|'part'|''],
                            nowFrom, nowTo(이번 기간 처음·끝 글), cnt:{ prev, now, part, rest, done } }]  (그릴 교재가 없으면 [])
     prev 지난 기간까지 / now 이번 기간 / part 진행 중(독해·문법) / '' 남음 — 기간 끝 날 이후 기록은 보지 않는다 */
  prog(sid, P, cat) {
    if (typeof NP === 'undefined') return [];
    const out = cat === 'word' ? this.progWord(sid, P) : this.progUnit(sid, P, cat);
    out.forEach(g => {
      const c = { prev: 0, now: 0, part: 0, rest: 0 };
      g.st.forEach(v => { if (v === 'prev') c.prev++; else if (v === 'now') c.now++; else if (v === 'part') c.part++; else c.rest++; });
      c.done = c.prev + c.now;
      g.cnt = c;
    });
    return out;
  },
  // 단어: 합격한 시험(새 시험·재시험 모두)의 끝 Day 중 가장 큰 것 = 거기까지 한 것
  //   이번 기간 = 지난 기간까지의 최대 Day 다음 ~ 이번 기간 최대 Day (지난 기록이 없으면 이번 기간 첫 합격 시험의 시작 Day부터)
  progWord(sid, P) {
    if (typeof WordBook === 'undefined') return [];
    const by = {};          // 단어장ID → { prev(기간 전 최대), max(기간 안 최대), min(기간 안 합격 시험의 가장 작은 시작) }
    WordBook.recs().filter(r => r.studentId === sid && isYmd(r.date) && r.date <= P.to).forEach(r => {
      let mid = r.matId;
      if (!mid) { const bk = WordBook.bookOn(sid, r.date); mid = bk ? bk.matId : ''; }
      if (!mid) return;
      (r.tries || []).forEach(t => {
        if (t.res !== 'pass') return;
        const f = +t.from || 0, e = +t.to || f;
        if (!(e > 0)) return;
        const o = by[mid] || (by[mid] = { prev: 0, max: 0, min: 0 });
        if (r.date < P.from) o.prev = Math.max(o.prev, e);
        else { o.max = Math.max(o.max, e); if (f > 0) o.min = o.min ? Math.min(o.min, f) : f; }
      });
    });
    // 이 기간에 합격 기록이 없어도 기간 끝 날에 쓰던 단어장은 보여 준다 (이번 기간 진척 0)
    const bk = WordBook.bookOn(sid, P.to);
    if (bk && bk.matId && !by[bk.matId]) by[bk.matId] = { prev: 0, max: 0, min: 0 };
    const out = [];
    Object.keys(by).forEach(mid => {
      const N = WordBook.dayNOf(mid);
      if (!N) return;
      const o = by[mid];
      const prev = Math.min(o.prev, N);
      const end = Math.min(Math.max(o.max, prev), N);
      if (!o.max && prev >= N) return;                   // 지난 기간에 이미 끝낸 단어장
      let start = end > prev ? (prev ? prev + 1 : Math.max(1, o.min || 1)) : 0;
      if (start > end) start = 0;
      const st = [];
      for (let d = 1; d <= N; d++) st.push(start && d >= start && d <= end ? 'now' : d <= (start ? start - 1 : prev) ? 'prev' : '');
      const m = NP.mat(mid);
      out.push({ name: m ? m.name : '(삭제된 단어장)', day: true, N, st, nowFrom: start ? 'Day ' + start : '', nowTo: start ? 'Day ' + end : '' });
    });
    return out.sort((a, b) => ko(a.name, b.name));
  },
  // 독해·문법: 학생이 이 기간에 다닌 반들의 수업일지 비내신 진도(gp) · 진도 요약에서 직접 표시한 것(gman)
  progUnit(sid, P, cat) {
    const cids = new Set(Store.where('enrollments', e => e.studentId === sid && e.from <= P.to && (!e.to || e.to > P.from)).map(e => e.classId));
    const mids = new Set();
    // 학생 › 교재에서 이 기간에 쓰던 교재
    Books.recsOf(sid).filter(r => Books.catOf(r) === cat && r.matId && (!isYmd(r.start) || r.start <= P.to) && (r.status === 'ing' || !isYmd(r.end) || r.end >= P.from))
      .forEach(r => mids.add(r.matId));
    // 반 수업일지 (기간 끝 날까지)
    const done = {}, any = {};       // 키(교재:단위) → 처음 완결한 날 / 기록이 있음
    Store.where('lessons', l => cids.has(l.classId) && isYmd(l.date) && l.date <= P.to && l.gp && l.gp.length)
      .sort((a, b) => ko(a.date, b.date)).forEach(l => l.gp.forEach(en => {
        const m = NP.mat(en.matId);
        if (!m || m.cat !== cat) return;
        if (l.date >= P.from) mids.add(en.matId);
        const k = NP.key(en.matId, en.unitId);
        any[k] = 1;
        if (en.done && !done[k]) done[k] = l.date;
      }));
    const man = {};
    cids.forEach(cid => { const gm = Store.get('meta', NP.gmId(cid)); Object.entries((gm && gm.marks) || {}).forEach(([k, v]) => { if (v === 'done' || !man[k]) man[k] = v; }); });
    const out = [];
    mids.forEach(mid => {
      const m = NP.mat(mid);
      const units = (m && m.units) || [];
      if (!m || m.type !== 'gen' || !units.length) return;
      const st = units.map(u => {
        const k = NP.key(mid, u.id), d = done[k];
        if (d) return d < P.from ? 'prev' : 'now';
        if (man[k] === 'done') return 'prev';
        return any[k] || man[k] === 'part' ? 'part' : '';
      });
      if (!st.some(v => v === 'now' || v === 'part') && st.every(v => v === 'prev')) return;    // 지난 기간에 이미 끝낸 교재
      const nowIdx = st.map((v, i) => (v === 'now' ? i : -1)).filter(i => i >= 0);
      out.push({ name: m.name, day: false, N: units.length, st,
        nowFrom: nowIdx.length ? units[nowIdx[0]].name : '', nowTo: nowIdx.length ? units[nowIdx[nowIdx.length - 1]].name : '' });
    });
    return out.sort((a, b) => ko(a.name, b.name));
  },
  // 그래프 아래 한 줄 설명
  gStat(g) {
    const u = g.day ? ' Day' : '개';
    const now = g.cnt.now ? `이번 기간 ${g.nowFrom}${g.nowTo && g.nowTo !== g.nowFrom ? ' ~ ' + (g.day ? g.nowTo.replace('Day ', '') : g.nowTo) : ''} (${g.cnt.now}${u})` : '이번 기간 진척 없음';
    return [now, `누적 ${g.cnt.done} / ${g.N}${u}`, g.cnt.part ? `진행 중 ${g.cnt.part}${u}` : '', `남은 ${g.cnt.rest + g.cnt.part}${u}`].filter(Boolean);
  },
  pct(g) { return g.N ? Math.round(g.cnt.done / g.N * 100) : 0; },
  // 입력 화면 그래프 (HTML)
  gHtml(list) {
    if (!list.length) return '';
    return list.map(g => `<div class="rp-gr"><div class="rp-gr-h"><b>${esc(g.name)}</b><span class="rp-gr-p">${this.pct(g)}%</span></div>
      <div class="rp-gr-bar${g.N > 60 ? ' dense' : ''}">${g.st.map(v => `<i class="${v || 'rest'}"></i>`).join('')}</div>
      <div class="rp-gr-s">${this.gStat(g).map((t, i) => `<span class="${i ? '' : 'nw'}">${esc(t)}</span>`).join('')}</div></div>`).join('');
  },

  // 재원생만, 반별로 묶음 (반 없는 학생은 맨 아래 '반 없음')
  allGroups() {
    const list = Store.where('students', s => s.status === 'active' && (s.name || '').trim());
    return Books.groupByClass(list);
  },
  // 리포트 대상 반만 (제외한 반은 목록·요약·통계·PDF에서 빠짐)
  gKey(g) { return g.c ? g.c.id : '_none'; },
  groups() { const ex = new Set(this.cfg().excl); return this.allGroups().filter(g => !ex.has(this.gKey(g))); },

  // 설정 창의 반 목록: 운영 중인 반(반 순서) + 반 없음 (종료된 반은 보이지 않음)
  cfgClasses(excl) {
    const out = Classes.sorted(Store.all('classes')).filter(c => c.active !== false).map(c => ({ k: c.id, c }));
    out.push({ k: '_none', c: null });
    return out;
  },

  /* ---------- 저장 ---------- */
  // graph: { word, gram, read } 그래프 체크 (주간 테스트는 null)
  save(sid, P, vals, graph) {
    if (!sid || !Store.get('students', sid)) return;
    const id = this.rid(sid, P);
    const r = Store.get('meta', id);
    const g = {};
    if (graph) RP_GKEYS.forEach(k => { if (graph[k]) g[k] = true; });
    const gOn = Object.keys(g).length > 0;
    if (!RP_KEYS.some(k => vals[k].trim()) && !gOn) { if (r) Store.del('meta', id); return; }   // 다 비우면 기록을 지운다
    if (r && RP_KEYS.every(k => (r[k] || '') === vals[k]) && RP_GKEYS.every(k => this.gOn(r, k) === !!g[k])) return;
    const now = new Date().toISOString();
    const base = { id, kind: 'report', studentId: sid, createdAt: now };
    if (P.mode === 'w' || P.mode === 'm') base.month = P.month;
    if (P.mode === 'w') base.week = +P.week;
    if (P.mode === 'q') Object.assign(base, { pmode: 'q', month: P.month, from: P.from, to: P.to });
    if (P.mode === 'c') Object.assign(base, { pmode: 'c', from: P.from, to: P.to });
    const nr = Object.assign({}, r || base, vals, { updatedAt: now });
    if (graph) { if (gOn) nr.graph = g; else delete nr.graph; }
    Store.put('meta', nr);
  },
  // 화면의 입력칸 내용을 바로 저장
  flushSave() {
    clearTimeout(this._t); this._t = null;
    const box = $('#main [data-rp-ed]');
    if (!box) return;
    const vals = {};
    RP_KEYS.forEach(k => { const ta = $(`textarea[data-k="${k}"]`, box); vals[k] = ta ? stripZws(ta.value) : ''; });
    const P = this.pkParse(box.dataset.pk);
    let graph = null;
    if (P.mode !== 'w') { graph = {}; RP_GKEYS.forEach(k => { const cb = $(`input[data-g="${k}"]`, box); graph[k] = !!(cb && cb.checked && !cb.disabled); }); }
    this.save(box.dataset.sid, P, vals, graph);
    const it = $(`#main .rp-st[data-sid="${box.dataset.sid}"]`);
    if (it) it.classList.toggle('done', RP_KEYS.some(k => vals[k].trim()) || (graph && RP_GKEYS.some(k => graph[k])));
    this.updCount();
    this.updCopy();
  },
  updCount() {
    const el = $('#main [data-rp-cnt]');
    if (!el) return;
    const all = $$('#main .rp-st'), done = all.filter(b => b.classList.contains('done'));
    el.textContent = `작성 ${done.length} / ${all.length}명`;
  },
  onLeave() { this.flushSave(); },

  /* ---------- 위 고정: 제목줄 ~ 탭 줄은 스크롤해도 남고, 왼쪽 학생 목록은 그 바로 아래에 붙음 ---------- */
  stickTop(main) {
    if (App.page !== 'report' || !main) return;
    const t = $('.rp-top', main);
    if (t) main.style.setProperty('--rptop', Math.max(0, t.offsetHeight - 26) + 'px');
    if (!this._stickOn) { this._stickOn = true; window.addEventListener('resize', debounce(() => this.stickTop($('#main')), 100)); }
  },

  /* ---------- 왼쪽 목록: 고른 학생이 목록 안에 보이도록 (가려져 있으면 목록 가운데로 스크롤) ---------- */
  showSel() {
    if (App.page !== 'report') return;
    const L = $('#main .rp-list'), it = L && $('.rp-st.on', L);
    if (!it) return;
    const lr = L.getBoundingClientRect(), ir = it.getBoundingClientRect();
    if (ir.top >= lr.top + 4 && ir.bottom <= lr.bottom - 4) return;
    L.scrollTop += (ir.top - lr.top) - (L.clientHeight - ir.height) / 2;
  },

  /* ---------- Report 기간 이동 (제목줄) ----------
     1달: ‹ 2026년 11월 › 지난달 / 3달: ‹ 2026년 9~11월 › 지난 분기 / 직접 지정: 시작일 ~ 끝날 */
  pNavHtml(P) {
    if (P.mode === 'c') {
      return `<div class="rp-cnav"><input type="date" data-cf value="${esc(P.from)}" aria-label="시작일"><span>~</span><input type="date" data-ct value="${esc(P.to)}" aria-label="끝날"></div>`;
    }
    const q = P.mode === 'q';
    const isDef = q ? P.month === this.defQ() : P.month === this.defMonth();
    const [y, m] = P.month.split('-').map(Number);
    return `<div class="dnav dnav-m">
      <button type="button" class="dnav-arr" data-rnav="-1" title="${q ? '이전 분기' : '이전 달'}" aria-label="${q ? '이전 분기' : '이전 달'}">‹</button>
      ${q ? `<span class="dnav-ttl rp-qttl">${esc(this.pLabel(P))}</span>` : `<button type="button" class="dnav-ttl" data-rmpick title="년·월 고르기">${y}년 ${m}월<i>▾</i></button>`}
      <button type="button" class="dnav-arr" data-rnav="1" title="${q ? '다음 분기' : '다음 달'}" aria-label="${q ? '다음 분기' : '다음 달'}">›</button>
      <button type="button" class="dnav-now${isDef ? ' is-cur' : ''}" data-rnav="0" ${isDef ? 'disabled' : ''} title="${q ? '끝난 지난 분기로' : '지난달로'}">${q ? '지난 분기' : '지난달'}</button></div>`;
  },

  /* ---------- 화면 ---------- */
  render(main) {
    if (!this.month) this.month = App.selDate.slice(0, 7);
    const cfg = this.cfg();
    const groups = this.groups();
    const ids = new Set(groups.flatMap(g => g.list.map(s => s.id)));
    if (this.sid && !ids.has(this.sid)) this.sid = '';
    const isSum = this.view === 'sum';
    const P = this.curP();
    const wk = P.mode === 'w' ? P.week : 0;
    const isRp = !isSum && this.tab !== 'week';

    queueMicrotask(() => this.stickTop(main));   // 다 그린 뒤 고정 머리 높이 맞추기
    let h = `<div class="rp-page"><div class="rp-top"><div class="page-head"><h1>Report</h1>
      ${isRp ? this.pNavHtml(P) : NavBar.month(this.month)}
      <button class="btn sm rp-sumbtn${isSum ? ' on' : ''}" data-rp="sum" title="이 달 반별 리포트 작성(발송) 현황">월별 요약</button>
      <button class="btn sm pdf" data-rp="pdf" title="반별 리포트 현황표 PDF · 학생별 리포트 이미지 ZIP 저장">PDF 저장</button>
      <button class="btn sm" data-rp="cfg">⚙ 설정</button></div>`;
    if (!cfg.academy.trim()) h += `<div class="toolbar small soft"><span class="muted">⚙ 설정에서 학원 이름·로고·제목 문구를 넣으면 리포트 이미지 맨 위에 표시됩니다.</span></div>`;

    if (isSum) {
      h += '</div>' + this.sumHtml(groups) + '</div>';   // 월별 요약은 탭이 없으니 제목줄에서 rp-top 닫기
      main.innerHTML = h;
      this.bind(main);
      return;
    }

    // 탭 (Report | 주간 테스트) + 주간이면 주차 고르기 / Report면 기간 고르기
    h += `<div class="tabs rp-tabs"><button type="button" data-rptab="week" class="${this.tab === 'week' ? 'active' : ''}">주간 테스트</button><button type="button" data-rptab="month" class="${this.tab === 'month' ? 'active' : ''}">Report</button></div></div>`;   // rp-top 닫기
    if (this.tab === 'week') {
      h += `<div class="rp-weeks">${this.weeksOf(this.month).map(w => `<button type="button" data-wk="${w.n}" class="${w.n === wk ? 'on' : ''}"><b>${w.n}주차</b><small>${this.wkRange(w)}</small></button>`).join('')}</div>`;
    } else {
      const sub = { m: '월간 리포트', q: '분기별 리포트', c: '리포트' };
      h += `<div class="rp-weeks rp-modes">${RP_MODES.map(([k, t]) => `<button type="button" data-rmode="${k}" class="${k === this.rmode ? 'on' : ''}"><b>${t}</b><small>${sub[k]}</small></button>`).join('')}
        <div class="rp-pinfo"><b>${esc(this.pLabel(P))}</b><span>${this.dTxt(P.from, true)} – ${this.dTxt(P.to, P.from.slice(0, 4) !== P.to.slice(0, 4))}</span>${P.mode === 'q' ? `<span class="rp-send">${this.qSend(P)}</span>` : ''}</div></div>`;
    }

    // 왼쪽: 학생 목록
    let n = 0, d = 0;
    let lh = '';
    groups.forEach(g => {
      lh += `<div class="rp-grp">${g.c ? Classes.dot(g.c) + esc(g.c.name) : '반 없음'}</div>`;
      g.list.forEach(s => {
        const done = this.hasCont(this.rec(s.id, P));
        n++; if (done) d++;
        lh += `<button type="button" class="rp-st ${done ? 'done' : ''} ${s.id === this.sid ? 'on' : ''}" data-sid="${s.id}" title="${done ? '작성함' : '아직 작성 안 함'}">
          <b>${esc(s.name)}</b><span class="tag">${esc(stTag(s))}</span><span class="mk"></span></button>`;
      });
    });
    h += `<div class="rp-grid"><div class="panel rp-list"><div class="rp-cnt muted small" data-rp-cnt>작성 ${d} / ${n}명</div>${lh || `<div class="empty">${this.allGroups().length ? '리포트 대상 반이 없습니다. ⚙ 설정에서 고르세요.' : '재원생이 없습니다.'}</div>`}</div>`;

    // 오른쪽: 입력
    const s = this.sid ? Store.get('students', this.sid) : null;
    if (!s) h += `<div class="panel"><div class="empty">왼쪽에서 학생을 고르세요.</div></div>`;
    else {
      const r = this.rec(s.id, P) || {};
      const labels = wk ? cfg.wlabels : cfg.labels;
      const w = wk ? this.wkOf(this.month, wk) : null;
      const when = wk ? `${+this.month.slice(5, 7)}월 ${wk}주차 (${this.wkRange(w)})` : this.pLabel(P) + (P.mode === 'q' ? ' · ' + this.qSend(P) : '');
      const area = (k) => {
        const ta = `<textarea data-k="${k}" rows="4">${esc(r[k] || '')}</textarea>`;
        if (wk || !RP_GKEYS.includes(k)) return `<div class="rp-area"><label>${esc(labels[k])}</label>${ta}</div>`;
        const list = this.prog(s.id, P, k), on = this.gOn(r, k) && list.length;
        return `<div class="rp-area${on ? ' g-on' : ''}" data-ga="${k}"><div class="rp-area-h"><label>${esc(labels[k])}</label>
          <label class="chk rp-gchk${list.length ? '' : ' off'}" title="${list.length ? '체크하면 리포트에 진척 그래프가 함께 실립니다' : '이 기간에 연결된 교재 기록이 없습니다'}"><input type="checkbox" data-g="${k}" ${on ? 'checked' : ''} ${list.length ? '' : 'disabled'}>그래프${list.length ? '' : ' <small>(교재 기록 없음)</small>'}</label></div>
          ${list.length ? `<div class="rp-gbox">${this.gHtml(list)}</div>` : ''}${ta}</div>`;
      };
      h += `<div class="panel rp-ed ${wk ? 'is-week' : 'is-month'}" data-rp-ed data-sid="${s.id}" data-pk="${esc(this.pkStr(P))}">
        <h2><span class="rp-kind">${RP_KIND[P.mode]}</span>${esc(s.name)}<span class="sub">${esc(stTag(s))} · ${esc(when)}</span></h2>
        <div class="muted small" style="margin:-6px 0 12px">입력한 영역만 ${wk ? '주간 테스트' : 'Report'}에 실립니다. 입력하면 바로 저장됩니다.${wk ? '' : ' 단어·문법·독해는 그래프를 체크하면 진척 그래프가 메모 위에 함께 실립니다.'}</div>
        ${RP_AREAS.map(([k]) => area(k)).join('')}
        <div class="rp-acts"><button class="btn" data-rp="pv">미리보기</button><button class="btn rp-reset" data-rp="reset" title="이 학생의 이 칸들을 모두 비웁니다">초기화</button>
          <button class="btn primary" data-rp="jpg">JPG 저장</button>
          <button class="btn rp-cp" data-rp="copy" title="카톡 대화창에 Ctrl+V로 붙여넣기 (1장씩)"><span class="rp-cpw"><span class="ck-v">✓ 이미지 복사</span><span class="ck-n">이미지 복사</span></span></button></div></div>`;
    }
    h += '</div></div>';
    const oldL = $('.rp-list', main), lTop = oldL ? oldL.scrollTop : 0;   // 다시 그려도 왼쪽 학생 목록 스크롤 위치 유지
    main.innerHTML = h;
    const newL = $('.rp-list', main);
    if (newL && lTop) newL.scrollTop = lTop;
    queueMicrotask(() => this.showSel());   // 고정 머리 높이를 맞춘 뒤, 고른 학생이 목록에 보이게
    enhanceAll(main);
    this.bind(main);
    this.updCopy();
  },

  /* ---------- 월별 요약 (반별 · 1달 Report + 분기 Report(2·5·8·11월) + 1~5주차) ----------
     분기 Report는 분기 마지막 달의 요약에 나온다 (보내는 달 = 다음 달) */
  sumCols(month = this.month) {
    const cols = [{ k: 'm', t: 'Report', sub: '월간', P: this.mkP('m', month), cls: 'mc' }];
    if (this.isQEnd(month)) {
      const Q = this.mkP('q', month);
      cols.push({ k: 'q', t: 'Report', sub: `분기 ${+Q.from.slice(5, 7)}~${+Q.to.slice(5, 7)}월`, P: Q, cls: 'mc qc', title: `${this.pLabel(Q)} 분기 · ${this.qSend(Q)}` });
    }
    this.weeksOf(month).forEach(w => cols.push({ k: String(w.n), t: `${w.n}주차`, sub: this.wkRange(w), P: this.mkP('w', month, w.n), cls: 'wc' }));
    return cols;
  },
  sumData(groups, month = this.month) {
    const cols = this.sumCols(month);
    const tot = { v: cols.map(() => 0), n: 0 };
    const rows = groups.map(g => {
      const cnt = cols.map(() => 0);
      const list = g.list.map(s => {
        const v = cols.map(c => this.hasCont(this.rec(s.id, c.P)));
        v.forEach((x, i) => { if (x) cnt[i]++; });
        return { s, v };
      });
      cnt.forEach((x, i) => { tot.v[i] += x; }); tot.n += list.length;
      return { c: g.c, list, cnt };
    });
    return { cols, rows, tot };
  },
  sumHtml(groups) {
    const { cols, rows, tot } = this.sumData(groups);
    if (!tot.n) return '<div class="panel"><div class="empty">재원생이 없습니다.</div></div>';
    const pct = (a, b) => (b ? Math.round(a / b * 100) : 0);
    const chip = (c, a, b) => `<div class="rp-chip${c.k === 'q' ? ' is-q' : ''}" data-sgo="${c.k}"${c.title ? ` title="${esc(c.title)}"` : ''}><span class="t">${c.t} <small>${c.sub}</small></span><b>${a}<small> / ${b}</small></b><span class="bar"><i style="width:${pct(a, b)}%"></i></span></div>`;
    let h = `<div class="rp-sum-top">${cols.map((c, i) => chip(c, tot.v[i], tot.n)).join('')}</div>`;
    const hasQ = cols.some(c => c.k === 'q');
    h += `<div class="toolbar small soft"><span>저장된 리포트를 보낸 것으로 봅니다. ● 작성(발송) · ○ 미작성 — 칸을 누르면 그 학생의 입력 화면으로 갑니다.${hasQ ? ` · 분기 Report(${esc(cols[1].title)})는 분기 마지막 달인 이 달 요약에 나옵니다.` : ' · 분기 Report는 분기 마지막 달(2·5·8·11월) 요약에 나옵니다.'}</span></div>`;
    rows.forEach(g => {
      if (!g.list.length) return;
      h += `<div class="panel rp-sum-sec"><div class="ab-sec-head"><h2>${g.c ? Classes.dot(g.c) + esc(g.c.name) : '반 없음'}<span class="sub">${g.list.length}명</span></h2></div>
        <div class="tbl-wrap"><table class="tbl compact rp-sum"><thead><tr><th class="nm">이름</th>${cols.map(c => `<th class="${c.cls}">${c.t}<small>${c.sub}</small></th>`).join('')}</tr></thead><tbody>`;
      g.list.forEach(o => {
        h += `<tr><td class="nm"><b>${esc(o.s.name)}</b> <span class="tag">${esc(stTag(o.s))}</span></td>${o.v.map((on, i) => `<td class="${cols[i].cls} ${on ? 'yes' : 'no'}" data-sc="${o.s.id}" data-sw="${cols[i].k}" title="${on ? '작성(발송)' : '미작성'}"><span class="rp-dot"></span></td>`).join('')}</tr>`;
      });
      h += `</tbody><tfoot><tr><td class="nm">작성</td>${g.cnt.map((v, i) => `<td class="${cols[i].cls}">${v} / ${g.list.length}</td>`).join('')}</tr></tfoot></table></div></div>`;
    });
    return h;
  },
  // 월별 요약 PDF (A4 세로)
  pdf(month = this.month, groups = this.groups()) {
    this.flushSave();
    const [Y, M] = month.split('-').map(Number);
    const { cols, rows, tot } = this.sumData(groups, month);
    if (!tot.n) { toast('재원생이 없습니다'); return; }
    const colg = `<colgroup><col class="c-nm">${cols.map(c => c.k === 'm' || c.k === 'q' ? '<col class="c-m">' : '<col>').join('')}</colgroup>`;
    const head = `<tr><th class="nm">이름</th>${cols.map(c => `<th>${c.t}<small>${c.sub}</small></th>`).join('')}</tr>`;
    let body = '';
    rows.forEach(g => {
      if (!g.list.length) return;
      const ttl = `<tr><th class="ttl" colspan="${cols.length + 1}">${g.c ? `<span class="dot" style="background:${Classes.colorOf(g.c)}"></span>${esc(g.c.name)}` : '반 없음'}<span class="sub">${g.list.length}명</span></th></tr>`;
      const trs = g.list.map(o => `<tr><td class="nm"><b>${esc(o.s.name)}</b> <span class="tag">${esc(stTag(o.s))}</span></td>${o.v.map(v => `<td class="${v ? 'y' : 'n'}">${v ? '●' : '○'}</td>`).join('')}</tr>`).join('');
      const ft = `<tr class="ft"><td class="nm">작성</td>${g.cnt.map(v => `<td>${v} / ${g.list.length}</td>`).join('')}</tr>`;
      body += `<table>${colg}<thead>${ttl}${head}</thead><tbody>${trs}${ft}</tbody></table>`;
    });
    const summary = `<div class="tot">${cols.map((c, i) => `<span>${c.t}${c.k === 'm' || c.k === 'q' ? '(' + c.sub + ')' : ''} <b>${tot.v[i]}</b> / ${tot.n}</span>`).join('')}</div>`;
    const title = `Report현황_${month}`;
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title><style>
      @page { size: A4 portrait; margin: 10mm; }
      * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      body { margin: 0; color: #111; font-family: 'Malgun Gothic', '맑은 고딕', 'Apple SD Gothic Neo', sans-serif; font-size: 9pt; }
      h1 { font-size: 14pt; margin: 0 0 2mm; display: flex; justify-content: space-between; align-items: baseline; }
      h1 small { font-size: 8pt; font-weight: normal; color: #666; }
      .tot { display: flex; flex-wrap: wrap; gap: 2mm 5mm; margin: 0 0 4mm; padding: 2mm 3mm; border: 0.5pt solid #c5ccd4; border-radius: 1.5mm; background: #f6f8fa; font-size: 8.5pt; color: #333; }
      .tot b { color: #111; }
      table { width: 100%; border-collapse: collapse; table-layout: fixed; margin-bottom: 4mm; }
      thead { display: table-header-group; }
      tr { break-inside: avoid; page-break-inside: avoid; }
      th, td { border: 0.5pt solid #9aa3ad; height: 6mm; padding: 0 1mm; text-align: center; white-space: nowrap; overflow: hidden; font-size: 8.5pt; }
      th { background: #eef2f7; height: 8mm; font-weight: bold; line-height: 1.15; }
      th small { display: block; font-size: 6.5pt; font-weight: normal; color: #666; }
      th.ttl { text-align: left; padding-left: 2mm; height: 7mm; background: #dfe7f1; font-size: 10pt; }
      th.ttl .dot { display: inline-block; width: 7pt; height: 7pt; border-radius: 50%; margin-right: 4pt; vertical-align: -0.5pt; }
      th.ttl .sub { font-weight: normal; color: #555; font-size: 8pt; margin-left: 6pt; }
      col.c-nm { width: 46mm; } col.c-m { width: 24mm; }
      th.nm, td.nm { text-align: left; padding-left: 2mm; text-overflow: ellipsis; }
      td.nm .tag { color: #777; font-size: 7pt; }
      td.y { color: #1f7a52; font-size: 10pt; } td.n { color: #b9c0c8; font-size: 10pt; }
      tr.ft td { background: #f6f8fa; font-weight: bold; color: #333; }
    </style></head><body><h1>${Y}년 ${M}월 Report 현황<small>출력일 ${todayStr()} · ● 작성(발송) ○ 미작성</small></h1>${summary}${body}</body></html>`;
    const fr = document.createElement('iframe');
    fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
    document.body.appendChild(fr);
    const doc = fr.contentDocument;
    doc.open(); doc.write(html); doc.close();
    const t0 = document.title;
    setTimeout(() => {
      document.title = title;                 // 저장 파일 이름
      try { fr.contentWindow.focus(); fr.contentWindow.print(); } finally {
        document.title = t0;
        setTimeout(() => fr.remove(), 1000);
      }
    }, 300);
  },

  /* ---------- 저장 창 (PDF 저장 버튼): 현황표 PDF / 학생별 이미지 ZIP ----------
     대상 달 = 지금 화면에 보이는 달 (창에서 바꿀 수 있음) · 반 전체 / 직접 고르기
     ZIP 종류의 처음 체크 = 지금 보던 탭의 것 (월별 요약에서 열면 그 달의 것 모두) */
  svWhat: 'pdf',       // pdf | zip
  svScope: 'all',      // all | pick
  svPick: null,        // 직접 고른 반 키 목록
  saveDlg() {
    this.flushSave();
    const groups = this.groups().filter(g => g.list.length);
    if (!groups.length) { toast('재원생이 없습니다'); return; }
    const isRp = this.view !== 'sum' && this.tab === 'month';
    let ym = isRp && this.rmode !== 'c' ? this.curP().month : this.month;
    const kinds = new Set(this.view === 'sum' ? this.sumCols(ym).map(c => c.k)
      : isRp ? [this.rmode === 'q' ? 'q' : 'm'] : [String(this.curWeek())]);
    const cur = groups.find(g => g.list.some(s => s.id === this.sid));
    const picked = new Set(this.svPick || (cur ? [this.gKey(cur)] : []));
    const radio = (name, v, list) => list.map(([k, t]) => `<label class="chk"><input type="radio" name="${name}" value="${k}" ${v === k ? 'checked' : ''}>${t}</label>`).join('');
    let busy = false;
    const val = (b, n) => $(`[name=${n}]:checked`, b).value;
    const selGroups = (b) => {
      if (val(b, 'rpscope') === 'all') return groups;
      const ks = new Set($$('[name=rpc]:checked', b).map(i => i.value));
      return groups.filter(g => ks.has(this.gKey(g)));
    };
    const selCols = () => this.sumCols(ym).filter(c => kinds.has(c.k));
    const draw = (b) => {
      const zip = val(b, 'rpwhat') === 'zip', gs = selGroups(b);
      $('[data-svnav]', b).innerHTML = NavBar.month(ym, { prev: 'data-svm="-1"', next: 'data-svm="1"', now: 'data-svm="0"', pick: 'data-svpick' });
      $$('[data-svpk]', b).forEach(x => { x.style.display = val(b, 'rpscope') === 'pick' ? '' : 'none'; });
      $$('[data-svzip]', b).forEach(x => { x.style.display = zip ? '' : 'none'; });
      const { cols, tot } = this.sumData(gs, ym);
      $('[data-svkinds]', b).innerHTML = cols.map((c, i) => `<label><input type="checkbox" name="rpk" value="${c.k}" ${kinds.has(c.k) ? 'checked' : ''}>${c.k === 'm' ? '월간 Report' : c.k === 'q' ? '분기 Report' : c.t + ' 주간 테스트'} <small class="muted">${c.k === 'm' ? '' : c.sub}</small><span class="rp-svn${tot.v[i] ? '' : ' muted'}">작성 ${tot.v[i]}명</span></label>`).join('');
      $('[data-svnote]', b).textContent = zip
        ? '작성한 학생만 JPG로 만들어 반별 폴더로 묶습니다. 2장 이상이면 번호가 붙습니다. 여러 반에 다니는 학생은 앞선 반에 한 번만 들어갑니다.'
        : '반별 작성(●) · 미작성(○) 현황표입니다. 인쇄 창에서 “PDF로 저장”을 고르면 파일로 저장됩니다.';
      const btn = $('[data-primary]', b.closest('.mg-modal'));
      if (btn) btn.textContent = zip ? 'ZIP 저장' : 'PDF 저장';
    };
    Modal.open({
      title: 'Report 저장', size: 'md', autofocus: false,
      body: `<fieldset class="rp-sv"><div class="form">
        <label>저장할 것</label><div class="row">${radio('rpwhat', this.svWhat, [['pdf', '현황표 PDF'], ['zip', '학생별 이미지 ZIP']])}</div>
        <label>대상 달</label><div data-svnav></div>
        <label class="top" data-svzip>종류</label><div data-svzip><div class="pick-list" data-svkinds></div></div>
        <label>범위</label><div class="row">${radio('rpscope', this.svScope, [['all', '리포트 대상 반 전체'], ['pick', '직접 고르기']])}</div>
        <label class="top" data-svpk>반</label><div data-svpk><div class="pick-list">${groups.map(g => `<label><input type="checkbox" name="rpc" value="${esc(this.gKey(g))}" ${picked.has(this.gKey(g)) ? 'checked' : ''}>${g.c ? Classes.dot(g.c) + esc(g.c.name) : '반 없음'}</label>`).join('')}</div></div>
      </div></fieldset><p class="small muted" style="margin:10px 0 0" data-svnote></p>
      <div class="rp-svp" data-svp style="display:none"><span></span><div><i></i></div></div>`,
      onMount: (b) => {
        draw(b);
        b.addEventListener('change', (e) => {
          if (e.target.name === 'rpk') { if (e.target.checked) kinds.add(e.target.value); else kinds.delete(e.target.value); return; }
          draw(b);
        });
        b.addEventListener('click', (e) => {
          if (busy) return;
          if (e.target.closest('[data-svpick]')) { NavBar.pickMonth(ym).then(v => { if (v && !busy && b.isConnected) { ym = v; draw(b); } }); return; }
          const a = e.target.closest('[data-svm]');
          if (a) { ym = a.dataset.svm === '0' ? todayStr().slice(0, 7) : this.ymAdd(ym, +a.dataset.svm); draw(b); }
        });
      },
      buttons: [
        { text: '취소' },
        { text: 'PDF 저장', cls: 'primary', primary: true, onClick: async (m) => {
          const b = m.body, gs = selGroups(b);
          this.svWhat = val(b, 'rpwhat');
          this.svScope = val(b, 'rpscope');
          if (this.svScope === 'pick') this.svPick = gs.map(g => this.gKey(g));
          if (!gs.length) { toast('반을 고르세요'); return false; }
          if (this.svWhat === 'pdf') { this.pdf(ym, gs); return; }
          const cols = selCols();
          if (!cols.length) { toast('종류를 고르세요'); return false; }
          const box = $('[data-svp]', b), fs = $('.rp-sv', b);
          busy = true; fs.disabled = true; box.style.display = '';
          try {
            const ok = await this.saveZip(ym, gs, cols, (i, n) => {
              $('span', box).textContent = `이미지 만드는 중… ${i} / ${n}건`;
              $('i', box).style.width = (n ? i / n * 100 : 0) + '%';
            }, () => m.closed);
            if (!ok) return false;
          } catch (err) {
            console.error(err);
            toast('이미지를 만들지 못했습니다. 반이나 종류를 나눠서 다시 해 보세요');
            return false;
          } finally { busy = false; fs.disabled = false; box.style.display = 'none'; }
        } },
      ],
    });
  },
  // 폴더·파일 이름에 못 쓰는 글자 바꾸기
  safeName(t) { return String(t || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^\s+|[\s.]+$/g, '') || '_'; },
  // 이미 쓴 이름이면 (2), (3)… 을 붙임 (대소문자만 다른 것도 같은 이름으로 봄)
  uniq(used, name) {
    let t = name;
    for (let i = 2; used.has(t.toLowerCase()); i++) t = `${name}(${i})`;
    used.add(t.toLowerCase());
    return t;
  },
  // 작성한 학생 × 종류의 이미지를 한 건씩 만들어 zip 하나로 저장. 저장했으면 true (창을 닫으면 stop() → 중단)
  async saveZip(ym, groups, cols, onStep, stop) {
    const jobs = [], dirs = new Set();
    groups.forEach(g => {
      const list = [];
      cols.forEach(c => g.list.forEach(s => { if (this.hasCont(this.rec(s.id, c.P))) list.push({ s, c, base: this.fileBase(s, c.P) }); }));
      if (!list.length) return;
      const dir = this.uniq(dirs, this.safeName(g.c ? g.c.name : '반 없음')), used = new Set();
      // 파일 이름이 겹치면: 다른 학생(동명이인)은 학교·학년, 같은 학생은 종류를 붙임
      const names = list.map(j => {
        const same = list.filter(o => o !== j && o.base === j.base);
        let t = j.base;
        if (same.some(o => o.s.id !== j.s.id) && stTag(j.s)) t += `(${stTag(j.s)})`;
        if (same.some(o => o.s.id === j.s.id)) t += '_' + (j.c.k === 'm' ? '월간' : j.c.k === 'q' ? '분기' : j.c.t);
        return this.safeName(t);
      });
      list.forEach((j, i) => { j.path = dir + '/' + this.uniq(used, names[i]); jobs.push(j); });
    });
    if (!jobs.length) { toast('고른 범위에 작성한 리포트가 없습니다'); return false; }
    const files = [], who = new Set();
    let skip = 0;
    for (let i = 0; i < jobs.length; i++) {
      onStep(i, jobs.length);
      const { s, c, path } = jobs[i];
      const cvs = await this.build(s.id, c.P);
      if (!cvs.length) skip++;            // 그래프만 체크했는데 그릴 교재가 없는 기록
      for (let k = 0; k < cvs.length; k++) {
        const blob = await this.blob(cvs[k], 'image/jpeg', 0.92);
        cvs[k].width = cvs[k].height = 0;                  // 캔버스 메모리 바로 비우기
        if (!blob) throw new Error('이미지 변환 실패: ' + path);
        files.push({ name: path + (cvs.length > 1 ? '_' + (k + 1) : '') + '.jpg', blob });
        who.add(s.id);
      }
      if (stop()) return false;
    }
    onStep(jobs.length, jobs.length);
    if (!files.length) { toast('이미지로 만들 내용이 없습니다'); return false; }
    const zip = await this.zipBlobs(files);
    if (stop()) return false;
    const [Y, M] = ym.split('-').map(Number);
    const a = document.createElement('a');
    const url = URL.createObjectURL(zip);
    a.href = url;
    a.download = this.safeName(`리포트이미지_${Y}년${M}월`
      + (cols.length === 1 ? '_' + (cols[0].k === 'm' ? '월간' : cols[0].k === 'q' ? '분기' : cols[0].t) : '')
      + (groups.length === 1 ? '_' + (groups[0].c ? groups[0].c.name : '반 없음') : '')) + '.zip';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    toast(`${who.size}명 · 이미지 ${files.length}장을 ZIP으로 저장했습니다${skip ? ` (그릴 내용이 없는 ${skip}건 제외)` : ''}`);
    return true;
  },
  // 압축 없는 zip (JPG는 이미 압축돼 있음, 파일 이름 UTF-8). files: [{ name, blob }] — 변형문제 zip(Banks.zip)과 같은 형식, 이미지용
  async zipBlobs(files) {
    const enc = new TextEncoder(), T = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; T[n] = c >>> 0; }
    const d = new Date(), dt = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), dd = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    const parts = [], central = [];
    let off = 0, csize = 0;
    for (const f of files) {
      const name = enc.encode(f.name), data = new Uint8Array(await f.blob.arrayBuffer()), size = data.length;
      let crc = 0xFFFFFFFF;
      for (let i = 0; i < size; i++) crc = T[(crc ^ data[i]) & 0xFF] ^ (crc >>> 8);
      crc = (crc ^ 0xFFFFFFFF) >>> 0;
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true);
      h.setUint16(10, dt, true); h.setUint16(12, dd, true); h.setUint32(14, crc, true); h.setUint32(18, size, true); h.setUint32(22, size, true);
      h.setUint16(26, name.length, true);
      parts.push(h.buffer, name, f.blob);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
      c.setUint16(12, dt, true); c.setUint16(14, dd, true); c.setUint32(16, crc, true); c.setUint32(20, size, true); c.setUint32(24, size, true);
      c.setUint16(28, name.length, true); c.setUint32(42, off, true);
      central.push(c.buffer, name);
      off += 30 + name.length + size; csize += 46 + name.length;
    }
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csize, true); e.setUint32(16, off, true);
    return new Blob([...parts, ...central, e.buffer], { type: 'application/zip' });
  },

  bind(main) {
    // 오른쪽 입력칸에 포커스가 가면 왼쪽 목록에 그 학생이 보이게 (#main 에 한 번만 연결, Report 화면에서만 동작)
    if (!this._focOn) {
      this._focOn = true;
      main.addEventListener('focusin', (e) => { if (App.page === 'report' && e.target.closest && e.target.closest('[data-rp-ed]')) this.showSel(); });
    }
    // 하단 버튼(미리보기·초기화·JPG 저장·이미지 복사): 누르는 순간 입력칸 포커스가 빠지지 않게
    // (빠지면 change → 저장 → 버튼을 다시 그려서 첫 클릭이 사라짐. 저장은 각 버튼 동작에서 flushSave로 먼저 함)
    if (!this._mdOn) {
      this._mdOn = true;
      main.addEventListener('mousedown', (e) => {
        if (App.page === 'report' && e.target.closest && e.target.closest('[data-rp-ed] .rp-acts [data-rp]')) e.preventDefault();
      });
    }
    main.onclick = (e) => {
      if (e.target.closest('[data-mpick]')) { NavBar.pickMonth(this.month).then(v => { if (v && v !== this.month) { this.flushSave(); this.month = v; App.render(); } }); return; }
      const m = e.target.closest('[data-m]');
      if (m) {
        this.flushSave();
        if (m.dataset.m === '0') this.month = todayStr().slice(0, 7);
        else { const [y, mo] = this.month.split('-').map(Number); const dt = new Date(y, mo - 1 + +m.dataset.m, 1); this.month = dt.getFullYear() + '-' + pad(dt.getMonth() + 1); }
        App.render(); return;
      }
      // Report 기간: 1달 · 3달 · 직접 지정 / 이동
      const rmd = e.target.closest('[data-rmode]');
      if (rmd) { if (rmd.dataset.rmode !== this.rmode) { this.flushSave(); this.rmode = rmd.dataset.rmode; App.render(); } return; }
      if (e.target.closest('[data-rmpick]')) { const cur = this.curP().month; NavBar.pickMonth(cur).then(v => { if (v && v !== cur) { this.flushSave(); this.rmonth = v; App.render(); } }); return; }
      const rn = e.target.closest('[data-rnav]');
      if (rn) {
        this.flushSave();
        const n = +rn.dataset.rnav, q = this.rmode === 'q';
        if (q) this.rq = n ? this.ymAdd(this.curP().month, n * 3) : this.defQ();
        else this.rmonth = n ? this.ymAdd(this.curP().month, n) : this.defMonth();
        App.render(); return;
      }
      const tb = e.target.closest('[data-rptab]');
      if (tb) { if (tb.dataset.rptab !== this.tab) { this.flushSave(); this.tab = tb.dataset.rptab; App.render(); } return; }
      const wb = e.target.closest('[data-wk]');
      if (wb) { if (+wb.dataset.wk !== this.week) { this.flushSave(); this.week = +wb.dataset.wk; App.render(); } return; }
      // 요약: 칸 → 그 학생 입력 화면 / 위쪽 현황 → 그 탭(1달 · 분기 · 주차)
      const go = (k) => {
        if (k === 'm' || k === 'q') { this.tab = 'month'; this.rmode = k; if (k === 'm') this.rmonth = this.month; else this.rq = this.month; }
        else { this.tab = 'week'; this.week = +k; }
        this.view = 'edit';
        App.render();
      };
      const sc = e.target.closest('[data-sc]');
      if (sc) { this.sid = sc.dataset.sc; go(sc.dataset.sw); return; }
      const sg = e.target.closest('[data-sgo]');
      if (sg) { go(sg.dataset.sgo); return; }
      const st = e.target.closest('.rp-st[data-sid]');
      if (st) { this.flushSave(); this.sid = st.dataset.sid; App.render(); return; }
      const b = e.target.closest('[data-rp]');
      if (!b) return;
      const a = b.dataset.rp;
      if (a === 'cfg') { this.flushSave(); this.openCfg(); return; }
      if (a === 'sum') {
        this.flushSave();
        // Report 탭에서 요약을 열면 지금 고른 달(분기면 분기 마지막 달)의 요약으로
        if (this.view !== 'sum' && this.tab === 'month' && this.rmode !== 'c') this.month = this.curP().month;
        this.view = this.view === 'sum' ? 'edit' : 'sum'; App.render(); return;
      }
      if (a === 'pdf') { this.saveDlg(); return; }
      if (a === 'reset') {          // 이 학생의 지금 탭(Report 그 기간 / 그 주차) 입력칸을 모두 비움 → 기록 삭제
        const s = Store.get('students', this.sid);
        const P = this.curP();
        confirmDlg(`${s ? s.name : ''} 학생의 ${P.mode === 'w' ? P.week + '주차 주간 테스트' : this.pLabel(P) + ' ' + RP_KIND[P.mode]} 내용을 모두 지울까요?`, '초기화', true).then(ok => {
          if (!ok) return;
          $$('#main [data-rp-ed] textarea[data-k]').forEach(ta => { ta.value = ''; });
          $$('#main [data-rp-ed] input[data-g]').forEach(cb => { cb.checked = false; const ar = cb.closest('[data-ga]'); if (ar) ar.classList.remove('g-on'); });
          this.flushSave();
          toast('초기화했습니다');
        });
        return;
      }
      this.flushSave();
      const P = this.curP();
      if (a === 'pv') this.preview(this.sid, P);
      else if (a === 'jpg') this.saveJpg(this.sid, P);
      else if (a === 'copy') this.copyOne(this.sid, P);
    };
    main.oninput = (e) => {
      if (!e.target.matches('textarea[data-k]')) return;
      this.showSel();
      clearTimeout(this._t);
      this._t = setTimeout(() => this.flushSave(), 600);
    };
    main.onchange = (e) => {
      if (e.target.matches('textarea[data-k]')) this.flushSave();
      // 그래프 체크: 화면의 그래프를 보이고/숨기고 바로 저장
      if (e.target.matches('input[data-g]')) {
        const ar = e.target.closest('[data-ga]');
        if (ar) ar.classList.toggle('g-on', e.target.checked);
        this.flushSave();
      }
      // 직접 지정 기간
      if (e.target.matches('[data-cf], [data-ct]')) {
        const f = $('#main [data-cf]'), t = $('#main [data-ct]');
        if (!isYmd(f.value) || !isYmd(t.value)) return;
        this.flushSave();
        const P = this.mkP('c', f.value, t.value);
        this.cfrom = P.from; this.cto = P.to;
        App.render();
      }
    };
  },

  /* ---------- 설정 ---------- */
  openCfg() {
    const c = this.cfg();
    let logo = c.logo;
    const showLogo = (b) => {
      $('[data-logo-pv]', b).innerHTML = logo ? `<img src="${logo}" alt="로고">` : '<span class="muted small">없음</span>';
      $('[data-logo-del]', b).style.display = logo ? '' : 'none';
    };
    Modal.open({
      title: 'Report 설정', size: 'lg', autofocus: false,
      body: `<div class="form rp-cfg">
        <div class="full rp-cfg-h">공통</div>
        <label>학원 이름</label><input type="text" name="academy" value="${esc(c.academy)}" placeholder="예: OO영어학원">
        <label class="top">로고</label><div class="row"><div class="rp-logo-pv" data-logo-pv></div>
          <label class="btn sm">이미지 선택<input type="file" accept="image/*" data-logo-file hidden></label>
          <button type="button" class="btn sm danger" data-logo-del>로고 삭제</button></div>
        <label>학생 표시</label><input type="text" name="sub" value="${esc(c.sub)}" placeholder="${esc(RP_DEF.sub)}">
        <label class="top">리포트 대상 반</label><div class="pick-list wt-cfg">${this.cfgClasses(c.excl).map(o => `<label><input type="checkbox" data-xc="${o.k}" ${c.excl.includes(o.k) ? '' : 'checked'}>${o.c ? Classes.dot(o.c) + '<b>' + esc(o.c.name) + '</b>' : '<b>반 없음</b>'}</label>`).join('')}</div>
        <div class="full hint" style="margin-top:-4px">체크를 끈 반은 Report·주간 테스트 모두에서 빠집니다 (학생 목록·월별 요약·통계·PDF). 여러 반에 다니는 학생은 앞 순서의 반으로 봅니다.</div>
        <div class="full rp-cfg-h">Report · 1달 (월간 리포트)</div>
        <label>제목 문구</label><input type="text" name="title" value="${esc(c.title)}" placeholder="${esc(RP_DEF.title)}">
        <label>파일 이름</label><input type="text" name="file" value="${esc(c.file)}" placeholder="${esc(RP_DEF.file)}">
        <div class="full rp-cfg-h">Report · 3달 (분기별 리포트)</div>
        <label>제목 문구</label><input type="text" name="qtitle" value="${esc(c.qtitle)}" placeholder="${esc(RP_DEF.qtitle)}">
        <label>파일 이름</label><input type="text" name="qfile" value="${esc(c.qfile)}" placeholder="${esc(RP_DEF.qfile)}">
        <div class="full rp-cfg-h">Report · 직접 지정 (리포트)</div>
        <label>제목 문구</label><input type="text" name="ctitle" value="${esc(c.ctitle)}" placeholder="${esc(RP_DEF.ctitle)}">
        <label>파일 이름</label><input type="text" name="cfile" value="${esc(c.cfile)}" placeholder="${esc(RP_DEF.cfile)}">
        <label class="top">Report 영역 제목</label><div class="rp-lbls">${RP_AREAS.map(([k, t]) => `<input type="text" name="lb_${k}" value="${esc(c.labels[k])}" placeholder="${t}">`).join('')}</div>
        <div class="full rp-cfg-h">주간 테스트</div>
        <label>제목 문구</label><input type="text" name="wtitle" value="${esc(c.wtitle)}" placeholder="${esc(RP_DEF.wtitle)}">
        <label>파일 이름</label><input type="text" name="wfile" value="${esc(c.wfile)}" placeholder="${esc(RP_DEF.wfile)}">
        <label class="top">영역 제목</label><div class="rp-lbls">${RP_AREAS.map(([k, t]) => `<input type="text" name="wl_${k}" value="${esc(c.wlabels[k])}" placeholder="${t}">`).join('')}</div>
        <div class="full hint">{년} {월} {주} {기간} {이름} {학교} 를 넣으면 자동으로 바뀝니다. ({학교} = 금천고1 처럼 학교·학년, {주} = 주차 숫자, {년} {월} = 기간이 시작하는 달, {기간} = 2026년 9~11월 처럼 기간) · 학생 표시를 비우면 넣지 않습니다. · 파일이 여러 장이면 이름 뒤에 _1, _2 가 붙습니다.</div>
      </div>`,
      onMount: (b) => {
        showLogo(b);
        $('[data-logo-file]', b).addEventListener('change', async (e) => {
          const f = e.target.files && e.target.files[0];
          e.target.value = '';
          if (!f) return;
          try { logo = await this.shrinkLogo(f); showLogo(b); }
          catch (_) { toast('이미지를 읽지 못했습니다'); }
        });
        $('[data-logo-del]', b).addEventListener('click', () => { logo = ''; showLogo(b); });
      },
      buttons: [
        { text: '기본 문구로', left: true, onClick: (m) => {
          $('[name=title]', m.body).value = RP_DEF.title;
          $('[name=sub]', m.body).value = RP_DEF.sub;
          $('[name=file]', m.body).value = RP_DEF.file;
          ['qtitle', 'qfile', 'ctitle', 'cfile'].forEach(n => { $(`[name=${n}]`, m.body).value = RP_DEF[n]; });
          $('[name=wtitle]', m.body).value = RP_DEF.wtitle;
          $('[name=wfile]', m.body).value = RP_DEF.wfile;
          RP_AREAS.forEach(([k, t]) => { $(`[name=lb_${k}]`, m.body).value = t; $(`[name=wl_${k}]`, m.body).value = t; });
          return false;
        } },
        { text: '취소' },
        { text: '저장', cls: 'primary', primary: true, onClick: (m) => {
          const g = (n) => $(`[name=${n}]`, m.body).value.trim();
          const labels = {}, wlabels = {};
          RP_AREAS.forEach(([k]) => { labels[k] = g('lb_' + k); wlabels[k] = g('wl_' + k); });
          const old = Store.get('meta', RP_CFG_ID) || { id: RP_CFG_ID, kind: 'rpcfg' };
          const excl = $$('[data-xc]', m.body).filter(i => !i.checked).map(i => i.dataset.xc);
          Store.put('meta', Object.assign({}, old, { academy: g('academy'), logo, title: g('title'), sub: g('sub'), file: g('file'), labels,
            qtitle: g('qtitle'), qfile: g('qfile'), ctitle: g('ctitle'), cfile: g('cfile'),
            wtitle: g('wtitle'), wfile: g('wfile'), wlabels, excl, updatedAt: new Date().toISOString() }));
          toast('설정을 저장했습니다'); App.render();
        } },
      ],
    });
  },
  // 로고: 최대 가로 480 · 세로 240으로 줄여 저장 (동기화가 무거워지지 않게)
  shrinkLogo(file) {
    return new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onerror = rej;
      fr.onload = () => {
        const im = new Image();
        im.onerror = rej;
        im.onload = () => {
          const k = Math.min(1, 480 / im.width, 240 / im.height);
          const w = Math.max(1, Math.round(im.width * k)), h = Math.max(1, Math.round(im.height * k));
          const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
          const cx = cv.getContext('2d');
          cx.drawImage(im, 0, 0, w, h);
          let url = cv.toDataURL('image/png');
          if (url.length > 200000) {             // 사진처럼 큰 이미지는 JPG로 (흰 바탕)
            const c2 = document.createElement('canvas'); c2.width = w; c2.height = h;
            const x2 = c2.getContext('2d'); x2.fillStyle = '#fff'; x2.fillRect(0, 0, w, h); x2.drawImage(im, 0, 0, w, h);
            url = c2.toDataURL('image/jpeg', 0.88);
          }
          res(url);
        };
        im.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  },

  /* =========================================================
     이미지 만들기 (A4 비율 1240 × 1754)
     Report(월간·분기별·리포트): 흰 바탕 + 네이비·골드 (단정하고 격식 있는 보고서) · 그래프를 체크한 영역은 진척 그래프 상자
     주간 테스트: 딥 틸 머리띠 + 학생 카드 + 알약 모양 영역 제목 (산뜻한 성적표)
     ========================================================= */
  W: 1240, H: 1754, MX: 100, TOP: 96,
  FF: "Pretendard, 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif",

  font(cx, w, px) { cx.font = `${w} ${px}px ${this.FF}`; },
  ls(cx, v) { try { cx.letterSpacing = v; } catch (_) {} },        // 자간 (지원 안 하는 브라우저는 그냥 넘어감)
  rr(cx, x, y, w, h, r) {
    cx.beginPath();
    if (cx.roundRect) cx.roundRect(x, y, w, h, r);
    else { cx.moveTo(x + r, y); cx.arcTo(x + w, y, x + w, y + h, r); cx.arcTo(x + w, y + h, x, y + h, r); cx.arcTo(x, y + h, x, y, r); cx.arcTo(x, y, x + w, y, r); cx.closePath(); }
  },
  async ready() {
    try { await Promise.all(['400', '600', '700', '800'].map(w => document.fonts.load(`${w} 28px Pretendard`, '가A'))); } catch (_) {}
  },
  loadImg(src) {
    return new Promise(res => { if (!src) { res(null); return; } const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
  },
  // 글자 폭에 맞춰 줄 나누기 (띄어쓰기 단위, 한 단어가 너무 길면 글자 단위)
  wrap(cx, text, maxW) {
    const out = [];
    const fits = (t) => cx.measureText(t).width <= maxW;
    String(text).split('\n').forEach(par => {
      par = par.replace(/\s+$/, '');
      if (!par) { out.push(''); return; }
      let line = '';
      (par.match(/\s+|\S+\s*/g) || []).forEach(tok => {
        if (fits((line + tok).trimEnd())) { line += tok; return; }
        if (line.trim()) out.push(line.trimEnd());
        line = '';
        let ch = Array.from(tok);
        while (!fits(ch.join('').trimEnd())) {
          let i = 1;
          while (i < ch.length && fits(ch.slice(0, i + 1).join(''))) i++;
          out.push(ch.slice(0, i).join(''));
          ch = ch.slice(i);
        }
        line = ch.join('');
      });
      if (line.trim()) out.push(line.trimEnd());
    });
    return out;
  },
  // 2026. 11. 16 (월)
  dTxt(s, withY) { const d = parseYmd(s); return (withY ? d.getFullYear() + '. ' : '') + (d.getMonth() + 1) + '. ' + d.getDate() + ' (' + DOW[d.getDay()] + ')'; },

  /* ---------- 디자인: Report (네이비 · 골드) — 1달 · 3달 · 직접 지정 공통, 오른쪽 위 영문·기간 표시만 다름 ---------- */
  TM: {
    C: { navy: '#16263D', gold: '#B08A4E', ink: '#27303C', soft: '#5E6A78', mute: '#98A1AC', line: '#E3DED4', cream: '#F7F4EE' },
    BODY: 28, BODY_LH: 50, HEAD_H: 74, GAP: 42, bodyDX: 64, BOTTOM: 1754 - 150, contY: 96 + 76,
    // 첫 장 머리 → 내용이 시작하는 y
    page1(R, cx, x) {
      const { W, MX, TOP } = R, C = this.C;
      cx.fillStyle = C.navy; cx.fillRect(0, 0, W, 14);
      cx.fillStyle = C.gold; cx.fillRect(0, 14, W, 4);
      let y = TOP;
      const rowH = Math.max(x.lh, 64);
      if (x.logo) cx.drawImage(x.logo, MX, y + (rowH - x.lh) / 2, x.lw, x.lh);
      if (x.academy) {
        R.font(cx, 700, 34); cx.fillStyle = C.navy; cx.textBaseline = 'middle';
        cx.fillText(x.academy, MX + (x.logo ? x.lw + 24 : 0), y + rowH / 2, W - MX * 2 - (x.logo ? x.lw + 24 : 0) - 360);
      }
      cx.textAlign = 'right'; cx.textBaseline = 'middle';
      R.font(cx, 700, 20); R.ls(cx, '6px'); cx.fillStyle = C.gold;
      cx.fillText(x.en, W - MX + 6, y + rowH / 2 - 17);
      R.ls(cx, '0px'); R.font(cx, 800, 30); cx.fillStyle = C.navy;
      cx.fillText(x.tag, W - MX, y + rowH / 2 + 19);
      cx.textAlign = 'left'; cx.textBaseline = 'alphabetic';
      y += rowH + 28;
      cx.fillStyle = C.navy; cx.fillRect(MX, y, W - MX * 2, 3);
      cx.fillStyle = C.gold; cx.fillRect(MX, y + 8, W - MX * 2, 1.5);
      y += 10 + 46;
      R.font(cx, 800, 56); cx.fillStyle = C.navy; R.ls(cx, '-1px');
      x.titleLines.forEach(t => { y += 72; cx.fillText(t, MX, y - 16); });
      R.ls(cx, '0px');
      y += 28;
      // 학생 · 기간 상자
      const bh = 104;
      cx.fillStyle = C.cream; R.rr(cx, MX, y, W - MX * 2, bh, 10); cx.fill();
      cx.fillStyle = C.gold; cx.fillRect(MX, y, 6, bh);
      const lab = (t, xx, al) => { cx.textAlign = al; R.font(cx, 700, 17); R.ls(cx, '4px'); cx.fillStyle = C.gold; cx.fillText(t, xx, y + 38); R.ls(cx, '0px'); };
      if (x.sub) {
        lab('STUDENT', MX + 38, 'left');
        R.font(cx, 700, 30); cx.fillStyle = C.ink; cx.fillText(x.sub, MX + 38, y + 80, W - MX * 2 - 420);
      }
      lab('PERIOD', W - MX - 30 + 4, 'right');
      R.font(cx, 600, 26); cx.fillStyle = C.soft; cx.fillText(x.period, W - MX - 30, y + 80);
      cx.textAlign = 'left';
      return y + bh + 64;
    },
    pageN(R, cx, x) {
      const { W, MX, TOP } = R, C = this.C;
      cx.fillStyle = C.navy; cx.fillRect(0, 0, W, 14);
      cx.fillStyle = C.gold; cx.fillRect(0, 14, W, 4);
      R.font(cx, 700, 22); cx.fillStyle = C.soft;
      cx.fillText([x.academy, x.title].filter(Boolean).join('   ·   '), MX, TOP + 8, W - MX * 2 - 280);
      cx.textAlign = 'right'; R.font(cx, 700, 24); cx.fillStyle = C.navy;
      cx.fillText(x.s.name, W - MX, TOP + 8);
      cx.textAlign = 'left';
      cx.fillStyle = C.navy; cx.fillRect(MX, TOP + 26, W - MX * 2, 2);
    },
    head(R, cx, it) {
      const { W, MX } = R, C = this.C;
      const base = it.y + 46;
      if (!it.cont) { R.font(cx, 800, 30); cx.fillStyle = C.gold; cx.fillText(pad(it.num), MX, base); }
      R.font(cx, 800, it.cont ? 28 : 34); cx.fillStyle = it.cont ? C.soft : C.navy;
      const tx = MX + this.bodyDX;
      cx.fillText(it.text, tx, base);
      const tw = cx.measureText(it.text).width;
      cx.fillStyle = C.line; cx.fillRect(tx + tw + 24, base - 12, Math.max(0, W - MX - (tx + tw + 24)), 2);
    },
    line(R, cx, it) {
      R.font(cx, 400, this.BODY); cx.fillStyle = this.C.ink;
      cx.fillText(it.text, R.MX + this.bodyDX, it.y + 35);
    },
    // 진척 그래프 상자 (교재 하나): 교재 이름 · 진척률 / 칸 막대 / 처음·끝 숫자 / 설명 줄 + 색 안내
    GRAPH_H: 238, GRAPH_GAP: 18,
    GC: { prev: '#9AA8BB', now: '#B08A4E', part: '#E7D5B1', rest: '#ECE7DD' },
    graph(R, cx, it) {
      const { W, MX } = R, C = this.C, GC = this.GC, g = it.g;
      const x0 = MX + this.bodyDX, w = W - MX - x0, y0 = it.y + 4, h = this.GRAPH_H - this.GRAPH_GAP;
      cx.fillStyle = C.cream; R.rr(cx, x0, y0, w, h, 12); cx.fill();
      const px = x0 + 28, pw = w - 56;
      // 교재 이름 · 진척률
      cx.textBaseline = 'alphabetic';
      R.font(cx, 800, 40); cx.fillStyle = C.navy; cx.textAlign = 'right';
      const pct = R.pct(g) + '%';
      cx.fillText(pct, px + pw, y0 + 54);
      const pw2 = cx.measureText(pct).width;
      R.font(cx, 600, 19); cx.fillStyle = C.mute; cx.fillText('완료', px + pw - pw2 - 10, y0 + 52);
      cx.textAlign = 'left';
      R.font(cx, 700, 27); cx.fillStyle = C.ink;
      cx.fillText(g.name, px, y0 + 50, pw - pw2 - 90);
      // 칸 막대
      const by = y0 + 74, bh = 30, n = g.N, gap = n <= 60 ? 3 : 0, cw = (pw - gap * (n - 1)) / n;
      cx.save(); R.rr(cx, px, by, pw, bh, 6); cx.clip();
      g.st.forEach((v, i) => { cx.fillStyle = GC[v || 'rest']; cx.fillRect(px + i * (cw + gap), by, gap ? cw : cw + 0.6, bh); });
      cx.restore();
      // 이번 기간 테두리 (처음 칸 ~ 끝 칸)
      const ni = g.st.map((v, i) => (v === 'now' ? i : -1)).filter(i => i >= 0);
      const xi = (i) => px + i * (cw + gap);
      if (ni.length) { cx.strokeStyle = C.navy; cx.lineWidth = 2.5; R.rr(cx, xi(ni[0]) - 2, by - 3, xi(ni[ni.length - 1]) + cw - xi(ni[0]) + 4, bh + 6, 6); cx.stroke(); }
      // 처음·끝 숫자 (단어: Day 번호 / 독해·문법: 단위 순번) — 겹치면 생략
      const ty = by + bh + 26, labs = [];
      const put = (t, cxp, col, wt) => { R.font(cx, wt, 18); const tw = cx.measureText(t).width; let lx = Math.min(Math.max(cxp - tw / 2, px), px + pw - tw);
        if (labs.some(o => lx < o.b + 10 && lx + tw > o.a - 10)) return; labs.push({ a: lx, b: lx + tw }); cx.fillStyle = col; cx.fillText(t, lx, ty); };
      if (ni.length) { put(String(ni[0] + 1), xi(ni[0]) + cw / 2, C.gold, 800); put(String(ni[ni.length - 1] + 1), xi(ni[ni.length - 1]) + cw / 2, C.gold, 800); }
      put('1', px + cw / 2, C.mute, 600); put(String(n), xi(n - 1) + cw / 2, C.mute, 600);
      // 설명 줄 (이번 기간 · 누적 · 진행 중 · 남은)
      const sy = y0 + 172;
      let sx = px;
      R.gStat(g).forEach((t, i) => {
        if (i) { cx.fillStyle = C.line; cx.fillRect(sx + 10, sy - 16, 1.5, 20); sx += 22; }
        R.font(cx, i ? 500 : 700, 21); cx.fillStyle = i ? C.soft : C.navy;
        if (!i && g.cnt.now) { cx.fillStyle = GC.now; R.rr(cx, sx, sy - 16, 16, 16, 3); cx.fill(); sx += 24; cx.fillStyle = C.navy; }
        cx.fillText(t, sx, sy); sx += cx.measureText(t).width;
      });
      // 색 안내 (맨 아래 줄)
      const leg = [['prev', '지난 기간까지'], ['now', '이번 기간']].concat(g.cnt.part ? [['part', '진행 중']] : []).concat([['rest', '남음']]);
      const ly = y0 + h - 18;
      let lx = px;
      R.font(cx, 500, 17);
      leg.forEach(([k, t]) => {
        cx.fillStyle = GC[k]; R.rr(cx, lx, ly - 13, 14, 14, 3); cx.fill(); lx += 20;
        cx.fillStyle = C.mute; cx.fillText(t, lx, ly); lx += cx.measureText(t).width + 22;
      });
    },
    footer(R, cx, x, pi, total) {
      const { W, H, MX } = R, C = this.C;
      cx.fillStyle = C.line; cx.fillRect(MX, H - 112, W - MX * 2, 1.5);
      R.font(cx, 600, 21); cx.fillStyle = C.mute;
      if (x.academy) cx.fillText(x.academy, MX, H - 72);
      cx.textAlign = 'right';
      cx.fillText(total > 1 ? `${pi + 1} / ${total}` : x.tag, W - MX, H - 72);
      cx.textAlign = 'left';
    },
  },

  /* ---------- 디자인: 주간 테스트 (딥 틸 머리띠) ---------- */
  TW: {
    C: { teal: '#0F5C61', tealD: '#0A4347', mint: '#E7F2F0', mint2: '#C9E2DE', ink: '#1E2C31', soft: '#5A6B70', mute: '#95A4A8', amber: '#E3A93C' },
    BODY: 28, BODY_LH: 50, HEAD_H: 78, GAP: 40, bodyDX: 46, BOTTOM: 1754 - 112, contY: 92 + 60,
    page1(R, cx, x) {
      const { W, MX } = R, C = this.C;
      const rowH = x.logo ? x.lh + 24 : (x.academy ? 52 : 40);
      const BH = 78 + rowH + 58 + x.titleLines.length * 70 + 16 + 40 + 96;
      // 머리띠 (위가 조금 더 진한 그라데이션)
      const g = cx.createLinearGradient(0, 0, W, BH);
      g.addColorStop(0, C.tealD); g.addColorStop(1, C.teal);
      cx.fillStyle = g; cx.fillRect(0, 0, W, BH);
      // 큰 주차 숫자 (장식)
      cx.save(); cx.globalAlpha = 0.10; R.font(cx, 800, 330); cx.fillStyle = '#fff'; cx.textAlign = 'right';
      cx.fillText(String(x.wk.n), W - MX + 10, BH - 52); cx.restore();
      let y = 78;
      let ax = MX;
      if (x.logo) {
        cx.fillStyle = '#fff'; R.rr(cx, MX, y, x.lw + 32, x.lh + 24, 12); cx.fill();
        cx.drawImage(x.logo, MX + 16, y + 12, x.lw, x.lh);
        ax = MX + x.lw + 32 + 22;
      }
      cx.textBaseline = 'middle';
      if (x.academy) { R.font(cx, 700, 32); cx.fillStyle = '#fff'; cx.fillText(x.academy, ax, y + rowH / 2, W - ax - MX - 280); }
      cx.textAlign = 'right'; R.font(cx, 700, 20); R.ls(cx, '6px'); cx.fillStyle = 'rgba(255,255,255,.78)';
      cx.fillText('WEEKLY TEST', W - MX + 6, y + rowH / 2); R.ls(cx, '0px');
      cx.textAlign = 'left'; cx.textBaseline = 'alphabetic';
      y += rowH + 58;
      R.font(cx, 800, 56); cx.fillStyle = '#fff'; R.ls(cx, '-1px');
      x.titleLines.forEach(t => { y += 70; cx.fillText(t, MX, y - 14); });
      R.ls(cx, '0px');
      y += 16;
      R.font(cx, 600, 28); cx.fillStyle = C.mint2; cx.fillText(x.period, MX, y + 30);
      // 학생 카드 (머리띠에 걸치게)
      const cy = BH - 46, ch = 108;
      cx.save(); cx.shadowColor = 'rgba(10,67,71,.20)'; cx.shadowBlur = 28; cx.shadowOffsetY = 8;
      cx.fillStyle = '#fff'; R.rr(cx, MX, cy, W - MX * 2, ch, 16); cx.fill(); cx.restore();
      const lab = (t, xx, al) => { cx.textAlign = al; R.font(cx, 700, 17); R.ls(cx, '4px'); cx.fillStyle = C.teal; cx.fillText(t, xx, cy + 40); R.ls(cx, '0px'); };
      if (x.sub) { lab('STUDENT', MX + 38, 'left'); R.font(cx, 800, 30); cx.fillStyle = C.ink; cx.fillText(x.sub, MX + 38, cy + 82, W - MX * 2 - 360); }
      lab('TEST WEEK', W - MX - 34 + 4, 'right');
      R.font(cx, 800, 30); cx.fillStyle = C.teal; cx.fillText(`${x.M}월 ${x.wk.n}주차`, W - MX - 34, cy + 82);
      cx.textAlign = 'left';
      return cy + ch + 58;
    },
    pageN(R, cx, x) {
      const { W, MX } = R, C = this.C;
      cx.fillStyle = C.teal; cx.fillRect(0, 0, W, 92);
      cx.fillStyle = C.amber; cx.fillRect(MX, 92, 72, 5);
      R.font(cx, 700, 22); cx.fillStyle = 'rgba(255,255,255,.9)'; cx.textBaseline = 'middle';
      cx.fillText([x.academy, x.title].filter(Boolean).join('   ·   '), MX, 46, W - MX * 2 - 280);
      cx.textAlign = 'right'; R.font(cx, 700, 24); cx.fillStyle = '#fff';
      cx.fillText(x.s.name, W - MX, 46);
      cx.textAlign = 'left'; cx.textBaseline = 'alphabetic';
    },
    head(R, cx, it) {
      const { W, MX } = R, C = this.C;
      const ph = 52, py = it.y + 8;
      R.font(cx, 700, it.cont ? 26 : 29);
      const tw = cx.measureText(it.text).width;
      cx.fillStyle = it.cont ? C.mint : C.teal; R.rr(cx, MX, py, tw + 52, ph, ph / 2); cx.fill();
      cx.fillStyle = it.cont ? C.teal : '#fff'; cx.textBaseline = 'middle';
      cx.fillText(it.text, MX + 26, py + ph / 2 + 1); cx.textBaseline = 'alphabetic';
      cx.fillStyle = C.mint2; cx.fillRect(MX + tw + 52 + 18, py + ph / 2 - 1, Math.max(0, W - MX - (MX + tw + 52 + 18)), 2);
    },
    line(R, cx, it) {
      const C = this.C;
      cx.fillStyle = C.mint2; cx.fillRect(R.MX + 22, it.y, 4, this.BODY_LH);      // 왼쪽 세로줄 (한 영역이 한 덩어리로 보이게)
      R.font(cx, 400, this.BODY); cx.fillStyle = C.ink;
      cx.fillText(it.text, R.MX + this.bodyDX, it.y + 35);
    },
    footer(R, cx, x, pi, total) {
      const { W, H, MX } = R, C = this.C;
      cx.fillStyle = C.teal; cx.fillRect(0, H - 12, W, 12);
      R.font(cx, 600, 21); cx.fillStyle = C.mute;
      if (x.academy) cx.fillText(x.academy, MX, H - 46);
      cx.textAlign = 'right';
      cx.fillText(total > 1 ? `${pi + 1} / ${total}` : `${x.M}월 ${x.wk.n}주차`, W - MX, H - 46);
      cx.textAlign = 'left';
    },
  },

  // 리포트 이미지들 (canvas 배열). 입력한 영역이 없으면 빈 배열. P.mode가 'w'면 주간 테스트
  async build(sid, P) {
    const L = await this.layout(sid, P);
    if (!L) return [];
    const { x, T, pages } = L, { W, H } = this;
    const total = pages.length;
    return pages.map((items, pi) => {
      const cv = document.createElement('canvas');
      cv.width = W; cv.height = H;
      const cx = cv.getContext('2d');
      cx.fillStyle = '#fff'; cx.fillRect(0, 0, W, H);
      cx.textBaseline = 'alphabetic';
      if (pi === 0) T.page1(this, cx, x); else T.pageN(this, cx, x);
      items.forEach(it => { if (it.t === 'head') T.head(this, cx, it); else if (it.t === 'graph') T.graph(this, cx, it); else T.line(this, cx, it); });
      T.footer(this, cx, x, pi, total);
      return cv;
    });
  },
  // 오른쪽 위·꼬리 기간 표시: 2026. 11 / 2026. 09–11 / 2026. 12–2027. 02 / 10. 5–11. 20
  pTag(P) {
    const a = parseYmd(P.from), b = parseYmd(P.to);
    if (P.mode === 'm') return `${a.getFullYear()}. ${pad(a.getMonth() + 1)}`;
    if (P.mode === 'q') return `${a.getFullYear()}. ${pad(a.getMonth() + 1)}–` + (a.getFullYear() === b.getFullYear() ? '' : b.getFullYear() + '. ') + pad(b.getMonth() + 1);
    return (a.getFullYear() === b.getFullYear() ? '' : a.getFullYear() + '. ') + `${a.getMonth() + 1}. ${a.getDate()}–${b.getMonth() + 1}. ${b.getDate()}`;
  },
  // 쪽 나누기만 (그리기 전). 입력한 영역이 없으면 null
  async layout(sid, P) {
    const week = P.mode === 'w' ? P.week : 0;
    const s = Store.get('students', sid);
    const r = this.rec(sid, P);
    const wk = week ? this.wkOf(P.month, week) : null;
    if (!s || !this.hasCont(r) || (week && !wk)) return null;
    // 그래프 (체크한 영역 중 그릴 교재가 있는 것)
    const graphs = {};
    if (!week) RP_GKEYS.forEach(k => { if (this.gOn(r, k)) { const list = this.prog(sid, P, k); if (list.length) graphs[k] = list; } });
    if (!this.hasText(r) && !Object.keys(graphs).length) return null;
    await this.ready();
    const cfg = this.cfg();
    const T = week ? this.TW : this.TM;
    const logo = await this.loadImg(cfg.logo);
    const { W, H } = this;
    const [Y, M] = (P.month || P.from.slice(0, 7)).split('-').map(Number);
    const LOGO_H = week ? 84 : 96, LOGO_W = 360;
    let lw = 0, lh = 0;
    if (logo) { const k = Math.min(LOGO_H / logo.height, LOGO_W / logo.width); lw = logo.width * k; lh = logo.height * k; }
    const a = parseYmd(P.from), b = parseYmd(P.to);
    const x = {
      s, Y, M, wk, logo, lw, lh,
      en: RP_EN[P.mode] || '', tag: week ? '' : this.pTag(P),
      academy: cfg.academy.trim(),
      title: this.fill(this.tplOf(P, cfg).title, s, P),
      sub: this.fill(cfg.sub, s, P),
      period: week ? `${this.dTxt(wk.from, true)}  –  ${this.dTxt(wk.to)}`
        : `${a.getFullYear()}. ${a.getMonth() + 1}. ${a.getDate()}  –  ${a.getFullYear() === b.getFullYear() ? '' : b.getFullYear() + '. '}${b.getMonth() + 1}. ${b.getDate()}`,
    };
    const labels = week ? cfg.wlabels : cfg.labels;
    const mc = document.createElement('canvas').getContext('2d');
    this.font(mc, 800, 56);
    x.titleLines = this.wrap(mc, x.title, W - this.MX * 2 - (week ? 220 : 0));

    // 첫 장 머리 높이: 빈 캔버스에 한 번 그려서 잰다
    const scratch = document.createElement('canvas'); scratch.width = W; scratch.height = H;
    const firstY = T.page1(this, scratch.getContext('2d'), x);
    const contY = T.contY;
    const bodyW = W - this.MX - (this.MX + T.bodyDX);

    // 그릴 줄 목록 → 쪽 나누기 (영역마다: 제목 → 그래프 상자 → 메모 줄)
    const pages = [[]];
    let y = firstY, num = 0;
    const newPage = () => { pages.push([]); y = contY; };
    this.font(mc, 400, T.BODY);
    RP_KEYS.forEach(k => {
      const txt = String(r[k] || '').replace(/​/g, '').replace(/^\s*\n|\s+$/g, '');
      const gl = graphs[k] || [];
      if (!txt.trim() && !gl.length) return;
      num++;
      const lines = txt.trim() ? this.wrap(mc, txt, bodyW) : [];
      const first = gl.length ? T.GRAPH_H : T.BODY_LH;
      if (y > (pages.length === 1 ? firstY : contY) && y + T.HEAD_H + first > T.BOTTOM) newPage();   // 제목만 덩그러니 남지 않게
      pages[pages.length - 1].push({ t: 'head', y, text: labels[k], num });
      y += T.HEAD_H;
      const room = (hh) => {
        if (y + hh > T.BOTTOM) {
          newPage();
          pages[pages.length - 1].push({ t: 'head', y, text: labels[k] + ' (이어서)', num, cont: true });
          y += T.HEAD_H;
        }
      };
      gl.forEach(g => {
        room(T.GRAPH_H);
        pages[pages.length - 1].push({ t: 'graph', y, g });
        y += T.GRAPH_H;
      });
      if (gl.length && lines.length) y += 8;
      lines.forEach(ln => {
        room(T.BODY_LH);
        pages[pages.length - 1].push({ t: 'line', y, text: ln });
        y += T.BODY_LH;
      });
      y += T.GAP;
    });

    return { x, T, pages };
  },

  /* ---------- 저장 · 복사 · 미리보기 ---------- */
  async getPages(sid, P) {
    const cvs = await this.build(sid, P);
    if (!cvs.length) toast('입력한 내용이 없습니다');
    return cvs;
  },
  blob(cv, type, q) { return new Promise(res => cv.toBlob(res, type, q)); },
  async download(cv, name) {
    const b = await this.blob(cv, 'image/jpeg', 0.92);
    const url = URL.createObjectURL(b);
    const a = document.createElement('a');
    a.href = url; a.download = name + '.jpg';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  },
  async downloadAll(cvs, base) {
    for (let i = 0; i < cvs.length; i++) {
      await this.download(cvs[i], cvs.length > 1 ? `${base}_${i + 1}` : base);
      if (i < cvs.length - 1) await new Promise(r => setTimeout(r, 400));
    }
    toast(cvs.length > 1 ? `JPG ${cvs.length}장을 저장했습니다` : 'JPG를 저장했습니다');
  },
  async copy(cv, okMsg) {
    try {
      if (!navigator.clipboard || !window.ClipboardItem) throw new Error('no');
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': this.blob(cv, 'image/png') })]);
      toast(okMsg || '이미지를 복사했습니다. 카톡 대화창에 Ctrl+V로 붙여넣으세요');
      return true;
    } catch (_) { toast('이 브라우저에서는 이미지 복사가 안 됩니다. JPG 저장을 쓰세요'); return false; }
  },
  // 2장 이상 복사: 누를 때마다 아직 안 한 다음 장 (메인 버튼 · 미리보기가 같은 진행을 씀). 내용이 바뀌면 처음부터
  cpKey(sid, P) { const r = this.rec(sid, P) || {}; return this.rid(sid, P) + '|' + RP_KEYS.map(k => r[k] || '').join('\u0001') + '|' + RP_GKEYS.map(k => (this.gOn(r, k) ? 1 : 0)).join(''); },
  cpState(key) { return this._cp && this._cp.key === key ? this._cp : null; },
  cpNext(sid, P, n) {
    const c = this.cpState(this.cpKey(sid, P));
    if (!c || c.full) return 0;
    for (let i = 0; i < n; i++) if (!c.done.has(i)) return i;
    return 0;
  },
  async copyAt(sid, P, cvs, i) {
    const n = cvs.length, key = this.cpKey(sid, P);
    let c = this.cpState(key);
    if (!c || c.full) c = { key, done: new Set(), full: false };
    const done = new Set(c.done); done.add(i);
    const all = done.size >= n;
    const nx = all ? -1 : [...Array(n).keys()].find(k => !done.has(k));
    const msg = n < 2 ? '' : all ? `${n}장을 모두 복사했습니다`
      : `${n}장 중 ${i + 1}장째를 복사했습니다. 카톡에 붙여넣은 뒤 다시 누르면 ${nx + 1}장째를 복사합니다`;
    if (!await this.copy(cvs[i], msg)) return false;
    if (n < 2) return true;
    const st = { key, done, full: all };
    this._cp = st;
    this.updCopy();
    if (all) setTimeout(() => { if (this._cp === st) { this._cp = null; this.updCopy(); } }, 1500);   // 가득 찬 모습을 잠깐 보여 주고 처음으로
    return true;
  },
  // 이미지 복사 버튼 게이지: 장 수만큼 칸, 복사한 칸은 채움 (1장이면 게이지 없음)
  async updCopy() {
    this.updPvCopy();
    const box = $('#main [data-rp-ed]'), btn = box && $('[data-rp="copy"]', box);
    if (!btn) return;
    const sid = box.dataset.sid, P = this.pkParse(box.dataset.pk);
    const tok = ++this._cpTok;
    const L = await this.layout(sid, P);
    if (tok !== this._cpTok || !btn.isConnected) return;
    const n = L ? L.pages.length : 0;
    const c = this.cpState(this.cpKey(sid, P));
    const full = !!(c && c.full);
    btn.classList.toggle('full', full);
    if (n < 2) { btn.innerHTML = '<span class="rp-cpw"><span class="ck-v">✓ 이미지 복사</span><span class="ck-n">이미지 복사</span></span>'; return; }
    btn.innerHTML = `<span class="rp-cpw"><span class="ck-v">✓ 이미지 복사</span><span class="ck-n">이미지 복사</span></span><span class="rp-gauge">${[...Array(n).keys()].map(i => `<i class="${c && c.done.has(i) ? 'on' : ''}"></i>`).join('')}</span>`;
  },
  // 열린 미리보기: 복사한 장의 버튼을 연한 색으로
  updPvCopy() {
    $$('.rp-pv[data-cpkey]').forEach(pv => {
      const c = this.cpState(pv.dataset.cpkey);
      $$('[data-pc]', pv).forEach(b => b.classList.toggle('is-done', !!(c && c.done.has(+b.dataset.pc))));
    });
  },
  async saveJpg(sid, P) {
    const cvs = await this.getPages(sid, P);
    if (cvs.length) await this.downloadAll(cvs, this.fileBase(Store.get('students', sid), P));
  },
  async copyOne(sid, P) {
    const cvs = await this.getPages(sid, P);
    if (!cvs.length) return;
    if (cvs.length === 1) { await this.copy(cvs[0]); return; }
    await this.copyAt(sid, P, cvs, this.cpNext(sid, P, cvs.length));
  },
  async preview(sid, P, given) {
    const cvs = given || await this.getPages(sid, P);
    if (!cvs.length) return;
    const s = Store.get('students', sid);
    const base = this.fileBase(s, P);
    Modal.open({
      title: `${s.name} ${RP_KIND[P.mode]}${P.mode === 'w' ? '' : ' (' + this.pLabel(P) + ')'} 미리보기 (${cvs.length}장)`, size: 'xl', autofocus: false,
      body: `<div class="rp-pv" data-cpkey="${esc(this.cpKey(sid, P))}">${cvs.map((cv, i) => `<div class="rp-pv-item">
        <img src="${cv.toDataURL('image/jpeg', 0.85)}" alt="${i + 1}쪽">
        <div class="rp-pv-bar"><span class="muted small">${i + 1} / ${cvs.length}</span><span class="grow"></span>
          <button type="button" class="btn sm" data-pc="${i}">이미지 복사</button><button type="button" class="btn sm" data-pj="${i}">JPG 저장</button></div></div>`).join('')}</div>`,
      onMount: (b) => {
        this.updPvCopy();
        b.addEventListener('click', (e) => {
          const c = e.target.closest('[data-pc]');
          if (c) { this.copyAt(sid, P, cvs, +c.dataset.pc); return; }
          const j = e.target.closest('[data-pj]');
          if (j) { const i = +j.dataset.pj; this.download(cvs[i], cvs.length > 1 ? `${base}_${i + 1}` : base).then(() => toast('JPG를 저장했습니다')); }
        });
      },
      buttons: [
        { text: '닫기' },
        { text: cvs.length > 1 ? `JPG ${cvs.length}장 모두 저장` : 'JPG 저장', cls: 'primary', primary: true, onClick: async () => { await this.downloadAll(cvs, base); return false; } },
      ],
    });
  },
};

/* Report 화면 스타일 */
(function () {
  const st = document.createElement('style');
  st.textContent = `
.rp-page { max-width: 1180px; }
.rp-grid { display: grid; grid-template-columns: 250px minmax(0, 1fr); gap: 14px; align-items: start; }
.rp-grid > .panel + .panel { margin-top: 0; }
.rp-list { padding: 10px 8px 14px; position: sticky; top: var(--rptop, 0px); max-height: calc(100vh - 150px - var(--rptop, 0px)); overflow-y: auto; }
/* 제목줄 ~ 탭 줄 고정 (-26px = #main 위 여백만큼 끌어올려 뒤 내용이 비치지 않게, 다른 화면 제목줄과 같은 방식) */
.rp-top { position: sticky; top: -26px; z-index: 20; margin-top: -26px; padding-top: 26px; background: var(--bg); display: flow-root; }
.rp-cnt { padding: 2px 8px 4px; }
.rp-grp { display: flex; align-items: center; font-size: 13px; font-weight: 700; color: var(--ink-soft); padding: 12px 8px 4px; }
.rp-st { display: flex; align-items: center; gap: 2px; width: 100%; text-align: left; border: 0; background: none; padding: 6px 8px; border-radius: 7px; cursor: pointer; }
.rp-st:hover { background: var(--accent-soft); }
.rp-st.on { background: var(--accent); color: #fff; }
.rp-st.on .tag { color: var(--on-accent-mute); }
.rp-st .mk { margin-left: auto; flex: none; width: 9px; height: 9px; border-radius: 50%; border: 1.5px solid var(--line-strong); }
.rp-st.done .mk { background: var(--ok); border-color: var(--ok); }
.rp-st.on .mk { border-color: #fff; }
.rp-area { margin-bottom: 12px; }
.rp-area > label { display: block; font-weight: 700; font-size: 14.5px; color: var(--ink); margin-bottom: 4px; }
.rp-acts { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 16px; }
/* 이미지 복사 게이지 (2장 이상): 장 수만큼 칸, 복사한 칸은 채움 · 다 복사하면 잠깐 가득 찬 모습 */
.rp-cp { position: relative; overflow: hidden; }
/* 두 글자(✓ 있는 것 · 없는 것)를 한 자리에 겹쳐 둠 → 버튼 폭은 ✓ 있는 쪽에 맞춰 고정, 보이는 글자는 늘 가운데 */
.rp-cpw { display: inline-grid; }
.rp-cpw > span { grid-area: 1 / 1; justify-self: center; }
.rp-cp .ck-v { visibility: hidden; }
.rp-cp.full .ck-v { visibility: visible; }
.rp-cp.full .ck-n { visibility: hidden; }
.rp-cp .rp-gauge { position: absolute; left: 8px; right: 8px; bottom: 3px; height: 4px; display: flex; gap: 3px; pointer-events: none; }
.rp-cp .rp-gauge i { flex: 1; border-radius: 2px; background: var(--line-strong); transition: background .2s; }
.rp-cp .rp-gauge i.on { background: var(--accent); }
.rp-cp.full { background: var(--accent-soft); border-color: var(--accent); }
.rp-pv [data-pc].is-done { background: color-mix(in srgb, var(--accent) 24%, #fff); border-color: var(--accent); color: var(--accent-ink); }
.rp-logo-pv { min-width: 60px; min-height: 36px; display: flex; align-items: center; }
.rp-logo-pv img { max-height: 60px; max-width: 220px; border: 1px solid var(--line); border-radius: 6px; padding: 3px; background: #fff; }
.rp-lbls { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; }
.rp-lbls input { width: 100%; }
.rp-cfg input[type=text] { width: 100%; }
.rp-cfg-h { font-weight: 800; font-size: 14px; color: var(--accent-ink); padding: 10px 0 4px; border-bottom: 1px solid var(--line); margin-bottom: 2px; }
.rp-cfg-h:first-child { padding-top: 0; }
.rp-pv { display: grid; grid-template-columns: repeat(auto-fill, minmax(380px, 1fr)); gap: 18px; }
.rp-pv-item img { display: block; width: 100%; border: 1px solid var(--line-strong); border-radius: 6px; box-shadow: 0 2px 8px rgba(30, 70, 105, .10); }
.rp-pv-bar { display: flex; align-items: center; gap: 6px; margin-top: 8px; }
.rp-pv-bar .grow { flex: 1; }
/* 상단 버튼: 월별 요약(켜면 진하게) · PDF 저장 (출석부와 같은 모양) */
.rp-sumbtn { min-width: 84px; }
.rp-sumbtn.on { background: var(--accent); border-color: var(--accent); color: #fff; }
.rp-reset { background: var(--danger-soft); border-color: #F0C6C8; color: var(--danger); }
.rp-reset:hover { background: #F9DADB; border-color: var(--danger); color: var(--danger); }
/* 저장 창 (현황표 PDF · 학생별 이미지 ZIP) */
.rp-sv { border: 0; margin: 0; padding: 0; min-width: 0; }
.rp-sv .rp-svn { margin-left: auto; font-size: 12.5px; font-variant-numeric: tabular-nums; }
.rp-svp { margin-top: 12px; font-size: 13px; color: var(--ink-soft); }
.rp-svp > div { height: 6px; margin-top: 5px; border-radius: 3px; background: var(--tint-strong); overflow: hidden; }
.rp-svp i { display: block; height: 100%; width: 0; background: var(--accent); }
/* 탭 · 주차 */
.rp-tabs { margin-bottom: 12px; }
.rp-weeks { display: flex; gap: 6px; flex-wrap: wrap; margin: -2px 0 14px; }
.rp-weeks button { display: inline-flex; flex-direction: column; align-items: center; min-width: 92px; padding: 6px 12px 5px; border: 1px solid var(--line-strong); border-radius: 10px; background: var(--surface); color: var(--ink); cursor: pointer; line-height: 1.25; }
.rp-weeks button b { font-size: 14px; }
.rp-weeks button small { font-size: 11.5px; color: var(--ink-mute); font-variant-numeric: tabular-nums; }
.rp-weeks button:hover { border-color: var(--accent); }
.rp-weeks button.on { background: var(--accent); border-color: var(--accent); color: #fff; }
.rp-weeks button.on small { color: var(--on-accent-mute); }
.rp-ed h2 .rp-kind { display: inline-block; font-size: 12px; font-weight: 700; padding: 1px 8px; border-radius: 10px; margin-right: 8px; vertical-align: 2px; background: #EAE6DD; color: #6E5530; }
.rp-ed.is-week h2 .rp-kind { background: #DCEFEC; color: #0F5C61; }
/* 월별 요약 */
.rp-sum-top { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; margin-bottom: 12px; }
.rp-chip { background: var(--surface); border: 1px solid var(--line); border-radius: 12px; padding: 10px 14px 12px; cursor: pointer; }
.rp-chip:hover { border-color: var(--accent); }
.rp-chip .t { display: block; font-size: 13px; font-weight: 700; color: var(--ink-soft); }
.rp-chip .t small { font-weight: 500; color: var(--ink-mute); margin-left: 3px; }
.rp-chip > b { display: block; font-size: 24px; font-weight: 800; color: var(--ink); line-height: 1.3; font-variant-numeric: tabular-nums; }
.rp-chip > b small { font-size: 14px; font-weight: 600; color: var(--ink-mute); }
.rp-chip .bar { display: block; height: 5px; border-radius: 3px; background: var(--tint-strong); margin-top: 6px; overflow: hidden; }
.rp-chip .bar i { display: block; height: 100%; background: var(--ok); border-radius: 3px; }
.rp-sum-sec .ab-sec-head { display: flex; align-items: center; }
.rp-sum-sec .ab-sec-head h2 { margin-bottom: 8px; }
.tbl.rp-sum th, .tbl.rp-sum td { text-align: center; }
.tbl.rp-sum th.nm, .tbl.rp-sum td.nm { text-align: left; width: 220px; }
.tbl.rp-sum th small { display: block; font-size: 11px; font-weight: 500; color: var(--ink-mute); }
.tbl.rp-sum th.mc { width: 110px; }
.tbl.rp-sum td[data-sc] { cursor: pointer; }
.tbl.rp-sum td[data-sc]:hover { background: var(--accent-soft); }
.rp-dot { display: inline-block; width: 12px; height: 12px; border-radius: 50%; border: 1.5px solid var(--line-strong); vertical-align: middle; }
.tbl.rp-sum td.yes .rp-dot { background: var(--ok); border-color: var(--ok); }
.tbl.rp-sum tfoot td { font-size: 12.5px; font-weight: 700; color: var(--ink-soft); background: var(--tint); }
.tbl.rp-sum th.qc { color: #6E5530; }
.rp-chip.is-q { border-color: #E2D3B6; background: #FBF8F2; }
/* Report 기간: 1달 · 3달 · 직접 지정 + 기간 안내 */
.rp-modes { align-items: stretch; }
.rp-modes > button { align-self: flex-start; }   /* 오른쪽 기간 안내가 3줄(3달)이 돼도 버튼 크기는 그대로 */
.rp-pinfo { display: flex; flex-direction: column; justify-content: center; gap: 1px; margin-left: 10px; padding-left: 14px; border-left: 2px solid var(--line); line-height: 1.3; }
.rp-pinfo b { font-size: 15px; color: var(--ink); }
.rp-pinfo span { font-size: 12px; color: var(--ink-mute); font-variant-numeric: tabular-nums; }
.rp-pinfo .rp-send { color: #8A6A35; font-weight: 700; }
/* 3달: 'N월 발송'은 아래 줄로 내리지 않고 기간 글자 오른쪽(두 줄 가운데)에 → 높이가 1달과 같음 */
.rp-pinfo { display: grid; grid-template-columns: auto auto; align-content: center; justify-content: start; row-gap: 1px; }
.rp-pinfo > b, .rp-pinfo > span:not(.rp-send) { grid-column: 1; }
.rp-pinfo .rp-send { grid-column: 2; grid-row: 1 / span 2; align-self: center; margin-left: 12px; }
.rp-qttl { cursor: default; }
/* 3달 제목(span): 1달 제목(button)처럼 가운데 정렬 + 양옆 구분선, 해를 넘는 분기(12~2월)도 한 줄로 */
.dnav > .rp-qttl { display: inline-flex; align-items: center; justify-content: center; white-space: nowrap; border-left: 1px solid var(--line); border-right: 1px solid var(--line); }
.dnav-m > .rp-qttl { width: auto; min-width: 138px; }
.rp-cnav { display: inline-flex; align-items: center; gap: 6px; }
.rp-cnav input { width: 148px; }
.rp-cnav span { color: var(--ink-mute); }
/* 영역 제목 + 그래프 체크 / 진척 그래프 */
.rp-area-h { display: flex; align-items: center; gap: 10px; margin-bottom: 4px; }
.rp-area-h > label:first-child { font-weight: 700; font-size: 14.5px; color: var(--ink); }
.rp-gchk { font-size: 13px; color: var(--ink-soft); display: inline-flex; align-items: center; gap: 4px; cursor: pointer; }
.rp-gchk.off { color: var(--ink-mute); cursor: default; }
.rp-gchk small { font-size: 11.5px; }
.rp-gbox { display: none; margin-bottom: 6px; }
.rp-area.g-on .rp-gbox { display: block; }
.rp-gr { background: #F7F4EE; border: 1px solid #ECE5D8; border-radius: 10px; padding: 10px 14px 9px; margin-bottom: 6px; }
.rp-gr-h { display: flex; align-items: baseline; gap: 8px; margin-bottom: 7px; }
.rp-gr-h b { font-size: 14px; color: #27303C; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rp-gr-p { font-size: 18px; font-weight: 800; color: #16263D; font-variant-numeric: tabular-nums; }
.rp-gr-bar { display: flex; gap: 2px; height: 16px; border-radius: 4px; overflow: hidden; }
.rp-gr-bar.dense { gap: 0; }
.rp-gr-bar i { flex: 1; min-width: 0; }
.rp-gr-bar i.prev { background: #9AA8BB; }
.rp-gr-bar i.now { background: #B08A4E; }
.rp-gr-bar i.part { background: #E7D5B1; }
.rp-gr-bar i.rest { background: #E4DED2; }
.rp-gr-s { display: flex; flex-wrap: wrap; gap: 2px 14px; margin-top: 6px; font-size: 12.5px; color: var(--ink-soft); }
.rp-gr-s .nw { font-weight: 700; color: #8A6A35; }
`;
  document.head.appendChild(st);
})();
