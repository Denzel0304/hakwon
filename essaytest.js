/* =========================================================
   essaytest.js — 변형 문제 › 모의 시험 › 서술형 (2026-12-05)
   · 객관식(MockTest) 뒤에 붙는 서술형. 이미 프로그램에 있는 재료만 골라서 서술형 모양으로 조립한다 (Claude 판단은 조건 파일로 미리)
       재료 ① 은행 (Banks — 변형문제 탭에 올린 모의고사 회차·교과서 과)
       재료 ② 서술형 탭의 내 문장 (Essays — 영어 + 해석)
       재료 ③ 서술형 탭에 올린 조건 파일 (Essays.condOf — 문장마다 보기·조건·감점 기준, 형식 mg77-essay-cond-v1)
   · 유형 (틀에 넣는 6개 + 대신 나가는 단문 1개 = 7개)
       ul  지문 속 영작 (밑줄 우리말)   ← 내 문장 + 은행 원문 지문 + 조건
       bl  지문 속 영작 (빈칸)          ← 〃
       sg  단문 영작 (지문 없이)        ← 내 문장 + 조건 — 틀에는 없음. ul·bl 칸을 지문 속으로 못 낼 때 대신 나감
       gr  어법 고치기 (틀린 것 2개)     ← 은행 어법 문항 2개 (같은 지문)를 합침
       vo  어휘 고치기 (틀린 것 1개)     ← 은행 어휘 문항 (원문형)
       fill 빈칸 쓰기 (배열 / 첫 글자)   ← 은행 빈칸 문항 (원문형). 정답 3단어 이상 = 배열, 1~2단어 = 첫 글자 힌트
       sum 요약 (A)(B) 쓰기             ← 은행 요약 문항. 정답이 본문에 있으면 '찾아 쓰기', 없으면 '첫 글자'
   · 지문 규칙 (답이 새지 않게): 한 지문 = 시험지 전체에서 한 문항. 서술형을 먼저 골라 지문을 잡고, 객관식은 남은 지문으로
       단문도 그 문장이 든 지문을 잡는다 (객관식 지문에서 영어 문장을 베낄 수 있으므로)
       교과서 문장을 그 과 본문 어디에서도 못 찾으면 (오타 등) 어느 지문인지 몰라 쓰지 않음 → 보고에 표시
   · 칸을 못 채우면: 영작 칸 → 어법·어휘·빈칸·요약 중 하나로 대신 / 그래도 없으면 그 칸은 비우고 '조정'으로 보고
   · 조건이 없는 문장(또는 조건을 만든 뒤 문장을 고친 경우)은 코드가 만든 '기본 배열형'으로 나감
   · 배점: 서술형 총점을 유형 비율(영작 5 · 어법 6 · 어휘·빈칸·요약 4)로 정수 배분
   ========================================================= */
const EssayTest = {
  TYPES: [['ul', '지문 속 영작 (밑줄 우리말)'], ['bl', '지문 속 영작 (빈칸)'], ['gr', '어법 고치기 (2개)'], ['vo', '어휘 고치기'], ['fill', '빈칸 쓰기'], ['sum', '요약 (A)(B) 쓰기']],
  SHORT: { ul: '영작(밑줄)', bl: '영작(빈칸)', sg: '단문 영작', gr: '어법 고치기', vo: '어휘 고치기', fill: '빈칸 쓰기', sum: '요약 쓰기' },
  WEIGHT: { ul: 5, bl: 5, sg: 5, gr: 6, vo: 4, fill: 4, sum: 4 },
  DEFAULT: { ul: 2, bl: 0, gr: 1, vo: 0, fill: 1, sum: 0 },          // 기본 틀: 서술형 4문항 20점 (주성고 기출 모양)
  PT_DEF: 20,
  WR: ['ul', 'bl'],                 // 영작 (내 문장)
  BK: ['gr', 'vo', 'fill', 'sum'],  // 은행
  CLEAN: new Set(['gist', 'topic', 'title', 'claim', 'implication', 'match', 'mismatch', 'summary']),   // 원문 글이 그대로 있는 문항 (깨끗한 지문 얻기용)
  EL: 'ⓐⓑⓒⓓⓔ',
  LAB: '①②③④⑤',

  tName(t) { return this.SHORT[t] || t; },
  total(c) { return Object.values(c || {}).reduce((n, v) => n + (+v || 0), 0); },

  /* =========================================================
     글자 다루기
     ========================================================= */
  // 따옴표·줄표 모양을 1글자 → 1글자로 맞춤 (자리 번호가 그대로라 원문 위치를 되찾을 수 있음)
  norm1(s) { return String(s || '').replace(/[’‘`´′]/g, "'").replace(/[“”″]/g, '"').replace(/[–—‑−]/g, '-').replace(/ /g, ' '); },
  // 문단 글 속에서 문장 찾기 → { a, b } (원문 글자 위치) | null
  //   띄어쓰기 차이(So- called), 끝 문장부호 차이(boundaries,.) 는 넘어감
  findIn(text, en) {
    const T = this.norm1(text);
    let toks = this.norm1(en).trim().split(/\s+/).filter(Boolean);
    if (!toks.length) return null;
    toks[toks.length - 1] = toks[toks.length - 1].replace(/[.,;:!?]+$/, '');
    toks = toks.filter(Boolean);
    if (!toks.length) return null;
    const esc = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    let re = '';
    toks.forEach((w, i) => { re += esc(w); if (i < toks.length - 1) re += /-$/.test(w) ? '\\s*' : '\\s+'; });
    const m = new RegExp(re).exec(T) || new RegExp(re, 'i').exec(T);
    if (!m) return null;
    let b = m.index + m[0].length;
    while (b < T.length && /[.!?"')\]]/.test(T[b])) b++;
    let a = m.index;
    while (a > 0 && /["'(]/.test(T[a - 1])) a--;
    return { a, b };
  },
  segText(s) { return s.t !== undefined ? s.t : (s.u !== undefined ? s.u : ''); },
  // 은행 문항 → 깨끗한 문단 글 [문단 글]
  cleanParas(it) { return (it.paras || []).map(p => p.map(s => this.segText(s)).join('')); },
  // 지문(MockTest.passages 의 p)의 깨끗한 원문 문단 (없으면 null)
  passText(p) {
    if (p._clean !== undefined) return p._clean;
    const x = p.items.find(y => y.kind === 'bank' && y.v === 'orig' && this.CLEAN.has(y.type) && Array.isArray(y.it.paras));
    p._clean = x ? this.cleanParas(x.it) : null;
    return p._clean;
  },
  wordIn(word, paras) {
    const w = this.norm1(word).trim().toLowerCase();
    if (!w) return false;
    const re = new RegExp('(^|[^a-z])' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^a-z])');
    return paras.some(t => re.test(this.norm1(t).toLowerCase()));
  },
  hint(word) { return word.split(/\s+/).map(w => w[0] + '_'.repeat(Math.max(3, w.length - 1))).join(' '); },
  // 문항 키로 정해지는 난수 (같은 문항 → 늘 같은 보기 순서 · 기록 세트를 다시 인쇄해도 같음)
  krng(key) { let h = 2166136261; for (const ch of String(key)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return Inserts.rng(h % 2147483646 + 1); },
  shuffle(arr, rnd) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  },
  // 섞되 원래 순서와 같으면 다시 (2개 이상일 때)
  mix(arr, rnd) {
    if (arr.length < 2) return arr.slice();
    for (let k = 0; k < 8; k++) { const a = this.shuffle(arr, rnd); if (a.some((x, i) => x !== arr[i])) return a; }
    return arr.slice().reverse();
  },

  /* =========================================================
     재료 모으기 (범위 안 지문 ps = MockTest.passages())
     ========================================================= */
  // 내 문장 → 지문 짝짓기. 결과: { inPass:[{ s, ko, g, m(교재), p, a, b, pi }], single:[{ s, g, m, gk }], lost:[문장 라벨] }
  sentCands(ps, examId) {
    const out = { inPass: [], single: [], lost: [] };
    const byGk = new Map(ps.map(p => [p.gk, p]));
    const allGk = new Set();
    Banks.dataMats().forEach(d => d.its.forEach(x => allGk.add(x.gk)));
    const ex = examId ? Store.get('exams', examId) : null;
    const exG = ex ? Essays.exExamGids(ex) : null;          // 시험 범위의 서술형 하위 항목 (은행이 없는 문장을 단문으로 낼 때만 씀)
    Essays.printMats().forEach(({ m, gs }) => gs.forEach(g => (g.sents || []).forEach(s => {
      if (!s.en || !s.ko) return;
      const lab = `${NP.shortName(m)} ${Essays.gLabel(m, g)} ${(g.sents.indexOf(s) + 1)}`;
      // 이 문장이 들어 있을 수 있는 은행 지문들
      let cands = [];
      if (m.type === 'mock') cands = ps.filter(p => !p.m.isText && p.m.id === m.id && String(p.num).split('-').includes(String(g.num)));
      else if (m.type === 'text') cands = ps.filter(p => p.m.isText && p.m.matId === m.id && p.m.unitId === g.unitId);
      // 범위 밖이지만 은행에 있는 지문인지 (범위 밖이면 쓰지 않음)
      const bankGk = m.type === 'mock'
        ? [...allGk].filter(k => k.startsWith(m.id + '|') && k.slice(m.id.length + 1).split('-').includes(String(g.num)))
        : m.type === 'text' ? [...allGk].filter(k => k.startsWith(m.id + Banks.GSEP + g.unitId + '|')) : [];
      let hit = null;
      for (const p of cands) {
        const paras = this.passText(p);
        if (!paras) continue;
        for (let pi = 0; pi < paras.length && !hit; pi++) { const f = this.findIn(paras[pi], s.en); if (f) hit = { p, pi, a: f.a, b: f.b }; }
        if (hit) break;
      }
      if (hit) { out.inPass.push({ s, g, m, p: hit.p, pi: hit.pi, a: hit.a, b: hit.b }); return; }
      if (cands.length) {
        // 지문은 범위에 있는데 글에서 못 찾음: 모의고사는 번호로 지문을 알 수 있어 그 지문을 잡고 단문으로 / 교과서는 어느 본문인지 몰라 뺌
        if (m.type === 'mock' && cands.length === 1) out.single.push({ s, g, m, gk: cands[0].gk, why: 'notfound' });
        else out.lost.push(lab);
        return;
      }
      if (bankGk.length) return;                              // 은행에는 있지만 이번 범위가 아님
      // 은행이 없는 문장 (부교재 · 은행에 없는 번호): 시험 범위에 들었을 때만 단문으로
      if (exG && exG.has(g.id)) out.single.push({ s, g, m, gk: '', why: 'nobank' });
    })));
    return out;
  },
  // 어법: 문항마다 정답 자리(깨끗한 글 기준 위치)·틀린 형태·맞는 형태·이유
  grInfo(x) {
    if (x._gi !== undefined) return x._gi;
    const it = x.it, ln = (it.explain || [])[0] || '';
    const m = /^정답\s*[①②③④⑤]\s*:\s*(.+?)\s*→\s*(.+?)\s*\[(.+?)\]\s*(.*)$/.exec(ln);
    if (!m || !Array.isArray(it.paras)) { x._gi = null; return null; }
    const segs = [];
    let off = 0;
    it.paras.forEach((p, pi) => {
      p.forEach(s => {
        if (s.t !== undefined) { off += s.t.length; return; }
        if (s.u !== undefined) {
          const ok = s.n === it.answer ? m[2] : s.u;
          segs.push({ pi, n: s.n, off, u: s.u, ok });
          off += ok.length;
        }
      });
      off += 2;
    });
    const ans = segs.find(z => z.n === it.answer);
    x._gi = ans ? { off: ans.off, wrong: m[1], ok: m[2], cat: m[3], why: m[4], segs } : null;
    return x._gi;
  },
  // 어휘 (원문형): "정답 ①: thriving(번창하는) → failed(파산한) — 이유"
  voInfo(x) {
    const ln = (x.it.explain || [])[0] || '';
    const m = /^정답\s*[①②③④⑤]\s*:\s*(.+?)\s*→\s*(.+?)\s*—\s*(.*)$/.exec(ln);
    if (!m) return null;
    const word = (s) => s.replace(/\(.*?\)\s*$/, '').trim();
    const mean = (s) => { const k = /\(([^)]*)\)\s*$/.exec(s); return k ? k[1] : ''; };
    return { wrong: word(m[1]), ok: word(m[2]), okKo: mean(m[2]), why: m[3] };
  },
  // 은행 재료: 지문마다 유형별 후보 문항
  bankCands(p) {
    const its = p.items.filter(x => x.kind === 'bank' && x.v === 'orig');
    return {
      gr: its.filter(x => x.type === 'grammar' && this.grInfo(x)),
      vo: its.filter(x => x.type === 'vocab' && x.it.form === 'original' && this.voInfo(x)),
      fill: its.filter(x => x.type === 'blank' && x.it.form === 'original' && Array.isArray(x.it.options)),
      sum: its.filter(x => x.type === 'summary' && Array.isArray(x.it.summary) && Array.isArray(x.it.options) && Array.isArray(x.it.options[0])),
    };
  },

  /* =========================================================
     고르기 — 객관식보다 먼저 (지문을 잡음)
     mt = MockTest (ecounts · ehard · seed · skipUsed · school · examId), ps = 범위 지문
     → { items:[서술형 문항], occ:Set(잡은 지문 gk), rep:{ target, got, subs:[], short, plain, lost:[] } }
     ========================================================= */
  pick(mt, ps) {
    const rnd = Inserts.rng(mt.seed * 17 + 3);
    const target = {};
    this.TYPES.forEach(([t]) => { const n = +(mt.ecounts || {})[t] || 0; if (n > 0) target[t] = n; });
    const rep = { target, got: {}, subs: [], short: 0, plain: 0, lost: [], notfound: 0 };
    if (!this.total(target)) return { items: [], occ: new Set(), rep };
    const used = new Set();
    if (mt.skipUsed && mt.school) mt.hist(mt.school).forEach(h => (h.esrc || []).forEach(k => used.add(k)));
    const occ = new Set();
    ps.forEach(p => { p._r = rnd(); });
    const sc = this.sentCands(ps, mt.examId);
    rep.lost = sc.lost;
    // 조건 파일이 있는 문장 먼저 (같으면 무작위)
    const hasC = (z) => Essays.condOf(z.m.id, z.s.id, z.s.en) ? 0 : 1;
    sc.inPass.forEach(c => { c.r = rnd(); c.nc = hasC(c); });
    sc.single.forEach(c => { c.r = rnd(); c.nc = hasC(c); });
    const byPref = (a, b) => a.nc - b.nc || a.r - b.r;
    const bank = new Map(ps.map(p => [p.gk, this.bankCands(p)]));
    const items = [];
    const fresh = (list, keyOf) => { const f = list.filter(c => !used.has(keyOf(c))); return f.length ? f : list; };
    // 영작 한 칸: 지문 속 → (모자라면) 단문
    const takeWr = (t) => {
      let c = sc.inPass.filter(z => !occ.has(z.p.gk) && !items.some(e => e.sid === z.s.id));
      if (t === 'ul' || t === 'bl') {
        c = fresh(c, z => z.s.id).sort(byPref);
        if (c.length) { const z = c[0]; occ.add(z.p.gk); return this.mkWr(t, z, mt.ehard, rnd); }
      }
      let s1 = sc.single.filter(z => (!z.gk || !occ.has(z.gk)) && !items.some(e => e.sid === z.s.id));
      s1 = fresh(s1, z => z.s.id).sort(byPref);
      if (s1.length) { const z = s1[0]; if (z.gk) occ.add(z.gk); if (z.why === 'notfound') rep.notfound++; return this.mkWr('sg', z, mt.ehard, rnd); }
      return null;
    };
    // 은행 한 칸
    const takeBk = (t) => {
      let c = ps.filter(p => !occ.has(p.gk) && bank.get(p.gk)[t].length);
      if (t === 'gr') c = c.filter(p => bank.get(p.gk).gr.length >= 1);
      if (!c.length) return null;
      // 기록 안 된 문항이 있는 지문 먼저 → 무작위
      const hasFresh = (p) => bank.get(p.gk)[t].some(x => !used.has(x.key));
      c.sort((a, b) => (hasFresh(a) ? 0 : 1) - (hasFresh(b) ? 0 : 1) || a._r - b._r);
      for (const p of c) {
        const e = this.mkBk(t, p, bank.get(p.gk), used, rnd);
        if (e) { occ.add(p.gk); return e; }
      }
      return null;
    };
    const take = (t) => this.WR.includes(t) ? takeWr(t) : takeBk(t);
    // 칸 순서: 영작 먼저 (내 문장 · 드묾) → 은행 유형은 후보 지문이 적은 것부터
    const avail = (t) => this.WR.includes(t) ? -1 : ps.filter(p => bank.get(p.gk)[t].length).length;
    const slots = [];
    Object.entries(target).forEach(([t, n]) => { for (let i = 0; i < n; i++) slots.push(t); });
    slots.sort((a, b) => avail(a) - avail(b));
    const left = [];
    slots.forEach(t => { const e = take(t); if (e) { e.slot = t; items.push(e); } else left.push(t); });
    // 못 채운 칸 → 은행 유형으로 대신 (아직 없는 유형 먼저 → 후보가 많은 유형)
    left.forEach(t => {
      const order = this.BK.slice().sort((a, b) => (items.some(e => e.type === a) ? 1 : 0) - (items.some(e => e.type === b) ? 1 : 0) || avail(b) - avail(a));
      for (const u of order) {
        const e = takeBk(u);
        if (e) { e.slot = t; items.push(e); rep.subs.push(`${this.tName(t)} → ${this.tName(u)}`); return; }
      }
      rep.short++;
    });
    // 시험지 순서: 틀 유형 순서 (영작 → 어법 → 어휘 → 빈칸 → 요약), 같은 유형은 지문 순서
    const ord = ['ul', 'bl', 'sg', 'gr', 'vo', 'fill', 'sum'];
    items.sort((a, b) => ord.indexOf(a.type) - ord.indexOf(b.type) || (a.mi || 0) - (b.mi || 0) || Banks.numKey(a.num) - Banks.numKey(b.num));
    items.forEach(e => { rep.got[e.type] = (rep.got[e.type] || 0) + 1; if (e.plain) rep.plain++; });
    return { items, occ, rep };
  },

  /* =========================================================
     문항 만들기 — e = { key, type, src(출처), gk, stem, paras:[[조각]], sum?, boxes:[{h, list|lines}], answer:{ lines, deduct }, srcKeys:[기록용] }
     조각: {t} 글 · {u, mk} 기호 밑줄 · {ko} (A) 밑줄 우리말 · {eb} (A) 빈칸 줄 · {blank} 은행 빈칸
     ========================================================= */
  srcOf(m, num) { return `${Banks.gShort(m)} · ${Banks.numLabel(m, num)}`; },
  // 조건: 있으면 조건 파일 / 없으면 코드가 만든 기본 배열형
  condFor(z, hard) {
    const c = Essays.condOf(z.m.id, z.s.id, z.s.en);
    if (c) {
      const v = (hard && c.hard && Array.isArray(c.hard.chunks) && c.hard.chunks.length) ? c.hard : c.easy;
      const isHard = v === c.hard;
      const rules = [isHard ? '<보기>의 표현을 모두 사용할 것 (필요시 어형 변화·단어 추가 가능)' : '<보기>의 표현을 모두 한 번씩 사용할 것 (필요시 어형 변화·단어 추가 가능)']
        .concat(v.rules || []);
      if (isHard && +v.words > 0) rules.push(`${+v.words}단어로 쓸 것`);
      return { chunks: v.chunks, rules, deduct: (c.deduct || []).map(d => typeof d === 'string' ? d : `${d.t} −${d.p}`), point: c.point || '', plain: false, hard: isHard };
    }
    return Object.assign(this.plainCond(z.s.en), { plain: true, hard: false });
  },
  // 기본 배열형 (조건 파일이 없을 때): 문장을 쉼표·덩어리(2~4단어)로 나눠 섞음
  plainCond(en) {
    const toks = String(en).trim().replace(/[.!?]+$/, '').split(/\s+/).filter(Boolean);
    if (toks.length) toks[0] = /^[A-Z][a-z]/.test(toks[0]) && !/^(I|I'm|I've)$/.test(toks[0]) ? toks[0][0].toLowerCase() + toks[0].slice(1) : toks[0];
    const chunks = [];
    let cur = [];
    toks.forEach((w, i) => {
      const end = /[,;:]$/.test(w);
      cur.push(w.replace(/[,;:]+$/, ''));
      const rest = toks.length - i - 1;
      if (end || cur.length >= 3 && rest !== 1 || cur.length >= 4) { chunks.push(cur.join(' ')); cur = []; }
    });
    if (cur.length) chunks.push(cur.join(' '));
    return { chunks, rules: ['<보기>의 표현을 모두 한 번씩 그대로 사용하여 배열할 것 (첫 글자 대소문자·문장부호는 채점하지 않음)'], deduct: ['순서가 틀린 덩어리 하나당 −1'], point: '' };
  },
  mkWr(t, z, hard, rnd) {
    const cd = this.condFor(z, hard);
    const chunks = this.mix(cd.chunks, this.krng(`${t}|${z.s.id}|${cd.hard ? 'h' : 'e'}`));
    const e = { type: t, sid: z.s.id, m: z.m, num: z.p ? z.p.num : (z.g.num || ''), mi: z.p ? z.p.mi : 99, gk: z.p ? z.p.gk : (z.gk || ''), plain: cd.plain, hard: cd.hard,
      key: `E|${t}|${z.s.id}`, srcKeys: [z.s.id] };
    e.src = z.p ? this.srcOf(z.p.m, z.p.num) : `${NP.shortName(z.m)} ${Essays.gLabel(z.m, z.g)}`;
    e.boxes = [{ h: '보기', list: chunks }, { h: '조건', lines: cd.rules }];
    const ded = cd.deduct.concat(['기타 철자·관사·수일치 오류 각 −0.5 (0점 아래로는 내려가지 않음)']);
    e.answer = { lines: [`[정답] ${z.s.en}`].concat(cd.point ? [`[핵심 구문] ${cd.point}`] : []), deduct: ded };
    if (t === 'sg') {
      e.stem = '다음 우리말과 뜻이 같도록 <보기>의 표현을 활용하여 <조건>에 맞게 영작하시오.';
      e.ko = z.s.ko;
      e.lines = 3;
      return e;
    }
    // 지문 속: 그 문장 자리를 (A) 우리말 밑줄 / (A) 빈칸 으로 바꾼 원문
    const paras = this.passText(z.p);
    e.paras = paras.map((tx, pi) => pi !== z.pi ? [{ t: tx }] : [{ t: tx.slice(0, z.a) }, t === 'ul' ? { ko: z.s.ko } : { eb: 'A' }, { t: tx.slice(z.b).replace(/^(?=\S)/, ' ') }]);
    e.stem = t === 'ul' ? '다음 글을 읽고, 밑줄 친 (A)의 우리말을 <보기>와 <조건>에 맞게 영작하시오.'
                        : '다음 글의 빈칸 (A)에 들어갈 말을 <보기>와 <조건>에 맞게 완성하시오.';
    e.lines = 3;
    return e;
  },
  mkBk(t, p, bk, used, rnd) {
    const pickOne = (list) => { const f = list.filter(x => !used.has(x.key)); const c = f.length ? f : list; return c[Math.floor(rnd() * c.length)]; };
    const base = { type: t, m: p.m, num: p.num, mi: p.mi, gk: p.gk, src: this.srcOf(p.m, p.num) };
    if (t === 'gr') return this.mkGr(base, bk.gr, used, rnd);
    if (t === 'vo') {
      const x = pickOne(bk.vo), v = this.voInfo(x);
      const paras = x.it.paras.map(pp => pp.map(s => s.u !== undefined ? { u: s.u, mk: this.EL[s.n - 1] } : s));
      return Object.assign(base, { key: `E|vo|${x.key}`, srcKeys: [x.key], paras,
        stem: '다음 글의 밑줄 친 ⓐ~ⓔ 중 문맥상 낱말의 쓰임이 적절하지 않은 것을 하나 찾아 바르게 고쳐 쓰시오.',
        form: ['기호: (   ) ___ → ___'],
        answer: { lines: [`[정답] ${this.EL[x.it.answer - 1]} ${v.wrong} → ${v.ok}${v.okKo ? ` (${v.okKo})` : ''}`, `[해설] ${v.why}`],
          deduct: ['기호만 맞고 고친 낱말이 틀리면 0점', '문맥상 같은 뜻의 다른 낱말도 정답으로 인정'] } });
    }
    if (t === 'fill') {
      const core = bk.fill.filter(x => x.it.level === 'core');
      const x = pickOne(core.length ? core : bk.fill);
      const ans = String(x.it.options[x.it.answer - 1]).trim();
      const words = ans.split(/\s+/);
      const e = Object.assign(base, { key: `E|fill|${x.key}`, srcKeys: [x.key], paras: x.it.paras });
      if (words.length >= 3) {
        e.stem = '다음 글의 빈칸에 들어갈 말을 <보기>의 단어를 모두 한 번씩 사용하여 배열하시오.';
        e.boxes = [{ h: '보기', list: this.mix(words.map(w => w.replace(/[,.;:]+$/, '')), this.krng(x.key)) }];
        e.answer = { lines: [`[정답] ${ans}`], deduct: ['단어 순서가 하나라도 틀리면 0점', '철자 오류 단어 하나당 −1'] };
      } else {
        e.stem = `다음 글의 빈칸에 들어갈 말을 주어진 철자로 시작하는 ${words.length}단어로 쓰시오.`;
        e.form = [`!정답:  ${this.hint(ans)}   (${words.length}단어)`];      // '!' = 밑줄로 바꾸지 않음 (첫 글자 힌트 그대로)
        e.answer = { lines: [`[정답] ${ans}`], deduct: ['철자 오류 단어 하나당 −1', '어형(품사·시제)이 다르면 0점'] };
      }
      e.lines = 1;
      return e;
    }
    if (t === 'sum') {
      const x = pickOne(bk.sum);
      const [A, B] = x.it.options[x.it.answer - 1].map(s => String(s).trim());
      const paras = this.cleanParas(x.it);
      const rule = (lab, w) => this.wordIn(w, paras) ? `(${lab})는 본문에서 찾아 그대로 쓸 것` : `(${lab})는 ${w[0]}(으)로 시작하는 ${w.split(/\s+/).length}단어로 쓸 것`;
      return Object.assign(base, { key: `E|sum|${x.key}`, srcKeys: [x.key], paras: x.it.paras, sum: x.it.summary,
        stem: '다음 글의 내용을 한 문장으로 요약할 때, 빈칸 (A), (B)에 들어갈 말을 <조건>에 맞게 쓰시오.',
        boxes: [{ h: '조건', lines: [rule('A', A), rule('B', B)] }],
        form: ['(A) ___ (B) ___'],
        answer: { lines: [`[정답] (A) ${A}   (B) ${B}`].concat((x.it.explain || []).filter(l => /^요약문 해석/.test(l)).map(l => `[${l.replace(/:\s*/, '] ')}`)),
          deduct: ['(A)·(B) 각 배점의 절반', '철자 오류 0점', '어형(품사·시제·수)이 틀리면 −1'] } });
    }
    return null;
  },
  // 어법 2개: 문항 A(정답 P)의 맞는 밑줄 하나를, 같은 지문에서 그 자리가 정답인 문항 B의 틀린 형태로 바꿈
  //   forceA = 기록 세트 다시 만들 때 A 문항을 정해서 (list = [A, B])
  mkGr(base, list, used, rnd, forceA) {
    const byOff = new Map();
    list.forEach(x => { const g = this.grInfo(x); if (g && !byOff.has(g.off) && x !== forceA) byOff.set(g.off, x); });
    const order = forceA ? [forceA] : this.shuffle(list, rnd).sort((a, b) => (used.has(a.key) ? 1 : 0) - (used.has(b.key) ? 1 : 0));
    for (const A of order) {
      const ga = this.grInfo(A);
      const pairs = ga.segs.filter(z => z.n !== A.it.answer && byOff.has(z.off) && this.grInfo(byOff.get(z.off)).ok === z.u);
      const errs = [{ n: A.it.answer, wrong: ga.wrong, ok: ga.ok, cat: ga.cat, why: ga.why }];
      const keys = [A.key];
      let swap = null;
      if (pairs.length) {
        const z = pairs[Math.floor(rnd() * pairs.length)], B = byOff.get(z.off), gb = this.grInfo(B);
        swap = { n: z.n, wrong: gb.wrong };
        errs.push({ n: z.n, wrong: gb.wrong, ok: gb.ok, cat: gb.cat, why: gb.why });
        keys.push(B.key);
      }
      errs.sort((a, b) => a.n - b.n);
      const paras = A.it.paras.map(pp => pp.map(s => s.u !== undefined ? { u: swap && s.n === swap.n ? swap.wrong : s.u, mk: this.EL[s.n - 1] } : s));
      const k = errs.length;
      return Object.assign(base, { key: `E|gr|${keys.join('+')}`, srcKeys: keys, paras, nErr: k,
        stem: `다음 글의 밑줄 친 ⓐ~ⓔ 중 어법상 틀린 것을 ${k === 2 ? '두 개' : '하나'} 찾아 바르게 고치고, 그 이유를 우리말로 쓰시오.`,
        form: [].concat(...errs.map(() => ['기호: (   ) ___ → ___', '이유: ___'])),
        answer: { lines: errs.map(r => `[정답] ${this.EL[r.n - 1]} ${r.wrong} → ${r.ok}   [${r.cat}] ${r.why}`),
          deduct: [`틀린 곳 하나당 배점의 ${k === 2 ? '절반' : '전부'} = 바르게 고치기 2/3 + 이유 1/3`, '기호만 맞고 고친 형태가 틀리면 그 곳 0점', '이유에 핵심 문법 내용이 없으면 이유 점수 0'] } });
    }
    return null;
  },

  /* ---------- 모의 시험 창 서술형 칸: 범위 안 내 문장 · 조건 상황 ---------- */
  rangeStatHtml(mt) {
    if (!mt.sel.size) return '';
    const sc = this.sentCands(mt.passages(), mt.examId);
    const all = sc.inPass.concat(sc.single);
    if (!all.length) return '범위 안에 서술형 탭 문장이 없어요 → 영작 칸은 어법·어휘·빈칸·요약으로 대신 나가요.';
    const ok = all.filter(z => Essays.condOf(z.m.id, z.s.id, z.s.en)).length, no = all.length - ok;
    return `범위 안 내 문장 <b>${all.length}</b>개 · 조건 완료 <b>${ok}</b>` + (no ? ` · <span class="mx-ewarn">조건 없음 ${no} (기본 배열형으로 나가요 — 서술형 탭에서 조건을 만드세요)</span>` : ' ✓')
      + (sc.lost.length ? ` · <span class="mx-ewarn">본문에서 못 찾은 문장 ${sc.lost.length}</span>` : '');
  },

  /* ---------- 배점: 서술형 총점을 유형 비율로 정수 배분 (합 = 총점) ---------- */
  scores(items, total) {
    const T = Math.round(+total || 0);
    if (!items.length || T <= 0) return null;
    const w = items.map(e => this.WEIGHT[e.type] || 4), W = w.reduce((a, b) => a + b, 0);
    const raw = w.map(x => T * x / W), s = raw.map(Math.floor);
    let left = T - s.reduce((a, b) => a + b, 0);
    raw.map((v, i) => ({ i, f: v - Math.floor(v) })).sort((a, b) => b.f - a.f || a.i - b.i).forEach(({ i }) => { if (left > 0) { s[i]++; left--; } });
    for (let i = 0; i < s.length; i++) if (s[i] < 1) { const j = s.indexOf(Math.max(...s)); if (s[j] > 1) { s[j]--; s[i]++; } }
    return s;
  },

  /* ---------- 기록 세트 다시 만들기 (키 → 문항) ---------- */
  fromKeys(keys, hard) {
    const rnd = Inserts.rng(7);
    const all = new Map();
    const ps = [];
    Banks.dataMats().forEach((d, mi) => {
      const by = new Map();
      d.its.forEach(x => { all.set(x.key, x); if (!by.has(x.gk)) by.set(x.gk, { gk: x.gk, m: d.m, num: x.num, mi, items: [] }); by.get(x.gk).items.push(x); });
      by.forEach(p => ps.push(p));
    });
    const pOf = (gk) => ps.find(p => p.gk === gk);
    const sc = this.sentCands(ps, '');
    const out = [];
    (keys || []).forEach(k => {
      const [, t, rest] = /^E\|(\w+)\|(.*)$/.exec(k) || [];
      if (!t) return;
      let e = null;
      if (t === 'ul' || t === 'bl' || t === 'sg') {
        const z = sc.inPass.find(c => c.s.id === rest);
        if (z && t !== 'sg') e = this.mkWr(t, z, hard, rnd);
        else {
          const z2 = z || sc.single.find(c => c.s.id === rest);
          if (z2) e = this.mkWr('sg', z2.p ? { s: z2.s, g: z2.g, m: z2.m, gk: z2.p.gk } : z2, hard, rnd);
        }
      } else {
        const ks = rest.split('+'), x = all.get(ks[0]); if (!x) return;
        const p = pOf(x.gk); if (!p) return;
        const bk = this.bankCands(p);
        if (t === 'gr') {
          const A = bk.gr.find(y => y.key === ks[0]), B = ks[1] ? bk.gr.find(y => y.key === ks[1]) : null;
          if (A) e = this.mkGr({ type: t, m: p.m, num: p.num, mi: p.mi, gk: p.gk, src: this.srcOf(p.m, p.num) }, B ? [A, B] : [A], new Set(), () => 0, A);
        } else {
          const only = { gr: [], vo: [], fill: [], sum: [] };
          only[t] = (bk[t] || []).filter(y => y.key === ks[0]);
          if (only[t].length) e = this.mkBk(t, p, only, new Set(), rnd);
        }
      }
      if (e) out.push(e);
    });
    return out;
  },

  /* =========================================================
     종이
     ========================================================= */
  seg(s) {
    if (s.ko !== undefined) return `<b class="es-al">(A)</b> <u class="es-ko">${esc(s.ko)}</u>`;
    if (s.eb !== undefined) return `<b class="es-al">(A)</b><span class="es-eb"></span>`;
    if (s.mk !== undefined) return `<span class="bk-mk">${s.mk}</span><u>${esc(s.u)}</u>`;
    return Banks.seg(s);
  },
  qHtml(e, no, pt) {
    const head = `<div class="in-qh"><span class="in-no">서술형 ${no}.</span><span class="in-src">${esc(e.src)}</span>${pt != null ? `<span class="bk-pt">[${pt}점]</span>` : ''}</div>`;
    const stem = `<div class="bk-stem">${esc(e.stem)}</div>`;
    const body = e.paras ? e.paras.map(p => `<p class="in-tx">${p.map(s => this.seg(s)).join('')}</p>`).join('') : '';
    const ko = e.ko ? `<div class="es-kobox">${esc(e.ko)}</div>` : '';
    const sum = e.sum ? `<div class="bk-arrow">↓</div><div class="bk-sum">${e.sum.map(s => Banks.seg(s)).join('')}</div>` : '';
    const boxes = (e.boxes || []).map(b => `<div class="es-box"><span class="es-bh">&lt;${esc(b.h)}&gt;</span>${b.list ? `<span class="es-chunks">${b.list.map(esc).join(' <span class="es-sl">/</span> ')}</span>`
      : `<ul>${b.lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>`}</div>`).join('');
    // 답 칸: '___' 는 남은 폭을 채우는 밑줄, '(   )' 는 기호 칸
    const fline = (l) => l[0] === '!' ? `<div class="es-form es-raw">${esc(l.slice(1))}</div>` : `<div class="es-form">${esc(l).replace(/\(\s+\)/g, '<span class="es-par">(<span></span>)</span>').replace(/_{3,}/g, '<span class="es-u"></span>')}</div>`;
    const form = e.form ? e.form.map(fline).join('')
      : `<div class="es-ans">${e.type === 'ul' || e.type === 'bl' ? '<b class="es-al">(A)</b>' : ''}${'<div class="es-line"></div>'.repeat(e.lines || 2)}</div>`;
    return `<div class="in-q es-q">${head}${stem}${ko}${body}${sum}${boxes}${form}</div>`;
  },
  akHtml(e, no, pt) {
    return `<div class="bk-ak"><div class="bk-akh"><b>서술형 ${no}.</b><span class="bk-aks">${esc(e.src)} · ${esc(this.tName(e.type))}${pt != null ? ` · ${pt}점` : ''}${e.plain ? ' · 기본 배열형' : ''}</span></div>
      ${e.answer.lines.map(l => `<p class="bk-akx">${esc(l)}</p>`).join('')}
      <p class="bk-akx es-ded">[채점] ${e.answer.deduct.map(esc).join(' / ')}</p></div>`;
  },
  // 쪽 나누기 → { qs:[본문], ak:[본문] }
  async paginate(items, scores, total) {
    const key = items.map(e => e.key).join('|') + '#' + (scores || []).join(',') + '#' + total;
    if (this._cache && this._cache.key === key) return this._cache;
    await Inserts.fontsReady();
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-20000px;top:0;visibility:hidden;pointer-events:none;z-index:-1';
    document.body.appendChild(host);
    try {
      const pt = scores ? ` · 총점 ${total}점` : '';
      const qs = Banks.flow(host, items.map((e, i) => this.qHtml(e, i + 1, scores ? scores[i] : null)), 'in-qs', `<div class="in-dir"><span class="pn-tag">서술형 · ${items.length}문항${pt}</span><span>답은 답안 칸에 쓰시오.</span></div>`);
      const ak = Banks.flow(host, items.map((e, i) => this.akHtml(e, i + 1, scores ? scores[i] : null)), 'in-aks', `<div class="in-dir"><span class="pn-tag">서술형 정답 · 채점 기준 · ${items.length}문항${pt}</span></div>`);
      this._cache = { key, qs, ak };
      return this._cache;
    } finally { host.remove(); }
  },
  PAPER_CSS: `
.pn-sheet .es-q .in-tx{margin-bottom:1mm}
.pn-sheet .es-al{font-weight:700;margin-right:0.6mm}
.pn-sheet u.es-ko{text-decoration:underline;text-underline-offset:0.6mm;font-family:"Noto Serif KR",serif}
.pn-sheet .es-eb{display:inline-block;min-width:40mm;border-bottom:0.25mm solid #1f272d;margin:0 1mm;line-height:1.1}
.pn-sheet .es-kobox{border:0.25mm solid #39434a;padding:1.4mm 2.2mm;margin:0 0 1.6mm;font-family:"Noto Serif KR",serif;font-size:8.8pt;line-height:1.6;color:#1f272d}
.pn-sheet .es-box{border:0.25mm solid #39434a;padding:1.2mm 2.2mm;margin-top:2mm;font-family:"Noto Serif KR",serif;font-size:8.4pt;line-height:1.55;color:#1f272d}
.pn-sheet .es-bh{font-weight:700;margin-right:1.6mm}
.pn-sheet .es-box ul{margin:0.6mm 0 0;padding-left:4mm}
.pn-sheet .es-box li{margin:0}
.pn-sheet .es-sl{color:#6b747a;margin:0 0.6mm}
.pn-sheet .es-form{margin-top:3mm;display:flex;align-items:flex-end;gap:1.6mm;font-family:"Noto Serif KR",serif;font-size:8.6pt;line-height:1.5;color:#1f272d;white-space:nowrap}
.pn-sheet .es-u{flex:1 1 0;min-width:10mm;border-bottom:0.25mm solid #1f272d;height:5.4mm}
.pn-sheet .es-par > span{display:inline-block;width:7mm}
.pn-sheet .es-raw{white-space:pre-wrap;letter-spacing:0.2mm}
.pn-sheet .es-ans{margin-top:2.4mm;display:flex;flex-wrap:wrap;align-items:flex-end;gap:0 1.4mm}
.pn-sheet .es-ans .es-al{font-size:9pt}
.pn-sheet .es-line{flex:1 0 100%;height:7.2mm;border-bottom:0.25mm solid #1f272d}
.pn-sheet .es-ans .es-al + .es-line{flex:1 0 calc(100% - 8mm)}
.pn-sheet .es-ded{color:#39434a}
`,
  ensureCss() {
    if (document.getElementById('es-paper-css')) return;
    const st = document.createElement('style');
    st.id = 'es-paper-css';
    st.textContent = this.PAPER_CSS;
    document.head.appendChild(st);
  },

  /* =========================================================
     도움말 (변형문제 탭 '?' 버튼 · 모의 시험 창 '?' 버튼)
     ========================================================= */
  help() {
    Modal.open({ title: '모의 시험 · 서술형 사용 안내', size: 'lg es-help', body: this.HELP_HTML, autofocus: false, buttons: [{ text: '닫기', cls: 'primary', primary: true }] });
  },
  HELP_HTML: `<div class="es-hp">
<h3>한눈에 보기</h3>
<p>모의 시험은 <b>객관식 + 서술형</b>을 한 부로 만듭니다. 문항은 새로 만드는 게 아니라 <b>이미 프로그램에 있는 재료</b>에서 골라 조립합니다.</p>
<table><thead><tr><th>재료</th><th>어디에 있나</th><th>무엇에 쓰나</th></tr></thead><tbody>
<tr><td>변형문제 은행</td><td>변형 문제 › <b>변형문제 탭</b>에 올린 파일 (모의고사 회차 · 교과서 과)</td><td>객관식 전부 + 서술형 어법·어휘·빈칸·요약 + 영작 지문</td></tr>
<tr><td>내 문장</td><td>변형 문제 › <b>서술형 탭</b>에 입력한 영어 문장 + 해석</td><td>서술형 영작 (정답 = 내 문장)</td></tr>
<tr><td>조건 파일</td><td>서술형 탭 <b>조건 파일 올리기</b> (Claude가 만든 파일)</td><td>영작의 &lt;보기&gt; · &lt;조건&gt; · 감점 기준</td></tr>
</tbody></table>

<h3>서술형 7가지 유형</h3>
<table><thead><tr><th></th><th>유형</th><th>문제 모양</th><th>재료</th><th>Claude</th></tr></thead><tbody>
<tr><td>①</td><td><b>지문 속 영작 (밑줄 우리말)</b></td><td>원문 지문 속 내 문장 자리가 <b>(A) 우리말 밑줄</b>로 바뀜 → &lt;보기&gt;·&lt;조건&gt;으로 영작</td><td>내 문장 + 은행 지문 + 조건</td><td>조건 필요</td></tr>
<tr><td>②</td><td><b>지문 속 영작 (빈칸)</b></td><td>같은 자리가 <b>(A) 빈칸</b> → 우리말 없이 문맥 + &lt;보기&gt;·&lt;조건&gt;으로 완성</td><td>〃</td><td>조건 필요</td></tr>
<tr><td>③</td><td><b>단문 영작</b></td><td>지문 없이 우리말 문장 + &lt;보기&gt;·&lt;조건&gt;. <b>틀에는 없고</b>, ①② 칸을 지문 속으로 낼 수 없을 때 대신 나감</td><td>내 문장 + 조건</td><td>조건 필요</td></tr>
<tr><td>④</td><td><b>어법 고치기 (2개)</b></td><td>밑줄 ⓐ~ⓔ 중 틀린 것 <b>2개</b>를 찾아 고치고 이유 쓰기</td><td>은행 어법 문항 2개를 합침</td><td>필요 없음</td></tr>
<tr><td>⑤</td><td><b>어휘 고치기</b></td><td>밑줄 ⓐ~ⓔ 중 문맥상 틀린 낱말 1개를 찾아 고치기</td><td>은행 어휘 문항 (원문형)</td><td>필요 없음</td></tr>
<tr><td>⑥</td><td><b>빈칸 쓰기</b></td><td>정답 3단어 이상 = &lt;보기&gt; 단어 <b>배열</b> / 1~2단어 = <b>첫 글자 힌트</b></td><td>은행 빈칸 문항 (원문형)</td><td>필요 없음</td></tr>
<tr><td>⑦</td><td><b>요약 (A)(B) 쓰기</b></td><td>요약문 빈칸 (A)(B). 정답이 본문에 있으면 <b>찾아 쓰기</b>, 없으면 <b>첫 글자</b></td><td>은행 요약 문항</td><td>필요 없음</td></tr>
</tbody></table>
<p class="es-note">①②③은 <b>내가 서술형 탭에 넣어 둔 문장으로만</b> 나옵니다. 문장을 넣지 않은 지문은 ④~⑦로만 쓰입니다.</p>

<h3>평소 할 일 · Claude가 필요한 때</h3>
<ol>
<li><b>변형문제 탭</b>: 은행 파일 올리기 (지금처럼)</li>
<li><b>서술형 탭</b>: 서술형으로 내고 싶은 문장 + 해석 입력 (지금처럼)</li>
<li><b>새 문장을 넣었을 때만</b>: 아래 <b>“조건 파일 만드는 법”</b>대로 (문장마다 한 번)</li>
<li><b>시험지 만들 때</b>: 변형문제 탭 <b>모의 시험</b> → 시험 범위 · 학교 틀 고르기 → 미리보기 → (마음에 안 들면 다시 뽑기) → 인쇄. <b>Claude 필요 없음</b></li>
</ol>
<p class="es-note">조건 파일이 없는 문장도 출제는 됩니다. 코드가 문장을 2~4단어 덩어리로 나눈 <b>기본 배열형</b>(“모두 한 번씩 그대로 배열”)으로 나가고, 정답지에 “기본 배열형”이라고 표시됩니다.</p>

<h3>조건 파일 만드는 법 (새 문장이 생겼을 때)</h3>
<ol>
<li>서술형 탭 맨 위 게이지의 <b>남은 문장 추출하기</b> (또는 <b>추출하기</b> → “조건이 필요한 문장만” 켠 채로) → JSON 파일이 내려받아짐</li>
<li>Claude 창에 그 파일을 올리고 이렇게 말하기:<div class="es-cmd">서술형에서 추출한 파일이야. 조건 파일 만들어줘.</div></li>
<li>Claude가 준 조건 파일을 서술형 탭 <b>조건 파일 올리기</b> → 확인 창에서 “새로 추가 N문장” 등을 보고 <b>저장</b></li>
</ol>
<ul>
<li><b>이미 조건을 만든 문장은 프로그램이 기억합니다.</b> 그래서 추출 파일에는 <b>새 문장 · 고친 문장만</b> 들어가고, Claude는 그것만 작업합니다. 예전 조건 파일이나 작업 파일을 다시 줄 필요가 없습니다 (토큰 절약).</li>
<li>조건은 서버에 <b>동기화 저장</b>되어 다른 PC에서도 그대로 씁니다.</li>
<li>문장 글자를 고치면 그 문장의 조건은 자동으로 <b>“조건 다시 필요”</b>가 되고, 다음 추출에 다시 들어갑니다.</li>
<li>문장을 지우면 그 조건은 다음에 조건 파일을 올릴 때 함께 정리됩니다.</li>
</ul>

<h3>진행 상황은 어디서 보나</h3>
<table><thead><tr><th>어디</th><th>보이는 것</th></tr></thead><tbody>
<tr><td>변형문제 탭 › <b>모의 시험 버튼 왼쪽 칩</b></td><td><b>서술형 조건 32/40 · 남은 8</b> (주황 = 남은 문장 있음, ✓ = 모두 완료). 누르면 서술형 탭으로</td></tr>
<tr><td>탭 이름 <b>서술형</b> 옆</td><td><b>조건 −8</b> (남은 문장이 있을 때만)</td></tr>
<tr><td>서술형 탭 맨 위</td><td>게이지 + “남은 8문장 (새 문장 6 · 고친 문장 2)” + <b>남은 문장 추출하기</b> 버튼</td></tr>
<tr><td>서술형 탭 교재 목록 · 교재 화면</td><td>교재마다 조건 게이지 · 문장마다 <b>서술형 조건 ✓ / 조건 없음 / 조건 다시 필요</b></td></tr>
<tr><td>모의 시험 창 › 서술형 칸</td><td>이번 범위 안 내 문장 수 · 조건 완료 수 · 조건 없는 문장 수</td></tr>
</tbody></table>

<h3>학교 틀</h3>
<ul>
<li><b>객관식</b>: 유형별 문항 수 + 총점 (예: 22문항 80점). 배점은 평균 ±0.6점 안에서 0.1점 계단으로 고르게.</li>
<li><b>서술형</b>: ①②④⑤⑥⑦ 유형별 문항 수 + 서술형 총점 (예: 4문항 20점) + <b>영작 어려운 버전</b> 켜기/끄기.</li>
<li>서술형 배점은 <b>정수</b>. 유형 비율(영작 5 · 어법 6 · 어휘·빈칸·요약 4)대로 총점을 나눔.</li>
<li>틀이 없는 학교의 기본 틀 = 객관식 22문항 80점 + 서술형 4문항 20점 (영작(밑줄) 2 · 어법 1 · 빈칸 1).</li>
</ul>
<table><thead><tr><th>영작</th><th>&lt;보기&gt;</th><th>&lt;조건&gt;</th></tr></thead><tbody>
<tr><td>쉬운 버전 (기본)</td><td>문장 재료를 거의 다 줌</td><td>모두 한 번씩 사용 (어형 변화·단어 추가 가능) + 핵심 구문</td></tr>
<tr><td>어려운 버전 (틀에서 켬)</td><td>핵심어만 줌</td><td>+ 구문 조건 추가 · 단어 수 지정</td></tr>
</tbody></table>

<h3>뽑는 규칙 (답이 새지 않게)</h3>
<ul>
<li><b>서술형은 한 지문에서 한 문항만</b>, 그리고 <b>객관식과 같은 지문을 쓰지 않습니다.</b> (객관식·서술형 모두 원문 글을 보여 주므로, 같은 지문이면 답이 보임)</li>
<li>단문 영작도 그 문장이 들어 있는 지문을 잡습니다 (객관식 지문에서 영어 문장을 베낄 수 있으므로).</li>
<li>순서: <b>서술형이 먼저 지문을 잡고</b> → 객관식은 남은 지문으로 (객관식끼리는 예전 규칙: 글자형은 한 지문 한 번, 대의형 1 + 세부형 1 짝만 두 번).</li>
<li>원문과 변형(약·중·강)은 같은 지문으로 봅니다.</li>
<li>재료는 <b>무작위</b>로 고릅니다. 같은 선택이면 같은 결과, <b>다시 뽑기</b>를 누르면 바뀝니다.</li>
<li>“이 학교에 낸 문항은 빼고 고르기”가 켜져 있으면, 그 학교 출제 기록에 있는 객관식 문항 · 서술형 재료(문장 · 은행 문항)를 먼저 피합니다.</li>
</ul>

<h3>안 될 때는?</h3>
<table><thead><tr><th>상황</th><th>프로그램이 하는 일</th></tr></thead><tbody>
<tr><td>영작 칸인데 범위에 쓸 내 문장이 없음</td><td>어법·어휘·빈칸·요약 중 하나로 <b>대신 채움</b> → 보고에 “대신” 표시</td></tr>
<tr><td>영작 문장의 지문이 객관식·다른 서술형에 이미 쓰임</td><td>다른 문장으로 / 없으면 위처럼 대신</td></tr>
<tr><td>내 문장의 지문이 은행에 없음 (부교재 · 은행에 없는 번호)</td><td>학교 시험 범위를 골랐을 때 그 범위에 들면 <b>③ 단문</b>으로 나감</td></tr>
<tr><td>모의고사 문장을 그 번호 지문 글에서 못 찾음 (오타 등)</td><td><b>③ 단문</b>으로 내고 그 지문은 잡아 둠 → 보고에 표시 (문장 오타를 고치면 지문 속으로 나감)</td></tr>
<tr><td>교과서 문장을 그 과 본문 어디에서도 못 찾음</td><td>어느 본문인지 몰라 <b>쓰지 않음</b> → 보고에 문장 표시 (오타를 고치세요)</td></tr>
<tr><td>지문이 모자람 (범위가 좁음)</td><td>멈추지 않고 <b>낼 수 있는 만큼만</b> 냄 → 객관식·서술형 “틀보다 N문항 적어요”</td></tr>
<tr><td>어법 지문에 짝이 되는 두 번째 틀린 곳이 없음</td><td>틀린 것 <b>1개</b>로 냄 (발문도 “하나”로 바뀜)</td></tr>
</tbody></table>

<h3>필요한 지문 수</h3>
<p><b>객관식이 쓰는 지문 수 + 서술형 문항 수</b>. 예: 객관식 22문항(지문 20개쯤) + 서술형 4문항 → 지문 24개쯤. 모의고사 한 회차 = 18지문, 교과서 한 과 = 본문 수만큼.</p>

<h3>기록 · 다시 인쇄</h3>
<ul>
<li><b>이 세트 기록</b>: 객관식 문항 + 서술형 문항(어떤 문장·은행 문항을 썼는지) + 배점이 같이 남습니다.</li>
<li><b>다시 인쇄</b>: 같은 세트를 그대로 다시 만듭니다 (은행·문장·조건이 바뀌었으면 바뀐 내용으로).</li>
</ul>

<h3>인쇄 순서 (한 부)</h3>
<p>객관식 문제 → 서술형 문제 (→ 양면이면 빈 면) → 객관식 해설 → 서술형 정답·채점 기준 (→ 빈 면)</p>
</div>`,
};

/* 도움말 창 스타일 (테마 변수만 사용) */
(function () {
  const st = document.createElement('style');
  st.textContent = `
.es-help .mg-modal-body { max-height: calc(100vh - 150px); overflow-y: auto; }
.es-hp { font-size: 14px; line-height: 1.65; }
.es-hp h3 { font-size: 15.5px; margin: 18px 0 6px; padding-bottom: 4px; border-bottom: 2px solid var(--accent-soft); color: var(--accent-ink); }
.es-hp h3:first-child { margin-top: 0; }
.es-hp table { width: 100%; border-collapse: collapse; margin: 6px 0; font-size: 13px; }
.es-hp th, .es-hp td { border: 1px solid var(--line); padding: 5px 7px; vertical-align: top; text-align: left; }
.es-hp th { background: var(--tint-strong); font-weight: 700; }
.es-hp ul, .es-hp ol { margin: 4px 0; padding-left: 20px; }
.es-hp li { margin: 3px 0; }
.es-hp .es-note { color: var(--ink-soft); font-size: 13px; }
.es-hp .es-cmd { margin: 6px 0 4px; padding: 8px 12px; border: 1px dashed var(--accent); border-radius: 8px; background: var(--accent-soft); font-weight: 700; user-select: all; }
.bk-helpbtn { min-width: 34px; font-weight: 700; }
`;
  document.head.appendChild(st);
})();
