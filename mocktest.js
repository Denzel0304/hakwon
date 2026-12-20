/* =========================================================
   mocktest.js — 변형 문제 › 변형문제 탭 › 모의 시험 (학교 기출과 비슷한 모의 시험지 조합)
   · 문항은 Banks(banks.js)가 모은 것 (은행 + 삽입·순서, 이 PC). 은행 파일은 고치지 않고 유형·원문/변형 표시만 보고 조합한다
     모의고사 회차와 교과서 과(2026-12-05 추가, 지문 = 본문)를 한 범위에 섞어 고를 수 있음 — 규칙은 같음
   · 학교 틀 (동기화 저장, meta): id 'MXT_'+학교·학년(예: '주성고 고2'), { kind:'mxtpl', school, counts:{ 유형: 문항 수 }, updatedAt }
       틀이 없는 학교·학년은 기본 틀(22문항)로 시작 → 숫자를 고치고 "이 학교·학년 틀로 저장" (있으면 덮어씀)
       출제 기록도 학교·학년별
   · 출제 기록 (동기화 저장, meta): id MXH_…, { kind:'mxhist', school, title, at, keys:[문항 키 — 인쇄 순서], ratio, total }
       "이 세트 기록" 을 누를 때만 남김. 다음에 같은 학교로 뽑을 때 기록된 문항은 빼고 고름 (모자라면 다시 씀)
       기록한 세트는 "다시 인쇄"로 똑같이 다시 뽑을 수 있음
   · 한 지문 두 번 쓰기 규칙 (답이 새지 않게 — 문항 수를 맞추는 것보다 우선)
       A 글자형 (어법·어법 선택·어휘·어휘 선택·빈칸·무관·순서·삽입): 원문 글이 보이면 답이 드러남 → 그 지문에서 한 번만
       B 대의형 (요지·주제·제목·주장·함축·요약) / C 세부형 (일치·불일치): 같은 묶음끼리는 서로 답을 알려 줌
       → 한 지문을 두 번 쓸 수 있는 건 B 하나 + C 하나뿐. 원문과 변형(약·중·강)은 같은 지문으로 본다
       지문이 모자라면 틀의 문항 수를 다 못 채움 → 남은 칸은 규칙 안에서 다른 유형으로 채우고 배정 결과에 '조정'으로 보여 줌
   · 변형 비율 0 / 30 / 50% : 시험 문항 중 변형 지문(약·중·강) 문항의 비율 (변형이 있는 유형만)
   · 고르는 순서: 기록 안 된 문항 → 같은 자리(slot) 겹치지 않게 → 빈칸은 핵심형 먼저 → 정답 번호 ①~⑤ 고르게. 같은 선택 → 늘 같은 결과 ("다시 뽑기"로 바꿈)
   · 종이·인쇄는 Banks 것을 그대로 씀 (유형 순서 = 모의고사 번호 순서, 같은 지문 두 문항은 붙지 않게)
   · 서술형 (2026-12-05, essaytest.js): 틀에 서술형 유형별 문항 수 ecounts · 서술형 총점 epts · 영작 어려운 버전 ehard 를 함께 저장
       뽑기 = 서술형이 먼저 지문을 잡음 (한 지문 = 시험지 전체에서 한 문항) → 객관식은 남은 지문으로 (위 규칙 그대로)
       기록에 서술형 키 ekeys · 재료 esrc(문장 id · 은행 문항 키, 다음 뽑기 때 피함) · escores 도 남김
       인쇄 한 부 = 객관식 문제 → 서술형 문제 (+빈 면) → 객관식 해설 → 서술형 정답·채점 기준 (+빈 면)
       틀이 없을 때 기본 = 객관식 22문항 80점 + 서술형 4문항 20점. 예전에 저장한 틀(서술형 칸 없음)은 서술형 0으로 그대로
   ========================================================= */
const MockTest = {
  FAM: { grammar: 'A', gbox: 'A', vocab: 'A', vbox: 'A', blank: 'A', irrelevant: 'A', order: 'A', insert: 'A',
         gist: 'B', topic: 'B', title: 'B', claim: 'B', implication: 'B', summary: 'B', match: 'C', mismatch: 'C' },
  VAR_TYPES: new Set(['grammar', 'gbox', 'vocab', 'vbox', 'blank', 'irrelevant']),
  DEFAULT: { gist: 1, topic: 1, title: 2, implication: 2, mismatch: 2, grammar: 2, vocab: 2, blank: 4, irrelevant: 1, order: 2, insert: 1, summary: 2 },   // 기본 틀 22문항 (처음 분석한 주성고 기출 기준)
  RATIOS: [0, 0.3, 0.5],
  // 배점: 평균 ± 0.6점 범위를 0.1점 계단으로 고르게 (합 = 총점). 줄 세우는 순서만 쉬움 < 보통 < 어려움, 변형(약·중·강)·핵심 빈칸은 조금 더 + 무작위
  PT_SPREAD: 0.6, PT_DEF: 100,
  TIER: { match: -0.35, mismatch: -0.35, claim: -0.35, gist: -0.35, topic: -0.35, title: -0.35,
          vocab: 0, vbox: 0, gbox: 0, irrelevant: 0, implication: 0,
          grammar: 0.3, blank: 0.3, order: 0.3, insert: 0.3, summary: 0.3 },
  VAR_ADD: { v1: 0.1, v2: 0.15, v3: 0.2 },
  pts: 100,               // 지금 화면의 총점 (0이면 배점 없음)
  PT_DEF_NEW: 80,         // 틀이 없을 때 객관식 총점 (서술형 20점과 합쳐 100)
  ecounts: null,          // 서술형 유형별 문항 수 (EssayTest.TYPES)
  epts: 20,               // 서술형 총점 (0이면 배점 없음)
  ehard: false,           // 영작 어려운 버전

  examId: '',
  school: '',             // 틀·기록에 쓰는 학교·학년 (예: '주성고 고2')
  sel: new Set(),         // 범위 (교재id|번호)
  counts: null,           // 지금 화면의 틀 (저장 전)
  ratio: 0.3,
  skipUsed: true,
  seed: 1 + Math.floor(Math.random() * 2147483646),   // 2026-12-20: 앱을 켤 때마다 다른 시험지 (예전엔 1로 고정)
  fixed: null,            // 다시 인쇄 중인 기록 세트 { id, keys } — 있으면 새로 뽑지 않음
  _tok: 0,
  _last: null,            // 마지막 배정 결과

  /* ---------- 학교 틀 · 기록 (동기화) ---------- */
  tplId(school) { return 'MXT_' + school; },
  keyOf(e) { return `${schoolShort(e.school)} ${gradeLabel(e.grade)}`; },     // 학교·학년
  tplOf(school) { const r = school && Store.get('meta', this.tplId(school)); return r && r.kind === 'mxtpl' ? r : null; },
  schools() {
    const set = new Set();
    Store.where('meta', r => r.kind === 'mxtpl' || r.kind === 'mxhist').forEach(r => r.school && set.add(r.school));
    Banks.examListBk().forEach(e => set.add(this.keyOf(e)));
    return [...set].filter(Boolean).sort(ko);
  },
  hist(school) { return Store.where('meta', r => r.kind === 'mxhist' && r.school === school).sort((a, b) => String(b.at).localeCompare(String(a.at))); },
  total(c) { return Object.values(c || {}).reduce((n, v) => n + (+v || 0), 0); },
  loadCounts() {
    const t = this.tplOf(this.school);
    this.counts = Object.assign({}, t ? t.counts : this.DEFAULT);
    this.pts = t ? (t.pts != null ? +t.pts : this.PT_DEF) : this.PT_DEF_NEW;
    this.ecounts = Object.assign({}, t ? (t.ecounts || {}) : EssayTest.DEFAULT);
    this.epts = t ? (t.epts != null ? +t.epts : 0) : EssayTest.PT_DEF;
    this.ehard = t ? !!t.ehard : false;
  },

  /* ---------- 배점 ---------- */
  // items(인쇄 순서) → { scores:[점수] | null, err } — 계단식 (사용자 2026-12-03)
  //   평균(총점 ÷ 문항 수) ± PT_SPREAD 범위를 0.1점 단위로 고르게 나눈 계단을 만들고,
  //   쉬운 문항부터 줄 세워 (유형 난이도 + 변형 가산 + 핵심 빈칸 + 무작위) 낮은 칸부터 차례로 준다 → 한 점수에 몰리지 않음
  //   반올림으로 남는 0.1점은 가운데 문항부터 고쳐 합을 총점에 정확히 맞춘다
  scoreItems(items, total, seed) {
    const n = items.length, T = Math.round((+total || 0) * 10);
    if (!n || T <= 0) return { scores: null, err: '' };
    const m = T / n;                                                  // 평균 (0.1점 단위)
    const sp = Math.min(this.PT_SPREAD * 10, Math.max(0, m - 1));     // 최저가 0.1점 아래로 내려가지 않게
    const steps = items.map((_, i) => Math.round(n === 1 ? m : m - sp + (2 * sp) * i / (n - 1)));
    const rnd = Inserts.rng(seed * 31 + 7);
    const key = items.map(x => (this.TIER[x.type] || 0) + (this.VAR_ADD[x.v] || 0)
      + (x.type === 'blank' && x.it && x.it.level === 'core' ? 0.1 : 0) + (rnd() - 0.5) * 0.5);
    const rank = items.map((_, i) => i).sort((a, b) => key[a] - key[b]);   // 쉬운 문항 → 어려운 문항
    const byRank = steps.slice();
    let diff = T - byRank.reduce((a, v) => a + v, 0);
    const mid = (n - 1) / 2;
    const near = byRank.map((_, i) => i).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid) || a - b);
    for (let k = 0; diff !== 0 && k < n * 20; k++) {
      const j = near[k % n];
      if (diff < 0 && byRank[j] <= 1) continue;
      byRank[j] += diff > 0 ? 1 : -1; diff += diff > 0 ? -1 : 1;
    }
    const s = new Array(n);
    rank.forEach((idx, r) => { s[idx] = byRank[r]; });
    return { scores: s.map(v => v / 10), err: '' };
  },

  /* =========================================================
     조합
     ========================================================= */
  // 범위 안의 문항 → 지문별로
  passages() {
    const dm = Banks.dataMats(), mi = new Map(dm.map((d, i) => [d.m.id, i]));
    const by = new Map();
    dm.forEach(({ m, its }) => its.forEach(x => {
      if (!this.sel.has(x.gk)) return;
      if (!by.has(x.gk)) by.set(x.gk, { gk: x.gk, m, num: x.num, mi: mi.get(m.id), items: [] });
      by.get(x.gk).items.push(x);
    }));
    return [...by.values()].sort((a, b) => a.mi - b.mi || Banks.numKey(a.num) - Banks.numKey(b.num));
  },
  // 이 범위로 낼 수 있는 최대: 지문마다 1 + (대의형과 일치·불일치를 둘 다 가진 지문은 1 더). 유형별 최대 = 그 유형을 가진 지문 수
  capInfo() {
    const ps = this.passages(), per = {};
    Banks.TYPES.forEach(([t]) => { per[t] = ps.filter(p => p.items.some(x => x.type === t)).length; });
    const dbl = ps.filter(p => p.items.some(x => this.FAM[x.type] === 'B') && p.items.some(x => this.FAM[x.type] === 'C')).length;
    return { n: ps.length, dbl, max: ps.length + dbl, per };
  },
  capHtml() {
    if (!this.sel.size) return '';
    const c = this.capInfo();
    const et = EssayTest.total(this.ecounts);
    return `지문 ${c.n}개 · 두 번 쓸 수 있는 지문 ${c.dbl}개 → 이 범위로 낼 수 있는 최대 <b>${c.max}문항</b>`
      + (et ? ` <span class="small soft">(서술형 ${et}문항이 지문 ${et}개를 먼저 써서, 객관식은 그만큼 줄어요)</span>` : '')
      + (c.dbl ? ` <span class="small soft">(두 번 쓰는 지문은 대의형 + 일치·불일치 짝일 때만이라, 어법·빈칸 같은 글자형을 넣을수록 실제로는 줄어요)</span>` : '');
  },
  warnHtml(c) {
    if (!c) return '';
    const tot = this.total(this.counts) + EssayTest.total(this.ecounts);
    const over = Banks.TYPES.filter(([t]) => (+this.counts[t] || 0) > c.per[t]).map(([, nm]) => nm);
    const out = [];
    if (tot > c.max) out.push(`최대 ${c.max}문항이라 객관식+서술형 ${tot}문항은 다 못 채워요.`);
    if (over.length) out.push(`${over.join('·')}은(는) 범위에 있는 지문보다 많아요.`);
    return out.join(' ');
  },
  // 범위·틀 숫자가 바뀌면 최대 표시만 고침 (입력 칸은 다시 그리지 않음)
  updateCap(b) {
    const c = this.sel.size ? this.capInfo() : null;
    const cap = $('[data-mxcap]', b); if (cap) cap.innerHTML = this.capHtml();
    $$('[data-mxc]', b).forEach(inp => {
      const t = inp.dataset.mxc, mx = $(`[data-mxmax="${t}"]`, b), over = !!c && (+this.counts[t] || 0) > c.per[t];
      inp.classList.toggle('mx-over', over);
      if (mx) { mx.textContent = c ? `최대 ${c.per[t]}` : ''; mx.classList.toggle('mx-over', over); }
    });
    const w = $('[data-mxwarn]', b); if (w) w.textContent = this.warnHtml(c);
    const es = $('[data-mxestat]', b); if (es) es.innerHTML = EssayTest.rangeStatHtml(this);
  },

  build() {
    const rnd = Inserts.rng(this.seed * 13 + 5);
    // 서술형 먼저: 서술형이 잡은 지문은 객관식에서 뺌 (한 지문 = 시험지 전체에서 한 문항)
    const all = this.passages();
    const es = EssayTest.pick(this, all);
    const ps = all.filter(p => !es.occ.has(p.gk));
    const used = new Set();
    if (this.skipUsed && this.school) this.hist(this.school).forEach(h => (h.keys || []).forEach(k => used.add(k)));
    ps.forEach(p => { p.types = new Set(p.items.map(x => x.type)); p.got = []; p.r = rnd(); });
    const target = {};
    Banks.TYPES.forEach(([t]) => { const n = +this.counts[t] || 0; if (n > 0) target[t] = n; });
    const fam = (t) => this.FAM[t] || 'A';
    const canAdd = (p, t) => {
      if (!p.types.has(t)) return false;
      if (!p.got.length) return true;
      if (p.got.length > 1) return false;
      const a = fam(p.got[0]), b = fam(t);
      return a !== 'A' && b !== 'A' && a !== b;          // 두 번째는 대의형 + 세부형 짝만
    };
    const assign = [];                                    // [{ p, t }]
    const put = (p, t) => { p.got.push(t); assign.push({ p, t }); };
    // 1) 틀의 칸을 아직 안 쓴 지문에 (쓸 수 있는 유형이 적은 지문부터)
    //    지문이 넉넉하면: 가진 지문이 적은 유형부터 (드문 유형이 지문을 먼저 잡게)
    //    지문이 모자라면: 유형을 틀의 비율대로 번갈아 (한 유형만 빠지거나 쏠리지 않게)
    const slots = [];
    Object.entries(target).forEach(([t, n]) => { for (let i = 0; i < n; i++) slots.push({ t, pos: (i + 0.5) / n }); });
    const avail = (t) => ps.filter(p => p.types.has(t)).length;
    if (ps.length >= slots.length) slots.sort((a, b) => avail(a.t) - avail(b.t) || Banks.tIdx(a.t) - Banks.tIdx(b.t) || a.pos - b.pos);
    else slots.sort((a, b) => a.pos - b.pos || avail(a.t) - avail(b.t) || Banks.tIdx(a.t) - Banks.tIdx(b.t));
    const left = [];
    slots.forEach(({ t }) => {
      const c = ps.filter(p => !p.got.length && p.types.has(t)).sort((a, b) => a.types.size - b.types.size || a.r - b.r);
      if (c.length) put(c[0], t); else left.push(t);
    });
    // 2) 못 채운 대의형·세부형 칸은 짝(대의 + 세부)으로 두 번째 쓰기 — 단, 안 쓴 지문이 남아 있으면 두 번 쓰지 않음
    //    (지문이 넉넉하면 틀보다 '같은 지문 두 번 안 쓰기'가 먼저, 사용자 2026-11-28 → 3)에서 안 쓴 지문의 다른 유형으로)
    const left2 = [];
    const freshLeft = () => ps.some(p => !p.got.length && p.types.size);
    left.forEach(t => {
      const c = fam(t) === 'A' || freshLeft() ? [] : ps.filter(p => p.got.length === 1 && canAdd(p, t)).sort((a, b) => a.r - b.r);
      if (c.length) put(c[0], t); else left2.push(t);
    });
    // 3) 그래도 남은 칸은 규칙 안에서 다른 유형으로: 안 쓴 지문 먼저 → 아직 시험지에 없는 유형 먼저 → 없으면 덜 채워진 유형
    const have = (t) => assign.filter(a => a.t === t).length;
    const lex = (u, v) => { for (let i = 0; i < u.length; i++) if (u[i] !== v[i]) return u[i] - v[i]; return 0; };
    for (let k = 0; k < left2.length; k++) {
      let best = null;
      ps.forEach(p => p.types.forEach(t => {
        if (!canAdd(p, t)) return;
        const inTpl = target[t] ? 0 : 1, fresh = p.got.length ? 1 : 0;
        const sc = [fresh, have(t) ? 1 : 0, have(t) / (target[t] || 1), inTpl, p.r];
        if (!best || lex(sc, best.sc) < 0) best = { p, t, sc };
      }));
      if (!best) break;
      put(best.p, best.t);
    }
    // 4) 문항 고르기: 변형 비율 → 기록 안 된 것 → slot 겹치지 않게 → 핵심 빈칸 → 정답 번호 고르게
    const varOK = assign.filter(a => this.VAR_TYPES.has(a.t) && a.p.items.some(x => x.type === a.t && x.v !== 'orig'));
    const nv = Math.min(varOK.length, Math.round(this.ratio * assign.length));
    const vset = new Set(varOK.map(a => ({ a, r: rnd() })).sort((x, y) => x.r - y.r).slice(0, nv).map(z => z.a));
    const ansCnt = [0, 0, 0, 0, 0], slotsUsed = new Set();
    let reused = 0;
    const order = assign.slice().sort((a, b) => Banks.tIdx(a.t) - Banks.tIdx(b.t) || a.p.mi - b.p.mi || Banks.numKey(a.p.num) - Banks.numKey(b.p.num));
    const picked = [];
    order.forEach(a => {
      const wantVar = vset.has(a);
      let c = a.p.items.filter(x => x.type === a.t && (wantVar ? x.v !== 'orig' : x.v === 'orig'));
      if (!c.length) c = a.p.items.filter(x => x.type === a.t);
      const fresh = c.filter(x => !used.has(x.key));
      if (fresh.length) c = fresh; else reused++;
      const slot = (x) => x.kind === 'bank' ? (x.it.slot || x.it.id) : x.key;
      const sc = (x) => [slotsUsed.has(slot(x)) ? 1 : 0, (a.t === 'blank' && x.it && x.it.level !== 'core') ? 1 : 0, ansCnt[Banks.answerOf(x) - 1] || 0, rnd()];
      const scored = c.map(x => ({ x, s: sc(x) })).sort((u, v) => lex(u.s, v.s));
      const x = scored[0].x;
      slotsUsed.add(slot(x)); ansCnt[Banks.answerOf(x) - 1]++;
      picked.push(x);
    });
    // 두 번 쓴 지문: 대의형 정답 낱말이 일치·불일치 진술문과 많이 겹치면(50% 이상) 덜 겹치는 버전 짝으로 바꿈 (힌트 막기)
    let overlapLeft = 0;
    ps.filter(p => p.got.length === 2).forEach(p => {
      const idx = picked.map((x, i) => x.gk === p.gk ? i : -1).filter(i => i >= 0);
      if (idx.length !== 2) return;
      const [bi, ci] = this.FAM[picked[idx[0]].type] === 'B' ? idx : [idx[1], idx[0]];
      const cand = (x) => { const c = p.items.filter(y => y.type === x.type && y.v === x.v); const f = c.filter(y => !used.has(y.key)); return f.length ? f : c; };
      let best = null;
      cand(picked[bi]).forEach(xb => cand(picked[ci]).forEach(xc => {
        const ov = this.overlap(xb, xc), sc = [ov >= 0.5 ? 1 : 0, (xb === picked[bi] ? 0 : 1) + (xc === picked[ci] ? 0 : 1), ov];
        if (!best || lex(sc, best.sc) < 0) best = { xb, xc, sc, ov };
      }));
      if (!best) return;
      picked[bi] = best.xb; picked[ci] = best.xc;
      if (best.ov >= 0.5) overlapLeft++;
    });
    ansCnt.fill(0); picked.forEach(x => { ansCnt[Banks.answerOf(x) - 1]++; });
    // 같은 지문 두 문항이 붙지 않게 (같은 유형 안에서 자리 바꿈)
    for (let i = 1; i < picked.length; i++) {
      if (picked[i].gk !== picked[i - 1].gk) continue;
      const j = picked.findIndex((y, k) => k > i && y.type === picked[i].type && y.gk !== picked[i - 1].gk && (k + 1 >= picked.length || picked[k + 1].gk !== picked[i].gk));
      if (j > 0) [picked[i], picked[j]] = [picked[j], picked[i]];
    }
    const got = {};
    picked.forEach(x => { got[x.type] = (got[x.type] || 0) + 1; });
    const doubles = ps.filter(p => p.got.length > 1).map(p => `${Banks.gShort(p.m)} ${Banks.numLabel(p.m, p.num)} (${p.got.map(t => Banks.tName(t)).join(' + ')})`);
    const sr = this.scoreItems(picked, this.pts, this.seed);
    this._last = { items: picked, target, got, doubles, nPass: ps.length, short: this.total(target) - picked.length, reused, nVar: picked.filter(x => x.v !== 'orig').length, ansCnt, overlapLeft,
                   scores: sr.scores, ptErr: sr.err, ptTotal: this.pts,
                   essays: es.items, erep: es.rep, escores: EssayTest.scores(es.items, this.epts), eptTotal: this.epts, ehard: this.ehard };
    return this._last;
  },
  // 대의형 정답(요약은 두 낱말)의 내용어 중 일치·불일치 진술문 하나에 들어 있는 비율의 최대값
  STOP: new Set('the a an of to in and or is are be was were that this it its for on with as by from at not no can than their they them his her he she you your we our what which who how why when do does did more most into about should may might will would has have had also only just very'.split(' ')),
  words(s) { return new Set((String(s).toLowerCase().match(/[a-z]+/g) || []).filter(w => w.length > 3 && !this.STOP.has(w))); },
  overlap(xb, xc) {
    if (xb.kind !== 'bank' || xc.kind !== 'bank') return 0;
    const a = xb.it.options && xb.it.options[xb.it.answer - 1];
    const aw = this.words(Array.isArray(a) ? a.join(' ') : a || '');
    if (!aw.size) return 0;
    let best = 0;
    (xc.it.options || []).forEach(o => { const ow = this.words(o); let n = 0; aw.forEach(w => { if (ow.has(w)) n++; }); best = Math.max(best, n / aw.size); });
    return best;
  },
  // 기록 세트 다시 인쇄: 키 순서 그대로
  fromHist(h) {
    const all = new Map();
    Banks.dataMats().forEach(d => d.its.forEach(x => all.set(x.key, x)));
    const items = (h.keys || []).map(k => all.get(k)).filter(Boolean);
    const got = {};
    items.forEach(x => { got[x.type] = (got[x.type] || 0) + 1; });
    // 배점: 기록에 남긴 점수를 그대로 (예전 기록은 배점이 없어 지금 총점으로 새로 나눔)
    let scores = null, ptErr = '', ptTotal = h.pts != null ? +h.pts : this.pts;
    if (Array.isArray(h.scores) && h.scores.length === (h.keys || []).length) {
      const sm = new Map((h.keys || []).map((k, i) => [k, h.scores[i]]));
      scores = items.map(x => sm.get(x.key));
      if (items.length !== (h.keys || []).length) ptTotal = Math.round(scores.reduce((a, v) => a + v, 0) * 10) / 10;
    } else if (h.pts == null) { const sr = this.scoreItems(items, this.pts, 1); scores = sr.scores; ptErr = sr.err; }
    // 서술형: 기록한 키로 다시 조립 (점수는 기록 그대로, 빠진 문항이 있으면 지금 총점으로 다시 나눔)
    const essays = EssayTest.fromKeys(h.ekeys || [], !!h.ehard);
    let escores = null, eptTotal = h.epts != null ? +h.epts : 0;
    if (Array.isArray(h.escores) && h.escores.length === essays.length && essays.length === (h.ekeys || []).length) escores = h.escores.slice();
    else escores = EssayTest.scores(essays, eptTotal);
    this._last = { items, target: {}, got, doubles: [], nPass: 0, short: 0, reused: 0, missing: (h.keys || []).length - items.length, nVar: items.filter(x => x.v !== 'orig').length, fixed: true,
                   scores, ptErr, ptTotal, essays, escores, eptTotal, ehard: !!h.ehard, emissing: (h.ekeys || []).length - essays.length };
    return this._last;
  },

  /* =========================================================
     창
     ========================================================= */
  open() {
    const dm = Banks.dataMats();
    if (!dm.length) { toast('모의 시험에 쓸 변형문제가 없습니다. 먼저 파일을 올리세요.'); return; }
    const K = Prints.kit;
    Banks.loadSet(); K.ensureAssets(); Banks.ensureCss(); EssayTest.ensureCss();
    if (this.examId && !Store.get('exams', this.examId)) this.examId = '';
    const live = new Set(); dm.forEach(d => d.its.forEach(x => live.add(x.gk)));
    [...this.sel].forEach(k => { if (!live.has(k)) this.sel.delete(k); });
    if (!this.counts) this.loadCounts();
    this.fixed = null;
    const body = `<div class="pr-wrap wx-pw">
      <aside class="panel pr-side wx-pside">
        <div class="pr-sec"><button type="button" class="btn sm mx-help" data-mxa="help" title="모의 시험·서술형 사용 안내">? 사용 안내</button></div>
        <div class="pr-sec"><h2>시험 범위</h2>
          <div style="margin-bottom:6px" data-mxexamw>${Banks.examSelHtml(this.examId, Banks.examListBk()).replace('data-bkexam', 'data-mxexam')}</div>
          <div class="wx-psbtn"><button type="button" class="btn sm" data-mxa="all">전체 선택</button><button type="button" class="btn sm" data-mxa="none">선택 해제</button></div>
          <div class="wx-pslist" data-mxsel>${this.selHtml()}</div>
          <p class="pr-hint mx-cap" data-mxcap>${this.capHtml()}</p></div>
        <div class="pr-sec"><h2>학교 틀</h2>
          <label class="pr-fld"><span>학교·학년</span><select data-mxschool>${this.schoolOpts()}</select></label>
          <div class="mx-new"><input type="text" data-mxname placeholder="틀 이름 직접 입력 (예: 주성고2)" maxlength="30" autocomplete="off" aria-label="틀 이름 직접 입력"><button type="button" class="btn sm" data-mxa="tplnew">이 이름으로 저장</button></div>
          <div data-mxtpl>${this.tplHtml()}</div></div>
        <div class="pr-sec"><h2>변형 비율</h2>
          <div class="pr-nm-mode" role="radiogroup" aria-label="변형 비율">${this.RATIOS.map(r => `<label class="chk"><input type="radio" name="mx-ratio" value="${r}" ${this.ratio === r ? 'checked' : ''}>${Math.round(r * 100)}%</label>`).join('')}</div>
          <p class="pr-hint">시험 문항 중 변형 지문(약·중·강) 문항의 비율이에요. 높을수록 원문을 외운 것만으로는 풀기 어려워요.</p></div>
        <div class="pr-sec"><h2>출제 기록</h2>
          <label class="chk pr-chk"><input type="checkbox" data-mxskip ${this.skipUsed ? 'checked' : ''}>이 학교에 낸 문항은 빼고 고르기</label>
          <div data-mxhist>${this.histHtml()}</div></div>
        <div class="pr-sec"><h2>뽑기</h2>
          <div class="wx-psbtn"><button type="button" class="btn sm" data-mxa="shuffle">다시 뽑기</button><button type="button" class="btn sm primary" data-mxa="save">이 세트 기록</button></div>
          <div class="mx-rep" data-mxrep></div></div>
        <div class="pr-sec"><h2>글자</h2>
          <label class="pr-fld"><span>학원명</span><input type="text" data-mp-ac value="${esc(K.academy())}" placeholder="학원명을 입력하세요" maxlength="40" autocomplete="off"></label>
          <label class="pr-fld"><span>날짜 (선택)</span>
            <div class="pr-inline"><input type="date" data-mp-date value="${esc(Banks.pr.date)}" aria-label="날짜"><button type="button" class="btn sm" data-mxa="date-clear">지우기</button></div></label>
          <p class="pr-hint">이름 칸은 늘 빈 줄로 나와요.</p></div>
        <div class="pr-sec"><h2>출력</h2>
          <label class="chk pr-chk"><input type="checkbox" data-mp-duplex ${Banks.set.duplex ? 'checked' : ''}>양면 프린터 사용</label>
          <div class="pr-print" style="margin-top:10px">
            <button type="button" class="btn primary" data-mxa="print">인쇄 / PDF</button>
          </div>
          <div class="pr-note"><b>부수</b>는 인쇄창에서 정하세요. 인쇄창에서 배율은 <b>기본값(100%)</b>으로 두세요. 양면 프린터를 사용할 땐 인쇄창의 <b>양면 인쇄</b>도 켜져 있어야 해요.</div></div>
      </aside>
      <section class="wx-pview"><p class="pr-hint bk-psum" data-mxsum></p><div data-mxpv></div></section>
    </div>`;
    Modal.open({
      title: '모의 시험', size: 'xl wx-pmodal', body, autofocus: false,
      onMount: (b, md) => {
        const upd = debounce(() => this.prevBuild(b, md), 250);
        const syncIndet = () => $$('[data-indet]', b).forEach(x => { x.indeterminate = true; });
        const refreshSel = () => { const box = $('[data-mxsel]', b), top = box.scrollTop; box.innerHTML = this.selHtml(); box.scrollTop = top; syncIndet(); this.updateCap(b); this.fixed = null; upd(); };
        const refreshSchool = () => {
          $('[data-mxschool]', b).innerHTML = this.schoolOpts();
          $('[data-mxtpl]', b).innerHTML = this.tplHtml();
          $('[data-mxhist]', b).innerHTML = this.histHtml();
          this.fixed = null; upd();
        };
        syncIndet();
        b.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' && e.target.matches('[data-mxname]') && !e.isComposing) { e.preventDefault(); this.newTpl(b).then(ok => { if (ok) refreshSchool(); }); }
        });
        b.addEventListener('click', (e) => {
          const chip = e.target.closest('[data-mxg]');
          if (chip) { const k = chip.dataset.mxg; if (this.sel.has(k)) this.sel.delete(k); else this.sel.add(k); refreshSel(); return; }
          const hb = e.target.closest('[data-mxh]');
          if (hb) { this.histAction(hb.dataset.mxh, hb.dataset.id, b, upd); return; }
          const bt = e.target.closest('[data-mxa]') || e.target.closest('[data-bka="bp-nm-clear"]');
          if (!bt) return;
          const a = bt.dataset.mxa || 'nm-clear';
          if (a === 'all') { Banks.dataMats().forEach(d => d.its.forEach(x => this.sel.add(x.gk))); refreshSel(); }
          else if (a === 'none') { this.sel.clear(); refreshSel(); }
          else if (a === 'shuffle') { this.fixed = null; this.seed = (this.seed * 7919 + 104729) % 2147483647 || 1; upd(); }
          else if (a === 'tplsave') this.saveTpl(b);
          else if (a === 'tplnew') this.newTpl(b).then(ok => { if (ok) refreshSchool(); });
          else if (a === 'tpldel') this.delTpl().then(ok => { if (ok) refreshSchool(); });
          else if (a === 'tplreset') { this.loadCounts(); $('[data-mxtpl]', b).innerHTML = this.tplHtml(); this.fixed = null; upd(); }
          else if (a === 'save') this.saveSet(b);
          else if (a === 'date-clear') { Banks.pr.date = ''; $('[data-mp-date]', b).value = ''; upd(); }
          else if (a === 'print') this.doPrint(b);
          else if (a === 'help') EssayTest.help();
        });
        b.addEventListener('input', (e) => {
          const t = e.target;
          if (t.matches('[data-mxc]')) { const v = Math.max(0, Math.min(20, parseInt(t.value, 10) || 0)); this.counts[t.dataset.mxc] = v; $('[data-mxtot]', b).textContent = this.total(this.counts); this.updateCap(b); this.fixed = null; upd(); }
          else if (t.matches('[data-mxpts]')) { this.pts = Math.max(0, Math.min(200, Math.round((parseFloat(t.value) || 0) * 10) / 10)); this.fixed = null; upd(); }
          else if (t.matches('[data-mxe]')) { this.ecounts[t.dataset.mxe] = Math.max(0, Math.min(10, parseInt(t.value, 10) || 0)); const et = $('[data-mxetot]', b); if (et) et.textContent = EssayTest.total(this.ecounts); this.updateCap(b); this.fixed = null; upd(); }
          else if (t.matches('[data-mxepts]')) { this.epts = Math.max(0, Math.min(100, parseInt(t.value, 10) || 0)); this.fixed = null; upd(); }
          else if (t.matches('[data-mp-ac]')) { K.setAcademy(t.value); upd(); }
          else if (t.matches('[data-mp-date]')) { Banks.pr.date = isYmd(t.value) ? t.value : ''; upd(); }
        });
        b.addEventListener('change', (e) => {
          const t = e.target;
          if (t.matches('[data-mxexam]')) {
            this.examId = t.value;
            const ex = t.value ? Store.get('exams', t.value) : null;
            if (ex) {
              this.sel = Banks.examGks(ex, Banks.dataMats());
              if (!this.sel.size) toast('이 시험 범위에 올린 변형문제가 없어요.');
              this.school = this.keyOf(ex); this.loadCounts();
              refreshSchool();
            }
            refreshSel();
          } else if (t.matches('[data-mxsm]')) {
            const d = Banks.dataMats().find(y => y.m.id === t.dataset.mxsm);
            if (d) d.its.forEach(x => { if (t.checked) this.sel.add(x.gk); else this.sel.delete(x.gk); });
            refreshSel();
          } else if (t.matches('[data-mxschool]')) { this.school = t.value; this.loadCounts(); refreshSchool(); }
          else if (t.matches('[name="mx-ratio"]')) { this.ratio = +t.value; this.fixed = null; upd(); }
          else if (t.matches('[data-mxskip]')) { this.skipUsed = t.checked; this.fixed = null; upd(); }
          else if (t.matches('[data-mxehard]')) { this.ehard = t.checked; this.fixed = null; upd(); }
          else if (t.matches('[data-mp-duplex]')) { Banks.set.duplex = t.checked; Banks.saveSet(); upd(); }
        });
        this.prevBuild(b, md);
      },
      onClose: () => { this._tok++; },
      buttons: [{ text: '닫기' }],
    });
  },

  selHtml() {
    return Banks.dataMats().map(({ m, its }) => {
      const nums = [...new Set(its.map(x => x.num))].sort((a, b) => Banks.numKey(a) - Banks.numKey(b));
      const on = nums.filter(n => this.sel.has(m.id + '|' + n)).length;
      return `<div class="wx-psm"><label class="chk wx-psmh"><input type="checkbox" data-mxsm="${m.id}" ${on === nums.length ? 'checked' : ''}${on && on < nums.length ? ' data-indet' : ''}>
        <span class="np-tag ${m.type}">${MAT_TYPE[m.type]}</span><b>${esc(Banks.gName(m))}</b></label>
        <div class="np-chips">${nums.map(n => `<button type="button" class="np-c sm ${this.sel.has(m.id + '|' + n) ? 'on' : ''}" data-mxg="${esc(m.id + '|' + n)}">${esc(Banks.numLabel(m, n))}</button>`).join('')}</div></div>`;
    }).join('');
  },
  schoolOpts() {
    const ss = this.schools();
    if (this.school && !ss.includes(this.school)) ss.unshift(this.school);
    return `<option value="" ${this.school ? '' : 'selected'}>학교 없이 (기본 틀 · 기록 안 함)</option>${ss.map(s => `<option value="${esc(s)}" ${s === this.school ? 'selected' : ''}>${esc(s)}${this.tplOf(s) ? '' : ' (틀 없음)'}</option>`).join('')}`;
  },
  tplHtml() {
    const saved = this.tplOf(this.school);
    const c = this.sel.size ? this.capInfo() : null;
    return `<div class="mx-tpl">${Banks.TYPES.map(([t, nm]) => { const over = !!c && (+this.counts[t] || 0) > c.per[t];
        return `<label class="mx-tc"><span>${esc(nm)} <small class="mx-max${over ? ' mx-over' : ''}" data-mxmax="${t}">${c ? `최대 ${c.per[t]}` : ''}</small></span><input type="number" min="0" max="20" step="1" value="${+this.counts[t] || 0}" data-mxc="${t}"${over ? ' class="mx-over"' : ''}></label>`; }).join('')}</div>
      <div class="mx-tplb"><span class="small">객관식 <b data-mxtot>${this.total(this.counts)}</b>문항</span><span style="flex:1"></span>
        <label class="mx-pts small">총점 <input type="number" min="0" max="200" step="0.1" value="${+this.pts || 0}" data-mxpts aria-label="객관식 총점">점</label></div>
      <div class="mx-esec"><div class="mx-eh">서술형</div>
        <div class="mx-tpl">${EssayTest.TYPES.map(([t, nm]) => `<label class="mx-tc" title="${esc(nm)}"><span>${esc(EssayTest.tName(t))}</span><input type="number" min="0" max="10" step="1" value="${+(this.ecounts || {})[t] || 0}" data-mxe="${t}"></label>`).join('')}</div>
        <div class="mx-tplb"><span class="small">서술형 <b data-mxetot>${EssayTest.total(this.ecounts)}</b>문항</span><span style="flex:1"></span>
          <label class="mx-pts small">총점 <input type="number" min="0" max="100" step="1" value="${+this.epts || 0}" data-mxepts aria-label="서술형 총점">점</label></div>
        <label class="chk pr-chk" style="margin-top:4px"><input type="checkbox" data-mxehard ${this.ehard ? 'checked' : ''}>영작 어려운 버전 (보기는 핵심어만 · 조건 추가 · 단어 수 지정)</label>
        <p class="pr-hint mx-estat" data-mxestat>${EssayTest.rangeStatHtml(this)}</p>
        <p class="pr-hint">영작은 서술형 탭에 넣어 둔 내 문장으로만 나와요 (지문 속으로 못 내면 단문, 문장이 없으면 다른 서술형으로 대신). 배점은 정수로 유형 비율대로 나눠요.</p></div>
      <div class="mx-tplb"><span style="flex:1"></span>
        <button type="button" class="btn sm" data-mxa="tplreset">되돌리기</button>
        ${this.school ? `<button type="button" class="btn sm" data-mxa="tplsave">${saved ? '이 학교·학년 틀 덮어쓰기' : '이 학교·학년 틀로 저장'}</button>` : ''}
        ${saved ? '<button type="button" class="btn sm ghost danger" data-mxa="tpldel">틀 삭제</button>' : ''}</div>
      <p class="pr-hint">배점은 평균(총점 ÷ 문항 수) ±${this.PT_SPREAD}점 안에서 0.1점 계단으로 고르게 나눠 합을 총점에 맞춰요. 쉬운 유형은 낮은 칸, 어려운 유형·변형 문항은 높은 칸 — 순서에는 무작위가 섞여요 ("다시 뽑기"로 바뀜). 총점을 0으로 두면 배점 없이 나와요.</p>
      <p class="mx-warn" data-mxwarn>${esc(this.warnHtml(c))}</p>
      <p class="pr-hint">${this.school ? (saved ? `${esc(this.school)} 틀 (저장됨)` : `${esc(this.school)}은(는) 저장된 틀이 없어 기본 틀(객관식 22문항 80점 + 서술형 4문항 20점)로 시작했어요. 숫자를 고치고 저장하면 다음부터 그 틀을 써요.`) : '기본 틀(객관식 22문항 80점 + 서술형 4문항 20점)이에요. 학교 시험이나 학교·학년을 고르면 그 틀을 쓰고 저장할 수 있어요.'} 지문이 모자라면 답이 새지 않는 쪽을 먼저 지키고, 문항 수는 다른 유형으로 채워요.</p>`;
  },
  saveTpl(b) {
    if (!this.school) return;
    const had = !!this.tplOf(this.school);
    Store.put('meta', { id: this.tplId(this.school), kind: 'mxtpl', school: this.school, counts: Object.assign({}, this.counts), pts: +this.pts || 0,
      ecounts: Object.assign({}, this.ecounts), epts: +this.epts || 0, ehard: !!this.ehard, updatedAt: new Date().toISOString() });
    toast(`${this.school} 틀을 ${had ? '덮어썼습니다' : '저장했습니다'}`);
    $('[data-mxschool]', b).innerHTML = this.schoolOpts();
    $('[data-mxtpl]', b).innerHTML = this.tplHtml();
  },
  // 직접 입력한 이름으로 지금 화면의 틀(문항 수·총점)을 저장 → 그 이름이 학교·학년 목록에 들어감
  async newTpl(b) {
    const inp = $('[data-mxname]', b);
    const name = String(inp ? inp.value : '').replace(/\s+/g, ' ').trim();
    if (!name) { toast('틀 이름을 입력하세요. (예: 주성고2)'); if (inp) inp.focus(); return false; }
    if (this.tplOf(name) && !await confirmDlg(`'${name}' 틀이 이미 있어요. 지금 숫자로 덮어쓸까요?`, '덮어쓰기')) return false;
    this.school = name;
    this.saveTpl(b);
    if (inp) inp.value = '';
    this.fixed = null;
    return true;
  },
  // 저장된 틀 삭제 (직접 만든 틀·학교 틀 모두) — 그 이름의 출제 기록도 함께 지움
  async delTpl() {
    const s = this.school, t = this.tplOf(s);
    if (!t) return false;
    const hs = this.hist(s);
    if (!await confirmDlg(`'${s}' 틀을 지울까요?${hs.length ? `\n이 이름의 출제 기록 ${hs.length}세트도 함께 지워져, 그 문항들이 다시 뽑힐 수 있어요.` : ''}`, '삭제', true)) return false;
    Store.del('meta', t.id);
    hs.forEach(h => Store.del('meta', h.id));
    this.fixed = null;
    if (!this.schools().includes(s)) this.school = '';   // 진행 중인 시험이면 '(틀 없음)'으로 남음
    this.loadCounts();
    toast(`'${s}' 틀을 지웠습니다`);
    return true;
  },
  histHtml() {
    if (!this.school) return '<p class="pr-hint">학교·학년을 고르면 그 출제 기록을 쓰고 남길 수 있어요.</p>';
    const hs = this.hist(this.school);
    const n = new Set([].concat(...hs.map(h => h.keys || []))).size;
    if (!hs.length) return `<p class="pr-hint">${esc(this.school)}: 아직 기록한 세트가 없어요. 마음에 드는 세트를 “이 세트 기록”으로 남기면 다음부터 그 문항은 빼고 골라요.</p>`;
    return `<p class="pr-hint">${esc(this.school)}: 기록 ${hs.length}세트 · ${n}문항</p><div class="mx-hist">${hs.map(h => `<div class="mx-hr${this.fixed && this.fixed.id === h.id ? ' on' : ''}">
        <span class="mx-hn">${esc(String(h.at || '').slice(0, 10))} · ${h.total || (h.keys || []).length}문항${(h.ekeys || []).length ? ` + 서술형 ${h.ekeys.length}` : ''}${h.pts && Array.isArray(h.scores) ? ` · ${+h.pts}점` : ''}${h.title ? ` · ${esc(h.title)}` : ''}</span>
        <button type="button" class="btn sm" data-mxh="show" data-id="${esc(h.id)}">다시 인쇄</button><button type="button" class="btn sm ghost danger" data-mxh="del" data-id="${esc(h.id)}">삭제</button></div>`).join('')}</div>`;
  },
  async histAction(act, id, b, upd) {
    const h = Store.get('meta', id); if (!h) return;
    if (act === 'show') { this.fixed = { id: h.id, keys: h.keys || [], scores: h.scores, pts: h.pts }; $('[data-mxhist]', b).innerHTML = this.histHtml(); upd(); return; }
    if (act === 'del') {
      if (!await confirmDlg(`${h.school} 출제 기록 (${String(h.at || '').slice(0, 10)}, ${(h.keys || []).length}문항)을 지울까요?\n지우면 그 문항들은 다시 뽑힐 수 있어요.`, '삭제', true)) return;
      Store.del('meta', h.id);
      if (this.fixed && this.fixed.id === h.id) this.fixed = null;
      $('[data-mxhist]', b).innerHTML = this.histHtml(); upd();
    }
  },
  async saveSet(b) {
    if (!this.school) { toast('기록하려면 학교 틀에서 학교·학년을 고르세요.'); return; }
    if (this.fixed) { toast('이미 기록한 세트예요.'); return; }
    const r = this._last;
    if (!r || (!r.items.length && !(r.essays || []).length)) { toast('기록할 세트가 없어요.'); return; }
    const ex = this.examId ? Store.get('exams', this.examId) : null;
    const title = ex ? `${ex.year}년 ${ex.semester}학기 ${EXAM_KIND[ex.kind] || ''}`.trim() : '';
    const ne = (r.essays || []).length;
    if (!await confirmDlg(`지금 세트(객관식 ${r.items.length}문항${ne ? ` + 서술형 ${ne}문항` : ''})를 ${this.school} 출제 기록으로 남길까요?\n다음부터 이 학교로 뽑을 때는 이 문항들을 빼고 골라요.`, '기록')) return;
    const rec = { id: uid('MXH'), kind: 'mxhist', school: this.school, title, at: new Date().toISOString(), keys: r.items.map(x => x.key), ratio: this.ratio, total: r.items.length,
                  pts: r.scores ? r.ptTotal : 0, scores: r.scores ? r.scores.slice() : null,
                  ekeys: (r.essays || []).map(e => e.key), esrc: [].concat(...(r.essays || []).map(e => e.srcKeys || [])),
                  escores: r.escores ? r.escores.slice() : null, epts: r.escores ? r.eptTotal : 0, ehard: !!r.ehard };
    Store.put('meta', rec);
    this.fixed = { id: rec.id, keys: rec.keys, scores: rec.scores, pts: rec.pts };
    toast('출제 기록을 남겼습니다');
    $('[data-mxhist]', b).innerHTML = this.histHtml();
  },

  // 배점 요약 한 줄 (또는 못 넣은 이유)
  ptNote(r) {
    if (r.ptErr) return `<b>${esc(r.ptErr)}</b>`;
    if (!r.scores || !r.scores.length) return '';
    const sum = Math.round(r.scores.reduce((a, v) => a + v, 0) * 10) / 10;
    return `배점 합 <b>${sum.toFixed(1)}점</b> · 최저 ${Math.min(...r.scores).toFixed(1)} · 최고 ${Math.max(...r.scores).toFixed(1)}`;
  },
  // 유형별 배점 범위 (예: 4.1~4.6)
  ptRange(r, t) {
    if (!r.scores) return '';
    const v = r.items.map((x, i) => x.type === t ? r.scores[i] : null).filter(x => x != null);
    if (!v.length) return '';
    const lo = Math.min(...v), hi = Math.max(...v);
    return lo === hi ? lo.toFixed(1) : `${lo.toFixed(1)}~${hi.toFixed(1)}`;
  },
  // 서술형 배정 결과 (표 + 알림)
  erepHtml(r) {
    const es = r.essays || [], rp = r.erep;
    if (!es.length && !(rp && EssayTest.total(rp.target))) return '';
    const sc = r.escores;
    let h = '';
    if (rp && !r.fixed) {
      const ts = EssayTest.TYPES.map(([t]) => t).concat(['sg']).filter(t => rp.target[t] || rp.got[t]);
      h += `<table class="tbl compact mx-rept"><thead><tr><th>서술형</th><th class="num">틀</th><th class="num">나옴</th></tr></thead><tbody>${ts.map(t => {
        const a = rp.target[t] || 0, g = rp.got[t] || 0;
        return `<tr class="${a !== g ? 'mx-adj' : ''}"><td>${esc(EssayTest.tName(t))}</td><td class="num">${a}</td><td class="num">${g}</td></tr>`;
      }).join('')}</tbody></table>`;
    }
    const notes = [];
    if (es.length) notes.push(`서술형 ${es.length}문항: ${es.map((e, i) => `${i + 1}. ${EssayTest.tName(e.type)}${sc ? ` ${sc[i]}점` : ''}`).join(' · ')}${sc ? ` (합 ${sc.reduce((a, v) => a + v, 0)}점)` : ''}`);
    if (rp && !r.fixed) {
      if (rp.subs.length) notes.push(`대신 채운 칸: ${rp.subs.map(esc).join(', ')} (영작에 쓸 내 문장이 범위에 없거나 지문이 이미 쓰임)`);
      if (rp.short) notes.push(`<b>서술형이 틀보다 ${rp.short}문항 적어요</b> — 남은 지문이 없어요. 범위를 넓히거나 틀을 줄이세요.`);
      if (rp.plain) notes.push(`조건 파일이 없는 문장 ${rp.plain}개는 기본 배열형으로 냈어요 (서술형 탭 추출하기 → 조건 없는 문장만 → Claude → 파일 올리기)`);
      if (rp.notfound) notes.push(`문장을 지문 글에서 못 찾아 단문으로 낸 것 ${rp.notfound}개 (서술형 탭에서 문장 오타를 확인하세요)`);
      if (rp.lost.length) notes.push(`교과서 본문에서 못 찾아 쓰지 않은 문장: ${rp.lost.map(esc).join(', ')} (오타를 확인하세요)`);
    }
    if (r.emissing) notes.push(`기록한 서술형 중 ${r.emissing}문항은 지금 재료가 없어 빠졌어요.`);
    return h + notes.map(n => `<p class="pr-hint">${n}</p>`).join('');
  },
  repHtml(r) {
    if (r.fixed) { const pn = this.ptNote(r); return `<p class="pr-hint">기록한 세트를 그대로 보여 주는 중이에요${r.missing ? ` (지금 없는 문항 ${r.missing}개는 빠짐 — 은행을 다시 올리면 돌아와요)` : ''}. 새로 뽑으려면 “다시 뽑기”.</p>${pn ? `<p class="pr-hint">${pn}</p>` : ''}${this.erepHtml(r)}`; }
    const sc = !!r.scores;
    const rows = Banks.TYPES.filter(([t]) => r.target[t] || r.got[t]).map(([t, nm]) => {
      const a = r.target[t] || 0, g = r.got[t] || 0;
      return `<tr class="${a !== g ? 'mx-adj' : ''}"><td>${esc(nm)}</td><td class="num">${a}</td><td class="num">${g}</td>${sc ? `<td class="num">${this.ptRange(r, t)}</td>` : ''}<td class="small">${a === g ? '' : g > a ? '늘림' : '줄임'}</td></tr>`;
    }).join('');
    const notes = [];
    notes.push(`지문 ${r.nPass}개에서 ${r.items.length}문항 · 변형 ${r.nVar}문항 · 정답 ${r.ansCnt.map((n, i) => Banks.LAB[i] + n).join(' ')}`);
    if (r.doubles.length) notes.push(`두 번 쓴 지문 ${r.doubles.length}개: ${r.doubles.map(esc).join(', ')}` + (r.overlapLeft ? ` — 그중 ${r.overlapLeft}개는 다른 버전이 없어 대의형 정답 낱말이 진술문과 겹쳐요 (확인해 주세요)` : ''));
    if (r.short > 0) notes.push(`<b>틀보다 ${r.short}문항 적어요</b> — 지문이 모자라 답이 새지 않게 채울 수 있는 만큼만 냈어요. 범위를 넓히거나 틀을 줄이세요.`);
    if (r.reused) notes.push(`기록된 문항을 다시 쓴 칸 ${r.reused}개 (새 문항이 모자람)`);
    const pn = this.ptNote(r); if (pn) notes.push(pn);
    return `<table class="tbl compact mx-rept"><thead><tr><th>객관식</th><th class="num">틀</th><th class="num">나옴</th>${sc ? '<th class="num">배점</th>' : ''}<th></th></tr></thead><tbody>${rows}</tbody></table>
      ${notes.map(n => `<p class="pr-hint">${n}</p>`).join('')}${this.erepHtml(r)}`;
  },
  title() {
    const ex = this.examId ? Store.get('exams', this.examId) : null;
    return ex ? `${schoolShort(ex.school)} ${gradeLabel(ex.grade)} ${EXAM_KIND[ex.kind] || ''} 모의 시험`.replace(/\s+/g, ' ') : (this.school ? `${this.school} 모의 시험` : '모의 시험');
  },
  current() { return this.fixed ? this.fromHist(Store.get('meta', this.fixed.id) || { keys: this.fixed.keys, scores: this.fixed.scores, pts: this.fixed.pts }) : this.build(); },
  ptsArg(r) { return r && r.scores ? { scores: r.scores, total: r.ptTotal } : null; },

  // 한 부 = 객관식 문제 → 서술형 문제 (+빈 면) → 객관식 해설 → 서술형 정답·채점 기준 (+빈 면)
  async pagesOf(r) {
    const pg = r.items.length ? await Banks.paginate(r.items, this.title(), 1, this.ptsArg(r)) : { qs: [], ak: [] };
    const es = r.essays || [];
    const eg = es.length ? await EssayTest.paginate(es, r.escores, r.eptTotal) : { qs: [], ak: [] };
    const sheet = (cls, b) => `<div class="pn-sheet ${cls}">${Banks.headHtml('')}${b}</div>`;
    const blank = { html: '<div class="pn-sheet"></div>', cap: '빈 면 (양면 인쇄용)', blank: true };
    const out = [];
    pg.qs.forEach((b, i) => out.push({ html: sheet('in-qs', b), cap: `문제 ${i + 1}/${pg.qs.length}` }));
    eg.qs.forEach((b, i) => out.push({ html: sheet('in-qs', b), cap: `서술형 ${i + 1}/${eg.qs.length}` }));
    if (Banks.set.duplex && (pg.qs.length + eg.qs.length) % 2) out.push(blank);
    pg.ak.forEach((b, i) => out.push({ html: sheet('in-aks', b), cap: `해설 ${i + 1}/${pg.ak.length}` }));
    eg.ak.forEach((b, i) => out.push({ html: sheet('in-aks', b), cap: `서술형 정답 ${i + 1}/${eg.ak.length}` }));
    if (Banks.set.duplex && (pg.ak.length + eg.ak.length) % 2) out.push(blank);
    return { pages: out, nq: pg.qs.length, na: pg.ak.length, neq: eg.qs.length, nea: eg.ak.length };
  },
  async prevBuild(b, md) {
    const tok = ++this._tok;
    const pv = $('[data-mxpv]', b), sm = $('[data-mxsum]', b), rep = $('[data-mxrep]', b);
    if (!this.fixed && !this.sel.size) { pv.innerHTML = '<div class="wx-pv-empty">시험 범위를 고르세요. (학교 시험을 고르면 범위가 자동으로 골라져요)</div>'; sm.textContent = ''; rep.innerHTML = ''; return; }
    if (!this.fixed && !this.total(this.counts) && !EssayTest.total(this.ecounts)) { pv.innerHTML = '<div class="wx-pv-empty">학교 틀의 문항 수를 넣으세요.</div>'; sm.textContent = ''; rep.innerHTML = ''; return; }
    const r = this.current();
    rep.innerHTML = this.repHtml(r);
    const ne = (r.essays || []).length;
    if (!r.items.length && !ne) { pv.innerHTML = '<div class="wx-pv-empty">고른 범위에서 낼 수 있는 문항이 없어요.</div>'; sm.textContent = ''; return; }
    if (!pv.children.length || $('.wx-pv-empty', pv)) pv.innerHTML = '<div class="wx-pv-empty">미리보기를 만드는 중…</div>';
    const pb = await this.pagesOf(r);
    if (tok !== this._tok || md.closed) return;
    const pages = pb.pages.filter(p => !p.blank);
    sm.textContent = `객관식 ${r.items.length}문항${ne ? ` + 서술형 ${ne}문항` : ''} → 문제 ${pb.nq + pb.neq}쪽 + 해설·정답 ${pb.na + pb.nea}쪽`;
    const K = Prints.kit, s = 0.36;
    pv.innerHTML = `<div class="wx-pv-h">미리보기 · 한 부 · 누르면 크게 보기</div><div class="wx-pv-grid">${pages.map((p, i) => `<figure class="wx-th in-th" data-mxbig="${i}">
        <div class="wx-thb" style="width:${(K.PAGE_W * s).toFixed(1)}px;height:${(K.PAGE_H * s).toFixed(1)}px"><div style="transform:scale(${s});transform-origin:0 0;width:${K.PAGE_W}px;height:${K.PAGE_H}px">${p.html}</div></div>
        <figcaption>${esc(p.cap)}</figcaption></figure>`).join('')}</div>`;
    pv.onclick = (e) => {
      const f = e.target.closest('[data-mxbig]'); if (!f) return;
      const p = pages[+f.dataset.mxbig]; if (!p) return;
      const z = Math.min(1, (window.innerWidth * 0.9) / K.PAGE_W);
      Modal.open({ title: p.cap, size: 'xl', autofocus: false,
        body: `<div style="overflow:auto;max-height:calc(100vh - 160px)"><div class="wx-thb" style="width:${(K.PAGE_W * z).toFixed(1)}px;height:${(K.PAGE_H * z).toFixed(1)}px;margin:0 auto"><div style="transform:scale(${z});transform-origin:0 0;width:${K.PAGE_W}px;height:${K.PAGE_H}px">${p.html}</div></div></div>`,
        buttons: [{ text: '닫기', cls: 'primary', primary: true }] });
    };
  },

  async doPrint(b) {
    const r = this._last;
    if (!r || (!r.items.length && !(r.essays || []).length)) { toast('인쇄할 문항이 없습니다.'); return; }
    // 1부만 만들고 (이름 칸은 빈 줄), 부수는 인쇄창에서 정한다 — 프로그램에서 부수만큼 늘리면 인쇄물이 너무 커짐
    const pb = await this.pagesOf(r);
    const html = pb.pages.map(p => p.html).join('');
    Prints.kit.printPaper(html, `모의시험_${todayStr()}`, Inserts.PAPER_CSS + Orders.PAPER_CSS + Banks.PAPER_CSS + EssayTest.PAPER_CSS);
  },
};

/* 모의 시험 창 화면 스타일 (테마 변수만 사용) */
(function () {
  const st = document.createElement('style');
  st.textContent = `
.mx-tpl { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px 10px; }
.mx-tc { display: flex; align-items: center; justify-content: space-between; gap: 6px; font-size: 13px; }
.mx-tc input { width: 52px; text-align: right; }
.mx-tplb { display: flex; align-items: center; gap: 6px; margin-top: 8px; }
.mx-max { font-size: 11px; color: var(--ink-mute); font-weight: 400; margin-left: 2px; }
.mx-max.mx-over, .mx-warn { color: var(--danger, #c62828); }
.mx-tc input.mx-over { border-color: var(--danger, #c62828); color: var(--danger, #c62828); }
.mx-warn { font-size: 12.5px; font-weight: 600; margin: 6px 0 0; min-height: 0; }
.mx-warn:empty { display: none; }
.mx-cap { margin: 6px 0 0; }
.mx-new { display: flex; gap: 6px; margin: 6px 0 8px; }
.mx-new input { flex: 1; min-width: 0; }
.mx-pts { display: inline-flex; align-items: center; gap: 4px; }
.mx-pts input { width: 64px; text-align: right; }
.mx-rep { margin-top: 8px; }
.mx-rept { font-size: 12.5px; }
.mx-rept .mx-adj td { color: var(--accent-ink); font-weight: 600; }
.mx-hist { display: flex; flex-direction: column; gap: 4px; max-height: 180px; overflow-y: auto; }
.mx-hr { display: flex; align-items: center; gap: 6px; font-size: 12.5px; padding: 3px 6px; border: 1px solid var(--line); border-radius: 6px; }
.mx-hr.on { border-color: var(--accent); background: var(--accent-soft); }
.mx-hn { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mx-esec { margin-top: 12px; padding-top: 10px; border-top: 1px dashed var(--line); }
.mx-eh { font-weight: 700; font-size: 13.5px; margin-bottom: 6px; color: var(--accent-ink); }
.mx-help { width: 100%; }
.mx-estat:empty { display: none; }
.mx-ewarn { color: #A9650B; font-weight: 600; }
`;
  document.head.appendChild(st);
})();
