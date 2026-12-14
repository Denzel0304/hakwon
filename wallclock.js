/* =========================================================
   wallclock.js — 벽시계 (PC 전용 · index.html에서만 불러옴)
   - 자리: 메인 화면 오른쪽 빈 공간, 세로 높이의 위쪽 약 1/3
     · 화면 내용(본문 폭 1080px · 넓은 표 포함)의 오른쪽 끝부터 #main 오른쪽 끝까지 남는 폭을 1초마다 재서 크기를 맞춤
     · 남는 폭이 MIN_W 미만이면 숨김 (큰 달력·시간표처럼 전체 폭을 쓰는 화면, 좁은 창 등)
   - 테마 4가지: 아날로그 · 디지털(7세그먼트) · 플립 · 원형 링 — 시계를 클릭하면 다음 테마
     · 고른 테마는 이 PC localStorage mg77wc_theme 에 기억 (mg77_ 접두사가 아니라 로그아웃해도 남음)
   - 색은 앱 테마(설정 > 테마)의 색 변수를 따라감
   - 숨겨져 있거나 다른 탭에 가 있으면 그리기를 멈춤
   - 무슨 오류가 나도 시계만 표시하지 않고, 다른 기능에는 영향 없음
   ========================================================= */
const WallClock = (function () {
  'use strict';
  const LS = 'mg77wc_theme';
  const THEMES = ['analog', 'digital', 'flip', 'ring'];
  const NAMES = { analog: '아날로그', digital: '디지털', flip: '플립', ring: '원형 링' };
  const MIN_W = 170;          // 이보다 좁으면 숨김
  const GAP = 24;             // 본문·화면 끝과의 여백
  const WD = ['일', '월', '화', '수', '목', '금', '토'];
  const NS = 'http://www.w3.org/2000/svg';
  const p2 = (n) => String(n).padStart(2, '0');

  let el = null, faceEl = null, dateEl = null, dotsEl = null;
  let theme = 'analog';
  let shown = false, raf = 0, lastSec = -1, box = { w: 0, h: 0 };
  let parts = {};             // 지금 테마의 그리기 대상

  try { const t = localStorage.getItem(LS); if (THEMES.includes(t)) theme = t; } catch (e) {}

  /* ---------- 틀 ---------- */
  function build() {
    if (el) return;
    el = document.createElement('div');
    el.id = 'wclock';
    el.title = '클릭하면 시계 모양이 바뀝니다';
    el.innerHTML = '<div class="wc-face"></div><div class="wc-date"></div><div class="wc-dots"></div>';
    faceEl = el.querySelector('.wc-face');
    dateEl = el.querySelector('.wc-date');
    dotsEl = el.querySelector('.wc-dots');
    el.addEventListener('click', next);
    document.body.appendChild(el);
  }

  function next() {
    theme = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length];
    try { localStorage.setItem(LS, theme); } catch (e) {}
    el.classList.add('wc-fade');
    setTimeout(() => { el.classList.remove('wc-fade'); draw(); }, 160);
  }

  /* ---------- 자리 · 크기 ---------- */
  // 본문 내용의 오른쪽 끝 (넘치는 표 포함 · 스크롤 상자 안에서 잘리는 부분은 제외)
  function contentRight(main, mr) {
    let r = mr.left + (parseFloat(getComputedStyle(main).paddingLeft) || 0);
    for (const ch of main.children) {
      const b = ch.getBoundingClientRect();
      if (b.width && b.right > r) r = b.right;
    }
    main.querySelectorAll('table').forEach(t => {
      let x = t.getBoundingClientRect().right;
      if (x <= r) return;
      for (let p = t.parentElement; p && p !== main; p = p.parentElement) {
        if (getComputedStyle(p).overflowX !== 'visible') { x = Math.min(x, p.getBoundingClientRect().right); }
      }
      if (x > r) r = x;
    });
    return r;
  }

  function place() {
    try {
      const main = document.getElementById('main');
      const ok = main && document.body.classList.contains('app-on') && !document.body.classList.contains('m-body');
      if (!ok) { hide(); return; }
      const mr = main.getBoundingClientRect();
      const innerR = mr.left + main.clientLeft + main.clientWidth;     // 세로 스크롤바 제외
      const left = contentRight(main, mr) + GAP, right = innerR - GAP;
      const w = Math.floor(right - left);
      const top = mr.top + 26;
      const h = Math.floor(Math.max(0, window.innerHeight / 3 - 26));
      if (w < MIN_W || h < 140) { hide(); return; }
      build();
      el.style.left = left + 'px'; el.style.top = top + 'px';
      el.style.width = w + 'px'; el.style.height = h + 'px';
      const resized = w !== box.w || h !== box.h;
      box = { w, h };
      if (!shown) { shown = true; el.classList.add('on'); draw(); start(); }
      else if (resized) draw();
    } catch (e) { console.warn('[mg77] 벽시계 자리 계산 실패', e); hide(); }
  }

  function hide() {
    if (!shown) return;
    shown = false;
    if (el) el.classList.remove('on');
    stop();
  }

  /* ---------- 그리기 ---------- */
  function svg(tag, attrs, parent) {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }

  // 날짜 줄·점 높이를 뺀 시계 칸
  function faceBox() {
    const fs = Math.max(12, Math.min(18, Math.round(box.h * 0.065)));
    dateEl.style.fontSize = fs + 'px';
    return { w: box.w, h: box.h - fs * 1.6 - 16 };
  }

  function draw() {
    if (!el || !shown) return;
    faceEl.innerHTML = '';
    faceEl.className = 'wc-face wc-' + theme;
    parts = {};
    dotsEl.innerHTML = THEMES.map(t => `<i class="${t === theme ? 'on' : ''}" title="${NAMES[t]}"></i>`).join('');
    const fb = faceBox();
    try {
      if (theme === 'analog') drawAnalog(fb);
      else if (theme === 'digital') drawDigital(fb);
      else if (theme === 'flip') drawFlip(fb);
      else drawRing(fb);
    } catch (e) { console.warn('[mg77] 벽시계 그리기 실패', e); }
    lastSec = -1;
    tick(true);
  }

  /* 아날로그 */
  function drawAnalog(fb) {
    const s = Math.floor(Math.min(fb.w, fb.h));
    const g = svg('svg', { viewBox: '0 0 200 200', width: s, height: s }, faceEl);
    svg('circle', { cx: 100, cy: 100, r: 96, class: 'an-rim' }, g);
    svg('circle', { cx: 100, cy: 100, r: 90, class: 'an-bg' }, g);
    for (let i = 0; i < 60; i++) {
      const big = i % 5 === 0, a = i * 6 * Math.PI / 180;
      const r1 = 86, r2 = big ? 76 : 81;
      svg('line', { x1: 100 + r1 * Math.sin(a), y1: 100 - r1 * Math.cos(a), x2: 100 + r2 * Math.sin(a), y2: 100 - r2 * Math.cos(a), class: big ? 'an-tk big' : 'an-tk' }, g);
    }
    for (let n = 1; n <= 12; n++) {
      const a = n * 30 * Math.PI / 180, r = 64;
      const t = svg('text', { x: 100 + r * Math.sin(a), y: 100 - r * Math.cos(a), class: 'an-num', 'text-anchor': 'middle', 'dominant-baseline': 'central' }, g);
      t.textContent = n;
    }
    parts.h = svg('line', { x1: 100, y1: 112, x2: 100, y2: 52, class: 'an-h' }, g);
    parts.m = svg('line', { x1: 100, y1: 114, x2: 100, y2: 30, class: 'an-m' }, g);
    parts.s = svg('g', {}, g);
    svg('line', { x1: 100, y1: 122, x2: 100, y2: 24, class: 'an-s' }, parts.s);
    svg('circle', { cx: 100, cy: 100, r: 5, class: 'an-cap' }, g);
    svg('circle', { cx: 100, cy: 100, r: 2, class: 'an-cap2' }, g);
  }

  /* 디지털 (7세그먼트) */
  const SEG_MASK = ['1111110', '0110000', '1101101', '1111001', '0110011', '1011011', '1011111', '1110000', '1111111', '1111011'];
  function segDigit(parent, x, y, k) {
    const w = 56, h = 100, t = 10, g = 1.6;
    const H = (cy) => `${g},${cy} ${g + t / 2},${cy - t / 2} ${w - g - t / 2},${cy - t / 2} ${w - g},${cy} ${w - g - t / 2},${cy + t / 2} ${g + t / 2},${cy + t / 2}`;
    const V = (cx, y1, y2) => `${cx},${y1} ${cx + t / 2},${y1 + t / 2} ${cx + t / 2},${y2 - t / 2} ${cx},${y2} ${cx - t / 2},${y2 - t / 2} ${cx - t / 2},${y1 + t / 2}`;
    const pts = [
      H(t / 2),                                   // a
      V(w - t / 2, t / 2 + g, h / 2 - g),         // b
      V(w - t / 2, h / 2 + g, h - t / 2 - g),     // c
      H(h - t / 2),                               // d
      V(t / 2, h / 2 + g, h - t / 2 - g),         // e
      V(t / 2, t / 2 + g, h / 2 - g),             // f
      H(h / 2),                                   // g
    ];
    const grp = svg('g', { transform: `translate(${x},${y}) scale(${k}) skewX(-6)` }, parent);
    return pts.map(p => svg('polygon', { points: p, class: 'sg' }, grp));
  }
  function setDigit(segs, n) { const m = SEG_MASK[n] || SEG_MASK[0]; segs.forEach((p, i) => p.classList.toggle('on', m[i] === '1')); }

  function drawDigital(fb) {
    // 판: HH:MM 큰 숫자 + 초 작은 숫자
    const VW = 392, VH = 140;
    const wrap = document.createElement('div');
    wrap.className = 'dg-panel';
    faceEl.appendChild(wrap);
    const k = Math.min(fb.w / VW, fb.h / VH);
    const g = svg('svg', { viewBox: `0 0 ${VW} ${VH}`, width: Math.floor(VW * k), height: Math.floor(VH * k) }, wrap);
    const y0 = 20;
    parts.d = [segDigit(g, 18, y0, 1), segDigit(g, 82, y0, 1), segDigit(g, 162, y0, 1), segDigit(g, 226, y0, 1)];
    parts.col = [svg('circle', { cx: 144, cy: y0 + 32, r: 6, class: 'sg col' }, g), svg('circle', { cx: 140, cy: y0 + 70, r: 6, class: 'sg col' }, g)];
    parts.sd = [segDigit(g, 304, y0 + 50, 0.5), segDigit(g, 338, y0 + 50, 0.5)];
  }

  /* 플립 */
  function flipCard(cls) {
    const c = document.createElement('div');
    c.className = 'fc ' + (cls || '');
    c.innerHTML = '<div class="fc-up"><span></span></div><div class="fc-dn"><span></span></div><div class="fc-fu"><span></span></div><div class="fc-fd"><span></span></div>';
    c._v = '';
    return c;
  }
  function setFlip(c, v, anim) {
    if (c._v === v) return;
    const old = c._v;
    const sp = c.querySelectorAll('span');      // up, dn, fu, fd
    c._v = v;
    if (!anim || !old) { sp[0].textContent = sp[1].textContent = sp[2].textContent = sp[3].textContent = v; c.classList.remove('go'); return; }
    sp[0].textContent = v; sp[1].textContent = old; sp[2].textContent = old; sp[3].textContent = v;
    c.classList.remove('go'); void c.offsetWidth; c.classList.add('go');
    clearTimeout(c._t);
    c._t = setTimeout(() => { sp[1].textContent = v; sp[2].textContent = v; c.classList.remove('go'); }, 620);
  }
  function drawFlip(fb) {
    // 카드 폭 = 높이 × 1.2 (시·분), 초 카드는 0.62배
    const fh = Math.floor(Math.min(fb.h * 0.82, fb.w / (1.2 * 2 + 1.2 * 0.62 + 0.5)));
    const row = document.createElement('div');
    row.className = 'fl-row';
    row.style.setProperty('--fh', fh + 'px');
    faceEl.appendChild(row);
    parts.fh = flipCard(); parts.fm = flipCard(); parts.fs = flipCard('sm');
    const colon = document.createElement('div'); colon.className = 'fl-col'; colon.innerHTML = '<i></i><i></i>';
    row.append(parts.fh, colon, parts.fm, parts.fs);
  }

  /* 원형 링 */
  function drawRing(fb) {
    const s = Math.floor(Math.min(fb.w, fb.h));
    const g = svg('svg', { viewBox: '0 0 200 200', width: s, height: s }, faceEl);
    const ring = (r, w, cls) => {
      svg('circle', { cx: 100, cy: 100, r, class: 'rg-track', 'stroke-width': w }, g);
      const c = svg('circle', { cx: 100, cy: 100, r, class: 'rg ' + cls, 'stroke-width': w, transform: 'rotate(-90 100 100)' }, g);
      const L = 2 * Math.PI * r;
      c.setAttribute('stroke-dasharray', L.toFixed(2));
      c._L = L;
      return c;
    };
    parts.rs = ring(92, 7, 'rs');
    parts.rm = ring(80, 9, 'rm');
    parts.rh = ring(66, 11, 'rh');
    parts.rt = svg('text', { x: 100, y: 96, class: 'rg-t', 'text-anchor': 'middle', 'dominant-baseline': 'central' }, g);
    parts.rss = svg('text', { x: 100, y: 124, class: 'rg-s', 'text-anchor': 'middle', 'dominant-baseline': 'central' }, g);
  }
  function setRing(c, f) { c.setAttribute('stroke-dashoffset', (c._L * (1 - f)).toFixed(2)); }

  /* ---------- 시간 갱신 ---------- */
  function tick(force) {
    const now = new Date();
    const H = now.getHours(), M = now.getMinutes(), S = now.getSeconds(), ms = now.getMilliseconds();
    const secChanged = S !== lastSec;
    if (secChanged) {
      lastSec = S;
      if (!force) place();                       // 1초마다 자리 확인 (화면 내용·창 크기가 바뀐 경우)
      if (!shown) return;
      dateEl.textContent = `${now.getMonth() + 1}월 ${now.getDate()}일 ${WD[now.getDay()]}요일`;
    }
    if (theme === 'analog' && parts.h) {
      const sf = S + ms / 1000, mf = M + sf / 60, hf = (H % 12) + mf / 60;
      parts.h.setAttribute('transform', `rotate(${hf * 30} 100 100)`);
      parts.m.setAttribute('transform', `rotate(${mf * 6} 100 100)`);
      parts.s.setAttribute('transform', `rotate(${sf * 6} 100 100)`);
    } else if (theme === 'digital' && parts.d) {
      if (secChanged) {
        const s = p2(H) + p2(M);
        parts.d.forEach((segs, i) => setDigit(segs, +s[i]));
        parts.sd.forEach((segs, i) => setDigit(segs, +p2(S)[i]));
      }
      const on = ms < 500;
      parts.col.forEach(c => c.classList.toggle('on', on));
    } else if (theme === 'flip' && parts.fh) {
      if (secChanged) { setFlip(parts.fh, p2(H), !force); setFlip(parts.fm, p2(M), !force); setFlip(parts.fs, p2(S), !force); }
    } else if (theme === 'ring' && parts.rs) {
      const sf = S + ms / 1000, mf = M + sf / 60, hf = (H % 12) + mf / 60;
      setRing(parts.rs, sf / 60); setRing(parts.rm, mf / 60); setRing(parts.rh, hf / 12);
      if (secChanged) { parts.rt.textContent = p2(H) + ':' + p2(M); parts.rss.textContent = p2(S); }
    }
  }

  function loop() {
    raf = 0;
    if (!shown || document.hidden) return;
    try { tick(false); } catch (e) { console.warn('[mg77] 벽시계 갱신 실패', e); }
    if (shown) raf = requestAnimationFrame(loop);
  }
  function start() { if (!raf && shown && !document.hidden) raf = requestAnimationFrame(loop); }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; }

  /* ---------- 시작 ---------- */
  function init() {
    // 화면을 다시 그릴 때마다 바로 자리 확인
    if (typeof App !== 'undefined' && typeof App.render === 'function') {
      const r0 = App.render;
      App.render = function (...a) {
        const out = r0.apply(this, a);
        try { place(); } catch (e) {}
        return out;
      };
    }
    window.addEventListener('resize', place);
    document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else { place(); start(); } });
    // 숨겨져 있는 동안(공간 부족·로그인 화면)에도 1초마다 다시 나올 수 있는지 확인
    setInterval(() => { if (!shown && !document.hidden) place(); }, 1000);
    place();
  }
  init();

  return { place, next };
})();
