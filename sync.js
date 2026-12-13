/* =========================================================
   sync.js — 변형 문제 자료 서버 저장 · 자동 동기화 · 원문/판단 보관 · 휴지통 (2026-12-07 서버 방식으로 바꿈)
   · 서버 표 mg77_files (Supabase RPC mg77_files_* · 접속키 확인) — 기록 하나 = 한 줄
       area 'rec' : 이 PC 저장소(IndexedDB 'mg77_bank')의 기록 전부 = Banks.files
                    변형문제(은행 · 삽입 · 순서) · 제목+동반의어 · 수업용 자료 · 단어 시험 · 중등 문법(문장 은행 · 개념정리)
                    id 'R|' + 기록 key, 내용 = 기록 json 을 gzip 으로 줄여서
       area 'src' : 회차(교과서는 과)마다 원문 zip 1개 — id 'S|' + 교재id (다시 올리면 바뀜)
       area 'jdg' : 판단 파일 여러 개 — id 'J|' + 교재id + '|' + 새 번호, kind = 탭 (같은 칸에 같은 이름을 다시 올리면 그것을 바꿈)
       원문·판단은 기기에 받아 두지 않음 (⬇ 누를 때만 받음)
   · 자동 동기화 (기록 'rec'): 서버가 원본, 기기는 받아 둔 사본
       서버 목록(내용 없이)을 받아 이 PC 것과 비교 — 처음엔 전부, 그 뒤로는 바뀐 것만 (Store 가 서버 변경을 받을 때마다 onPull)
         서버에만 있음 → 받음 / 이 PC에만 있음 → 올림 (처음 옮기기도 이것)
         둘 다 있고 내용 다름 → 더 나중에 고친 쪽(at)이 남음
         서버에서 지움 → 이 PC에서도 지움 (이 PC 쪽이 지운 뒤에 고친 것이면 다시 올림)
       이 PC에서 지움 → 서버에 지움을 보냄 (보내지 못하면 'mg77_fsync_del' 에 남겨 두고 다음에 다시)
       내용 비교는 at · updatedAt 을 뺀 내용 지문(hash)
   · 휴지통: 지우거나 다른 내용으로 바뀐 것은 서버 휴지통에 30일 (되살리기 가능)
   · Banks.dbPut / dbDel 이 touch(), Banks.load 가 schedule(), Banks.wipe 가 reset(), Store.pull 이 onPull() 을 부른다
   · 화면: 변형 문제 제목 오른쪽 상태 + [서버 자료관리] (headHtml) → 큰 창 하나에서 모두 관리 (manage)
       회차·과 현황표 (변형문제 n/9 · 제목+동반의어 · 수업용 자료 · 단어 시험 · 원문 · 판단) — 줄을 누르면 원문·판단 올리기·받기·지우기
       원문 = 회차·과마다 하나 (모든 탭이 같이 씀) · 판단 = 탭마다 (kind 'mx' 'nt' 'vt'(tsv 가능), 중등 문법 재료 'gm' — mat 'G:' + 문법키)
       휴지통은 창 안 (되살리기)
   ========================================================= */
const Sync = {
  LS_DEL: 'mg77_fsync_del',           // 아직 서버에 보내지 못한 지움 { key: 지운 시각 }
  MAX_FILE: 30 * 1024 * 1024,         // 원문·판단 zip 한 개 최대 크기
  KIND_LABEL: { '#insert': '변형문제 · 삽입', '#order': '변형문제 · 순서', '#note': '제목+동반의어', '#lesson4': '수업용 자료',
                '#vocab': '단어 시험', '#grammar': '중등 문법 · 문장 은행', '#gnote': '중등 문법 · 개념정리', '#engdef': '중등 영영풀이' },
  // 탑재 칸의 9가지 (모의고사·교과서 같음)
  SLOTS: [['grammar', '어법'], ['vocab', '어휘'], ['gbox+vbox', '어법·어휘 선택'], ['blank+summary', '빈칸·요약'], ['irrelevant', '무관'],
          ['gist+topic+title+claim+implication+mismatch+match', '요지·주제·제목·주장·함축·일치·불일치'], ['variant', '변형 지문'],
          ['#insert', '삽입'], ['#order', '순서']],
  SLOT_SHORT: { 'gist+topic+title+claim+implication+mismatch+match': '대의', 'gbox+vbox': '선택', 'blank+summary': '빈칸요약', variant: '변형' },

  srv: new Map(),         // 서버 목록 id → { id, a, m, nm, k, at, h, n, z, e, x, u }
  since: null,            // 서버 기준 마지막 목록 시각
  listed: false,
  busy: false,
  again: false,
  _t: null,
  _h: new WeakMap(),
  st: { phase: '', done: 0, total: 0, err: '', at: 0 },
  bytes: 0,               // 서버 사용량 (휴지통 포함)
  tn: 0,                  // 휴지통 개수
  _first: true,           // 이 기기에서 처음 맞추는 중 (처음 옮기기 알림용)
  _upBusy: false,

  /* ---------- 상태 ---------- */
  reset() {
    clearTimeout(this._t);
    this.srv = new Map(); this.since = null; this.listed = false; this.busy = false; this.again = false;
    this.st = { phase: '', done: 0, total: 0, err: '', at: 0 }; this.bytes = 0; this.tn = 0; this._first = true;
  },
  delMap() { try { return JSON.parse(localStorage.getItem(this.LS_DEL) || '{}') || {}; } catch (e) { return {}; } },
  setDelMap(o) { try { if (Object.keys(o).length) localStorage.setItem(this.LS_DEL, JSON.stringify(o)); else localStorage.removeItem(this.LS_DEL); } catch (e) { /* 저장소 막힘 */ } },

  /* ---------- 기록 이름 · 내용 지문 ---------- */
  whereName(id) {
    const g = Banks.grp(id);
    if (g) return Banks.gName(g);
    const m = NP.mat(String(id || '').split(Banks.GSEP)[0]);
    return m ? NP.matName(m) : '(지운 교재)';
  },
  label(r) {
    const k = String(r.kind || '');
    if (k === '#grammar' || k === '#gnote') {
      const g = ((k === '#grammar' ? r.bank : r.note) || {}).grammar || {};
      return `${this.KIND_LABEL[k]} — ${g.grade ? g.grade + ' · ' : ''}${g.name || r.gk || ''}`;
    }
    if (k === '#engdef') {
      const s = (r.db || {}).set || {};
      return `${this.KIND_LABEL[k]} — ${[s.grade, s.book].filter(Boolean).join(' ')}${s.lesson != null ? ' · ' + (/^\d+(\.\d+)?$/.test(String(s.lesson)) ? 'Lesson ' + s.lesson : s.lesson) : ''}`;
    }
    return `${this.KIND_LABEL[k] || '변형문제 · ' + Banks.kindName(k)} — ${this.whereName(r.matId)}`;
  },
  fnv(s, h) {
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  },
  fnvB(b, h) {
    for (let i = 0; i < b.length; i++) { h ^= b[i]; h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  },
  hashOf(r) {
    let h = this._h.get(r);
    if (h) return h;
    const s = JSON.stringify(r, (k, v) => (k === 'at' || k === 'updatedAt') ? undefined : v);
    h = this.fnv(s, 2166136261).toString(36) + '.' + this.fnv(s, 3141592653).toString(36) + '.' + s.length.toString(36);
    this._h.set(r, h);
    return h;
  },
  hashBytes(b) { return 'b' + this.fnvB(b, 2166136261).toString(36) + '.' + this.fnvB(b, 3141592653).toString(36) + '.' + b.length.toString(36); },
  tOf(s) { const t = Date.parse(s || ''); return isNaN(t) ? 0 : t; },
  atOf(r) { return r.at || r.updatedAt || new Date(0).toISOString(); },
  rid(key) { return 'R|' + key; },

  /* ---------- 바이트 · base64 · gzip ---------- */
  async pipe(u8, stream) { return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(stream)).arrayBuffer()); },
  canZ() { return typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined'; },
  b64(u8) {
    let s = '';
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
  },
  unb64(s) {
    const bin = atob(String(s || '').replace(/\s+/g, '')), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return u8;
  },
  fmtSize(n) { n = +n || 0; return n >= 1048576 ? (n / 1048576).toFixed(n >= 10485760 ? 0 : 1) + 'MB' : n >= 1024 ? Math.round(n / 1024) + 'KB' : n + 'B'; },

  /* ---------- 서버 호출 ---------- */
  async call(fn, args) {
    const key = Auth.key();
    if (!key) throw new Error('로그인이 필요합니다');
    let r;
    try { r = await Store.rpc(fn, Object.assign({ p_key: key }, args)); }
    catch (e) { throw new Error('네트워크 오류'); }
    if (!r.ok) {
      if (isUnauthorized(r)) { Auth.fail(); throw new Error('인증 오류'); }
      throw new Error(`서버 오류 (${r.status})`);
    }
    Auth.ok();
    return r.json || {};
  },

  /* =========================================================
     자동 동기화 (기록 'rec')
     ========================================================= */
  touch(key, deleted) {
    if (deleted) { const d = this.delMap(); d[key] = new Date().toISOString(); this.setDelMap(d); }
    else { const d = this.delMap(); if (d[key]) { delete d[key]; this.setDelMap(d); } }
    this.schedule(300);
  },
  schedule(ms) { clearTimeout(this._t); this._t = setTimeout(() => this.run(), ms == null ? 800 : ms); },
  // Store.pull 이 서버 변경을 받을 때마다 (다른 기기에서 올리거나 지운 것을 알아챔)
  onPull() { if (Banks.loaded && !Banks.loadErr && Auth.key()) this.schedule(200); },

  async run() {
    if (!Auth.key() || !Banks.loaded || Banks.loadErr) return;
    if (this.busy) { this.again = true; return; }
    this.busy = true; this.again = false;
    let changed = false;
    const wasListed = this.listed;
    try {
      this.cleanOld();
      await this.list();
      changed = await this.reconcile();
      this.st.err = ''; this.st.at = Date.now();
    } catch (e) {
      this.st.err = (e && e.message) || '알 수 없는 오류';
    } finally {
      this.busy = false; this.st.phase = '';
      this.paint();
    }
    if (changed || (!wasListed && this.listed)) this.refresh();     // 처음 서버 목록을 받으면 보관칸·현황표를 다시 그림
    if (this.again) this.schedule(50);
  },
  // 서버 목록 (처음엔 전부, 그 뒤로는 바뀐 것만 — 10초 겹쳐서)
  async list() {
    const since = this.since ? new Date(this.tOf(this.since) - 10000).toISOString() : null;
    const res = await this.call('mg77_files_list', { p_since: since });
    if (!res.ok) throw new Error('서버 목록을 받지 못했습니다');
    (res.rows || []).forEach(r => this.srv.set(r.id, r));
    this.since = res.now || this.since;
    this.bytes = +res.bytes || 0; this.tn = +res.tn || 0;
    this.listed = true;
  },
  async reconcile() {
    const files = Banks.files, dels = this.delMap();
    let changed = false;
    // 1) 이 PC에서 지운 것 → 서버로
    for (const key of Object.keys(dels)) {
      if (files.has(key)) { delete dels[key]; continue; }            // 다시 생긴 것
      const row = this.srv.get(this.rid(key));
      if (!row || row.x) { delete dels[key]; continue; }             // 서버에 없음
      const res = await this.call('mg77_files_del', { p_ids: [this.rid(key)], p_at: dels[key] });
      if (!res.ok) throw new Error('서버에서 지우지 못했습니다');
      if (res.n) this.srv.set(row.id, Object.assign({}, row, { x: true, at: dels[key], h: '', z: 0 }));
      delete dels[key];                                               // 건너뜀(서버 쪽이 더 나중) → 아래에서 다시 받음
    }
    this.setDelMap(dels);
    // 2) 비교
    const down = [], up = [], rm = [];
    this.srv.forEach(row => {
      if (row.a !== 'rec') return;
      const key = row.id.slice(2), L = files.get(key);
      if (dels[key]) return;
      if (row.x) {
        if (L) { if (this.tOf(this.atOf(L)) > this.tOf(row.at)) up.push(key); else rm.push({ key, h: this.hashOf(L) }); }
        return;
      }
      if (!L) { down.push({ row, h: null }); return; }
      if (this.hashOf(L) === row.h) return;
      if (this.tOf(this.atOf(L)) > this.tOf(row.at)) up.push(key); else down.push({ row, h: this.hashOf(L) });
    });
    files.forEach((r, key) => { if (!this.srv.has(this.rid(key)) && !dels[key]) up.push(key); });
    const total = down.length + up.length + rm.length;
    if (!total) { this._first = false; return false; }
    this.st.total = total; this.st.done = 0;
    // 3) 서버에서 지운 것 → 이 PC에서도
    for (const { key, h } of rm) {
      const cur = files.get(key);
      if (cur && this.hashOf(cur) === h) { await Banks.dbDel(key, true); changed = true; }
      this.st.done++;
    }
    // 4) 받기 (한 번에 3MB · 50개까지)
    this.st.phase = 'down'; this.paint();
    for (let i = 0; i < down.length;) {
      const batch = []; let sz = 0;
      while (i < down.length && batch.length < 50 && (!batch.length || sz + (+down[i].row.z || 0) <= 3 * 1048576)) { sz += +down[i].row.z || 0; batch.push(down[i++]); }
      const res = await this.call('mg77_files_get', { p_ids: batch.map(b => b.row.id) });
      if (!res.ok) throw new Error('서버에서 받지 못했습니다');
      const got = new Map((res.rows || []).map(r => [r.id, r]));
      for (const b of batch) {
        const g = got.get(b.row.id);
        this.st.done++; this.paint();
        if (!g) continue;                                             // 그 사이 지워짐 → 다음 목록에서 처리
        const key = b.row.id.slice(2), cur = files.get(key);
        if ((cur ? this.hashOf(cur) : null) !== b.h) continue;        // 그 사이 이 PC에서 바뀜 → 다음에 다시 비교
        let rec;
        try { rec = JSON.parse(new TextDecoder('utf-8').decode(await this.open(g))); } catch (e) { rec = null; }
        if (!rec || rec.key !== key) continue;
        await Banks.dbPut(rec, true);
        this.srv.set(b.row.id, Object.assign({}, this.srv.get(b.row.id) || b.row, { h: this.hashOf(rec), at: g.at, x: false }));
        changed = true;
      }
    }
    // 5) 올리기 (처음 옮기기 포함)
    this.st.phase = 'up'; this.paint();
    let nUp = 0;
    for (const key of up) {
      const r = files.get(key);
      this.st.done++; this.paint();
      if (!r) continue;
      if (await this.putRec(r)) nUp++;
      else this.again = true;                                         // 서버 쪽이 더 나중 → 한 번 더 비교해서 받음
    }
    if (this._first && nUp > 1) toast(`이 PC 자료 ${nUp}개를 서버에 올렸어요. 이제 다른 기기와 자동으로 같아져요.`);
    this._first = false;
    return changed;
  },
  // 기록 하나 올리기 → true / 서버 쪽이 더 나중이면 false
  async putRec(r) {
    const json = new TextEncoder().encode(JSON.stringify(r));
    let data = json, enc = 'raw';
    if (this.canZ()) { try { data = await this.pipe(json, new CompressionStream('gzip')); enc = 'gz'; } catch (e) { data = json; enc = 'raw'; } }
    const h = this.hashOf(r), at = this.atOf(r);
    const res = await this.call('mg77_files_put', { p_id: this.rid(r.key), p_area: 'rec', p_mat: String(r.matId || ''), p_name: this.label(r),
      p_kind: String(r.kind || ''), p_at: at, p_h: h, p_n: json.length, p_enc: enc, p_b64: this.b64(data), p_force: false });
    if (!res.ok) { if (res.reason === 'newer') return false; throw new Error(`서버에 올리지 못했습니다 (${res.reason || '알 수 없음'})`); }
    this.srv.set(this.rid(r.key), { id: this.rid(r.key), a: 'rec', m: String(r.matId || ''), nm: this.label(r), k: String(r.kind || ''), at, h, n: json.length, z: data.length, e: enc, x: false, u: res.u });
    return true;
  },
  // 받은 줄 → 원래 바이트
  async open(g) {
    const u8 = this.unb64(g.d);
    if (g.e !== 'gz') return u8;
    if (!this.canZ()) throw new Error('이 브라우저는 압축을 풀지 못합니다 (크롬 최신판에서 해 보세요)');
    return this.pipe(u8, new DecompressionStream('gzip'));
  },
  // 받은 자료가 바뀌면: 캐시를 비우고 변형 문제 화면이면 다시 그림 (입력 중이면 끝난 뒤)
  refresh() {
    this.mgRender();                                                  // 서버 자료관리 창이 열려 있으면 다시 그림
    Banks._cache = null;
    if (typeof Grammar !== 'undefined') Grammar._cache = null;
    if (typeof Notes !== 'undefined') Notes._cache = null;
    if (App.page !== 'variants') return;
    if (App.isEditingMain() || (typeof Grammar !== 'undefined' && Grammar.editing)) App._needRender = true;
    else App.render();
  },
  // 예전 방식(기기 목록 · 전체 내려받기)의 흔적 정리 — 서버의 기기 목록(meta 'syncdev')과 이 PC의 기기 이름
  cleanOld() {
    if (this._cleaned || !Store.firstPullDone) return;
    this._cleaned = true;
    try { Store.where('meta', r => r.kind === 'syncdev').forEach(r => Store.del('meta', r.id)); } catch (e) { /* 다음에 */ }
    try { localStorage.removeItem('mg77sync_dev'); localStorage.removeItem('mg77sync_name'); } catch (e) { /* 저장소 막힘 */ }
  },

  /* =========================================================
     화면 — 변형 문제 제목 오른쪽 (상태 · [서버 자료관리])
     ========================================================= */
  // Variants.headHtml 이 부름: 저장소를 아직 안 열었으면 열고 다시 그림
  ensure() {
    if (Banks.loaded) return true;
    if (!this._loading) {
      this._loading = true;
      Banks.load().then(() => { this._loading = false; if (App.page === 'variants') App.render(); });
    }
    return false;
  },
  headHtml() { return `<div class="x7-sync">${this.statusHtml()}</div>`; },
  stateHtml() {
    const st = this.st;
    if (!Banks.loaded) return '<span class="x7-sst soft">불러오는 중…</span>';
    if (Banks.loadErr) return '<span class="x7-sst warn">이 PC의 저장소를 열지 못했습니다</span>';
    if (this.busy && st.total) return `<span class="x7-sst soft">↻ 서버와 맞추는 중… ${st.done}/${st.total}</span>`;
    if ((this.busy || !this.listed) && !st.err) return '<span class="x7-sst soft">↻ 서버 확인 중…</span>';
    if (st.err) return `<button type="button" class="x7-sst bad x7-retry" data-x7f="retry" title="누르면 다시 해요">⚠ 서버 동기화 실패 — ${esc(st.err)} (다시)</button>`;
    const t = st.at ? new Date(st.at) : null;
    return `<span class="x7-sst ok" title="변형 문제 자료는 서버에 저장되어 모든 기기에서 자동으로 같아져요">✓ 서버 동기화됨${t ? ` ${pad(t.getHours())}:${pad(t.getMinutes())}` : ''}</span>`
      + `<span class="x7-sst soft" title="서버에 저장된 변형 문제 자료 (휴지통 포함) · 무료 한도 500MB">${this.fmtSize(this.bytes)}</span>`;
  },
  statusHtml() {
    this.ensure();
    return this.stateHtml() + '<button type="button" class="btn" data-x7f="manage" title="회차·과마다 탑재 현황 · 원문 · 판단 파일 · 휴지통을 한 곳에서 관리해요">서버 자료관리</button>'
      + '<button type="button" class="btn" data-x7f="guide" title="탭마다 Claude에게 무슨 파일을 주고 뭐라고 말하면 만들어 주는지 봐요 (복사 가능)">제작 문구 안내</button>';
  },
  paint() {
    const el = $('#main .x7-sync'); if (el) el.innerHTML = this.statusHtml();
    const mg = this._mg && $('[data-mgst]', this._mg.m.body); if (mg) mg.innerHTML = this.stateHtml();
  },
  // Variants.commonClick 이 부름. 처리했으면 true
  click(e) {
    const b = e.target.closest('[data-x7f]'); if (!b || b.disabled) return false;
    const a = b.dataset.x7f;
    if (a === 'retry') { this.st.err = ''; this.paint(); this.run(); }
    else if (a === 'manage') this.manage();
    else if (a === 'guide') Variants.guide();
    return true;
  },

  /* =========================================================
     서버 자료관리 (큰 창) — 모의고사·교과서 현황표 + 중등 문법 + 휴지통
       회차·과마다: 변형문제 n/9 · 제목+동반의어 · 수업용 자료 · 단어 시험 · 원문 · 판단 (줄을 누르면 펼침)
       원문 = 회차마다 하나 (모든 탭이 같이 씀) · 판단 = 탭마다 (kind 'mx' 변형문제 · 'nt' 제목+동반의어 · 'vt' 단어 시험(tsv 가능) · 'gm' 중등 문법 재료)
     ========================================================= */
  TABS: { mx: '변형문제', nt: '제목+동반의어', vt: '단어 시험', gm: '중등 문법' },
  jk(r) { return r.k || 'mx'; },                     // 예전에 kind 없이 올린 판단 = 변형문제
  filesOf(mat, area) {
    const out = [];
    this.srv.forEach(r => { if (r.a === area && r.m === mat && !r.x) out.push(r); });
    return out.sort((a, b) => String(a.nm).localeCompare(String(b.nm), 'ko', { numeric: true }));
  },
  jdgOf(mat, k) { return this.filesOf(mat, 'jdg').filter(r => this.jk(r) === k); },
  gmMat(gk) { return 'G:' + gk; },
  gmItem(gk) { return (typeof Grammar !== 'undefined' ? Grammar.list() : []).find(x => x.gk === gk) || null; },
  // 변형문제 9칸 → { have:[[k,이름]], miss:[[k,이름]], extra:[이름], n }
  slotsOf(mat) {
    const f = Banks.files, have = [], miss = [];
    this.SLOTS.forEach(([k, nm]) => {
      const ok = f.has(mat + '|' + k) || (k === 'irrelevant' && f.has(mat + '|insert+order+irrelevant'));
      (ok ? have : miss).push([k, nm]);
    });
    const known = new Set(this.SLOTS.map(s => s[0]).concat('insert+order+irrelevant'));
    const extra = [];
    f.forEach(r => { if (r.matId === mat && !known.has(r.kind) && String(r.kind)[0] !== '#') extra.push(Banks.kindName(r.kind)); });
    return { have, miss, extra, n: have.length };
  },
  gauge(n, all) {
    const p = Math.round(100 * n / all);
    return `<span class="x7-gauge${n === all ? ' full' : ''}" title="${n}/${all}"><i style="width:${p}%"></i></span>`;
  },
  gInfo(m) {
    const id = m.id, f = Banks.files, sl = this.slotsOf(id);
    const nt = f.has(id + '|#note'), l4 = !m.isText && f.has(id + '|#lesson4'), vt = f.has(id + '|#vocab');
    const src = this.filesOf(id, 'src')[0] || null;
    const jd = { mx: this.jdgOf(id, 'mx'), nt: this.jdgOf(id, 'nt'), vt: this.jdgOf(id, 'vt') };
    const nj = jd.mx.length + jd.nt.length + jd.vt.length;
    return { m, id, sl, nt, l4, vt, src, jd, nj, any: !!(sl.n || sl.extra.length || nt || l4 || vt || src || nj) };
  },

  manage() {
    if (this._mg && !this._mg.m.closed) return;
    const st = { open: new Set(), all: false, m: null };
    this._mg = st;
    st.m = Modal.open({
      title: '서버 자료관리', size: 'xl x7-mg', autofocus: false,
      body: '<div data-mgc></div><input type="file" data-x7in hidden>',
      onMount: (b) => {
        b.addEventListener('click', (e) => this.mgClick(e));
        const inp = $('[data-x7in]', b);
        inp.addEventListener('change', () => {
          const fs = [...(inp.files || [])], t = this._pick;
          inp.value = ''; this._pick = null;
          if (fs.length && t) this.uploadFiles(t.mat, t.area, t.kind, fs);
        });
      },
      buttons: [{ text: '닫기', cls: 'primary', primary: true }],
      onClose: () => { if (this._mg === st) this._mg = null; },
    });
    this.mgRender();
    if (!Banks.loaded) Banks.load().then(() => this.mgRender());
    if (!this.listed && !this.busy) this.run();
  },
  mgRender() {
    const c = this._mg && !this._mg.m.closed && $('[data-mgc]', this._mg.m.body);
    if (c) c.innerHTML = this.mgHtml();
  },
  fileLine(r) {
    return `<div class="x7-file"><span class="x7-fn" title="${esc(r.nm)}">${esc(r.nm)}</span><span class="small soft">${this.fmtSize(r.n)}</span>
      <button type="button" class="btn sm ghost" data-mg="get" data-id="${esc(r.id)}" title="내려받기">⬇</button><button type="button" class="btn sm ghost danger" data-mg="del" data-id="${esc(r.id)}" title="지우기 (휴지통 30일)">✕</button></div>`;
  },
  // 판단 칸 하나 (k = mx · nt · vt · gm)
  jdgBox(mat, k, list, ready) {
    return `<div class="x7-jd"><div class="x7-bh"><b>${this.TABS[k]}</b><span class="x7-an ${list.length ? 'ok' : 'none'}">${list.length}개</span>
        ${list.length ? `<span class="small soft">${this.fmtSize(list.reduce((n, r) => n + (+r.n || 0), 0))}</span>` : ''}<span style="flex:1"></span>
        ${list.length > 1 ? `<button type="button" class="btn sm ghost" data-mg="getk" data-mat="${esc(mat)}" data-k="${k}" title="모두 zip 하나로">⬇ 모두</button>` : ''}
        <button type="button" class="btn sm" data-mg="up-jdg" data-mat="${esc(mat)}" data-k="${k}" ${ready ? '' : 'disabled'} title="${k === 'vt' ? 'tsv 또는 zip' : 'zip'} · 여러 개 한 번에 · 이름은 상관없음 · 같은 이름이면 바뀜">올리기</button></div>
      ${list.length ? `<div class="x7-flist">${list.map(r => this.fileLine(r)).join('')}</div>` : '<div class="small muted x7-none">없음</div>'}</div>`;
  },
  mgHtml() {
    const st = this._mg, ready = this.listed;
    let h = `<div class="x7-mgtop"><span data-mgst>${this.stateHtml()}</span><span style="flex:1"></span>
      <label class="small x7-chk"><input type="checkbox" data-mgall ${st.all ? 'checked' : ''}> 자료 없는 회차·과도 보기</label>
      <button type="button" class="btn sm ghost" data-mg="trash" title="지우거나 바뀐 자료 · 30일 보관 · 되살리기">휴지통${this.tn ? ` ${this.tn}` : ''}</button></div>
      <p class="small muted" style="margin:0 0 8px">원문은 회차·과마다 하나를 모든 탭이 같이 써요. 판단 파일은 탭마다 따로 두어요. 탑재 json은 각 탭의 “파일 올리기”로 올려요. 줄을 누르면 펼쳐져요.</p>`;
    if (!Banks.loaded) return h + '<div class="empty">불러오는 중…</div>';
    const ok = (b, na) => na ? '<span class="x7-an none">·</span>' : (b ? '<span class="x7-an ok">✓</span>' : '<span class="x7-an none">–</span>');
    const rows = Banks.groups().map(m => this.gInfo(m)).filter(x => st.all || x.any);
    h += '<h4 class="x7-h">모의고사 · 교과서</h4>';
    if (!rows.length) h += '<div class="empty">아직 자료가 없어요. “자료 없는 회차·과도 보기”를 켜면 원문·판단 파일을 먼저 올릴 수 있어요.</div>';
    else h += `<div class="tbl-wrap"><table class="tbl compact x7-ov"><thead><tr><th>종류</th><th>회차·과</th><th>변형문제</th><th class="c">제목+동반의어</th><th class="c">수업용 자료</th><th class="c">단어 시험</th><th class="c">원문</th><th>판단</th><th></th></tr></thead><tbody>${rows.map(x => {
      const open = st.open.has(x.id), m = x.m;
      const tip = `있음: ${x.sl.have.map(y => y[1]).join(', ') || '없음'}\n없음: ${x.sl.miss.map(y => y[1]).join(', ') || '없음'}`;
      const jd = ['mx', 'nt', 'vt'].filter(k => x.jd[k].length).map(k => `${k === 'mx' ? '변형' : k === 'nt' ? '제목동반' : '단어'} ${x.jd[k].length}`).join(' · ');
      let r = `<tr class="click${open ? ' x7-on' : ''}" data-mgrow="${esc(x.id)}"><td class="nowrap"><span class="np-tag ${m.type}">${MAT_TYPE[m.type]}</span></td><td class="nowrap"><b>${esc(Banks.gName(m))}</b></td>
        <td class="nowrap" title="${esc(tip)}">${this.gauge(x.sl.n, 9)} <span class="x7-an">${x.sl.n}/9</span></td>
        <td class="c">${ok(x.nt)}</td><td class="c">${ok(x.l4, m.isText)}</td><td class="c">${ok(x.vt)}</td><td class="c">${ok(x.src)}</td>
        <td class="small">${jd || '<span class="x7-an none">–</span>'}</td><td class="c x7-tog">${open ? '▾' : '▸'}</td></tr>`;
      if (open) r += `<tr class="x7-detr"><td colspan="9">${this.detHtml(x, ready)}</td></tr>`;
      return r;
    }).join('')}</tbody></table></div>`;
    // 중등 문법
    const gl = typeof Grammar !== 'undefined' ? Grammar.list() : [];
    h += '<h4 class="x7-h">중등 문법</h4>';
    if (!gl.length) h += '<div class="small muted">올린 문법이 없어요 (중등 문법문제 탭에서 올려요).</div>';
    else h += `<div class="tbl-wrap"><table class="tbl compact x7-ov"><thead><tr><th>문법</th><th class="c">문장 은행</th><th class="c">개념정리</th><th>재료</th><th></th></tr></thead><tbody>${gl.map(x => {
      const mat = this.gmMat(x.gk), list = this.jdgOf(mat, 'gm'), open = st.open.has(mat);
      let r = `<tr class="click${open ? ' x7-on' : ''}" data-mgrow="${esc(mat)}"><td class="nowrap"><b>${esc(Grammar.label(x))}</b></td><td class="c">${ok(x.bank)}</td><td class="c">${ok(x.rec)}</td>
        <td class="small">${list.length ? `${list.length}개` : '<span class="x7-an none">–</span>'}</td><td class="c x7-tog">${open ? '▾' : '▸'}</td></tr>`;
      if (open) r += `<tr class="x7-detr"><td colspan="5"><div class="x7-det">${this.jdgBox(mat, 'gm', list, ready).replace('<b>중등 문법</b>', '<b>재료 (판단 파일)</b>')}</div>
        <div class="x7-allbar"><span class="small soft">문장 은행 · 개념정리 json · 재료를 zip 하나로</span><button type="button" class="btn sm" data-mg="gall" data-mat="${esc(mat)}" ${ready ? '' : 'disabled'}>⬇ 전체 받기</button></div></td></tr>`;
      return r;
    }).join('')}</tbody></table></div>`;
    return h;
  },
  detHtml(x, ready) {
    const mat = x.id, chip = ([k, nm], on) => `<span class="x7-slot${on ? ' on' : ''}" title="${esc(nm)}${on ? '' : ' — 없음'}">${esc(this.SLOT_SHORT[k] || nm)}</span>`;
    return `<div class="x7-det">
      <div class="x7-box"><div class="x7-bh"><b>변형문제</b>${this.gauge(x.sl.n, 9)}<span class="x7-an">${x.sl.n}/9</span></div>
        <div class="x7-slots">${this.SLOTS.map(s => chip(s, x.sl.have.some(y => y[0] === s[0]))).join('')}${x.sl.extra.map(e => `<span class="x7-slot on">${esc(e)}</span>`).join('')}</div>
        <div class="small soft" style="margin-top:6px">탑재 json은 각 탭의 “파일 올리기”로</div></div>
      <div class="x7-box"><div class="x7-bh"><b>원문</b><span class="x7-an ${x.src ? 'ok' : 'none'}">${x.src ? '✓' : '–'}</span><span style="flex:1"></span>
          <button type="button" class="btn sm" data-mg="up-src" data-mat="${esc(mat)}" ${ready ? '' : 'disabled'} title="원문 zip (passages·sentences·fixes) — 있던 것은 바뀌어요">${x.src ? '바꾸기' : '올리기'}</button></div>
        ${x.src ? this.fileLine(x.src) : '<div class="small muted x7-none">없음</div>'}
        <div class="small soft" style="margin-top:6px">모든 탭이 같은 원문을 써요</div></div>
      <div class="x7-box x7-wide"><div class="x7-bh"><b>판단 파일</b><span class="small soft">탭마다 따로</span></div>
        ${['mx', 'nt', 'vt'].map(k => this.jdgBox(mat, k, x.jd[k], ready)).join('')}</div>
    </div>
    <div class="x7-allbar"><span class="small soft">탑재 json (모든 탭) · 원문 · 판단을 zip 하나로</span>
      <button type="button" class="btn sm" data-mg="all" data-mat="${esc(mat)}" ${ready ? '' : 'disabled'}>⬇ 이 ${Banks.gWord(x.m)} 전체 받기</button></div>`;
  },
  mgClick(e) {
    const t = e.target;
    if (t.matches && t.matches('[data-mgall]')) { this._mg.all = t.checked; this.mgRender(); return; }
    const b = t.closest('[data-mg]');
    if (b) {
      if (b.disabled) return;
      const a = b.dataset.mg, id = b.dataset.id || '', mat = b.dataset.mat || '', k = b.dataset.k || '';
      if (a === 'trash') this.trashDlg();
      else if (a === 'up-src') this.pick(mat, 'src', '');
      else if (a === 'up-jdg') this.pick(mat, 'jdg', k);
      else if (a === 'get') this.downloadFile(id);
      else if (a === 'del') this.delFile(id);
      else if (a === 'getk') this.downloadKind(mat, k);
      else if (a === 'all') this.downloadAll(mat);
      else if (a === 'gall') this.downloadGrammar(mat);
      return;
    }
    if (t.closest('[data-x7f="retry"]')) { this.st.err = ''; this.paint(); this.run(); return; }
    const row = t.closest('[data-mgrow]');
    if (row) { const s = this._mg.open, id = row.dataset.mgrow; if (s.has(id)) s.delete(id); else s.add(id); this.mgRender(); }
  },
  pick(mat, area, kind) {
    const inp = this._mg && $('[data-x7in]', this._mg.m.body); if (!inp) return;
    this._pick = { mat, area, kind };
    inp.multiple = area === 'jdg';
    inp.accept = area === 'jdg' && kind === 'vt' ? '.tsv,.txt,.zip' : '.zip,application/zip';
    inp.click();
  },

  /* =========================================================
     원문 · 판단 파일 — 올리기 · 받기 · 지우기
     ========================================================= */
  // zip 파일 안의 이름 목록 (중앙 목록만 읽음) — zip 이 아니면 null
  zipNames(u8) {
    if (u8.length < 22 || u8[0] !== 0x50 || u8[1] !== 0x4b) return null;
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let eo = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 22 - 65535); i--) if (dv.getUint32(i, true) === 0x06054b50) { eo = i; break; }
    if (eo < 0) return null;
    const n = dv.getUint16(eo + 10, true), out = [], utf8 = new TextDecoder('utf-8'), cp = (() => { try { return new TextDecoder('euc-kr'); } catch (e) { return utf8; } })();
    let p = dv.getUint32(eo + 16, true);
    for (let i = 0; i < n && p + 46 <= u8.length; i++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      const fl = dv.getUint16(p + 8, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
      out.push(((fl & 0x800) ? utf8 : cp).decode(u8.subarray(p + 46, p + 46 + nl)));
      p += 46 + nl + xl + cl;
    }
    return out;
  },
  // 글자 파일(tsv)인지: 0 바이트가 없고 UTF-8 로 읽힘
  isText(u8) {
    if (!u8.length || (u8[0] === 0x50 && u8[1] === 0x4b)) return false;
    const head = u8.subarray(0, Math.min(u8.length, 65536));
    if (head.includes(0)) return false;
    try { new TextDecoder('utf-8', { fatal: true }).decode(head.subarray(0, Math.max(0, head.length - 4))); return true; } catch (e) { return false; }
  },
  placeName(mat) {
    if (String(mat).startsWith('G:')) { const x = this.gmItem(mat.slice(2)); return x ? `중등 문법 · ${Grammar.label(x)}` : '중등 문법'; }
    return this.whereName(mat);
  },
  async uploadFiles(mat, area, kind, fs) {
    const isG = String(mat).startsWith('G:');
    if (!isG && !Banks.grp(mat)) { toast('회차·과를 찾지 못했습니다.'); return; }
    if (this._upBusy) { toast('올리는 중이에요. 잠시 뒤에 다시 해 주세요.'); return; }
    if (area === 'src' && fs.length > 1) fs = fs.slice(-1);
    const ok = [], bad = [], warn = [];
    for (const f of fs) {
      if (f.size > this.MAX_FILE) { bad.push(`${f.name}: 너무 커요 (${this.fmtSize(f.size)} — 최대 ${this.fmtSize(this.MAX_FILE)})`); continue; }
      let u8;
      try { u8 = new Uint8Array(await f.arrayBuffer()); } catch (e) { bad.push(`${f.name}: 파일을 읽지 못했어요`); continue; }
      const names = this.zipNames(u8);
      if (!names) {
        if (area === 'jdg' && kind === 'vt' && this.isText(u8) && !/\.json$/i.test(f.name)) { ok.push({ f, u8 }); continue; }
        bad.push(`${f.name}: ${area === 'jdg' && kind === 'vt' ? 'zip 이나 tsv 파일이 아니에요' : 'zip 파일이 아니에요'}${/\.json$/i.test(f.name) ? ' (json 은 각 탭의 “파일 올리기”로 올리세요)' : ''}`);
        continue;
      }
      const isSrc = names.map(x => x.split('/').pop()).includes('passages.json');
      if (area === 'src' && !isSrc) { bad.push(`${f.name}: 원문 파일이 아닌 것 같아요 (안에 passages.json 이 없어요)`); continue; }
      if (area === 'jdg' && isSrc && names.length <= 4) warn.push(`${f.name}: 원문 zip 같아요 (passages.json 이 있어요)`);
      ok.push({ f, u8 });
    }
    if (!ok.length) { if (bad.length) alertDlg('올릴 수 없는 파일', bad.join('\n')); return; }
    const cur = area === 'src' ? this.filesOf(mat, 'src') : this.jdgOf(mat, kind);
    const plan = ok.map(x => {
      const same = area === 'src' ? cur[0] : cur.find(r => r.nm === x.f.name);
      const id = same ? same.id : (area === 'src' ? 'S|' + mat : 'J|' + mat + '|' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7));
      return Object.assign(x, { id, rep: !!same, h: this.hashBytes(x.u8) });
    });
    const label = area === 'src' ? '원문' : `판단 · ${this.TABS[kind] || ''}`;
    const msg = `올릴 곳: “${this.placeName(mat)}” · ${label}\n\n${plan.map(p => ` · ${p.f.name} (${this.fmtSize(p.f.size)})${p.rep ? ' — 있던 것을 바꿈' : ''}`).join('\n')}`
      + (bad.length ? `\n\n올리지 않는 파일:\n${bad.map(x => ' · ' + x).join('\n')}` : '')
      + (warn.length ? `\n\n${warn.map(w => '※ ' + w).join('\n')}` : '')
      + '\n\n서버에 저장되어 모든 기기에서 보여요.' + (plan.some(p => p.rep) ? ' 바뀌는 것은 휴지통에 30일 남아요.' : '');
    if (!await confirmDlg(msg, `올리기 (${plan.length}개)`, warn.length > 0)) return;
    this._upBusy = true;
    let n = 0; const fail = [];
    try {
      for (const p of plan) {
        toast(`${label} 올리는 중… ${n + 1}/${plan.length}`);
        try {
          const at = new Date().toISOString(), k = area === 'jdg' ? kind : '';
          const res = await this.call('mg77_files_put', { p_id: p.id, p_area: area, p_mat: mat, p_name: p.f.name, p_kind: k, p_at: at,
            p_h: p.h, p_n: p.u8.length, p_enc: 'raw', p_b64: this.b64(p.u8), p_force: true });
          if (!res.ok) throw new Error(res.reason || '알 수 없음');
          this.srv.set(p.id, { id: p.id, a: area, m: mat, nm: p.f.name, k, at, h: p.h, n: p.u8.length, z: p.u8.length, e: 'raw', x: false, u: res.u });
          n++;
        } catch (e) { fail.push(`${p.f.name}: ${(e && e.message) || e}`); }
      }
    } finally { this._upBusy = false; }
    if (n) toast(`${label} 파일 ${n}개를 올렸어요`);
    if (fail.length) alertDlg('일부를 올리지 못했습니다', fail.join('\n'));
    this.schedule(100);
    this.mgRender();
  },
  // id 들의 내용 받기 → [{ id, name, u8 }]
  async fetchFiles(ids) {
    const out = [], rows = ids.map(id => this.srv.get(id)).filter(r => r && !r.x);
    for (let i = 0; i < rows.length;) {
      const batch = []; let sz = 0;
      while (i < rows.length && batch.length < 50 && (!batch.length || sz + (+rows[i].z || 0) <= 3 * 1048576)) { sz += +rows[i].z || 0; batch.push(rows[i++]); }
      const res = await this.call('mg77_files_get', { p_ids: batch.map(r => r.id) });
      if (!res.ok) throw new Error('서버에서 받지 못했습니다');
      for (const g of res.rows || []) out.push({ id: g.id, name: g.nm || 'file', u8: await this.open(g) });
    }
    return out;
  },
  save(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  },
  safe(s) { return String(s).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100) || 'file'; },
  mime(name) { return /\.zip$/i.test(name) ? 'application/zip' : /\.(tsv|txt)$/i.test(name) ? 'text/tab-separated-values' : 'application/octet-stream'; },
  async downloadFile(id) {
    try {
      const [f] = await this.fetchFiles([id]);
      if (!f) { toast('서버에 없는 파일이에요. 잠시 뒤에 다시 해 보세요.'); this.schedule(10); return; }
      this.save(new Blob([f.u8], { type: this.mime(f.name) }), this.safe(f.name));
    } catch (e) { alertDlg('내려받지 못했습니다', (e && e.message) || String(e)); }
  },
  baseName(m) { return m.isText ? Banks.textBase(m) : `${String(m.year).slice(-2)}년 ${m.month}월 ${gradeLabel(m.grade)}`; },
  baseOf(mat) {
    if (String(mat).startsWith('G:')) { const x = this.gmItem(mat.slice(2)); return x ? `${x.grade}_${x.name}` : '중등문법'; }
    const m = Banks.grp(mat); return m ? this.baseName(m) : 'files';
  },
  // 판단 한 칸의 파일 모두 → zip 하나
  async downloadKind(mat, k) {
    const rows = this.jdgOf(mat, k); if (!rows.length) return;
    try {
      toast('받는 중…');
      const fs = await this.fetchFiles(rows.map(r => r.id));
      this.save(this.zipBytes(this.uniq(fs.map(f => ({ name: this.safe(f.name), u8: f.u8 })))), `${this.safe(this.baseOf(mat))}_판단_${this.safe(this.TABS[k] || k)}.zip`);
    } catch (e) { alertDlg('내려받지 못했습니다', (e && e.message) || String(e)); }
  },
  // 회차 전체: 탑재 json (모든 탭 — 그대로 다시 올릴 수 있는 형식) + 원문 + 판단(탭별 폴더) → zip 하나
  async downloadAll(mat) {
    const m = Banks.grp(mat); if (!m) return;
    const enc = new TextEncoder(), files = [];
    try {
      Banks.exportOf(m).forEach(f => files.push({ name: '탑재/' + f.name, u8: enc.encode(f.text) }));
      if (typeof Notes !== 'undefined' && Notes.rec(m.id)) files.push({ name: '탑재/' + Notes.fileName(m), u8: enc.encode(Notes.exportText(m)) });
      if (!m.isText && typeof Lesson4 !== 'undefined' && Lesson4.rec(m.id)) files.push({ name: '탑재/' + Lesson4.fileName(m), u8: enc.encode(Lesson4.exportText(m)) });
      if (typeof VocabTest !== 'undefined' && VocabTest.rec(m.id)) files.push({ name: '탑재/' + VocabTest.fileName(m), u8: enc.encode(VocabTest.exportText(m)) });
      const rows = this.filesOf(mat, 'src').concat(this.filesOf(mat, 'jdg'));
      if (rows.length) toast('받는 중…');
      const fs = await this.fetchFiles(rows.map(r => r.id));
      fs.forEach(f => {
        const r = this.srv.get(f.id) || {};
        files.push({ name: (r.a === 'src' ? '원문/' : `판단/${this.TABS[this.jk(r)] || '기타'}/`) + this.safe(f.name), u8: f.u8 });
      });
    } catch (e) { alertDlg('내려받지 못했습니다', (e && e.message) || String(e)); return; }
    if (!files.length) { toast('내려받을 자료가 없어요.'); return; }
    this.save(this.zipBytes(this.uniq(files)), `${this.safe(this.baseName(m))}_전체_${todayStr()}.zip`);
    toast(`${files.length}개 파일을 zip으로 내려받았어요`);
  },
  // 중등 문법 전체: 문장 은행 · 개념정리 json (그대로 다시 올릴 수 있음) + 재료
  async downloadGrammar(mat) {
    const x = this.gmItem(String(mat).slice(2)); if (!x) return;
    const enc = new TextEncoder(), nm = this.safe(`${x.grade}_${x.name}`), files = [];
    if (x.bank) files.push({ name: `${nm}_문장은행.json`, u8: enc.encode(JSON.stringify(x.bank)) });
    if (x.rec) files.push({ name: `${nm}_개념정리.json`, u8: enc.encode(JSON.stringify(x.rec.note)) });
    try {
      const rows = this.jdgOf(mat, 'gm');
      if (rows.length) toast('받는 중…');
      (await this.fetchFiles(rows.map(r => r.id))).forEach(f => files.push({ name: '재료/' + this.safe(f.name), u8: f.u8 }));
    } catch (e) { alertDlg('내려받지 못했습니다', (e && e.message) || String(e)); return; }
    if (!files.length) { toast('내려받을 자료가 없어요.'); return; }
    this.save(this.zipBytes(this.uniq(files)), `중등문법_${nm}_전체_${todayStr()}.zip`);
    toast(`${files.length}개 파일을 zip으로 내려받았어요`);
  },
  uniq(files) {
    const used = new Set();
    return files.map(f => {
      let p = f.name, i = 2;
      const dot = p.lastIndexOf('.'), b = dot > 0 ? p.slice(0, dot) : p, x = dot > 0 ? p.slice(dot) : '';
      while (used.has(p)) p = `${b} (${i++})${x}`;
      used.add(p);
      return { name: p, u8: f.u8 };
    });
  },
  async delFile(id) {
    const r = this.srv.get(id); if (!r || r.x) return;
    if (!await confirmDlg(`“${r.nm}”을(를) 지울까요?\n모든 기기에서 지워지고, 휴지통에 30일 동안 남아요.`, '삭제', true)) return;
    try {
      const at = new Date().toISOString();
      const res = await this.call('mg77_files_del', { p_ids: [id], p_at: at });
      if (!res.ok) throw new Error(res.reason || '알 수 없음');
      if (res.n) { this.srv.set(id, Object.assign({}, r, { x: true, at, h: '', z: 0 })); this.tn++; }
      toast(res.n ? '지웠어요 (휴지통에 30일)' : '다른 기기에서 그 사이 바뀌어서 지우지 않았어요');
    } catch (e) { alertDlg('지우지 못했습니다', (e && e.message) || String(e)); return; }
    this.schedule(100);
    this.mgRender();
  },

  /* ---------- 휴지통 ---------- */
  async trashDlg() {
    let rows;
    try { const res = await this.call('mg77_files_trash_list', {}); if (!res.ok) throw new Error('목록을 받지 못했습니다'); rows = res.rows || []; }
    catch (e) { alertDlg('휴지통을 열지 못했습니다', (e && e.message) || String(e)); return; }
    this.tn = rows.length; this.paint(); this.mgRender();
    const AREA = (r) => r.a === 'rec' ? '탑재' : r.a === 'src' ? '원문' : `판단 · ${this.TABS[r.k || 'mx'] || ''}`;
    const left = (t) => Math.max(0, 30 - Math.floor((Date.now() - this.tOf(t)) / 86400000));
    const where = (r) => r.a === 'rec' ? '' : this.placeName(r.m);
    const body = () => rows.length ? `<p class="small muted" style="margin:0 0 8px">지우거나 다른 내용으로 바뀐 자료예요. 30일이 지나면 저절로 없어져요.</p>
      <div class="tbl-wrap" style="max-height:60vh;overflow:auto"><table class="tbl compact"><thead><tr><th>자료</th><th>칸</th><th>까닭</th><th>날짜</th><th class="num">남은 날</th><th></th></tr></thead><tbody>
      ${rows.map(r => { const t = new Date(r.t); return `<tr><td>${esc(r.nm || r.id)}${where(r) ? `<div class="small soft">${esc(where(r))}</div>` : ''}</td><td class="nowrap">${esc(AREA(r))}</td>
        <td class="nowrap">${r.why === 'rep' ? '바뀜' : '지움'}</td><td class="nowrap">${esc(fmtDate(ymd(t), false))} ${pad(t.getHours())}:${pad(t.getMinutes())}</td><td class="num">${left(r.t)}</td>
        <td><button type="button" class="btn sm" data-x7rs="${r.tid}" title="${r.why === 'rep' ? '이것으로 되돌림 (지금 것은 휴지통으로)' : '되살림'}">되살리기</button></td></tr>`; }).join('')}</tbody></table></div>`
      : '<div class="empty">휴지통이 비어 있어요.</div>';
    Modal.open({
      title: '휴지통 (30일 보관)', size: 'lg', autofocus: false, body: body(),
      onMount: (b) => {
        b.addEventListener('click', async (e) => {
          const x = e.target.closest('[data-x7rs]'); if (!x || x.disabled) return;
          const r = rows.find(y => String(y.tid) === x.dataset.x7rs); if (!r) return;
          x.disabled = true;
          try {
            const res = await this.call('mg77_files_restore', { p_tid: r.tid, p_at: new Date().toISOString() });
            if (!res.ok) throw new Error(res.reason === 'gone' ? '이미 없어진 자료예요' : (res.reason || '알 수 없음'));
            toast(`“${r.nm}”을(를) 되살렸어요`);
            const l = await this.call('mg77_files_trash_list', {}); rows = (l && l.rows) || [];
            this.tn = rows.length;
            b.innerHTML = body();
            this.schedule(10);
          } catch (er) { x.disabled = false; alertDlg('되살리지 못했습니다', (er && er.message) || String(er)); }
        });
      },
      buttons: [{ text: '닫기', cls: 'primary', primary: true }],
    });
  },

  /* ---------- zip (압축 없음 · 파일 이름 UTF-8 · 바이트 그대로) ---------- */
  crc32(b) {
    if (!this._crcT) { this._crcT = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; this._crcT[n] = c >>> 0; } }
    let c = 0xFFFFFFFF;
    for (let i = 0; i < b.length; i++) c = this._crcT[(c ^ b[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  },
  zipBytes(files) {
    const enc = new TextEncoder();
    const d = new Date(), dt = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xFFFF, dd = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF;
    const parts = [], central = [];
    let off = 0;
    for (const f of files) {
      const name = enc.encode(f.name), data = f.u8, crc = this.crc32(data);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, dt, true); h.setUint16(12, dd, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true);
      h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
      parts.push(h.buffer, name, data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
      c.setUint16(12, dt, true); c.setUint16(14, dd, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true);
      c.setUint16(28, name.length, true); c.setUint32(42, off, true);
      central.push(c.buffer, name);
      off += 30 + name.length + data.length;
    }
    const csize = central.reduce((n, b) => n + b.byteLength, 0);
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csize, true); e.setUint32(16, off, true);
    return new Blob([...parts, ...central, e.buffer], { type: 'application/zip' });
  },
};

/* 변형 문제 맨 위 (서버 상태 · 서버 자료관리) · 서버 자료관리 창 스타일 */
(function () {
  const st = document.createElement('style');
  st.textContent = `
#main[data-page="variants"] .x7-sync { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; flex: 1 1 auto; min-width: 0; }
.x7-sst { font-size: 13.5px; }
.xg-tabs { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
.xg-tab { border: 1px solid var(--line); background: none; border-radius: 999px; padding: 5px 12px; font: inherit; font-size: 13.5px; cursor: pointer; color: var(--ink-soft); }
.xg-tab.on { background: var(--accent-soft); border-color: var(--accent); color: var(--ink); font-weight: 700; }
.xg-item { border: 1px solid var(--line); border-radius: 10px; padding: 12px 14px; margin-bottom: 10px; }
.xg-t { font-weight: 700; font-size: 15px; margin-bottom: 6px; }
.xg-f, .xg-say { display: flex; align-items: center; gap: 8px; margin: 5px 0; font-size: 13.5px; flex-wrap: wrap; }
.xg-lb { display: inline-block; min-width: 76px; font-size: 12.5px; color: var(--ink-soft); font-weight: 600; }
.xg-say code { flex: 1 1 260px; background: var(--accent-soft); border-radius: 6px; padding: 6px 10px; font-family: inherit; font-size: 14px; user-select: all; }
.xg-r { margin-top: 6px; font-size: 12.5px; color: var(--ink-soft); }
.x7-sst.ok, .x7-sst.soft { color: var(--ink-soft); }
.x7-sst.bad { color: var(--danger); font-weight: 700; }
.x7-sst.warn { color: #A9650B; font-weight: 600; }
.x7-retry { border: 0; background: none; padding: 2px 4px; font: inherit; font-size: 13.5px; cursor: pointer; }
.mg-modal.x7-mg { width: min(1200px, 96vw); }
.x7-mgtop { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 6px; }
.x7-mgtop [data-mgst] { display: inline-flex; gap: 8px; align-items: center; }
.x7-chk { display: inline-flex; align-items: center; gap: 4px; cursor: pointer; }
.x7-h { margin: 14px 0 6px; font-size: 14.5px; }
.x7-ov td.c, .x7-ov th.c { text-align: center; }
.x7-ov tr.x7-on > td { background: var(--accent-soft); }
.x7-tog { color: var(--ink-soft); width: 24px; }
.x7-detr > td { background: var(--bg, #fff); padding: 10px 8px 12px !important; }
.x7-an { font-size: 13px; font-weight: 700; color: var(--ink-soft); }
.x7-an.ok { color: var(--ok); }
.x7-an.none { color: var(--ink-soft); font-weight: 400; }
.x7-gauge { display: inline-block; width: 64px; height: 8px; border-radius: 4px; background: var(--line); overflow: hidden; vertical-align: middle; }
.x7-gauge i { display: block; height: 100%; background: var(--accent); }
.x7-gauge.full i { background: var(--ok); }
.x7-det { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 2fr); gap: 10px; align-items: start; }
@media (max-width: 900px) { .x7-det { grid-template-columns: 1fr; } }
.x7-box, .x7-jd { border: 1px solid var(--line); border-radius: 10px; padding: 8px 10px; min-width: 0; background: var(--surface); }
.x7-box.x7-wide { display: grid; gap: 8px; }
.x7-box.x7-wide > .x7-bh { margin-bottom: 0; }
.x7-jd { padding: 6px 8px; }
.x7-bh { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-bottom: 6px; }
.x7-slots { display: flex; flex-wrap: wrap; gap: 4px; }
.x7-slot { font-size: 12px; padding: 1px 7px; border-radius: 999px; border: 1px solid var(--line); color: var(--ink-soft); opacity: .55; }
.x7-slot.on { opacity: 1; border-color: var(--accent-line, var(--line)); background: var(--accent-soft); color: var(--accent-ink); }
.x7-file { display: flex; align-items: center; gap: 6px; padding: 2px 0; font-size: 13px; }
.x7-fn { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.x7-flist { max-height: 200px; overflow: auto; }
.x7-none { padding: 2px 0; }
.x7-allbar { display: flex; align-items: center; gap: 8px; justify-content: flex-end; margin-top: 8px; }
`;
  document.head.appendChild(st);
})();
