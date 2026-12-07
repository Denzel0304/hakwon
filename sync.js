/* =========================================================
   sync.js — 변형 문제 › 전체 내려받기 · 전체 올리기 · 기기 사이 동기화 상태 (2026-12-07)
   · 대상: 이 PC에만 저장되는 자료 전부 = IndexedDB 'mg77_bank' 의 기록 모두 (Banks.files)
       변형문제(은행 · 삽입 · 순서) · 제목+동반의어 · 수업용 자료 · 단어 시험 · 중등 문법(문장 은행 · 개념정리)
       서술형은 서버 동기화(meta)라서 넣지 않음
   · 전체 내려받기: 기록마다 json 하나 + 정보 파일(mg77-sync.json)을 압축 zip 하나로 (탭별 폴더 · 이름 = 교재·종류)
   · 전체 올리기: 그 zip 을 올리면 기록마다 비교 → 확인 창 → 새 것 · 더 새 것만 넣음
       없음 → 추가 / 내용 같음 → 그대로 / 내용 다름 + zip 쪽이 나중 → 바꿈 / 이 PC 쪽이 나중 → 건너뜀
       이 PC에서 지운 자료(지운 뒤에 다시 올린 것이 아니면) → 다시 넣지 않고 건너뜀
       삭제는 하지 않음 (지우는 것은 늘 각 탭의 삭제 버튼으로 직접)
   · 동기화 상태: 기기마다 목록만 서버에 둠 (meta id 'SYNC_'+기기id, kind 'syncdev' — 자료 내용은 올리지 않음)
       { dev, name, items:{ key:[at, 내용 지문(hash), 이름] }, gone:{ key: 지운 시각 }, updatedAt }
       내용 지문은 at·updatedAt 을 빼고 계산 → 따로 올렸어도 내용이 같으면 '같음'
       기기 id = localStorage 'mg77sync_dev' (로그아웃해도 남도록 'mg77_' 접두사를 쓰지 않음) · 이름은 처음 한 번 직접 입력
       상태 문구 (전체 올리기 오른쪽):
         ⚠ 동기화 필요 — 이 PC에 없는(또는 더 새) 자료 N개 (빨강) → 전체 올리기
         ○○에 없는 자료 N개 → 전체 내려받기 후 보내세요 (주황)
         ✓ 동기화됨 (회색)
         ○○에서 지운 자료 N개 — 필요 없으면 직접 삭제 (회색 안내 · 빨강 경고를 띄우지 않으려고 지운 표시를 남김)
   · Banks.dbPut / dbDel / load 가 Sync.touch · Sync.schedule 을 부른다 (banks.js)
   ========================================================= */
const Sync = {
  FORMAT: 'mg77-sync-v1',
  INFO: 'mg77-sync.json',
  LS_DEV: 'mg77sync_dev',
  LS_NAME: 'mg77sync_name',
  KIND_LABEL: { '#insert': '변형문제 · 삽입', '#order': '변형문제 · 순서', '#note': '제목+동반의어', '#lesson4': '수업용 자료',
                '#vocab': '단어 시험', '#grammar': '중등 문법 · 문장 은행', '#gnote': '중등 문법 · 개념정리' },
  KIND_DIR: { '#note': '제목+동반의어', '#lesson4': '수업용 자료', '#vocab': '단어 시험', '#grammar': '중등 문법', '#gnote': '중등 문법' },
  _h: new WeakMap(),      // 기록 → 내용 지문 (기록이 바뀌면 새 객체라 다시 계산)
  _gone: {},              // 아직 서버 목록에 넣지 못한 '지움' 표시 { key: 시각 }
  _t: null,
  _loading: false,

  /* ---------- 기기 ---------- */
  devId() {
    let id = '';
    try { id = localStorage.getItem(this.LS_DEV) || ''; } catch (e) { /* 저장소 막힘 */ }
    if (!id) {
      id = 'D' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      try { localStorage.setItem(this.LS_DEV, id); } catch (e) { /* 이번에만 */ }
    }
    return id;
  },
  recId() { return 'SYNC_' + this.devId(); },
  myRec() { const r = Store.get('meta', this.recId()); return r && r.kind === 'syncdev' ? r : null; },
  name() {
    let n = '';
    try { n = localStorage.getItem(this.LS_NAME) || ''; } catch (e) { /* 없음 */ }
    if (!n) { const r = this.myRec(); if (r && r.name) { n = r.name; try { localStorage.setItem(this.LS_NAME, n); } catch (e) { /* 이번에만 */ } } }
    return n;
  },
  others() { const me = this.devId(); return Store.where('meta', r => r.kind === 'syncdev' && r.dev && r.dev !== me && r.items); },
  devName(r) { return (r && r.name) || '이름 없는 기기'; },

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
    return `${this.KIND_LABEL[k] || '변형문제 · ' + Banks.kindName(k)} — ${this.whereName(r.matId)}`;
  },
  dirOf(r) { return this.KIND_DIR[r.kind] || '변형문제'; },
  fnv(s, h) {
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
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
  myItems() {
    const o = {};
    Banks.files.forEach((r, k) => { o[k] = [String(r.at || ''), this.hashOf(r), this.label(r)]; });
    return o;
  },
  myGone() { const r = this.myRec(); return Object.assign({}, (r && r.gone) || {}, this._gone); },

  /* ---------- 서버 목록 올리기 ---------- */
  // banks.js 의 dbPut(deleted=false) · dbDel(deleted=true) 이 부름
  touch(key, deleted) {
    if (deleted) this._gone[key] = new Date().toISOString();
    else delete this._gone[key];
    this.schedule();
  },
  schedule(ms) { clearTimeout(this._t); this._t = setTimeout(() => this.publish(), ms || 800); },
  publish() {
    if (!Auth.key() || !Banks.loaded || Banks.loadErr) return;
    if (!Store.firstPullDone) { this.schedule(3000); return; }    // 서버의 내 목록(지운 표시·이름)을 받은 뒤에만 덮어씀
    const old = this.myRec(), items = this.myItems();
    const gone = Object.assign({}, (old && old.gone) || {}, this._gone);
    Object.keys(items).forEach(k => { delete gone[k]; });
    const rec = { id: this.recId(), kind: 'syncdev', dev: this.devId(), name: this.name(), items, gone };
    this._gone = {};
    if (old && stableStr({ n: old.name || '', i: old.items || {}, g: old.gone || {} }) === stableStr({ n: rec.name, i: items, g: gone })) return;
    Store.put('meta', Object.assign(rec, { updatedAt: new Date().toISOString() }));
  },

  /* ---------- 비교 ---------- */
  // 다른 기기마다 { r, need:[이 PC에 없는·더 새 자료 이름], give:[그 기기에 없는·이 PC가 더 새 자료], gone:[그 기기에서 지운 자료] }
  compare() {
    const my = this.myItems(), myGone = this.myGone();
    return this.others().map(r => {
      const di = r.items || {}, dg = r.gone || {}, need = [], give = [], gone = [];
      Object.keys(di).forEach(k => {
        const [at, h, lb] = di[k] || [], m = my[k];
        if (!m) { if (!(myGone[k] && myGone[k] >= at)) need.push(lb || k); }
        else if (m[1] !== h && String(at) > m[0]) need.push(lb || k);
      });
      Object.keys(my).forEach(k => {
        const [at, h, lb] = my[k], o = di[k];
        if (!o) { if (dg[k] && dg[k] >= at) gone.push(lb); else give.push(lb); }
        else if (o[1] !== h && at > String(o[0])) give.push(lb);
      });
      return { r, need, give, gone };
    });
  },
  tip(list) { return list.slice(0, 25).join('\n') + (list.length > 25 ? `\n… 외 ${list.length - 25}개` : ''); },

  /* ---------- 화면 (변형 문제 제목 오른쪽) ---------- */
  // Variants.headHtml 이 부름: 저장소를 아직 안 열었으면 열고 다시 그림
  ensure() {
    if (Banks.loaded) {
      Grammar.migrate().then(moved => { if (moved) { this.schedule(); if (App.page === 'variants') App.render(); } });
      return true;
    }
    if (!this._loading) {
      this._loading = true;
      Banks.load().then(() => { this._loading = false; this.schedule(); if (App.page === 'variants') App.render(); });
    }
    return false;
  },
  headHtml() {
    return `<div class="x7-sync"><button class="btn" data-x7sync="down" title="이 PC의 변형 문제 자료 전부(서술형 제외)를 zip 하나로 내려받음 — 다른 PC에서 ‘전체 올리기’로 올리세요">전체 내려받기</button><button class="btn wx-condbtn" data-x7sync="up" title="다른 PC에서 ‘전체 내려받기’로 받은 zip 을 올림 — 새 자료·더 새 자료만 넣고, 지우지는 않아요">전체 올리기</button>${this.statusHtml()}</div>`;
  },
  statusHtml() {
    const loaded = this.ensure();
    const nm = this.name();
    let h = `<button type="button" class="x7-dev${nm ? '' : ' none'}" data-x7sync="dev" title="이 기기 이름 · 등록된 기기 보기">${nm ? `이 PC: ${esc(nm)}` : '이 PC 이름 정하기'}</button>`;
    if (!loaded || !Store.firstPullDone) return h + '<span class="x7-sst soft">동기화 상태 확인 중…</span>';
    if (Banks.loadErr) return h + '<span class="x7-sst warn">이 PC의 저장소를 열지 못했습니다</span>';
    const cs = this.compare();
    if (!cs.length) return h + '<span class="x7-sst soft" title="다른 PC에서도 이 화면을 한 번 열면 서로 비교해요">다른 기기 없음</span>';
    const per = (key) => cs.filter(c => c[key].length);
    const need = per('need'), give = per('give'), gone = per('gone');
    const names = (xs, key) => xs.map(c => `${esc(this.devName(c.r))} ${c[key].length}개`).join(' · ');
    const tips = (xs, key) => esc(xs.map(c => `[${this.devName(c.r)}]\n${this.tip(c[key])}`).join('\n\n'));
    if (need.length) h += `<span class="x7-sst bad" title="${tips(need, 'need')}">⚠ 동기화 필요 — 이 PC에 없는 자료 (${names(need, 'need')}) → 그 기기의 전체 내려받기 파일을 전체 올리기</span>`;
    if (give.length) h += `<span class="x7-sst warn" title="${tips(give, 'give')}">${give.map(c => esc(this.devName(c.r))).join(' · ')}에 없는 자료 ${give.reduce((n, c) => n + c.give.length, 0)}개 → 전체 내려받기 후 보내세요</span>`;
    if (!need.length && !give.length) h += `<span class="x7-sst ok" title="${esc(cs.map(c => `${this.devName(c.r)} — 목록 ${fmtDate(String(c.r.updatedAt || '').slice(0, 10), false)} 기준`).join('\n'))}">✓ 동기화됨</span>`;
    if (gone.length) h += `<span class="x7-sst soft" title="${tips(gone, 'gone')}">${names(gone, 'gone')} — 그 기기에서 지운 자료예요. 필요 없으면 직접 삭제</span>`;
    return h;
  },
  // Variants.commonClick 이 부름. 처리했으면 true
  click(e) {
    const b = e.target.closest('[data-x7sync]'); if (!b) return false;
    const a = b.dataset.x7sync;
    if (a === 'down') this.downloadAll();
    else if (a === 'up') this.pickUpload();
    else if (a === 'dev') this.devDlg();
    return true;
  },

  /* ---------- 기기 이름 · 등록된 기기 ---------- */
  async needName() { return !!this.name() || this.devDlg(true); },
  devDlg(first) {
    return new Promise(res => {
      let saved = false;
      const listHtml = () => {
        const os = this.others();
        if (!os.length) return '<div class="small muted">다른 기기가 아직 없어요. 다른 PC에서 이 화면을 열면 여기에 나와요.</div>';
        return `<table class="tbl compact"><thead><tr><th>다른 기기</th><th class="num">자료</th><th>목록 갱신</th><th></th></tr></thead><tbody>${os.map(r => `<tr><td>${esc(this.devName(r))}</td><td class="num">${Object.keys(r.items || {}).length}</td><td class="nowrap">${esc(fmtDate(String(r.updatedAt || '').slice(0, 10), false))}</td><td><button type="button" class="btn sm ghost danger" data-x7rm="${esc(r.id)}" title="더 쓰지 않는 기기를 비교 대상에서 뺌 (그 기기의 자료는 지우지 않음)">빼기</button></td></tr>`).join('')}</tbody></table>`;
      };
      Modal.open({
        title: first ? '이 기기 이름 정하기' : '이 기기 이름 · 등록된 기기', size: 'sm',
        body: `${first ? '<p class="small" style="margin:0 0 8px">전체 내려받기·올리기와 동기화 상태에서 이 PC를 부를 이름이에요. 처음 한 번만 정하면 돼요.</p>' : ''}
          <label class="small muted">이 기기 이름</label>
          <input type="text" data-x7name value="${esc(this.name())}" maxlength="20" placeholder="예: 학원 PC, 집 PC" style="width:100%;margin:4px 0 14px" autocomplete="off">
          <div class="small muted" style="margin-bottom:4px">등록된 다른 기기</div><div data-x7list>${listHtml()}</div>`,
        onMount(body, m) {
          const inp = $('[data-x7name]', body);
          inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); const p = m.foot.querySelector('[data-primary]'); if (p) p.click(); } });
          body.addEventListener('click', async (e) => {
            const x = e.target.closest('[data-x7rm]'); if (!x) return;
            const r = Store.get('meta', x.dataset.x7rm); if (!r) return;
            if (!await confirmDlg(`“${Sync.devName(r)}”을(를) 비교 대상에서 뺄까요?\n(그 기기의 자료는 지우지 않아요. 그 기기에서 이 화면을 다시 열면 다시 등록돼요)`, '빼기', true)) return;
            Store.del('meta', r.id);
            $('[data-x7list]', body).innerHTML = listHtml();
            App.render();
          });
        },
        buttons: [
          { text: '취소' },
          { text: '저장', cls: 'primary', primary: true, onClick: (m) => {
            const v = String($('[data-x7name]', m.body).value || '').trim();
            if (!v) { toast('이름을 입력하세요.'); return false; }
            if (this.others().some(r => (r.name || '') === v)) { toast('다른 기기와 같은 이름이에요. 다른 이름을 입력하세요.'); return false; }
            try { localStorage.setItem(this.LS_NAME, v); } catch (e) { /* 이번에만 */ }
            saved = true;
            this.schedule(10);
            App.render();
          } },
        ],
        onClose() { res(saved); },
      });
    });
  },

  /* ---------- 전체 내려받기 ---------- */
  async downloadAll() {
    if (!Banks.loaded) await Banks.load();
    if (Banks.loadErr) { alertDlg('내려받지 못했습니다', '이 PC의 저장소를 열지 못했습니다. 브라우저를 다시 열어 보세요.'); return; }
    if (!await this.needName()) return;
    const recs = [...Banks.files.values()];
    if (!recs.length) { toast('이 PC에 내려받을 자료가 없습니다.'); return; }
    const safe = (s) => String(s).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
    const used = new Set(), files = [], list = [];
    recs.forEach(r => {
      const lb = this.label(r), base = `${this.dirOf(r)}/${safe(lb.replace(' — ', '_'))}`;
      let p = base + '.json', i = 2;
      while (used.has(p)) p = `${base} (${i++}).json`;
      used.add(p);
      files.push({ name: p, text: JSON.stringify(r) });
      list.push({ path: p, key: r.key, at: r.at || '', label: lb });
    });
    const now = new Date();
    files.unshift({ name: this.INFO, text: JSON.stringify({ format: this.FORMAT, dev: this.devId(), name: this.name(), at: now.toISOString(), count: recs.length, files: list }, null, 1) });
    let blob;
    try { blob = await this.zip(files); } catch (e) { alertDlg('내려받지 못했습니다', 'zip 파일을 만들지 못했습니다. 다시 해 보세요.'); return; }
    const z = (n) => String(n).padStart(2, '0');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `변형문제_전체_${safe(this.name())}_${todayStr()}_${z(now.getHours())}${z(now.getMinutes())}.zip`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast(`자료 ${recs.length}개를 zip으로 내려받았습니다`);
  },

  /* ---------- 전체 올리기 ---------- */
  async pickUpload() {
    if (!Banks.loaded) await Banks.load();
    if (Banks.loadErr) { alertDlg('올리지 못했습니다', '이 PC의 저장소를 열지 못했습니다. 브라우저를 다시 열어 보세요.'); return; }
    if (!await this.needName()) return;
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = '.zip,application/zip';
    inp.onchange = () => { const f = inp.files && inp.files[0]; if (f) this.upload(f); };
    inp.click();
  },
  async upload(file) {
    let ents;
    try { ents = await this.unzip(await file.arrayBuffer()); }
    catch (e) { alertDlg('올리지 못했습니다', `zip 파일을 읽지 못했습니다.\n(${e && e.message ? e.message : e})`); return; }
    const info = ents.find(x => x.name.split('/').pop() === this.INFO);
    let meta = null;
    try { meta = info ? JSON.parse(info.text) : null; } catch (e) { meta = null; }
    if (!meta || meta.format !== this.FORMAT) { alertDlg('올리지 못했습니다', '‘전체 내려받기’로 받은 zip 파일이 아닙니다.\n(탭마다 받은 파일은 그 탭의 ‘파일 올리기’로 올리세요)'); return; }
    const recs = [], bad = [];
    ents.forEach(x => {
      if (x === info || !/\.json$/i.test(x.name)) return;
      let r; try { r = JSON.parse(x.text); } catch (e) { bad.push(x.name); return; }
      if (!r || typeof r.key !== 'string' || !r.key || typeof r.kind !== 'string' || !r.kind) { bad.push(x.name); return; }
      recs.push(r);
    });
    if (!recs.length) { alertDlg('올리지 못했습니다', 'zip 안에 올릴 자료가 없습니다.'); return; }
    // 비교
    const myGone = this.myGone(), add = [], rep = [], same = [], newer = [], gone = [];
    recs.forEach(r => {
      const cur = Banks.files.get(r.key), at = String(r.at || ''), lb = this.label(r);
      if (!cur) { if (myGone[r.key] && myGone[r.key] >= at) gone.push(lb); else add.push({ r, lb }); return; }
      if (this.hashOf(cur) === this.hashOf(r)) { same.push(lb); return; }
      if (at > String(cur.at || '')) rep.push({ r, lb }); else newer.push(lb);
    });
    const sec = (t, xs) => xs.length ? `\n\n${t} ${xs.length}개\n${xs.slice(0, 15).map(x => ' · ' + (x.lb || x)).join('\n')}${xs.length > 15 ? `\n · … 외 ${xs.length - 15}개` : ''}` : '';
    const t = meta.at ? new Date(meta.at) : null, ok = t && !isNaN(t);
    const from = `${meta.name || '이름 없는 기기'}${ok ? ` · ${fmtDate(ymd(t), false)} ${pad(t.getHours())}:${pad(t.getMinutes())}` : ''}`;
    let msg = `받은 파일: ${from} (자료 ${recs.length}개)`
      + sec('새로 추가', add) + sec('더 새 내용으로 바꿈', rep)
      + (same.length ? `\n\n이미 같은 자료 ${same.length}개 — 그대로` : '')
      + sec('건너뜀 — 이 PC 쪽이 더 새 내용', newer)
      + sec('건너뜀 — 이 PC에서 지운 자료 (필요하면 그 탭에서 파일로 다시 올리세요)', gone)
      + (bad.length ? `\n\n읽지 못한 파일 ${bad.length}개` : '')
      + '\n\n이 PC의 자료는 지우지 않아요.';
    if (!add.length && !rep.length) { await alertDlg('바꿀 것이 없습니다', msg); return; }
    if (!await confirmDlg(msg, `올리기 (${add.length + rep.length}개)`, rep.length > 0)) return;
    let n = 0; const fail = [];
    for (const { r, lb } of add.concat(rep)) {
      try { await Banks.dbPut(r); n++; } catch (e) { fail.push(lb); }
    }
    Banks._cache = null; Grammar._cache = null; Notes._cache = null;
    this.schedule(10);
    toast(`자료 ${n}개를 넣었습니다`);
    if (fail.length) alertDlg('일부를 넣지 못했습니다', `브라우저 저장 공간을 확인해 주세요.\n${fail.slice(0, 15).join('\n')}`);
    App.render();
  },

  /* ---------- zip (압축 deflate · 파일 이름 UTF-8) — 외부 라이브러리 없이 ---------- */
  crc32(b) {
    if (!this._crcT) { this._crcT = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; this._crcT[n] = c >>> 0; } }
    let c = 0xFFFFFFFF;
    for (let i = 0; i < b.length; i++) c = this._crcT[(c ^ b[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  },
  async pipe(u8, stream) { return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(stream)).arrayBuffer()); },
  async zip(files) {
    const enc = new TextEncoder();
    const d = new Date(), dt = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xFFFF, dd = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF;
    const canZ = typeof CompressionStream !== 'undefined';
    const parts = [], central = [];
    let off = 0;
    for (const f of files) {
      const name = enc.encode(f.name), data = enc.encode(f.text), crc = this.crc32(data);
      let body = data, method = 0;
      if (canZ) { try { const z = await this.pipe(data, new CompressionStream('deflate-raw')); if (z.length < data.length) { body = z; method = 8; } } catch (e) { /* 압축 없이 */ } }
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, method, true);
      h.setUint16(10, dt, true); h.setUint16(12, dd, true); h.setUint32(14, crc, true); h.setUint32(18, body.length, true); h.setUint32(22, data.length, true);
      h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
      parts.push(h.buffer, name, body);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, method, true);
      c.setUint16(12, dt, true); c.setUint16(14, dd, true); c.setUint32(16, crc, true); c.setUint32(20, body.length, true); c.setUint32(24, data.length, true);
      c.setUint16(28, name.length, true); c.setUint32(42, off, true);
      central.push(c.buffer, name);
      off += 30 + name.length + body.length;
    }
    const csize = central.reduce((n, b) => n + b.byteLength, 0);
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csize, true); e.setUint32(16, off, true);
    return new Blob([...parts, ...central, e.buffer], { type: 'application/zip' });
  },
  // → [{ name, text }] (압축 없음 · deflate)
  async unzip(buf) {
    const u8 = new Uint8Array(buf), dv = new DataView(buf);
    let eo = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 22 - 65535); i--) if (dv.getUint32(i, true) === 0x06054b50) { eo = i; break; }
    if (eo < 0) throw new Error('zip 형식이 아닙니다');
    const n = dv.getUint16(eo + 10, true);
    let p = dv.getUint32(eo + 16, true);
    const utf8 = new TextDecoder('utf-8'), out = [];
    for (let i = 0; i < n; i++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('zip 목록이 올바르지 않습니다');
      const method = dv.getUint16(p + 10, true), csz = dv.getUint32(p + 20, true);
      const nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
      const name = utf8.decode(u8.subarray(p + 46, p + 46 + nl));
      p += 46 + nl + xl + cl;
      if (name.endsWith('/')) continue;
      const ds = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true);
      const raw = u8.subarray(ds, ds + csz);
      let data;
      if (method === 0) data = raw;
      else if (method === 8) {
        if (typeof DecompressionStream === 'undefined') throw new Error('이 브라우저는 압축 zip 을 풀지 못합니다 (크롬 최신판에서 해 보세요)');
        data = await this.pipe(raw, new DecompressionStream('deflate-raw'));
      } else continue;
      out.push({ name, text: utf8.decode(data) });
    }
    return out;
  },
};

/* 변형 문제 맨 위 (전체 내려받기 · 올리기 · 상태) 스타일 */
(function () {
  const st = document.createElement('style');
  st.textContent = `
#main[data-page="variants"] .x7-sync { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; flex: 1 1 auto; min-width: 0; }
.x7-dev { border: 0; background: none; padding: 2px 4px; font: inherit; font-size: 13px; color: var(--ink-soft); cursor: pointer; text-decoration: underline dotted; text-underline-offset: 3px; }
.x7-dev:hover { color: var(--accent-ink); }
.x7-dev.none { color: var(--danger); font-weight: 700; }
.x7-sst { font-size: 13.5px; }
.x7-sst.ok, .x7-sst.soft { color: var(--ink-soft); }
.x7-sst.bad { color: var(--danger); font-weight: 700; }
.x7-sst.warn { color: #A9650B; font-weight: 600; }
`;
  document.head.appendChild(st);
})();
